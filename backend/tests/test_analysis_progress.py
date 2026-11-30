"""Offline progress-stream regressions; no external model or paper APIs are called."""

import asyncio
import json
import sys
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi import FastAPI
from fastapi.testclient import TestClient
from langchain_core.documents import Document
from app.routes import gap_analyzer as routes
from app.services.analysis_progress import PreparedAnalysis, prepare_analysis
from app.services.gap_analyzer_engine import GapAnalyzerEngine, REPORT_SECTIONS
from app.services.research_sessions import ResearchSession, ResearchSessionRegistry


def parse_events(text):
    result = []
    for block in text.strip().split("\n\n"):
        event = next(line[7:] for line in block.splitlines() if line.startswith("event: "))
        data = next(line[6:] for line in block.splitlines() if line.startswith("data: "))
        result.append((event, json.loads(data)))
    return result


class ReportProgressTests(unittest.TestCase):
    def test_progress_tracks_observed_sections_and_only_final_report_is_grounded(self):
        engine = GapAnalyzerEngine()
        engine._report_documents = MagicMock(
            return_value=[
                Document(
                    page_content="Supported result",
                    metadata={"source_file": "Paper.pdf", "page": 0},
                )
            ]
        )

        async def tokens(*args):
            for index, title in enumerate(REPORT_SECTIONS, 1):
                yield {"type": "token", "content": f"## {index}. "}
                yield {"type": "token", "content": f"{title}\nSupported result [E1].\n\n"}
            yield {
                "type": "complete",
                "answer": "\n".join(
                    f"## {i}. {title}\nSupported result [E1]."
                    for i, title in enumerate(REPORT_SECTIONS, 1)
                ),
                "warnings": [],
            }

        engine.llm.stream_text = tokens

        async def collect():
            return [
                event
                async for event in engine.stream_gap_report("topic", "gemini", "gemini-3.8-flash")
            ]

        events = asyncio.run(collect())
        generating = [
            event
            for event in events
            if event["stage"] == "generate" and event.get("current_section")
        ]
        first = next(event for event in generating if event["current_section"] == 1)
        second = next(event for event in generating if event["current_section"] == 2)
        self.assertEqual(first["sections_completed"], [])
        self.assertEqual(second["sections_completed"], [1])
        self.assertTrue(all(event["percent"] < 100 for event in events))
        self.assertIn("[Paper.pdf - Page 1]", events[-1]["report"])
        self.assertEqual(events[-1]["sections_completed"], list(range(1, 9)))
        self.assertFalse(events[-1]["limited"])

    def test_insufficient_evidence_uses_no_generation_call(self):
        engine = GapAnalyzerEngine()
        engine._report_documents = MagicMock(return_value=[])
        engine.llm = MagicMock()

        async def collect():
            return [
                event
                async for event in engine.stream_gap_report("topic", "gemini", "gemini-3.8-flash")
            ]

        with self.assertRaisesRegex(ValueError, "No source content"):
            asyncio.run(collect())
        engine.llm.stream_text.assert_not_called()

    def test_uploaded_passages_are_indexed_in_same_research_engine(self):
        engine = GapAnalyzerEngine()
        paper = {"id": "uploaded", "title": "Uploaded.pdf"}
        chunks = [
            Document(page_content="Uploaded evidence", metadata={"paper_id": "uploaded", "page": 0})
        ]
        progress = []
        with (
            patch("app.services.gap_analyzer_engine.get_local_embeddings", return_value=object()),
            patch(
                "app.services.gap_analyzer_engine.FAISS.from_documents", return_value=object()
            ) as index,
        ):
            count = engine.process_and_index_papers(
                [], uploaded_papers=[(paper, chunks)], on_progress=progress.append
            )
        self.assertEqual(count, 1)
        self.assertEqual(index.call_args.args[0], chunks)
        self.assertEqual(engine.paper_metadata_list, [paper])
        self.assertEqual(progress[0]["stage"], "index")

    def test_cancelled_preparation_keeps_previous_session_engine(self):
        session = ResearchSession()
        old = session.engine = object()
        cancelled = threading.Event()
        cancelled.set()
        with patch(
            "app.services.analysis_progress.PaperFetcher.download_and_extract_text"
        ) as download:
            with self.assertRaises(InterruptedError):
                prepare_analysis(session, [{"id": "p"}], [], lambda event: None, cancelled)
        download.assert_not_called()
        self.assertIs(session.engine, old)
        self.assertTrue(session.lock.acquire(blocking=False))
        session.lock.release()


