# Testing and verification

Run the main checks from the repository root in the environments described in the [quickstart](../README.md#run-locally).

## Backend

```sh
python -m pip install -r backend/requirements-dev.txt
python -B scripts/check_backend.py
```

The checker runs Ruff, mypy, and unit tests. Install `-r backend/requirements.txt` alongside the development requirements to include the optional Gradio tests. The Node launcher, `node scripts/check-backend.mjs`, detects the project virtual environment or uses `BACKEND_PYTHON` if set.

Tests cover academic search and indexing, PDF parsing and limits, citation and numeric validation, report completion and interruption, provider fallback, and research-session isolation. External generation is mocked. The tokenizer may download on the first run.

## Frontend

```sh
npm ci
npm run check:frontend
npm run build
```

These commands run TypeScript, ESLint, and the frontend security tests, then build the production bundle.

## Browser integration

Use Playwright to exercise the frontend, API, and retrieval workflow with deterministic provider fixtures. The [CI workflow](../.github/workflows/verify.yml) records the version and browser setup.

1. Start the [integration server](../backend/tests/integration_server.py) from the repository root with `PYTHONPATH=backend python -B backend/tests/integration_server.py`. On PowerShell, set `$env:PYTHONPATH = 'backend'` before running Python. The server listens on `127.0.0.1:8999` and serves test fixtures for local use.
2. From `frontend`, build and preview the production frontend.

   ```sh
   VITE_API_BASE_URL= npm run build
   VITE_DEV_PROXY_TARGET=http://127.0.0.1:8999 npm run preview -- --host 127.0.0.1 --port 5188 --strictPort
   ```

   On PowerShell, set `$env:VITE_API_BASE_URL = ''` before the build and `$env:VITE_DEV_PROXY_TARGET = 'http://127.0.0.1:8999'` before previewing.

3. Run `npm --prefix frontend run test:browser` from the repository root in another terminal. Use `FRONTEND_URL` to target a different preview origin.

## Dependency and release checks

- Run `python -B scripts/audit_core.py` in an isolated environment with the development requirements installed. Add `--profile full` after installing the Gradio dependencies. Use `--output <path>` to save the pip-audit JSON.
- Run `npm audit` from the root. Use `npm --prefix frontend audit --workspaces=false` to check the standalone frontend lockfile.
- Verify the container builds, proxy behavior, and configured provider access in the [deployment environment](DEPLOYMENT.md). Deterministic tests cover the application workflow. Live provider quotas and output quality require separate checks.

## Performance benchmarks

The [recorded benchmark run](../scripts/benchmark_results.json) compares baseline and optimized implementations on eight fixed workloads, with 100–250 timed samples per implementation. These local measurements cover individual backend operations. Live academic search, model-provider response time, browser rendering, and end-to-end report time are outside the workload.

### Latency distributions

Times are in milliseconds. The median is p50. The p95 and p99 describe latency near the slow end of the sample. Both tables show the measured minimum and maximum.

#### Baseline

| Operation | Samples | Min | Mean | p50 | p95 | p99 | Max |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Document chunking | 100 | 6.082 | 6.637 | 6.414 | 7.396 | 10.327 | 15.144 |
| BM25 retrieval and rank fusion | 150 | 0.540 | 0.676 | 0.670 | 0.823 | 0.875 | 0.886 |
| Evidence selection and token budgeting | 100 | 33.480 | 35.445 | 35.465 | 37.728 | 39.084 | 40.846 |
| Citation and numeric checks | 200 | 1.062 | 1.172 | 1.125 | 1.409 | 1.590 | 1.749 |
| Multi-agent pipeline orchestration | 100 | 2.225 | 2.465 | 2.425 | 2.749 | 3.050 | 3.195 |
| Academic search deduplication | 250 | 0.780 | 0.867 | 0.850 | 0.968 | 1.087 | 1.255 |
| Report filtering | 150 | 0.149 | 0.159 | 0.152 | 0.196 | 0.232 | 0.247 |
| IP rate limiting | 100 | 2.782 | 3.205 | 3.087 | 3.905 | 5.270 | 5.313 |

#### Optimized

| Operation | Samples | Min | Mean | p50 | p95 | p99 | Max |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Document chunking | 100 | 6.198 | 6.704 | 6.686 | 7.276 | 7.584 | 8.041 |
| BM25 retrieval and rank fusion | 150 | 0.026 | 0.059 | 0.030 | 0.126 | 0.154 | 0.178 |
| Evidence selection and token budgeting | 100 | 21.172 | 22.635 | 22.450 | 24.252 | 27.324 | 27.394 |
| Citation and numeric checks | 200 | 0.811 | 0.895 | 0.872 | 1.090 | 1.162 | 1.551 |
| Multi-agent pipeline orchestration | 100 | 0.892 | 0.998 | 0.974 | 1.252 | 1.284 | 1.335 |
| Academic search deduplication | 250 | 0.515 | 0.555 | 0.539 | 0.654 | 0.726 | 0.744 |
| Report filtering | 150 | 0.069 | 0.075 | 0.071 | 0.093 | 0.125 | 0.158 |
| IP rate limiting | 100 | 1.069 | 2.028 | 1.431 | 4.272 | 8.574 | 11.749 |

### Throughput and mean latency change

The speed ratio divides baseline mean latency by optimized mean latency. The last column shows the percent reduction in mean latency. A negative percentage indicates an increase.

| Operation | Unit | Baseline throughput | Optimized throughput | Speed ratio | Mean latency reduction |
| --- | --- | ---: | ---: | ---: | ---: |
| Document chunking | tokens/sec | 271,218.6 | 268,503.8 | 0.99× | -1.0% |
| BM25 retrieval and rank fusion | queries/sec | 1,479.7 | 17,072.4 | 11.54× | 91.3% |
| Evidence selection and token budgeting | passages/sec | 1,410.6 | 2,209.0 | 1.57× | 36.1% |
| Citation and numeric checks | evals/sec | 853.3 | 1,117.0 | 1.31× | 23.6% |
| Multi-agent pipeline orchestration | pipelines/sec | 405.7 | 1,002.5 | 2.47× | 59.5% |
| Academic search deduplication | papers/sec | 138,334.3 | 216,345.2 | 1.56× | 36.1% |
| Report filtering | reports/sec | 6,281.4 | 13,291.7 | 2.12× | 52.7% |
| IP rate limiting | req/sec | 78,010.5 | 123,246.1 | 1.58× | 36.7% |

Run the [benchmark harness](../scripts/run_benchmarks.py) from the repository root with the backend dependencies installed. Use a separate output path to keep the recorded results.

```sh
python -B scripts/run_benchmarks.py --output benchmark-local.json
```
