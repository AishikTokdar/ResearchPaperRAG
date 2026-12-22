"""Report resilience and exact page grounding for compact scans."""

import asyncio
import time
import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from langchain_core.documents import Document
from langchain_core.messages import AIMessageChunk

from app.config import AI_PROVIDERS
from app.services.chunking import split_documents
from app.services.gap_analyzer_engine import GapAnalyzerEngine
from app.services.llm_service import LLMService, _cooldowns
from app.services.report_presentation import section_bodies
from app.services.scan_report import ScanEvidence


class ProviderTimingTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(_cooldowns, clear=True))
        self.service = LLMService()
        self.provider = AI_PROVIDERS["groq"]
        self.enterContext(
            patch.object(
                self.service,
                "_llm_attempt_sequence",
                return_value=[(self.provider, "first"), (self.provider, "second")],
            )
        )
        self.enterContext(
            patch.object(self.service, "_resolve_llm_api_keys", return_value=["example"])
        )

    def test_quota_scope_and_retry_after(self):
        attempts = self.service._attempts("first", wait_for_quota=True)
        first = next(attempts)
        error = RuntimeError("Provider quota")
        error.status_code = 429
        error.response = SimpleNamespace(headers={"retry-after": "95"})
        self.service._failure(self.provider, "first", first[4], error)
        self.assertGreater(_cooldowns[first[4]] - time.monotonic(), 94)
        self.assertEqual(next(attempts)[1], "second")
        self.assertEqual([a[1] for a in self.service._attempts("first")], ["second"])

    def test_auth_cooldown_is_shared(self):
        attempts = self.service._attempts("first")
        first = next(attempts)
        error = RuntimeError("invalid credential")
        error.status_code = 401
        self.service._failure(self.provider, "first", first[4], error)
        self.assertEqual(list(attempts), [])

    def test_active_stream_can_outlive_idle_timeout_but_not_request_deadline(self):
        class Stream:
            async def astream(self, *args, **kwargs):
                for _ in range(6):
                    await asyncio.sleep(0.04)
                    yield AIMessageChunk(content="item ")

        async def collect(deadline):
            self.service.settings = self.service.settings.model_copy(
                update={"llm_timeout_seconds": 0.15, "llm_request_deadline_seconds": deadline}
            )
            with patch.object(self.service, "_build_llm_with_key", return_value=Stream()):
                return [
                    event
                    async for event in self.service.stream_text(
                        [], "first", "gap_report_stream", 100
                    )
                ]

        self.assertEqual(asyncio.run(collect(2))[-1]["warnings"], [])
        self.assertIn("interrupted", asyncio.run(collect(0.18))[-1]["warnings"][0])


