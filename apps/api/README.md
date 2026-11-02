# @petra-city/api

Node.js + Express API, run by cPanel "Setup Node.js App" (Node 20) at `petracity.siqexperiance.com/api`.
It serves the dashboard only; the visitor app never calls it while touring. See `docs/HOSTING.md`.

- Run locally: `pnpm --filter @petra-city/api dev` → http://localhost:3000/api/health (database "not_configured" unless `.env` is set).
- Build: `pnpm --filter @petra-city/api build` → `dist/server.cjs` (one file, mysql2 bundled).
- Secrets: `.env` next to the app on the server (see `.env.example`). Never in the repo.
