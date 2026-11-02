# Hosting: OrangeHost cPanel (Micro plan)

> Status: setup in progress (Phase 0, task 0.5). Items marked **proposal** need Mohamad's approval.

## Facts (read from cPanel and DNS on 2026-11-02)
- **Account:** OrangeHost cPanel (Jupiter), server `server106.orangehost.com`, shared IP `209.172.2.60`, home `/home/siqexper`.
- **Domain:** `siqexperiance.com` (main site in `public_html`). Existing subdomains: `dev.`, `vrmena.`, `nabataean.hands.`.
- **DNS is on Cloudflare** (nameservers `clara.ns.cloudflare.com`, `rohin.ns.cloudflare.com`), and the main site is proxied through Cloudflare. DNS records are added in Cloudflare, not in cPanel's Zone Editor.
- **Our subdomain:** `petracity.siqexperiance.com`, created 2026-11-02, document root `/home/siqexper/petracity.siqexperiance.com`. Its Cloudflare DNS record is live (proxied).
- **Plan limits (Micro):** disk 4.88 GB (1.61 GB used), MySQL disk 3.28 GB, physical memory 1 GB, 100 processes, 20 entry processes, CPU 100%, IOPS 1,024, I/O 10 MB/s, bandwidth unlimited, MySQL databases unlimited, subdomains unlimited, addon domains 10. cPanel shows no inode limit or Node.js app limit.
- **Node.js (Setup Node.js App):** versions 10 to 20; newest is **20.20.2** (cPanel recommends 18.20.8). Node 20 reached end of life in April 2026, so the API targets Node 20 now; ask OrangeHost about Node 22 or 24.
- **Available tools:** Setup Node.js App, Terminal, SSH Access, Git Version Control, Cron Jobs.

## Principles
- **The visitor app never talks to the database while touring.** It ships with the base map and the safe-points map, and downloads a static content pack when it has a connection.
- **The database serves the dashboard only:** drafts, review, sources, change log, alerts, editors.
- **Safety never depends on the hosting being up.** The safe high-ground map is bundled in the app, and safety alerts arrive as push notifications.
- **Secrets** (database password, session secret, Expo push access token, etc.) live only in `.env` on the server, outside `public_html`, and in EAS secrets. Mohamad types each secret himself. Never in the repo, never in chat, never uploaded through the browser.

## Components

| Piece | Where | Technology |
|---|---|---|
| Dashboard | `petracity.siqexperiance.com/admin` | Static Vite build |
| API | cPanel "Setup Node.js App", app root outside the web root, served at `petracity.siqexperiance.com/api` | Node.js 20 + Express |
| Database | cPanel MySQL | Knex, with migrations (Q31) |
| Draft media | Private folder outside `public_html`, served to editors by the API | WebP images |
| Content pack | `petracity.siqexperiance.com/content/` | JSON + WebP images (approved only) + optional audio download |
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
/home/siqexper/
├── petra-api/                         Node.js app root (Setup Node.js App). Its .env lives here.
├── petra-uploads/                     Draft media (private, served to editors by the API)
├── backups/mysql/                     Daily database dumps (private)
├── public_html/                       Main SIQ website (not touched)
└── petracity.siqexperiance.com/       Web root of our subdomain
    ├── admin/                         Dashboard static build
    └── content/
        ├── manifest.json
        └── v1/ …
```

## Setup checklist (Phase 0, task 0.5)
Done by Claude through the browser, stopping for logins, secrets, payments, and irreversible actions (see `CLAUDE.md`).
- [x] Read the plan limits from cPanel (see Facts). (2026-11-02)
- [x] Create the subdomain `petracity.siqexperiance.com` in cPanel. (2026-11-02)
- [x] Cloudflare DNS record `A petracity → 209.172.2.60`, proxied like the main site. (2026-11-02)
- [x] MySQL database `siqexper_petracity` created. (2026-11-02)
- [x] MySQL user `siqexper_pcapi` (password typed by Mohamad, never seen by Claude), ALL PRIVILEGES on `siqexper_petracity` only. (2026-11-02)
- [ ] Setup Node.js App: Node 20.20.2, Production, app root `petra-api`, URL `petracity.siqexperiance.com/api`, startup file `server.cjs` (form filled 2026-11-02, not yet created: the browser connection dropped).
- [ ] Deploy `apps/api/dist/server.cjs` to `~/petra-api/` (method: Q46).
- [ ] Create `~/petra-api/.env` from `apps/api/.env.example`: Claude fills the non-secret lines (`DATABASE_NAME=siqexper_petracity`, `DATABASE_USER=siqexper_pcapi`); Mohamad types `DATABASE_PASSWORD` himself in cPanel File Manager.
- [ ] Create the files folders.
- [ ] SSL certificate, HTTPS only.
- [ ] Cloudflare: the domain is already there. Check the SSL mode, and add caching rules for `content/`.
- [ ] Cron job: daily MySQL backup (retention: Q35).
- [ ] `https://<domain>/api/health` responds → part of gate 0.

## Deploying
- **Code:** no GitHub for now (Q09). **Proposal:** deploy over SSH with a key (SSH Access is available): Claude makes a key pair locally, Mohamad approves adding the public key in cPanel, then builds are copied with `scp`/`rsync`. FTP is the fallback. Never browser uploads (limited to 10 MB at a time).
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
- Read 2026-11-02 (see Facts). The images, the dashboard, and content packs must fit in the 4.88 GB disk, about 3.2 GB of which is free.
