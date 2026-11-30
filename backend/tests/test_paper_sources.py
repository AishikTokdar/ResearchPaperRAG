"""Exercise the actual optional SDK adapter without network access."""

import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import patch

import requests
from pydantic import SecretStr

from app.config import get_settings
from app.services.paper_fetcher import PaperFetcher


class PaperSourceTests(unittest.TestCase):
    def test_search_keys_use_provider_headers_and_disable_redirects(self):
        for name, adapter, header, expected in (
            ("openalex_api_key", "search_openalex", "Authorization", "Bearer fixture"),
            ("semantic_scholar_api_key", "search_semantic_scholar", "x-api-key", "fixture"),
        ):
            with (
                self.subTest(adapter=adapter),
                patch.object(get_settings(), name, SecretStr("fixture")),
                patch("app.services.paper_fetcher.requests.get") as request,
            ):
                response = requests.Response()
                response.status_code = 302
                response.headers["Location"] = "https://example.org/"
                request.return_value = response
                with self.assertRaises(requests.HTTPError):
                    getattr(PaperFetcher(), adapter)("evidence")
                self.assertEqual(request.call_args.kwargs["headers"][header], expected)
                self.assertFalse(request.call_args.kwargs["allow_redirects"])

    def test_rate_limits_and_timeouts_are_distinct_from_empty_results(self):
        fetcher = PaperFetcher()
        response = requests.Response()
        response.status_code = 429
        with (
            patch.object(fetcher, "search_arxiv", return_value=[]),
            patch.object(fetcher, "search_crossref", return_value=[]),
            patch.object(fetcher, "search_semantic_scholar", side_effect=requests.HTTPError(response=response)),
            patch.object(fetcher, "search_openalex", side_effect=requests.Timeout()),
            patch.object(fetcher, "search_pubmed", return_value=[]),
            patch.object(fetcher, "search_doaj", return_value=[]),
        ):
            status = []
            self.assertEqual(fetcher.search_all("evidence", source_status=status), [])
        self.assertIn({"source": "Semantic Scholar", "status": "rate_limited"}, status)
        self.assertIn({"source": "OpenAlex", "status": "timeout"}, status)
        self.assertIn({"source": "arXiv", "status": "ok", "count": 0}, status)

    def test_arxiv_sdk_search_is_installed_and_maps_results(self):
        import arxiv

        paper = SimpleNamespace(
            published=datetime(2026, 1, 1, tzinfo=timezone.utc),
            authors=[SimpleNamespace(name="Test Author")],
            entry_id="https://arxiv.org/abs/2601.00001v1",
            title="Retrieval study",
            summary="Evidence retrieval evaluation.",
            pdf_url="https://arxiv.org/pdf/2601.00001v1",
        )
        with (
            patch.object(arxiv.Client, "results", return_value=iter([paper])),
            patch(
                "app.services.paper_fetcher.requests.get",
                side_effect=AssertionError("Unexpected HTTP fallback"),
            ),
        ):
            results = PaperFetcher().search_arxiv("evidence retrieval", limit=1)
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["id"], "arxiv_2601.00001v1")
        self.assertEqual(results[0]["source_api"], "arXiv")
