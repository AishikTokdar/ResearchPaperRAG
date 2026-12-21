"""Isolated CPU OCR. Only LiteParse uses one-based page numbers."""

import json
import os
import sys
from pathlib import Path


def ensure_model(auto_download: bool) -> None:
    # LiteParse uses the same package name for incompatible Nano generations.
    os.environ.setdefault(
        "LITEPARSE_MODEL_DIR", str(Path.home() / ".cache" / "researchpaperrag" / "nano-1")
    )
    from liteparse import models

    for model in models.list():
        if model.name == "ocria-nano":
            if model.version != "1.0.0":
                raise RuntimeError("Use a separate LITEPARSE_MODEL_DIR for Nano 1")
            if model.complete:
                return
    if not auto_download:
        raise RuntimeError("Nano 1 is missing and downloads are disabled")
    models.pull("ocria-nano@1.0.0", quiet=True)


def recognize(path: str, targets: list[int], total: int, limit: int) -> dict:
    from liteparse import LiteParse

    parser = LiteParse(
        ocr_enabled=True,
        ocr_backend="ocria-nano",
        target_pages=",".join(str(i + 1) for i in targets),
        max_pages=total,
        output_format="markdown",
        num_workers=1,
        continue_on_page_error=True,
        extract_links=False,
        quiet=True,
    )
    pages = []
    for page in parser.parse(path).pages:
        number = page.page_num - 1
        if number not in targets or not page.text.strip():
            continue
        text = page.markdown.strip() or page.text.strip()
        limit -= len(text)
        if limit < 0:
            return {"error": "PDF exceeds the extracted text limit"}
        pages.append({"page": number, "text": text, "extraction_method": "ocria-nano"})
    return {"pages": pages}


if __name__ == "__main__":
    if sys.platform.startswith("linux"):
        import resource

        memory = int(sys.argv[5]) * 1024 * 1024
        cpu = int(sys.argv[6])
        resource.setrlimit(resource.RLIMIT_AS, (memory, memory))
        resource.setrlimit(resource.RLIMIT_CPU, (cpu, cpu))
    ensure_model(sys.argv[7] == "True")
    print(
        json.dumps(
            recognize(sys.argv[1], json.loads(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]))
        )
    )
