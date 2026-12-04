# Deployment and operations

For split Hugging Face Gradio backend / Cloudflare Pages frontend hosting, follow [the hosted deployment guide](HOSTED_DEPLOYMENT.md). Local Docker and standalone Uvicorn instructions below remain supported.

## Supported deployment

Use one FastAPI/Uvicorn worker behind the Nginx frontend. Docker uses Python 3.12, CPU-only Torch, an unprivileged API user, Node 24 for builds and Nginx 1.30. Sessions, quotas, failure state and research caches are in-process: multiple workers/replicas require external state, coordinated quotas and routing.

This is a hardened single-instance application, not an account-authenticated multi-tenant service. A UUID session is a bearer capability. CORS does not stop scripts/curl. Protect sensitive documents/provider budgets with TLS, edge authentication and quotas; keep the backend private. Never put private API keys in `VITE_*` settings.

## Docker Compose

1. Copy `backend/.env.example` to `backend/.env`, set a real generation key, list public hostnames plus `localhost,127.0.0.1,backend` for probes in `ALLOWED_HOSTS` (without scheme/port), and explicit browser origins in `CORS_ORIGINS`. Avoid wildcards.
2. Run `docker compose --env-file backend/.env config --quiet`, then `docker compose --env-file backend/.env up --build -d`. The CLI env file supplies Compose interpolation as well as runtime configuration.
3. Frontend ports are 80 and 5173. Backend host port 8000 binds to loopback; internal traffic uses `backend:8000`.
4. Configure the public TLS/access-control proxy. For per-client quotas, set `TRUSTED_PROXY_IPS` to the immediate trusted proxy IP/CIDR; it must overwrite `X-Real-IP`. Nginx overwrites forwarding headers. Uvicorn proxy rewriting is disabled so the application's trust check sees the actual peer.
5. Persist `faiss_data` and `hf_cache`; protect their permissions/backups. Compose bounds the API to 3 GiB, two CPUs and a PID limit. Tune against measured hardware/corpus usage. Unix parser children have their own address-space/CPU limit; Windows needs host resource controls in addition to the timeout.

From the repository root, use the Compose project to confirm both services are running.

```sh
docker compose --env-file backend/.env ps
curl --fail http://localhost/health
```

In PowerShell, use `curl.exe --fail http://localhost/health`. Open [http://localhost](http://localhost) and follow the [first-report walkthrough](USAGE.md#your-first-report) to verify model access through the frontend.

Nginx preserves API paths, including research routes, `/ask/stream`, `/status`, `/models`, `/runtime-summary`, `/pipeline-info`, docs and schema. `/api-status` is a SPA route. SSE buffering/cache are off, upload allowance is 51 MiB including multipart overhead, and read timeout is 300 seconds between chunks. Configure upstream proxies/CDNs likewise. See [Nginx proxy documentation](https://nginx.org/en/docs/http/ngx_http_proxy_module.html).

Both root and frontend `package-lock.json` files are retained and audited. Root builds use the workspace lock; standalone frontend/hosting/Docker builds use the frontend lock. The frontend container keeps its usual `frontend` build context (`docker build frontend`); Compose uses the same context.

CORS accepts only exact configured origins (or an explicitly configured global `*`) and does not enable browser credentials. Public Pages/Vercel tenants receive no implicit access.

Empty production `VITE_API_BASE_URL` means same origin. Split hosting needs an explicit HTTPS API origin without `/api`, plus matching API CORS/hosts. Browser URL/storage overrides cannot redirect production traffic. Docker contexts exclude secrets, dependencies, user documents/indexes and caches.

## Dependencies

Docker and local API installs use the [API requirements](../backend/requirements-api.txt). A Gradio Space uses the [full requirements](../backend/requirements.txt); `backend/requirements-gradio.txt` is an alias for that profile.

Audit the resolved dependencies for the target platform and retain the image digest or SBOM with the release. See the [verification guide](TESTING.md#dependency-and-release-checks) for the audit commands.

## Defaults

| Control | Default |
| --- | --- |
| Expensive HTTP requests / CPU workers | 4 each; disconnect cannot release a running CPU slot |
| Upload quota | 8/IP/60s, includes status/ingestion |
| Ask/search/report quota | 90/IP/60s |
| JSON body | 128 KiB |
| Uploaded PDFs | 50 MiB combined; five research sources or three legacy PDFs |
| Parser | 200 pages, 500,000 characters, 30s, 512 MiB Unix address space, 10 MB page stream |
| Indexed selection | 1,000 chunks |
| MiniLM chunk / overlap | 224 / 32 word pieces, bounded below 256-token model limit |
| Evidence / report / follow-up | 4,000 estimated evidence tokens / 6,000 / 800 output tokens |
| Generation | Three attempts maximum and a 60s budget per generation step. Report generation shares a 12-call, 150-second budget across batches and repair. Model retries stay within the selected provider unless the operator enables cross-provider fallback. |
| Source sessions | 64, with LRU/idle retention |

Evidence budgeting estimates provider input usage; prompts/questions and up to 256 conversational tokens are additional. Measure provider-reported usage before claiming savings. Preparation cancellation is checked between stages; running parser/embedding work keeps its slot until exit. OS/container limits remain necessary: a parser process is not a complete security sandbox.

## Operations and recovery

- `/health` is liveness. Runtime status means configured credentials/policy/recent failures, not a live provider probe. Confirm an authorized real generation before release.
- Cold ingestion may download model/tokenizer weights. Provision Hugging Face and tiktoken caches for offline operation; test permissions as UID 10001.
- Observe bounded provider-failure and `llm_usage` logs; do not enable prompt/evidence logging. Counter storage is best-effort and must not break answers/status.
- Re-upload corrupt/incompatible legacy indexes. Research state must be searched/analyzed after restart. Do not enable unsafe pickle loading.
- Quotas, model retirements and academic outages are external failures; limited-source messages/errors are expected. Do not repeatedly regenerate without improving evidence.
- Stop traffic before the 40-second graceful shutdown period. Interrupted writes are rejected by index integrity checks on restore.
- Telemetry requires an explicit frontend DSN; replay/traces/logs/default PII are off. The legacy relay requires one exact `TELEMETRY_TUNNEL_DSN`.

## Release checks still required

Run the testing guide, build both Docker contexts on Linux, audit exact dependencies, check the real HTTPS/proxy deployment, validate configured provider quotas with authorization, and measure concurrent ingestion/generation memory and p95 latency.
