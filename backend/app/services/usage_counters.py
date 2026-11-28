"""Persist aggregate backend usage in a JSON file next to the FAISS index."""

from __future__ import annotations

import json
import logging
import os
import threading
from pathlib import Path
from typing import Literal

logger = logging.getLogger(__name__)
_lock = threading.Lock()
Counter = Literal["pdf_uploads", "chat_completions", "research_reports"]
_COUNTERS: tuple[Counter, ...] = ("pdf_uploads", "chat_completions", "research_reports")


def _counter_path() -> Path:
    from ..config import get_settings

    root = (Path(__file__).resolve().parents[2] / get_settings().faiss_persist_dir).resolve()
    root.mkdir(parents=True, exist_ok=True)
    return root / "usage_counters.json"


def _read_totals(path: Path) -> dict[Counter, int]:
    totals: dict[Counter, int] = dict.fromkeys(_COUNTERS, 0)
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        return totals
    if isinstance(data, dict):
        for name in _COUNTERS:
            try:
                totals[name] = max(0, int(data.get(name, 0)))
            except (ValueError, TypeError, OverflowError):
                continue
    return totals


def read_usage_totals() -> dict[Counter, int]:
    try:
        path = _counter_path()
        with _lock:
            return _read_totals(path)
    except OSError:
        logger.warning("Usage counter persistence is unavailable")
        return dict.fromkeys(_COUNTERS, 0)


def read_counters() -> tuple[int, int]:
    totals = read_usage_totals()
    return totals["pdf_uploads"], totals["chat_completions"]


def _increment(name: Counter) -> None:
    try:
        path = _counter_path()
        with _lock:
            totals = _read_totals(path)
            totals[name] += 1
            tmp = path.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(totals, separators=(",", ":")), encoding="utf-8")
            os.replace(tmp, path)
    except OSError:
        logger.warning("Usage counter persistence is unavailable")


def increment_pdf_uploads() -> None:
    _increment("pdf_uploads")


def increment_chat_completions() -> None:
    _increment("chat_completions")


def increment_research_reports() -> None:
    _increment("research_reports")
