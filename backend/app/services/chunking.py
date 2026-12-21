"""Use the retained MiniLM tokenizer to avoid silent embedding truncation."""

import re
from functools import lru_cache

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from transformers import AutoTokenizer

LOCAL_EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2"

_HEADING_PATTERN = re.compile(
    r"(?m)^(?:#{1,3}\s+.+|(?:\d+(?:\.\d+)*\.?\s+)?(?:Abstract|Introduction|Methods?|Materials and Methods|Results|Discussion|Conclusions?|Limitations|References))\s*$",
    re.I,
)


@lru_cache(maxsize=1)
def embedding_tokenizer():
    return AutoTokenizer.from_pretrained(LOCAL_EMBEDDING_MODEL, trust_remote_code=False)


@lru_cache(maxsize=16)
def document_splitter(chunk_size: int = 224, overlap: int = 32):
    tokenizer = embedding_tokenizer()
    return RecursiveCharacterTextSplitter(
        chunk_size=min(254, chunk_size),
        chunk_overlap=min(overlap, chunk_size - 1),
        length_function=lambda text: len(
            tokenizer.encode(text, add_special_tokens=False, verbose=False)
        ),
        separators=["\n\n", "\n", ". ", "; ", " ", ""],
    )


def _label_table_rows(text: str, labels: set[str] | None = None) -> str:
    """Keep each OCR row and its column labels together for exact citation checks."""
    lines = text.splitlines()
    output: list[str] = []
    i = 0
    while i < len(lines):
        start = i
        while (
            i < len(lines) and lines[i].strip().startswith("|") and lines[i].strip().endswith("|")
        ):
            i += 1
        if start == i:
            output.append(lines[i])
            i += 1
            continue
        table = lines[start:i]
        rows = [[c.strip() for c in line.strip()[1:-1].split("|")] for line in table]
        headers = rows[0]
        if (
            len(rows) < 3
            or len(headers) < 2
            or len(set(headers)) != len(headers)
            or not any(c.isalpha() for c in headers[0])
            or not all(headers)
            or sum(map(len, headers)) * (len(rows) - 2) > 3 * sum(map(len, table))
            or any("\\|" in line for line in table)
            or any(len(row) != len(headers) for row in rows)
            or any(not all(row) and not (row[0] and not any(row[1:])) for row in rows[2:])
            or not all(re.fullmatch(r":?-+:?", c) for c in rows[1])
        ):
            output.extend(table)
            continue
        group = ""
        for row in rows[2:]:
            if not any(row[1:]):
                group = row[0] + " — "
                continue
            output.append(group + ", ".join(f"{k}: {v}" for k, v in zip(headers, row, strict=True)) + ".")
            if labels is not None:
                labels.add(output[-1])
    return "\n".join(output)


def split_documents(
    documents: list[Document], chunk_size: int = 224, overlap: int = 32
) -> list[Document]:
    sections = []
    table_rows: dict[tuple, set[str]] = {}
    heading = _HEADING_PATTERN
    for doc in documents:
        if doc.metadata.get("extraction_method") == "ocria-nano" and "|" in doc.page_content:
            key = (doc.metadata.get("paper_id"), doc.metadata.get("page"))
            text = _label_table_rows(doc.page_content, table_rows.setdefault(key, set()))
            doc = Document(page_content=text, metadata=doc.metadata)
        matches = list(heading.finditer(doc.page_content))
        boundaries = sorted({0, *(match.start() for match in matches), len(doc.page_content)})
        for start, end in zip(boundaries, boundaries[1:], strict=False):
            text = doc.page_content[start:end].strip()
            if text:
                meta = dict(doc.metadata)
                first_line = text.split("\n", 1)[0] if "\n" in text else text
                if heading.match(first_line):
                    meta["section"] = first_line
                sections.append(Document(page_content=text, metadata=meta))
    chunks = document_splitter(chunk_size, overlap).split_documents(sections) if sections else []
    for chunk in chunks:
        key = (chunk.metadata.get("paper_id"), chunk.metadata.get("page"))
        if rows := table_rows.get(key):
            indices = [
                i for i, line in enumerate(chunk.page_content.splitlines()) if line.strip() in rows
            ]
            if indices:
                chunk.metadata["table_lines"] = indices
    return chunks
