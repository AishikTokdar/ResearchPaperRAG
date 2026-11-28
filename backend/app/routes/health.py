from html import escape
from pathlib import Path
from string import Template

from fastapi import APIRouter, Request, Response
from fastapi.responses import HTMLResponse

from ..config import get_settings
from ..models import ModelInfo, ModelsResponse, StatusResponse
from ..services.llm_service import LLMService
from .runtime_summary import runtime_summary

router = APIRouter(tags=["Health & Operations"])

_HOME = Template(Path(__file__).with_name("backend_home.html").read_text(encoding="utf-8"))
_PROVIDER_STATUS = {
    "working": ("good", "Configured"),
    "partial": ("warn", "Some models unavailable"),
    "unavailable": ("bad", "Unavailable"),
    "invalid_api_key": ("bad", "Credentials rejected"),
    "api_key_not_set": ("", "No key configured"),
    "disabled": ("", "Disabled"),
}


@router.get("/", response_model=StatusResponse, responses={200: {"content": {"text/html": {}}}})
def root(request: Request):
    accepted = {
        part.split(";", 1)[0].strip().lower()
        for part in request.headers.get("accept", "").split(",")
    }
    headers = {"Vary": "Accept"}
    if "application/json" in accepted and "text/html" not in accepted:
        return Response(
            StatusResponse(
                status="running",
                message="ResearchPaperRAG API is ready. See /docs and /redoc for the full backend reference.",
            ).model_dump_json(),
            media_type="application/json",
            headers=headers,
        )

    snapshot = runtime_summary()
    provider_rows = []
    for provider in snapshot.providers_detail:
        tone, label = _PROVIDER_STATUS.get(provider.status, ("", "Unknown"))
        provider_rows.append(
            f'<tr><th scope="row">{escape(provider.display_name)}</th>'
            f'<td><span class="pill {tone}">{label}</span></td></tr>'
        )
    return HTMLResponse(
        _HOME.substitute(
            app_version=escape(snapshot.app_version),
            default_model=escape(snapshot.default_model),
            pdf_uploads=f"{snapshot.total_pdf_uploads:,}",
            chat_completions=f"{snapshot.total_chat_completions:,}",
            research_reports=f"{snapshot.total_research_reports:,}",
            ready_providers=f"{snapshot.llm_providers_ready} of {snapshot.providers}",
            embedding_mode="Remote with local fallback"
            if snapshot.embedding_mode == "remote_with_local_fallback"
            else "Local",
            providers="".join(provider_rows),
        ),
        headers={
            **headers,
            "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
        },
    )


@router.head("/", include_in_schema=False)
async def root_head():
    return Response(status_code=200)


@router.get("/health", response_model=StatusResponse)
async def health_check():
    from ..main import SERVER_BOOT_ID

    settings = get_settings()
    return StatusResponse(
        status="healthy",
        message="API process is running. Provider configuration is reported separately at /runtime-summary.",
        model=settings.default_model,
        server_boot_id=SERVER_BOOT_ID,
    )


@router.head("/health", include_in_schema=False)
async def health_head():
    return Response(status_code=200)


@router.get("/models", response_model=ModelsResponse)
async def list_models():
    settings = get_settings()
    models = LLMService.get_available_models()

    model_infos = [
        ModelInfo(
            id=m["id"],
            name=m["name"],
            provider=m["provider"],
            is_default=m["is_default"],
            is_available=m.get("is_available", True),
            api_key_env=m.get("api_key_env"),
            access_tier=m.get("access_tier", "free"),
            is_preview=m.get("is_preview", False),
        )
        for m in models
    ]

    return ModelsResponse(models=model_infos, default_model=settings.default_model)


@router.get("/pipeline-info")
async def pipeline_info():
    stages: list[dict] = [
        {
            "order": 1,
            "name": "Extractor",
            "description": "Retrieves relevant document chunks from the FAISS vector store via similarity search.",
        },
        {
            "order": 2,
            "name": "Analyzer",
            "description": "Filters duplicates and low-quality chunks; scores remaining chunks for relevance.",
        },
        {
            "order": 3,
            "name": "Preprocessor",
            "description": "Normalizes unicode, collapses whitespace, and trims excessively long chunks.",
        },
        {
            "order": 4,
            "name": "Optimizer",
            "description": "Reorders chunks by relevance and trims combined context to fit the token budget.",
        },
        {
            "order": 5,
            "name": "Synthesizer",
            "description": "Generates a comprehensive answer using the selected LLM and optimized context.",
        },
        {
            "order": 6,
            "name": "Validator",
            "description": "Quality-checks length, coherence, and uncertainty markers in the answer.",
        },
        {
            "order": 7,
            "name": "Assembler",
            "description": "Packages answer with source citations, model info, and pipeline telemetry.",
        },
    ]
    return {"pipeline": stages, "total_agents": len(stages)}
