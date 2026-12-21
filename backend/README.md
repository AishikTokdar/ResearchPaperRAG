---
title: ResearchPaperRAG Backend
emoji: 📚
colorFrom: gray
colorTo: green
sdk: gradio
sdk_version: 6.33.0
python_version: "3.12"
app_file: app.py
pinned: false
---

# ResearchPaperRAG backend

The FastAPI service powers academic search, document indexing, and cited research reports. The frontend uses the API independently of the optional Gradio interfaces.

## Run the API locally

Use Python 3.12 in a virtual environment. From this directory, copy `.env.example` to `.env` and configure a supported provider key.

```sh
python -m pip install -r requirements-api.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-proxy-headers
```

Open `/` for the backend status page and usage counters. Use `/health` for liveness and `/docs` for the interactive API reference.

## Scanned papers

The shared PDF reader uses native text first. Hybrid mode downloads OCRia-nano-1 and ONNX Runtime on the first page that needs OCR. Allow outbound HTTPS and a writable model cache. Review the [model license](https://www.llamaindex.ai/blog/introducing-ocria-nano-1) before enabling downloads. Set `PDF_EXTRACTION_MODE=native` to disable OCR or `OCR_AUTO_DOWNLOAD=false` to require preinstalled weights. See the [OCR guide](https://github.com/AishikTokdar/ResearchPaperRAG/blob/main/docs/DEPLOYMENT.md#hybrid-pdf-extraction).

## Hugging Face Spaces

Upload the backend files to the root of a Gradio Space. Keep this README with `app.py`, `app/`, `requirements.txt`, and `requirements-api.txt`. Store provider keys in Space Secrets. Set `CORS_ORIGINS` to the exact frontend origin and exclude local environment files, virtual environments, caches, and document indexes from the upload.

The builder supplies `spaces` and installs the configured Gradio version with its MCP extra. Use this repository's `requirements.txt`, which leaves `spaces` to the builder and pins Pydantic to the version the Gradio extra accepts. To fix a dependency conflict on an existing Space, replace the Space's root `requirements.txt` with this file and let the Space rebuild.

`app.py` serves the backend homepage at `/` and keeps the Gradio metadata endpoints available at `/config` and `/gradio_api/info`. To run the separate PDF-chat UI locally, install `requirements.txt` and run `python gradio_app.py`.

- [Hosted deployment guide](https://github.com/AishikTokdar/ResearchPaperRAG/blob/main/docs/HOSTED_DEPLOYMENT.md)
- [API reference](https://github.com/AishikTokdar/ResearchPaperRAG/blob/main/docs/API.md)
