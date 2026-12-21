"""Run native extraction and selective OCR in separate, time-limited processes."""

import json
import logging
import os
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

from ..config import get_settings

logger = logging.getLogger(__name__)
_ocr_slot = threading.Lock()


def _ocr(path: str, targets: list[int], total: int) -> list[dict]:
    settings = get_settings()
    if not _ocr_slot.acquire(timeout=settings.ocr_timeout_seconds):
        return []
    try:
        result = subprocess.run(
            [
                sys.executable,
                "-B",
                str(Path(__file__).with_name("ocr_worker.py")),
                path,
                json.dumps(targets),
                str(total),
                str(settings.max_extracted_chars),
                str(settings.ocr_memory_limit_mb),
                str(settings.ocr_timeout_seconds),
                str(settings.ocr_auto_download),
            ],
            env={**os.environ, "RAYON_NUM_THREADS": "1", "MALLOC_ARENA_MAX": "2"},
            capture_output=True,
            check=True,
            timeout=settings.ocr_timeout_seconds,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        data = json.loads(result.stdout)
    except (OSError, subprocess.SubprocessError, json.JSONDecodeError) as exc:
        logger.warning(
            "Nano OCR unavailable (%s). Check LiteParse cache and OCR limits.", type(exc).__name__
        )
        return []
    finally:
        _ocr_slot.release()
    if "error" in data:
        raise ValueError(data["error"])
    return data["pages"]


def extract_pdf(path: str) -> dict:
    settings = get_settings()
    try:
        result = subprocess.run(
            [
                sys.executable,
                "-B",
                str(Path(__file__).with_name("pdf_extract_worker.py")),
                path,
                str(settings.max_pdf_pages),
                str(settings.max_extracted_chars),
                str(settings.pdf_memory_limit_mb),
            ],
            capture_output=True,
            timeout=30,
            check=True,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
    except subprocess.TimeoutExpired:
        raise ValueError("PDF extraction exceeded the processing limit") from None
    except subprocess.CalledProcessError:
        raise ValueError("PDF could not be parsed") from None
    data = json.loads(result.stdout)
    if "error" in data:
        raise ValueError(data["error"])
    total = data["total_pages"]
    pages = {p["page"]: p for p in data["pages"]}
    mode = settings.pdf_extraction_mode
    targets = list(range(total)) if mode == "ocr" else data["candidates"]
    if mode != "native" and targets:
        for page in _ocr(path, targets, total):
            number = page["page"]
            old = pages.get(number, {}).get("text", "")
            if mode == "ocr" or not old or "\ufffd" in old or len(page["text"]) > len(old):
                pages[number] = page
    if sum(len(page["text"]) for page in pages.values()) > settings.max_extracted_chars:
        raise ValueError("PDF exceeds the extracted text limit")
    if not pages:
        raise ValueError("No readable text was found. Try a clearer scan or OCR-processed PDF.")
    return {
        "pages": [pages[i] for i in sorted(pages)],
        "total_pages": total,
        "complete": len(pages) == total,
    }


def extract_pdf_bytes(data: bytes) -> dict:
    with tempfile.NamedTemporaryFile(delete=False, suffix=".pdf") as file:
        file.write(data)
        path = file.name
    try:
        return extract_pdf(path)
    finally:
        os.unlink(path)