class StreamEndpointTests(unittest.TestCase):
    def setUp(self):
        self.patch = patch.object(routes, "sessions", ResearchSessionRegistry())
        self.patch.start()
        self.addCleanup(self.patch.stop)
        for store in ("_ask_hits", "_upload_hits"):
            cleanup = patch.dict(f"app.services.ip_rate_limit.{store}", {}, clear=True)
            cleanup.start()
            self.addCleanup(cleanup.stop)
        app = FastAPI()
        app.include_router(routes.router)
        self.client = TestClient(app)
        self.headers = {"X-Chat-Session-Id": str(uuid4())}
        self.session = routes.sessions.get(self.headers["X-Chat-Session-Id"])
        self.session.papers["known"] = {"id": "known", "title": "Trusted paper"}
        self.form = {
            "topic": "research",
            "paper_ids": '["known"]',
            "provider": "gemini",
            "model_name": "gemini-3.8-flash",
        }

    def test_ingest_replaces_prepared_index_identity(self):
        old = self.session.engine = object()
        self.session.prepared_key = "old selection"
        self.session.prepared_at = time.monotonic()
        with (
            patch.object(routes.fetcher, "download_and_extract_text", return_value="New excerpt."),
            patch.object(routes, "GapAnalyzerEngine") as new_engine,
        ):
            new_engine.return_value.process_and_index_papers.return_value = 1
            response = self.client.post("/api/papers/ingest", headers=self.headers,
                                        json={"fetched_papers": [{"id": "known"}]})
        self.assertEqual(response.status_code, 200)
        self.assertIsNot(self.session.engine, old)
        self.assertEqual((self.session.prepared_key, self.session.prepared_at), ("", 0.0))

    def test_delete_research_session_discards_index_and_results(self):
        self.session.engine = object()
        response = self.client.delete("/api/research/session", headers=self.headers)
        self.assertEqual(response.json(), {"status": "deleted"})
        self.assertIsNone(self.session.engine)
        self.assertEqual(self.session.papers, {})
        self.assertNotIn(self.session.session_id, routes.sessions.sessions)
        routes.sessions.activate(self.session)
        self.assertNotIn(self.session.session_id, routes.sessions.sessions)

    def test_followup_rejects_a_replaced_source_index(self):
        old_engine = GapAnalyzerEngine()
        self.session.publish_engine(old_engine)
        new_engine = GapAnalyzerEngine()
        self.session.publish_engine(new_engine)
        with patch.object(new_engine, "ask_followup", return_value="Current evidence.") as ask:
            url = "/api/chat/followup"
            stale = self.client.post(url, headers=self.headers, json={
                "question": "What do the papers show?", "source_index_id": old_engine.source_index_id,
            })
            self.assertEqual(stale.status_code, 409)
            ask.assert_not_called()
            current = self.client.post(url, headers=self.headers, json={
                "question": "What do the papers show?", "source_index_id": new_engine.source_index_id,
            })
            self.assertEqual(current.json()["answer"], "Current evidence.")

    def test_stream_prepares_sources_and_emits_done_with_final_report(self):
        class Engine:
            async def stream_gap_report(self, *args):
                yield {"stage": "generate", "percent": 60, "message": "Writing Literature Summary"}
                yield {
                    "stage": "verify",
                    "percent": 99,
                    "report": "Grounded final report",
                    "sections_completed": [1],
                }

        engine = Engine()
        prepared = PreparedAnalysis(engine, self.session.engine, "selection", time.monotonic())
        with patch.object(routes, "prepare_analysis", return_value=prepared) as prepare:
            response = self.client.post(
                "/api/analyze/stream",
                headers=self.headers,
                data=self.form,
                files=[("files", ("uploaded.pdf", b"%PDF-test", "application/pdf"))],
            )
        self.assertEqual(response.status_code, 200, response.text)
        events = parse_events(response.text)
        self.assertEqual(events[-1][0], "done")
        self.assertEqual(events[-1][1]["percent"], 100)
        self.assertEqual(events[-1][1]["report"], "Grounded final report")
        self.assertIs(self.session.engine, engine)
        self.assertEqual(prepare.call_args.args[1], [{"id": "known", "title": "Trusted paper"}])
        self.assertEqual(prepare.call_args.args[2][0], ("uploaded.pdf", b"%PDF-test"))
        self.assertTrue(all(data["percent"] < 100 for event, data in events if event == "progress"))

    def test_unknown_ids_and_invalid_files_are_rejected_before_work(self):
        with patch.object(routes, "prepare_analysis") as prepare:
            response = self.client.post(
                "/api/analyze/stream",
                headers=self.headers,
                data={**self.form, "paper_ids": '["unknown"]'},
            )
            self.assertEqual(response.status_code, 400)
            response = self.client.post(
                "/api/analyze/stream",
                headers=self.headers,
                data=self.form,
                files=[("files", ("fake.pdf", b"not a PDF", "application/pdf"))],
            )
            self.assertEqual(response.status_code, 400)
            prepare.assert_not_called()

    def test_failure_emits_error_not_false_completion_or_private_diagnostics(self):
        with (
            patch.object(
                routes, "prepare_analysis", side_effect=RuntimeError("private diagnostic")
            ),
            patch.object(routes.logger, "exception"),
        ):
            response = self.client.post("/api/analyze/stream", headers=self.headers, data=self.form)
        events = parse_events(response.text)
        self.assertEqual(events[-1][0], "error")
        self.assertNotIn("private diagnostic", response.text)
        self.assertFalse(any(event == "done" for event, _ in events))

    def test_generation_failure_preserves_the_published_index(self):
        previous = GapAnalyzerEngine()
        self.session.publish_engine(previous, "previous", 1.0)

        class Engine:
            async def stream_gap_report(self, *args):
                yield {"stage": "generate", "percent": 60}
                raise RuntimeError("Temporary model failure")

        prepared = PreparedAnalysis(Engine(), previous, "new selection", 2.0)
        with (
            patch.object(routes, "prepare_analysis", return_value=prepared),
            patch.object(routes.logger, "exception"),
        ):
            response = self.client.post("/api/analyze/stream", headers=self.headers, data=self.form)
        self.assertEqual(parse_events(response.text)[-1][0], "error")
        self.assertIs(self.session.engine, previous)
        self.assertEqual(self.session.prepared_key, "previous")

    def test_unreadable_upload_returns_a_recovery_message(self):
        with patch("app.services.analysis_progress.PDFProcessor.process_uploaded_file",
                   side_effect=ValueError("private parser diagnostic")):
            response = self.client.post(
                "/api/analyze/stream", headers=self.headers, data={**self.form, "paper_ids": "[]"},
                files=[("files", ("scanned.pdf", b"%PDF-test", "application/pdf"))],
            )
        event, data = parse_events(response.text)[-1]
        self.assertEqual(event, "error")
        self.assertIn("scanned.pdf", data["message"])
        self.assertIn("selectable text", data["message"])
        self.assertNotIn("private parser diagnostic", data["message"])

    def test_older_analysis_cannot_replace_a_newer_index(self):
        previous = GapAnalyzerEngine()
        replacement = GapAnalyzerEngine()
        session = self.session
        session.publish_engine(previous)

        class Engine:
            async def stream_gap_report(self, *args):
                session.publish_engine(replacement)
                yield {"stage": "verify", "percent": 99, "report": "Outdated report"}

        prepared = PreparedAnalysis(Engine(), previous, "outdated", time.monotonic())
        with patch.object(routes, "prepare_analysis", return_value=prepared):
            response = self.client.post("/api/analyze/stream", headers=self.headers, data=self.form)
        event, data = parse_events(response.text)[-1]
        self.assertEqual(event, "error")
        self.assertIn("session changed", data["message"])
        self.assertIs(session.engine, replacement)


if __name__ == "__main__":
    unittest.main()
