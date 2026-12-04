# Architecture and data flow

ResearchPaperRAG analyzes a selected set of papers and produces a report that readers can audit against its sources. The [system overview diagram](../assets/architecture.png) illustrates the main stages. For a hands-on example, follow the [first-report walkthrough](USAGE.md#your-first-report).

```mermaid
flowchart TD
    Workspace["React workspace"] --> API["FastAPI backend"]
    API --> Discovery["Academic search and PDF uploads"]
    Discovery --> Sources["Selected source text and metadata"]
    Sources --> Index["Tokenizer-aware chunks with source metadata"]
    Index --> Lexical["BM25 keyword search"]
    Index --> Dense["MiniLM embeddings and FAISS vector search"]
    Lexical --> Evidence["Rank fusion and token-budgeted evidence"]
    Dense --> Evidence
    Evidence --> Model["Model drafts report sections"]
    Model --> Validation["Citation and numeric checks"]
    Validation --> Report["Streamed progress and cited report"]
    Report --> Workspace
```

## How a report is produced

1. **Find and prepare sources.** Search arXiv, Crossref, Semantic Scholar, OpenAlex, PubMed, and DOAJ or upload PDFs directly. The backend validates downloaded PDFs and parses them in an isolated worker with time and size limits. Some search results only provide an abstract or bibliographic metadata. The report identifies limited coverage, and metadata alone cannot support substantive synthesis.
2. **Retrieve passages.** The default MiniLM tokenizer uses chunks of up to 224 tokens with 32 tokens of overlap. BM25 finds exact terms and identifiers, while dense FAISS search finds related passages. Reciprocal rank fusion combines the two rankings before the backend fits passages into the evidence budget.
3. **Draft and check the report.** The selected provider receives the prompt and retrieved passages. The report compares methods and findings, identifies gaps, and labels proposed directions. Citation checks compare factual claims and numeric values with the cited evidence. Readers can inspect the source and judge the underlying research.
4. **Review and follow up.** Server-Sent Events carry live progress and the finished report. The browser shows the citations and offers PDF, Markdown, and plain-text export. Follow-ups are tied to the source index for that report. Clearing the session removes its server-side research state.

## Security and operational safeguards

- **Session isolation.** Document and research routes use a UUID v4 session identifier. Keep it private because it grants access to that session.
- **PDF handling.** Remote downloads reject private network destinations and unsafe redirects. An isolated parser processes PDFs under time, page, and extraction limits.
- **Local storage.** Persisted FAISS indexes keep document metadata in JSON and use integrity checks when loading. Research sessions expire after inactivity and are cleared on backend restart.
- **Provider and telemetry boundaries.** Provider keys stay on the backend. Configured providers receive the prompt and retrieved passages. Optional client telemetry requires an explicit DSN and filters research content and session identifiers.

See [API and streaming contracts](API.md) for endpoints and events, or [deployment defaults](DEPLOYMENT.md#defaults) for limits and hosting settings.
