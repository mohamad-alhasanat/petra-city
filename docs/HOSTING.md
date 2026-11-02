# Hosting: OrangeHost cPanel (Micro plan)

> Status: plan. Nothing is set up yet (Phase 0, task 0.5). Items marked **proposal** need Mohamad's approval.

## Principles
- **The visitor app never talks to the database while touring.** It ships with the base map and the safe-points map, and downloads a static content pack when it has a connection.
- **The database serves the dashboard only:** drafts, review, sources, change log, alerts, editors.
- **Safety never depends on the hosting being up.** The safe high-ground map is bundled in the app, and safety alerts arrive as push notifications.
- **Secrets** (database password, session secret, Expo push access token, etc.) live only in `.env` on the server, outside `public_html`, and in EAS secrets. Mohamad types each secret himself. Never in the repo, never in chat, never uploaded through the browser.

## Components

| Piece | Where | Technology |
|---|---|---|
| Dashboard | `public_html/admin` | Static Vite build |
| API | cPanel "Setup Node.js App", app root outside `public_html`, served at `/api` | Node.js + Express |
| Database | cPanel MySQL | Knex or Prisma, with migrations (Q31) |
| Draft media | Private folder outside `public_html`, served to editors by the API | WebP images |
| Content pack | `public_html/content/` | JSON + WebP images (approved only) + optional audio download |
| CDN | Cloudflare (free plan) in front of the domain | — |
| Scheduled jobs | cPanel Cron Jobs | Daily MySQL backup, weekly stale-records check |
| Push | Expo Push service, called by the API | Android needs an FCM key from a free Firebase project (FCM only, no database or storage) |
| Base map | Bundled inside the app, never served from the hosting | PMTiles clipped to the district |

## Database tables
`places`, `trails`, `trail_nodes`, `trail_edges`, `amenities`, `events`, `activities`, `alerts`, `sources`, `content_versions`, `users`, `audit_log`.
Pending decisions that would add tables: `push_tokens` (Q32), `reports` (Q33).

## Content pack (how publishing reaches the app)
1. An editor publishes in the dashboard.
2. The API checks the publishing rules (boundary, sources, no `[TBD]`).
3. The API writes `content/v{n}/` (JSON + images) and updates `content/manifest.json` (current version and file list).
4. When online, the app reads `manifest.json` and downloads only what changed.

Caching:
- `manifest.json`: not cached, or a very short cache, so updates show up quickly.
- `content/v{n}/…`: cached long and treated as immutable (a version's files never change).

**Proposal (Q34):** store each image once by a content hash instead of copying it into every version, to save disk space and downloads.

## Proposed server layout
```
/home/<cpanel-user>/
├── petra-api/            Node.js app root (Setup Node.js App). Its .env lives here.
├── petra-uploads/        Draft media (private, served to editors by the API)
├── backups/mysql/        Daily database dumps (private)
└── public_html/
    ├── admin/            Dashboard static build
    └── content/
        ├── manifest.json
        └── v1/ …
```

## Setup checklist (Phase 0, task 0.5)
Done by Claude through the browser, stopping for logins, secrets, payments, and irreversible actions (see `CLAUDE.md`).
- [ ] Read the plan limits from cPanel: disk space, monthly transfer, inodes, Node.js apps (Q28).
- [ ] Create the MySQL database and a user with privileges on that database only.
- [ ] Setup Node.js App: Node version, app root `petra-api`, URL `/api`, startup file.
- [ ] Create `.env` on the server (Mohamad types the secrets).
- [ ] Create the files folders.
- [ ] SSL certificate, HTTPS only.
- [ ] Cloudflare: add the domain (Q30), DNS (only after Mohamad approves the exact change), SSL mode, caching rules for `content/`.
- [ ] Cron job: daily MySQL backup (retention: Q35).
- [ ] `https://<domain>/api/health` responds → part of gate 0.

## Deploying
- **Code:** cPanel Git Version Control pulling from the remote repo (needs Q09), or FTP. Never browser uploads (limited to 10 MB at a time).
- **Dashboard:** build locally, deploy the static files to `public_html/admin`.
- **API:** deploy, install dependencies, run migrations, restart the app from Setup Node.js App.
- **Proposal:** bundle the API into a few files before deploying, so the server needs only a small `node_modules` (inodes are limited on shared plans).

## Backups
- **Database:** `mysqldump` every day by cron into `~/backups/mysql/`, compressed.
- **Retention (proposal, Q35):** keep the last 14 dumps on the server, and copy them off the server regularly.
- **Draft media:** included in the off-server copy.
- **Restore:** written down and tested once, when backups are first set up.

## Logs and troubleshooting
- The Node.js app's logs and cPanel's error logs. Claude reads them through the browser and fixes the code.

## Plan limits (Micro)
- Disk space, monthly transfer, inodes, number of Node.js apps: Q28 (to be read from cPanel).
