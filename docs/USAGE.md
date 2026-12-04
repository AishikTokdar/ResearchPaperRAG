# User guide

Start with the [local setup](../README.md#run-locally) or choose a [deployment option](../README.md#deploy). Open **Research Gap Analyzer** at `/chat` once the frontend and API are running.

## Your first report

1. Enter a research topic, such as `retrieval evaluation in educational chatbots`, and choose **Search Research Papers**.
2. Review the selected results and keep the papers you want to compare. Use **Upload PDFs** to add your own papers or to analyze PDFs without searching. You can include up to five sources total.
3. Choose **Run Multi-Paper Gap Analysis**. The workspace shows progress while it prepares the sources and generates the report.
4. Open the citations to check the source material. Ask a follow-up about the report or download it as PDF, Markdown, or plain text.

If a paper's full text is unavailable, the report may rely on its abstract or bibliographic record. Reports indicate when coverage is limited. Upload the full PDF if you have access and need a more complete comparison.

## Troubleshooting

| What you see | What to check |
| --- | --- |
| The workspace says the API is offline | Open the backend's `/health` endpoint. Locally the API listens on port 8000. For split hosting, confirm that the frontend was built with the correct `VITE_API_BASE_URL` and that the exact frontend origin is allowed by `CORS_ORIGINS`. |
| No model is available | Open **API Status** at `/api-status`. Check the provider key in `backend/.env` or your hosting secrets, then restart the backend if you changed it. Status reflects saved configuration and recent errors. A short request confirms live access. |
| A request is rate limited | Wait for the provider quota to reset or choose another available model and select **Save Model**. Save any report you want to keep before switching. |
| A paper is listed but the report has limited evidence | Select a source with full text or upload a readable PDF. The first local ingestion may take longer while embedding files download. |

Provider keys stay on the backend. Model providers receive prompts and retrieved excerpts during generation. Check the selected provider's data policy before using private documents. Model retries stay within that provider unless the deployment explicitly enables cross-provider fallback. A routing service such as OpenRouter can send requests to its own upstream providers.

OpenAlex and Semantic Scholar can use optional backend credentials through `OPENALEX_API_KEY` and `SEMANTIC_SCHOLAR_API_KEY`. Search continues with available databases when one source is rate limited.

**Clear Session** deletes the active research workspace's server-side index, source selections and follow-up history. Each workspace page has its own session. Unused research sessions become eligible for removal after 24 hours of inactivity. Deletion applies to ResearchPaperRAG's research session. Model providers handle their copies according to their own policies.
