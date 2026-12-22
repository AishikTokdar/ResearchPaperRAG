# ResearchPaperRAG

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB.svg?logo=python&logoColor=white)](backend/requirements-api.txt)
[![Node.js 24](https://img.shields.io/badge/Node.js-24-339933.svg?logo=node.js&logoColor=white)](docs/HOSTED_DEPLOYMENT.md)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.165-009688.svg?logo=fastapi&logoColor=white)](backend/requirements-api.txt)
[![React 18](https://img.shields.io/badge/React-18.3-61DAFB.svg?logo=react&logoColor=white)](frontend/package.json)
[![Vite 8](https://img.shields.io/badge/Vite-8-646CFF.svg?logo=vite&logoColor=white)](frontend/package.json)

Search academic literature, analyze papers, and generate cited research-gap reports from a single workspace. ResearchPaperRAG combines academic search and PDF uploads with hybrid retrieval and citation checks.

[First report](#your-first-report) · [Architecture](#architecture) · [Run locally](#run-locally) · [Deploy](#deploy) · [Benchmarks](#benchmarks)

## Project overview

ResearchPaperRAG is a literature review workspace for comparing a focused set of papers. The React frontend handles paper selection, progress, and the citation inspector. The FastAPI backend searches academic sources, prepares PDFs, and finds relevant passages using keyword and vector retrieval. A configured model drafts the report using those passages, and the backend checks claims against their cited evidence.

## What you can do

- **Find papers** across arXiv, Crossref, Semantic Scholar, OpenAlex, PubMed, and DOAJ.
- **Analyze sources** by selecting search results or uploading PDFs. The backend combines keyword and vector search to retrieve evidence for each report.
- **Read scanned pages** with [hybrid PDF extraction](#scanned-pdfs-and-tables). OCRia-nano-1 runs locally on the backend CPU for uploads and downloaded papers.
- **Review and share findings** with source citations, follow-up questions, and exports to PDF, Markdown, and plain text.

## Your first report

1. Open the workspace at `/chat` and search for a topic, such as `retrieval evaluation in educational chatbots`.
2. Select up to five sources from the search results and your uploaded PDFs, then choose **Run Multi-Paper Gap Analysis**.
3. Open a citation to inspect its source. Ask a follow-up or export the report as PDF, Markdown, or plain text.

See the [user guide](docs/USAGE.md) for model selection, missing full text, and session controls.

## Scanned PDFs and tables

Uploads and gap analysis use native PDF text first. When a page has little or no readable text, the backend runs OCRia-nano-1 on its CPU. The first scan may download the model. No separate OCR API key is needed.

For digital papers with tables, set `PDF_EXTRACTION_MODE=ocr` on the backend, restart it and upload the papers again. This requests layout extraction on every page. When all selected papers have usable passages and table rows within the evidence budget, each of the eight report sections pairs them with separate page citations. Select a citation to check the filename and page against the original PDF.

See [how to review table evidence](docs/USAGE.md#scanned-papers-and-table-evidence) and [OCR setup and limits](docs/DEPLOYMENT.md#hybrid-pdf-extraction).

## Run locally

Use Python 3.12, Node.js 24, and an API key for at least one [supported provider](#model-providers). Clone the repository or download its source and open a terminal in the project folder.

```sh
git clone https://github.com/AishikTokdar/ResearchPaperRAG.git
cd ResearchPaperRAG
```

### 1. Set up the backend

Create a Python virtual environment.

```sh
python -m venv .venv
```

Activate it and create your local configuration. If `backend/.env` already exists, use that file and skip the copy command.

```sh
source .venv/bin/activate
cp backend/.env.example backend/.env
```

On Windows PowerShell, use these commands instead.

```powershell
.\.venv\Scripts\Activate.ps1
Copy-Item backend/.env.example backend/.env
```

Add your API key to `backend/.env`. If you use Groq or OpenRouter without Gemini, comment out the example `GOOGLE_API_KEY` line. Install the backend dependencies and start the server.

```sh
python -m pip install -r backend/requirements-api.txt
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --no-proxy-headers
```

The first document ingestion downloads the local embedding model.

### 2. Start the frontend

Run these commands from the repository root in a second terminal.

```sh
npm ci
npm --prefix frontend run dev
```

Open [http://localhost:5173](http://localhost:5173), then follow the [first-report walkthrough](docs/USAGE.md#your-first-report). If the workspace shows the API as offline, check [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health).

## Model providers

| Provider | Server environment variable |
| --- | --- |
| Google Gemini | `GOOGLE_API_KEY` |
| Groq | `GROQ_API_KEY` |
| OpenRouter | `OPENROUTER_API_KEY` |

**Gemini 4 Hydrogen** is the default. Use credentials from a free-tier account for Gemini or Groq. OpenRouter uses free model routes. Availability depends on provider quotas. Review the [model catalog](backend/app/model_catalog.json) and [environment example](backend/.env.example) for supported model IDs and settings.

Provider keys stay on the server. Chat and report requests send prompts and retrieved excerpts to the provider that handles the request.

Model retries stay within the selected provider by default. Select a provider with configured credentials in the workspace or configure it as the server default. Only enable cross-provider fallback for deployments that permit sending the same research excerpts to multiple providers.

## Deploy

| Where you want to run it | Instructions |
| --- | --- |
| A machine with Docker | [Docker Compose](docs/DEPLOYMENT.md#docker-compose) builds the API and frontend together. |
| Separate hosted services | [Hugging Face Spaces with Vercel or Cloudflare Pages](docs/HOSTED_DEPLOYMENT.md) serve the backend and frontend separately. |

## Architecture

[![ResearchPaperRAG architecture from search and PDF ingestion to cited reports, follow-ups, and exports](assets/architecture.png)](assets/architecture.png)

The diagram shows the report pipeline. The [architecture guide](docs/ARCHITECTURE.md) explains how the current workspace handles retrieval, provider calls, citations, and per-report follow-ups.

## Benchmarks

The recorded [local benchmark](scripts/run_benchmarks.py) measures eight backend operations on fixed workloads. The table shows the median and 95th-percentile latency in milliseconds. See [the full benchmark results](docs/TESTING.md#performance-benchmarks) for baseline comparisons, all latency statistics, throughput, and methodology.

| Operation | Median (ms) | p95 (ms) |
| --- | ---: | ---: |
| Document chunking | 6.686 | 7.276 |
| BM25 retrieval and rank fusion | 0.030 | 0.126 |
| Evidence selection and token budgeting | 22.450 | 24.252 |
| Citation and numeric checks | 0.872 | 1.090 |
| Multi-agent pipeline orchestration | 0.974 | 1.252 |
| Academic search deduplication | 0.539 | 0.654 |
| Report filtering | 0.071 | 0.093 |
| IP rate limiting | 1.431 | 4.272 |

## Documentation

- [Architecture and data flow](docs/ARCHITECTURE.md) and [security safeguards](docs/ARCHITECTURE.md#security-and-operational-safeguards)
- [User guide](docs/USAGE.md) and [API reference](docs/API.md)
- [Deployment and operational limits](docs/DEPLOYMENT.md) and [hosted setup](docs/HOSTED_DEPLOYMENT.md)
- [Testing and full benchmark results](docs/TESTING.md)
- [Backend setup](backend/README.md) and [frontend deployment](frontend/README.md)

## License

[MIT](LICENSE)
