# ResearchPaperRAG frontend

Run the React workspace locally using the [project quickstart](../README.md#run-locally).

For Cloudflare Pages, set `VITE_API_BASE_URL` to the HTTPS origin of your backend before building. Set the backend's `CORS_ORIGINS` to the exact Pages origin and keep provider keys in backend secrets.

- **Direct Upload** — Run `npm ci` and `npm run build` from this directory, then upload `dist`.
- **Git integration** — Set the root directory to `frontend`, use Node 24, run `npm run build`, and publish `dist`.

See the [hosted deployment guide](../docs/HOSTED_DEPLOYMENT.md) for the complete setup.
