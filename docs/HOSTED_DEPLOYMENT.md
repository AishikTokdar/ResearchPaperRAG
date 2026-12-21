# Hugging Face backend with Vercel or Cloudflare Pages

## Hugging Face Gradio Space

Upload `backend/README.md`, `backend/app.py`, `backend/app/`, `backend/requirements.txt`, and `backend/requirements-api.txt` to the root of your Gradio Space. Include `app/routes/backend_home.html` when copying the `app/` directory. Exclude local secrets, virtual environments, indexes, and caches.

Use `backend/requirements.txt` as the Space's root `requirements.txt`. The builder supplies `spaces` and installs Gradio with its MCP extra, which requires the Pydantic version pinned in this file. If an existing Space build fails during dependency resolution, replace its root `requirements.txt` and let the Space rebuild. Keep `requirements-api.txt` for the standalone API profile.

The entrypoint serves FastAPI on port 7860. Open the Space runtime domain at `/` for the backend status page and usage counters. Use `/health` and `/docs` to check the API, and `/config` and `/gradio_api/info` to check the Gradio mount.

In Space **Settings → Variables and secrets** configure:

| Name | Type | Value |
| --- | --- | --- |
| `GOOGLE_API_KEY` or another supported provider key | Secret | Your real server-side key |
| `CORS_ORIGINS` | Variable | Exact frontend origins such as `https://YOUR-PROJECT.pages.dev` and `https://YOUR-PROJECT.vercel.app`, comma separated |
| `ALLOWED_HOSTS` | Variable | `localhost,127.0.0.1,YOUR-SPACE.hf.space` (add any custom API hostname) |
| `MAX_CONCURRENT_REQUESTS` | Variable | Start with `2` on small hardware; measure before increasing |

The platform-provided `SPACE_HOST` is also accepted automatically after validating its `.hf.space` hostname. Use the actual runtime domain from your Space, not the `huggingface.co/spaces/...` repository page. Do not use wildcard CORS values; add preview deployment origins explicitly if needed. API keys stay on Hugging Face, never in frontend settings.

### Verify scanned documents on Spaces

Rebuild with the updated requirements and entire `app/` directory, including both PDF workers. Gradio Spaces use the default hybrid mode. The first scan downloads the pinned Nano 1 package over HTTPS. Use a writable `LITEPARSE_MODEL_DIR` if the default cache is unavailable, for example `/tmp/researchrag-liteparse`. Ephemeral caches can be lost on restart. Docker Spaces using the root Dockerfile download the package at build time under [the Space runtime UID](https://huggingface.co/docs/hub/spaces-sdks-docker#permissions).

Check `/health`, then upload a mixed PDF with a distinctive result visible only in a scanned second page. Run gap analysis and ask for that result. Verify the citation points to page 2. A healthy API alone does not exercise OCR. See [OCR configuration and diagnostics](DEPLOYMENT.md#hybrid-pdf-extraction).

Browser access requires a publicly reachable Space or a separately configured authenticated gateway. Keep Hugging Face access tokens out of frontend assets. Restarting the Space clears in-memory research sessions, so start a new search and analysis after a restart.

## Vercel

Import the GitHub repository and keep the project root at the repository root. Select Node.js 24.x and leave the install, build, and output settings at the values specified in `vercel.json` (`npm ci`, `npm run build`, and `dist`). The configuration serves the client router on direct visits to `/chat`, `/api-status`, `/about`, and `/terms`.

Set `VITE_API_BASE_URL=https://YOUR-SPACE.hf.space` in the Vercel environments you deploy to, and add the exact Vercel frontend origins to the Space's `CORS_ORIGINS`. Redeploy after changing the build-time variable. [Vercel project configuration](https://vercel.com/docs/project-configuration)

## Cloudflare Pages

Create a Direct Upload project for manual uploads or a Git-integrated Pages project for automatic builds. Switching from Direct Upload to Git integration requires a new project. [Cloudflare Pages setup](https://developers.cloudflare.com/pages/get-started/direct-upload/)

### Drag and drop

1. Set `VITE_API_BASE_URL=https://YOUR-SPACE.hf.space` in `frontend/.env.local` before building.
2. Inside `frontend`, run `npm ci` once (or when dependencies change), then `npm run build`.
3. Drag **the `frontend/dist` folder** to Cloudflare Pages Direct Upload.

Rebuild and upload `dist` again after changing the backend URL. For automatic builds, create a Git-integrated Pages project. [Cloudflare Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)

### Automatic builds via Git

Connect the source Git repository using Pages with:

| Setting | Value |
| --- | --- |
| Root directory | `frontend` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| `NODE_VERSION` | `24` |
| `VITE_API_BASE_URL` | `https://YOUR-SPACE.hf.space` |

Set `VITE_API_BASE_URL` for production and any preview environment you use, then rebuild. It is a public build-time origin, without `/api`, `/gradio`, or a trailing route. Leaving it blank is appropriate for the included local Docker/Nginx deployment, **not** for this separately hosted Pages setup. Keep all provider keys out of Pages variables/assets.

Cloudflare Pages uses its built-in SPA fallback for `/chat`, `/api-status`, `/about`, and `/terms` when the build has no top-level `404.html`. The browser calls the Space API directly. [Cloudflare Pages serving behavior](https://developers.cloudflare.com/pages/configuration/serving-pages/#single-page-application-spa-rendering)

## Verify the deployed app

1. Open `/health` on the Space runtime domain.
2. Open `/api-status` on each deployed frontend and confirm that it reaches the API and shows a configured provider.
3. Run a [first report](USAGE.md#your-first-report) from each frontend. This checks provider access and streaming through the deployed frontend.

## Other supported methods

- Local Docker: follow [deployment](DEPLOYMENT.md); `docker compose --env-file backend/.env up --build -d` uses the same-origin Nginx proxy.
- Local Python/Vite or a single-worker remote Uvicorn service: follow the [main setup](../README.md) and [backend setup](../backend/README.md). Configure HTTPS, hosts and CORS for remote services.
- A Hugging Face **Docker** Space can use the root API Dockerfile with Space README metadata `sdk: docker` and `app_port: 7860`. Use the backend-folder workflow above for a Gradio Space.

Reference: [HF configuration](https://huggingface.co/docs/hub/spaces-config-reference), [HF environment/lifecycle](https://huggingface.co/docs/hub/spaces-overview), [Cloudflare React/Pages](https://developers.cloudflare.com/pages/framework-guides/deploy-a-react-site/).
