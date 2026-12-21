"""The opt-in smoke test runs the real CPU model. Other tests require no weights."""

import io
import os
import subprocess
import tempfile
import threading
import unittest
from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from langchain_core.embeddings import DeterministicFakeEmbedding
from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfReader, PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from app.config import get_settings
from app.routes import upload
from app.services.analysis_progress import prepare_analysis
from app.services.chunking import _label_table_rows
from app.services.evidence import format_evidence, ground_answer
from app.services.paper_fetcher import PaperFetcher
from app.services.pdf_extraction import _ocr, extract_pdf_bytes
from app.services.research_sessions import ResearchSession


def sample(scan=True, digital=True):
    writer = PdfWriter()
    if digital:
        page = writer.add_blank_page(width=600, height=800)
        font = DictionaryObject(
            {
                NameObject("/Type"): NameObject("/Font"),
                NameObject("/Subtype"): NameObject("/Type1"),
                NameObject("/BaseFont"): NameObject("/Helvetica"),
            }
        )
        page[NameObject("/Resources")] = DictionaryObject(
            {NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})}
        )
        stream = DecodedStreamObject()
        stream.set_data(b"BT /F1 14 Tf 30 700 Td (Native research findings.) Tj ET")
        page[NameObject("/Contents")] = stream
    if scan:
        image = Image.new("RGB", (1200, 1600), "white")
        ImageDraw.Draw(image).text(
            (60, 150),
            "Research evidence confirms accuracy of 95 percent.",
            font=ImageFont.load_default(size=39),
            fill="black",
        )
        buf = io.BytesIO()
        image.save(buf, format="PDF", resolution=150)
        writer.add_page(PdfReader(buf).pages[0])
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


