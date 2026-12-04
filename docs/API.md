# API reference

Use an API origin such as `http://127.0.0.1:8000` in development, or the frontend origin behind the included production proxy. Do not append another `/api` to that origin: research endpoints already include it. Interactive schema: `/docs`, `/redoc`, `/openapi.json`.

## Sessions and errors

All document/research routes require `X-Chat-Session-Id: <UUID v4>`. Keep this capability private and use HTTPS. Read-only health/configuration endpoints require no session. JSON errors normally contain `detail`. Typical codes: 400 invalid input/session/source state, 409 conflicting ingestion/conversation, 413 body/file limit, 422 schema validation, 429 quota/capacity, 502 upstream discovery/ingestion failure, 503 temporary generation/indexing failure. SSE errors use an `error` event after headers have been sent; HTTP 200 alone does not mean generation succeeded.

## Routes

| Method/path | Input | Result / frontend integration |
| --- | --- | --- |
| GET `/` | optional `Accept: application/json` | Backend homepage with instance metrics and usage totals, or JSON API status when requested |
| GET `/health` | none | API process liveness |
| GET `/models` | none | Catalog and configured availability; model selector |
| GET `/runtime-summary` | none | Provider status, runtime settings, and aggregate PDF chat and research report counters |
| GET `/pipeline-info` | none | PDF chat pipeline stages |
| POST `/api/papers/search` | JSON `query`, optional `limit_per_source` (1–10) | `papers`, `total_found`, `source_status`; workspace search |
| POST `/api/papers/ingest` | JSON `fetched_papers: [{id}]`, 1–5 | Compatibility research index; only server-known IDs are trusted |
| POST `/api/analyze/gaps` | JSON `topic`, optional `provider`, `model_name` | Compatibility JSON `report` from that session's research engine |
| POST `/api/analyze/stream` | Multipart `topic`, `provider`, `model_name`, JSON-string `paper_ids`, optional repeated `files` | Main workspace preparation + report SSE; 1–5 combined sources |
| POST `/api/chat/followup` | JSON `question`, optional `provider`, `model_name`, `source_index_id` | Grounded `answer`. Pass the report's `source_index_id` to detect a changed index |
| DELETE `/api/chat/followup` | session header, optional `source_index_id` query parameter | Clear server conversation context while retaining the research index and report topic |
| DELETE `/api/research/session` | session header | Delete the research index, search results and conversation context for this session |
| POST `/upload` | Multipart repeated `files`, 1–3 PDFs | Legacy PDF index and per-file page/chunk counts |
| GET `/status` | session header | Legacy PDF readiness, document count and boot ID |
| POST `/ask` | JSON `question`, optional `model`, `include_sources`, `knowledge_mode` | Legacy grounded JSON answer and source labels |
| POST `/ask/stream` | same JSON | Legacy token SSE plus final verified answer |
| POST `/api/oversight` | Sentry envelope | Optional relay; 404 unless `TELEMETRY_TUNNEL_DSN` is configured; only that exact DSN is accepted |

A search is not a full-text availability guarantee. `source_status` distinguishes `ok`, `timeout`, `rate_limited`, and `unavailable`. The server validates fetched PDFs independently of client-provided URLs. Missing full text falls back to explicitly scoped abstracts/metadata; metadata-only records cannot support synthesis.

Report responses include `source_index_id` and `models_used` for generation during that request. Clients can send the index ID with follow-up requests. The API returns 409 if that index has since been replaced or removed.

Questions are limited to 2,000 characters, search queries to 500, and combined uploaded PDF bytes to 50 MiB. Defaults also limit PDFs to 200 pages, 500,000 extracted characters and 1,000 indexed chunks per selection. Downloaded source PDFs have a separate 15 MiB download cap. Parser jobs have a 30-second timeout and Unix address-space/CPU limits. These limits can reject a selection rather than silently discarding its ending.

## Research example

```sh
SID=$(python -c 'import uuid; print(uuid.uuid4())')
curl -H "X-Chat-Session-Id: $SID" -H 'Content-Type: application/json' \
  -d '{"query":"retrieval evaluation","limit_per_source":3}' \
  http://127.0.0.1:8000/api/papers/search

# Replace the placeholder with an ID returned by the search in this session.
curl -N -H "X-Chat-Session-Id: $SID" -F 'topic=retrieval evaluation' \
  -F 'provider=gemini' -F 'model_name=gemini-4-hydrogen' \
  -F 'paper_ids=["<server-returned-id>"]' -F 'files=@paper.pdf' \
  http://127.0.0.1:8000/api/analyze/stream
```

For uploads alone use `paper_ids=[]`. PowerShell users should invoke `curl.exe` with suitable shell quoting, or use an HTTP client; the examples above use POSIX shell syntax. Never send caller API keys: request fields reject them.

## Streaming contracts

| Endpoint | Events | Completion |
| --- | --- | --- |
| `/api/analyze/stream` | `progress`, `heartbeat`, `done`, `error` | `done` carries the report and sets `limited` for partial coverage. |
| `/ask/stream` | `status`, `token`, `warning`, `done`, `error` | `done.answer` carries the validated answer. Tokens are held until validation completes. |

Progress percentages and ETAs are estimates. The client should treat EOF before a terminal event as an interrupted request. Disconnecting signals cancellation, and any already-running parser or embedding work retains its worker slot until it exits.

## Evidence and availability

- Reports validate source citations and numeric claims. They can recover exact supporting excerpts from selected papers or make up to two targeted repair passes. A provider interruption after partial output can return verified sections with a partial-report notice.
- Abstracts and metadata are labeled according to coverage. Metadata supports bibliographic details. Proposals and general guidance are labeled separately from paper findings.
- PDF chat defaults to `knowledge_mode: "strict"`. Hybrid mode labels background knowledge separately. Source checks establish support in the supplied material. Use the original papers to assess scientific reliability.
- `/models` reports free-tier catalog entries and whether credentials are configured. `/runtime-summary` also reflects recent observed failures. These endpoints read local state without making provider requests.

Reports use one generation group for two papers, two for three, and three for four or five. Lower `REPORT_MAX_TOKENS` values can split groups further. The default cap is 6,000 output tokens per call. Each group retains coverage of all selected sources, and the final Sources appendix lists each paper.
