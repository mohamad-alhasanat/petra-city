# @petra-city/dashboard

Content dashboard: React 19 + Vite, deployed as static files to `petracity.siqexperiance.com/admin`.

- Run: `pnpm --filter @petra-city/api dev` and `pnpm --filter @petra-city/dashboard dev`, then open http://localhost:5173/admin/
- Build: `pnpm --filter @petra-city/dashboard build` → `dist/`.
- Colors come from `src/tokens.css`, generated from `brand/tokens.json` by `pnpm brand`.