class ScanReportTests(unittest.TestCase):
    def setUp(self):
        meta = {"paper_id": "study", "paper_title": "scan.pdf", "extraction_method": "ocria-nano"}
        self.docs = split_documents(
            [
                Document(
                    page_content="Evaluation used a fixed corpus.", metadata={**meta, "page": 1}
                ),
                Document(
                    page_content="| Model | Recall | Time |\n|---|---|---|\n| Alpha | 9% | 45 ms |\n| Beta | 80% | 29 ms |",
                    metadata={**meta, "page": 2},
                ),
            ]
        )
        self.scan = ScanEvidence.collect(self.docs, 2000)
        self.lines = [
            f"{i} | P1 | T2 T3 | Would the result hold across languages?" for i in range(1, 9)
        ]
        self.lines[-1] += (
            " | Cross-language retrieval | Test whether a multilingual corpus changes recall."
        )

    def test_eight_sections_resolve_each_original_page(self):
        report = self.scan.render(self.scan.validate("\n".join(self.lines)))
        bodies = section_bodies(report)
        self.assertEqual(len(bodies), 8)
        for body in bodies.values():
            self.assertIn("Evaluation used a fixed corpus. [scan.pdf - Page 2]", body)
            self.assertIn("Model: Beta, Recall: 80%, Time: 29 ms. [scan.pdf - Page 3]", body)
            self.assertIn("Model: Alpha, Recall: 9%, Time: 45 ms. [scan.pdf - Page 3]", body)
        self.assertIn("Recall ranges from 9% (Alpha) to 80% (Beta)", bodies[2])
        self.assertIn("Time ranges from 29 ms (Beta) to 45 ms (Alpha)", bodies[2])

    def test_reject_unknown_ids_invented_values_and_citations(self):
        for line in [
            "1|P1|T7|Is this valid?",
            "2|P1|T2|Why did accuracy reach 99%?",
            "3|P1|T2|Was it tested [E1]?",
            "4|P1|P1|Was it tested?",
            "5|P1|T2|What explains this contradiction?",
        ]:
            self.assertEqual(self.scan.validate(line), {})
        self.assertIn("Partial report", self.scan.render(self.scan.validate(self.lines[0])))

    def test_repair_only_rejected_section_and_cache_success(self):
        engine = GapAnalyzerEngine()
        engine.llm.generate_text = MagicMock(
            side_effect=[("\n".join(self.lines[:-1]), "model", []), (self.lines[-1], "model", [])]
        )
        report = engine._scan_report("topic", self.docs, "model", self.scan)
        self.assertIn("Repair ONLY sections [8]", engine.llm.generate_text.call_args.args[0])
        self.assertEqual(engine._verified_sections(report), list(range(1, 9)))
        self.assertEqual(engine._scan_report("topic", self.docs, "model", self.scan), report)
        self.assertEqual(engine.llm.generate_text.call_count, 2)

    def test_plain_prose_or_multiple_papers_stay_on_standard_path(self):
        self.assertIsNone(ScanEvidence.collect(self.docs[:1], 2000))
        self.docs[0].metadata["paper_id"] = "other"
        self.assertIsNone(ScanEvidence.collect(self.docs, 2000))


class ComparisonTests(unittest.TestCase):
    def setUp(self):
        self.docs = []
        for i in range(1, 6):
            meta = dict(paper_id=str(i), paper_title=f"{i}.pdf", extraction_method="ocria-nano")
            self.docs.extend(
                split_documents(
                    [
                        Document(
                            page_content="We measured retrieval quality using a fixed corpus and held out queries.",
                            metadata={**meta, "page": i},
                        ),
                        Document(
                            page_content=f"| Method | Recall |\n|---|---|\n| Inference | |\n| Alpha | {i}% |",
                            metadata={**meta, "page": i + 1},
                        ),
                    ]
                )
            )
        self.scan = ScanEvidence.comparison(self.docs, "retrieval quality", 2000)
        self.line = (
            "1 | P11 P21 P31 P41 P51 | T11 T21 T31 T41 T51 | Does recall vary with corpus size?"
        )

    def test_five_papers_distinct_passage_and_grouped_row_pages(self):
        lines = [str(n) + self.line[1:] for n in range(1, 9)]
        lines[-1] += " | Corpus size | Test whether recall falls with larger corpora."
        sections = self.scan.validate("\n".join(lines))
        self.assertEqual(len(sections), 8)
        for body in sections.values():
            for i in range(1, 6):
                self.assertIn(f"queries. [{i}.pdf - Page {i + 1}]", body)
                self.assertIn(
                    f"Inference — Method: Alpha, Recall: {i}%. [{i}.pdf - Page {i + 2}]", body
                )
        self.assertNotIn("limited to the selected paper", sections[2])

    def test_require_complete_selection_and_available_budget(self):
        for invalid in ("", "T31", "T52", "T11 T21"):
            self.assertFalse(self.scan.validate(self.line.replace("T51", invalid)))
        self.assertIsNone(ScanEvidence.comparison(self.docs, "", 10))
        self.assertIsNone(ScanEvidence.comparison(self.docs[:-1], "", 2000))

    def test_repeated_pairs_must_still_be_complete_and_ground_method_names(self):
        pairs = "P11 T11 P21 T21 P31 T31 P41 T41 P51 T51"
        line = f"2 | {pairs} | {pairs} | Does BM25 improve recall?"
        self.assertFalse(self.scan.validate(line))
        self.scan.quotes["P11"] = "We used BM25 as the baseline. [1.pdf - Page 2]"
        self.assertIn(2, self.scan.validate(line))
        self.assertFalse(self.scan.validate(line.replace(" P51 T51", "")))
        self.assertFalse(self.scan.validate(line.replace("recall", "recall to 92%")))