class HybridTests(unittest.TestCase):
    def test_table_row_keeps_labels_and_rejects_swapped_values(self):
        from langchain_core.documents import Document

        table = "| System | Accuracy | Latency |\n|---|---|---|\n| Maple | 86% | 28 ms |\n| Willow | 92% | 57 ms |"
        rows = _label_table_rows(table)
        docs = [Document(page_content=rows, metadata={"source_file": "scan.pdf", "page": 2})]
        citations = format_evidence(docs)[1]
        claim = "System: Maple, Accuracy: 86%, Latency: 28 ms [E1]."
        self.assertIn("[scan.pdf - Page 3]", ground_answer(claim, citations, docs))
        for swapped in [claim.replace("86%", "92%"), claim.replace("28 ms", "57 ms")]:
            self.assertIn("cannot verify", ground_answer(swapped, citations, docs))
        malformed = table.replace("86% |", "")
        self.assertEqual(_label_table_rows(malformed), malformed)

    def setUp(self):
        self.settings = get_settings().model_copy(update={"pdf_extraction_mode": "hybrid"})
        self.enterContext(
            patch("app.services.pdf_extraction.get_settings", return_value=self.settings)
        )

    @patch("app.services.pdf_extraction._ocr")
    def test_native_fast_path_and_disabled_mode(self, ocr):
        self.assertTrue(extract_pdf_bytes(sample(scan=False))["complete"])
        self.settings.pdf_extraction_mode = "native"
        self.assertFalse(extract_pdf_bytes(sample())["complete"])
        ocr.assert_not_called()

    @patch("app.services.pdf_extraction._ocr")
    def test_selective_merge_and_full_mode(self, ocr):
        ocr.return_value = [
            {"page": 1, "text": "Recovered table", "extraction_method": "ocria-nano"}
        ]
        parsed = extract_pdf_bytes(sample())
        self.assertEqual(ocr.call_args.args[1], [1])
        self.assertTrue(parsed["complete"])
        self.assertEqual(
            [p["text"] for p in parsed["pages"]], ["Native research findings.", "Recovered table"]
        )
        self.settings.pdf_extraction_mode = "ocr"
        extract_pdf_bytes(sample())
        self.assertEqual(ocr.call_args.args[1], [0, 1])

    @patch("app.services.pdf_extraction._ocr")
    def test_page_and_combined_character_limits(self, ocr):
        self.settings.max_pdf_pages = 1
        with self.assertRaisesRegex(ValueError, "page limit"):
            extract_pdf_bytes(sample())
        ocr.assert_not_called()
        self.settings.max_pdf_pages = 2
        self.settings.max_extracted_chars = 1000
        ocr.return_value = [{"page": 1, "text": "X" * 995}]
        with self.assertRaisesRegex(ValueError, "text limit"):
            extract_pdf_bytes(sample())

    def test_timeout_releases_slot(self):
        with patch(
            "app.services.pdf_extraction.subprocess.run",
            side_effect=subprocess.TimeoutExpired("ocr", 1),
        ):
            self.assertEqual(_ocr("unused", [0], 1), [])
        with patch("app.services.pdf_extraction.subprocess.run") as run:
            run.return_value.stdout = b'{"pages":[{"page":0,"text":"ok"}]}'
            self.assertEqual(_ocr("unused", [0], 1)[0]["text"], "ok")

    def test_missing_model_offline_preserves_evidence(self):
        self.settings.ocr_auto_download = False
        with (
            tempfile.TemporaryDirectory() as cache,
            patch.dict(os.environ, LITEPARSE_MODEL_DIR=cache),
        ):
            result = extract_pdf_bytes(sample())
            self.assertFalse(result["complete"])
            self.assertEqual(result["pages"][0]["text"], "Native research findings.")
            paper = {"pdf_url": "https://example.org/a.pdf", "abstract": "Available abstract"}
            with patch(
                "app.services.paper_fetcher.download_pdf", return_value=sample(digital=False)
            ):
                self.assertIn("Available abstract", PaperFetcher().download_and_extract_text(paper))
            self.assertEqual(paper["evidence_scope"], "abstract_only")

    @unittest.skipUnless(os.getenv("RUN_NANO_OCR") == "1", "Opt in to real Nano 1 inference")
    def test_real_upload_and_gap_index(self):
        api = FastAPI()
        api.include_router(upload.router)
        api.dependency_overrides[upload.check_upload_rate_limit] = lambda: None
        with (
            patch.object(upload, "get_vector_registry") as registry,
            patch.object(upload, "increment_pdf_uploads"),
            TestClient(api) as client,
        ):
            response = client.post(
                "/upload",
                headers={"X-Chat-Session-Id": str(uuid4())},
                files={"files": ("scan.pdf", sample(digital=False), "application/pdf")},
            )
        self.assertEqual(response.status_code, 200, response.text)
        indexed = registry.return_value.activate.return_value.create_from_documents
        chunk = indexed.call_args.args[0][0]
        self.assertIn("95 percent", chunk.page_content)
        self.assertEqual(chunk.metadata["extraction_method"], "ocria-nano")
        paper = {
            "id": "download",
            "pdf_url": "https://example.org/a.pdf",
            "abstract": "Abstract only",
        }
        with (
            patch("app.services.paper_fetcher.download_pdf", return_value=sample()),
            patch(
                "app.services.gap_analyzer_engine.get_local_embeddings",
                return_value=DeterministicFakeEmbedding(size=16),
            ),
        ):
            prepared = prepare_analysis(
                ResearchSession(),
                [paper],
                [("mixed.pdf", sample())],
                lambda event: None,
                threading.Event(),
            )
        self.assertEqual(prepared.engine.vector_store.index.ntotal, 4)
        recovered = [d for d in prepared.engine.documents if "95 percent" in d.page_content]
        self.assertEqual(len({d.metadata["paper_id"] for d in recovered}), 2)
        for doc in recovered:
            self.assertEqual(doc.metadata["page"], 1)
            self.assertEqual(doc.metadata["extraction_method"], "ocria-nano")
            self.assertEqual(doc.metadata["evidence_scope"], "full_text")
