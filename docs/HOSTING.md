# Hosting: OrangeHost cPanel (Micro plan)

> Status: setup in progress (Phase 0, task 0.5). Items marked **proposal** need Mohamad's approval.

## Facts (read from cPanel, DNS and OrangeHost's website on 2026-11-02)
- **Account:** OrangeHost cPanel (Jupiter), server `server106.orangehost.com`, shared IP `209.172.2.60`, home `/home/siqexper`.
- **Domain:** `siqexperiance.com`. The main SIQ website is itself a **Node.js (Express) app** in Setup Node.js App (root `~/siqexperiance.com`, Node 20.20.2, production), so Petra City's API is the account's **second** Node.js app and they share the 1 GB of memory. Existing subdomains: `dev.`, `vrmena.`, `nabataean.hands.`.
- **DNS is on Cloudflare** (nameservers `clara.ns.cloudflare.com`, `rohin.ns.cloudflare.com`), and the main site is proxied through Cloudflare. DNS records are added in Cloudflare, not in cPanel's Zone Editor.
- **Our subdomain:** `petracity.siqexperiance.com`, created 2026-11-02, document root `/home/siqexper/petracity.siqexperiance.com`. Its Cloudflare DNS record is live (proxied).
- **Plan limits (Micro), from cPanel:** disk 4.88 GB (1.61 GB already used by the SIQ account), MySQL disk 3.28 GB, physical memory 1 GB, 100 processes, 20 entry processes, CPU 100% (1 core), IOPS 1,024, I/O 10 MB/s, bandwidth unlimited, addon domains 10.
- **Plan limits, from OrangeHost's plan page** ([orangehost.com/web-hosting](https://www.orangehost.com/web-hosting)): 5 GB NVMe disk, "Unmetered" bandwidth, 1 shared CPU, 1 GB RAM, I/O 10,240 KB/s, **file limit (inodes): "Unlimited"**, Node.js 6.x to 20.x, daily off-site backups with 3-day retention. cPanel itself shows no inode number.
- **Node.js (Setup Node.js App):** versions 10 to 20; newest is **20.20.2** (cPanel recommends 18.20.8). Node 20 reached end of life in April 2026; the API targets Node 20 now. Ask OrangeHost about Node 22 or 24.
- **Available tools:** Setup Node.js App, Terminal, SSH Access, Git Version Control, Cron Jobs.
- **Server clock:** UTC+4 (checked 2026-12-02 with `date`), one hour ahead of Petra (UTC+3). cPanel cron times are the server's clock: 07:00 there is 06:00 in Petra.
- **Terms of Service** ([orangehost.com/legal/terms-of-service](https://www.orangehost.com/legal/terms-of-service)), checked 2026-11-02:
  - No fair-use clause for "unmetered" bandwidth or disk.
  - Not allowed on shared servers: image hosting scripts (like Photobucket), file dump or mirror scripts, commercial audio streaming (more than one or two streams), hosting torrents.
  - High Resource User Policy: no process using 50% or more of system resources for longer than 60 seconds, no cron jobs more often than every 20 minutes, no MySQL query longer than 15 seconds, no stand-alone unattended server processes. Breaking it can lead to suspension, or a request to upgrade.
  - Backups: OrangeHost keeps daily backups for 3 days, says they "can fail", and makes the customer responsible for their own off-site copies.

## Principles
- **The visitor app never talks to the database while touring.** It ships with the base map and the safe-points map, and downloads a static content pack when it has a connection.
- **The database serves the dashboard and visitor accounts:** drafts, review, change log, alerts, editors; accounts and provider applications (2026-11-07).
- **Safety never depends on the hosting being up.** The safe high-ground map is bundled in the app, and safety alerts arrive as push notifications.
- **The server only receives finished files.** Images are converted and compressed on Mohamad's computer (or in GitHub Actions, if GitHub is added later). The server never processes images or audio.
- **Only the built API goes to the server:** one bundled file, never the repo or development `node_modules`.
- **Nothing is tied to this host:** files go through one storage layer (`STORAGE_DRIVER`), every file URL is built from `CONTENT_BASE_URL`, and the database is plain MySQL through Knex migrations.
- **Secrets** (database password, session secret, Expo push access token, S3 keys) live only in `.env` on the server, outside the web root, and in EAS secrets. Mohamad types each secret himself. Never in the repo, never in chat, never uploaded through the browser.

## Components

| Piece | Where | Technology |
|---|---|---|
| Dashboard | `petracity.siqexperiance.com/admin` | Static Vite build |
| API | cPanel "Setup Node.js App", app root `~/petra-api` (outside the web root), served at `petracity.siqexperiance.com/api` | Node.js 20 + Express, bundled to `server.cjs` |
| Database | cPanel MySQL `siqexper_petracity` | Knex, with migrations (Q31) |
| File storage | Storage layer in the API: `local` driver now (folders on the account), `s3` driver ready (Cloudflare R2 or any S3-compatible store) | `STORAGE_DRIVER`, `CONTENT_BASE_URL` |
| Draft media | `~/petra-uploads/` (private, served to editors by the API) | WebP images, audio |
| Content packs | `petracity.siqexperiance.com/content/` | JSON + WebP images (approved only) + optional audio download |
| CDN | Cloudflare (free plan) in front of the domain | — |
| Scheduled jobs | cPanel Cron Jobs (daily; never more often than every 20 minutes) | MySQL backup, storage report, error counts, weekly deletion of old rejected provider applications, daily licence documents check (Stage F6), daily money check (C4.2) |
| Push | Expo Push service, called by the API | Android needs an FCM key from a free Firebase project (FCM only, no database or storage) |
| Base map | Bundled inside the app, never served from the hosting | PMTiles clipped to the district |

## Database tables
`places`, `trails`, `trail_nodes`, `trail_edges`, `amenities`, `events`, `activities`, `alerts`, `sources`, `content_versions`, `users`, `audit_log`, `storage_usage` (Phase 1).
- **Proposal:** `server_error_counts` (date, status, count) for the 503/508 counter.
- Pending decisions that would add tables: `push_tokens` (Q32), `reports` (Q33).

## Content pack (how publishing reaches the app)
1. An editor publishes in the dashboard.
2. The API checks the publishing rules (boundary, no `[TBD]`).
3. The API writes `content/v{n}/` (JSON + images) and updates `content/manifest.json` (current version and file list).
4. When online, the app reads `manifest.json` and downloads only what changed.

Built in task 1.7 (2026-11-04), through the storage layer (on the server: `STORAGE_LOCAL_ROOT` is the subdomain's web root and `CONTENT_BASE_URL` is `https://petracity.siqexperiance.com`):
```
content/
├── manifest.json            current version, each file's URL, size and SHA-256, and every photo and recording
├── .htaccess                written by the API: the manifest is never cached; no folder listings
├── v{n}/                    places, events, activities, amenities, alerts, trails, network, closures, media (.json)
│   └── .htaccess            cached for a year, immutable
└── media/{sha256}.{ext}     photos (WebP) and audio, once each (Q34); .htaccess as above
```
- Each version's JSON is small (a few KB to a few hundred KB). Photos are copied from `~/petra-uploads/` only once.
- A failed build leaves the previous manifest in place, so phones keep the last good version.

Rules:
- **Every file URL** inside the packs and `manifest.json` is built from `CONTENT_BASE_URL`. Nothing in the app or the packs hard-codes the server's hostname.
- **The app knows one address only:** the manifest URL, a build-time setting that stays on `petracity.siqexperiance.com`. Files can move to another store by changing `CONTENT_BASE_URL` and republishing, with no app update.
- **Only the last 3 pack versions are kept.** Older ones are offered for deletion in the dashboard (see Storage monitoring).

Caching:
- `manifest.json`: not cached, or a very short cache, so updates show up quickly.
- `content/v{n}/…`: cached long and treated as immutable (a version's files never change), so Cloudflare serves most requests without reaching the server.

**Proposal (Q34):** store each image once by a content hash instead of copying it into every version, to save disk space and downloads.

## Storage layer (Phase 0, task 0.9, built 2026-11-02 in `apps/api/src/storage/`)
- **One interface in the API:** `put(key, body, contentType)`, `get(key)`, `delete(key)`, `url(key)`.
- **Two drivers, chosen by `STORAGE_DRIVER` in `.env`:**
  - `local` (used now): files under `STORAGE_LOCAL_ROOT` on the account; `url()` returns `CONTENT_BASE_URL` + key.
  - `s3` (ready, not enabled): any S3-compatible store such as Cloudflare R2, path-style URLs. Settings: `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION` (`auto` for R2), `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` (Mohamad types the keys). Requests are signed with aws4fetch (pure JavaScript, no AWS SDK).
  - Two helpers for migrations and the storage report: `stat(key)` and `list(prefix)`. Keys are validated (no `..`, no absolute paths, no spaces), so a key can never escape the store.
- **`scripts/migrate-storage.ts`** (on the server: `node ~/petra-api/migrate-storage.cjs`, with `--dry-run` first): copies every file from `local` to `s3`, skips files already there with the same size, then verifies every file's presence and size before anything is switched. It never deletes the originals.
- Both drivers pass the same tests (the `s3` driver against an in-memory S3 server), so switching is a configuration change.

## Storage monitoring (Phase 1)
- **Daily cron job** (a small bundled script next to the API) measures and saves one row to `storage_usage`, with the date:
  - content packs (`content/`), images, audio, logs, backups (`~/backups/`);
  - the MySQL database size (from `information_schema`);
  - the account total. First approach: `du` of the home folder plus the database size, compared once with cPanel's number. Reading cPanel's own figure through UAPI needs an API token: Claude asks Mohamad to create it and never creates one itself.
  - "SIQ website and other" = total minus the Petra City categories.
- **Quota:** `STORAGE_QUOTA_BYTES` in `.env`, currently 4.88 GB (`5239860101`).
- **Dashboard home card:**
  - a progress bar with the percentage used, broken down by content, images, audio, database, logs, backups, and SIQ website + other;
  - the count of 503 and 508 errors over the last 7 days, parsed daily from the subdomain's raw access log (508 means the account hit a CloudLinux resource limit);
  - cleanup suggestions: the number and size of content-pack versions beyond the last 3, and logs older than 30 days. **Nothing is deleted until Mohamad presses a confirm button**, and every deletion is written to `audit_log`.
- **Thresholds:**

| Used | What happens |
|---|---|
| 70% | Yellow warning in the dashboard |
| 85% | Red warning, and an email to Mohamad (address: Q47), sent through the hosting's own mail |
| 95% | New uploads are blocked, with a clear message, until space is freed |

**Built in task 1.10 (2026-11-04):**
- Daily cron, after the 03:15 backup:
  `/home/siqexper/nodevenv/petra-api/20/bin/node /home/siqexper/petra-api/storage-report.cjs >> /home/siqexper/petra-api/logs/storage-report.log 2>&1`
- It measures, saves one `storage_usage` row, recounts the last 8 days of 503 and 508 answers from `~/logs/petracity.siqexperiance.com-*.gz` (cPanel's monthly archives, refreshed daily), and sends the 85% email when needed. It deletes nothing.
- The account total is the home folder plus the MySQL database. Walking the home folder stops after 40 seconds (the host's limit is 60), and then nothing is saved for that day.
- Colours within our five: the 70% warning is sand, from 85% ember.
- The owner can also measure now from the dashboard (Storage → Measure now).
- Alert emails come from the server's own address, `siqexper@server106.orangehost.com`. The test email (2026-11-04) landed in Gmail's spam, so on 2026-11-05, at Mohamad's request, it was reported as not spam and a Gmail filter was added: from that address, never send to Spam.

## Server layout
```
/home/siqexper/
├── petra-api/                         Node.js app root: server.cjs (+ map), .env, logs/
├── petra-uploads/                     Draft media (private, served to editors by the API)
├── backups/mysql/                     Daily database dumps (private)
├── public_html/                       Main SIQ website (not touched)
└── petracity.siqexperiance.com/       Web root of our subdomain
    ├── admin/                         Dashboard static build
    ├── legal/                         Terms of Use and Privacy Policy pages (/legal/terms/, /legal/privacy/)
    └── content/                       Content packs (local storage driver)
        ├── manifest.json
        ├── map/                       The street map of Jordan and its fonts (Stage H, from the deploy build)
        └── v1/ …
```

## Setup checklist (Phase 0, task 0.5)
Done by Claude through the browser, stopping for logins, secrets, payments, and irreversible actions (see `CLAUDE.md`).
- [x] Read the plan limits from cPanel (see Facts). (2026-11-02)
- [x] Create the subdomain `petracity.siqexperiance.com` in cPanel. (2026-11-02)
- [x] Cloudflare DNS record `A petracity → 209.172.2.60`, proxied like the main site. (2026-11-02)
- [x] MySQL database `siqexper_petracity` created. (2026-11-02)
- [x] MySQL user `siqexper_pcapi` (password typed by Mohamad, never seen by Claude), ALL PRIVILEGES on `siqexper_petracity` only. (2026-11-02)
- [x] Setup Node.js App: Node 20.20.2, Production, app root `~/petra-api`, URL `petracity.siqexperiance.com/api`, startup file `server.cjs`, virtual environment `~/nodevenv/petra-api/20/`. Serving cPanel's placeholder over HTTPS through Cloudflare. (2026-11-02)
- [x] Private GitHub repo `mohamad-alhasanat/petra-city` created; `deploy` branch built locally. (2026-11-02)
- [x] Deploy key `~/.ssh/petra_city_ed25519` created on Mohamad's computer; deploy scripts ready (`pnpm deploy`). (2026-11-02)
- [x] GitHub deploy key (write) for Mohamad's computer; `main` and `deploy` pushed. (2026-11-02)
- [x] SSH into the server is blocked from outside, so the server pulls from GitHub: its read-only key `~/.ssh/petra_github_read` and the `github-petra` SSH entry were created. (2026-11-02)
- [x] `~/petra-api/.env` created (600) with every setting except the password; `content/` folder created (755). (2026-11-02)
- [x] Mohamad added the server key on GitHub (read-only). (2026-11-02)
- [x] First deploy and a repeat deploy from `~/petra-deploy`: API live at `https://petracity.siqexperiance.com/api/health` (status ok), dashboard live at `/admin/`; files 644, folders 755, `.env` 600. (2026-11-03)
- [x] `DATABASE_PASSWORD` typed by Mohamad in `~/petra-api/.env` (2026-11-03 00:30).
- [x] API loads `.env` next to `server.cjs`; MySQL refused TCP (`@'::1'`), so the API now supports `DATABASE_SOCKET`. (2026-11-03)
- [x] `DATABASE_SOCKET=/var/lib/mysql/mysql.sock` added to the server `.env`; the password (it contains `#`) wrapped in single quotes without being displayed; `/api/health` shows `database: ok`, and the live dashboard shows "Online, database ok". (2026-11-03)
- [x] HTTPS works end to end through Cloudflare for `/api` and `/admin`. (2026-11-03) Still to check: Cloudflare SSL mode and the origin certificate.
- [x] Cloudflare SSL mode checked: **Full** (encrypted to the server). (2026-11-03)
  - **Later:** "Full (strict)" would also check the server certificate. It applies to the whole domain, SIQ site included, so check every proxied hostname's certificate first; with Mohamad's approval.
  - Caching rules for `content/` come in Phase 1, when content packs exist.
- [x] Daily MySQL backup: `~/petra-api/backup-db.sh` (deployed with the API) via cron `15 3 * * *`, log `~/backups/backup.log`, dumps in `~/backups/mysql/`, newest 14 kept; first run verified (exit 0, "Dump completed"). (2026-11-03)
- [x] `https://petracity.siqexperiance.com/api/health` responds with our JSON → part of gate 0. (2026-11-03)

## Deploying (decided 2026-11-02)
- **Code:** private GitHub repo `github.com/mohamad-alhasanat/petra-city`. Branch `main` holds the source; branch `deploy` holds only builds.
- **Build:** `pnpm deploy:prepare` (`scripts/deploy/prepare.ts`) builds the API and the dashboard and commits only the built files to `deploy`:
  - `api/server.cjs`, `api/migrate-storage.cjs`, licences;
  - `admin/` (the dashboard build);
  - `legal/` (M1.4, Q275 A): the Terms of Use and the Privacy Policy as plain web pages, made by `scripts/legal/web.ts` from the same texts as the app;
  - `deploy.sh`, `.cpanel.yml`;
  - `DEPLOY.md` with the source commit.

  It refuses to build from uncommitted changes.
- **Push from Mohamad's computer:** `git push origin main deploy`, over SSH with `~/.ssh/petra_city_ed25519`, which is a GitHub deploy key with write access (added by Mohamad).
  - From 2026-11-06 a second account (another Windows user) can deploy too, only while it is the active account (`CLAUDE.md` → Two accounts). It pushes `deploy` over HTTPS as a collaborator.
  - Either account first brings its local `deploy` branch up to date with `origin/deploy`, so each deploy commit follows the last one (`docs/DEV_SETUP.md` → Deploying).
- **Pull on the server:** SSH *into* the server is blocked from outside (port 22 and the common alternatives time out), so the server pulls instead.
  - Its own key `~/.ssh/petra_github_read` is a GitHub deploy key, **read-only** (added by Mohamad), used through the `Host github-petra` entry in `~/.ssh/config`.
  - The checkout `~/petra-deploy` is a shallow, single-branch clone of `deploy`: built files only, no source, no history.
  - First time: `git clone --branch deploy --single-branch --depth 1 git@github-petra:mohamad-alhasanat/petra-city.git ~/petra-deploy && sh ~/petra-deploy/deploy.sh`.
  - cPanel: https://server106.orangehost.com:2083/ (Mohamad logs in; the session then lasts a while).
  - Each deploy, run by Claude in cPanel → Terminal through the browser: `cd ~/petra-deploy && git fetch --depth 1 origin deploy && git reset --hard origin/deploy && sh deploy.sh`.
- **`deploy.sh`:**
  1. Backs up the database (`backup-db.sh`). If the backup fails, it stops and changes nothing.
  2. Copies the API to `~/petra-api/` and swaps `petracity.siqexperiance.com/admin/` and `/legal/` in one move each.
  3. Touches `~/petra-api/tmp/restart.txt`. The API applies any new database migrations when it starts; check `/api/health` → `"schema": "ok"`.
- **Never on the server:** sources, git history of `main`, development `node_modules`, a `.env` from a computer. There is no `npm install` on the server: mysql2 and every runtime dependency is inside the bundle. Never browser uploads (limited to 10 MB at a time).
- **Server `.env`:** `~/petra-api/.env` (permissions 600) holds every setting. Mohamad types `DATABASE_PASSWORD` himself in cPanel → File Manager.
- **Not used:** `scripts/deploy/push.ts` (direct SSH) works only if OrangeHost opens SSH from outside. The cPanel-imported key `petra_city_ed25519` is authorised but unused for now.

### Email (visitor account codes, step M1.1, 2026-11-07)
- The API sends account emails (6-digit codes, "account deleted") through the hosting's own mail program (`/usr/sbin/sendmail`, cPanel's Exim): no mail password, no new library.
- `BOOKINGS_OPEN` (C2.1, 2026-11-10; Q347, 2026-12-27): `BOOKINGS_OPEN=true` opens booking to every account, with the sandbox's pretend payments. Set on 2026-12-27 because only Mohamad has the app. Remove the line (then `touch ~/petra-api/tmp/restart.txt`) before anyone else gets the app, unless the real payment company is connected (Q102, Q109). Without it, only the `BOOKING_TESTERS` accounts book. Not a secret.
- `BOOKING_TESTERS` (Part 6, Q153 A, 2026-11-17): the accounts (their emails, separated by commas) that can book and pay in the sandbox on the live server, e.g. `BOOKING_TESTERS=someone@example.com,other@example.com` in `~/petra-api/.env`, then restart the app (Setup Node.js App → Restart). Not a secret, but personal data: only in `.env`, never in the repo. Everyone else still cannot book. The listing's provider gets the real notifications and emails, so testers book listings of their own.
- `PAYOUT_KEY` in `~/petra-api/.env` (C4, 2026-12-01): seals the providers' payout details (32 random bytes in base64). It is a secret: made **on the server** once, never in the repo, a chat or a browser upload, by running in cPanel → Terminal `cd ~/petra-api && node -e "console.log('PAYOUT_KEY=' + require('crypto').randomBytes(32).toString('base64'))" >> .env`, then restarting the app. Without it, saving payout details answers `payouts_unavailable`. Keep it with the server's other secrets: if it is lost, the saved payout details cannot be read and providers enter them again (the backups hold only the sealed text). Made on the server on 2026-12-02, before the deploy that brought C4; `grep -c '^PAYOUT_KEY=' .env` shows whether it is there without showing it.
- `GOOGLE_CLIENT_IDS` in `~/petra-api/.env` (M1.4, 2026-12-02): the OAuth client IDs of Petra City's Google Cloud project whose sign-in tokens the API accepts, separated by commas (the Web client ID that the app also carries, ending `.apps.googleusercontent.com`). Not a secret. Without it, "Continue with Google" answers `google_unavailable` and `/api/health` shows `"google": "not_configured"`. To check a token, the API reads Google's public keys from `www.googleapis.com` (kept in memory); no Google secret is used. Its value is the Web client ID in `apps/mobile/app.json` → `extra.googleWebClientId` (Google Cloud project `petra-city`, made 2026-12-02); added to the server's `.env` on 2026-12-03 with the M1.4 deploy (appended in cPanel → Terminal with a leading newline; checked with `grep -cxF 'GOOGLE_CLIENT_IDS=<the ID>' ~/petra-api/.env` → 1, the file still 600).
- `MAIL_FROM` in `~/petra-api/.env`: `Petra City <info@siqexperiance.com>` (Q77, 2026-11-07). It is not a secret. Without it the API sends no account email and sign-up answers `mail_unavailable`; `/api/health` shows `"mail": "ok"` or `"not_configured"`.
- siqexperiance.com's mail is on this server (MX → 209.172.2.60), its SPF allows the server's address, and a DKIM key is published (checked 2026-11-07), so mail From @siqexperiance.com is authenticated. No DMARC record yet: adding one in Cloudflare (`p=none` to start) helps delivery, and is a DNS change that needs Mohamad's approval.
- The shared server's IP is used by other customers too, so test a code to a Gmail inbox after each mail change. If codes land in spam, use an email service through its SMTP settings instead.
- Local development prints the emails in the API's terminal instead of sending them.

### Dashboard login (task 1.2, built 2026-11-03)
- **First owner account, once:**
  1. Mohamad opens `~/petra-api/.env` in cPanel → File Manager and adds `SETUP_CODE=` followed by a code of his own choice (at least 12 characters).
  2. Restart the API (Setup Node.js App → Restart).
  3. Open `/admin/` and fill in the setup page with the same code, his name, email and password.

  Setup closes for good once any account exists. The `SETUP_CODE` line can then be removed.
  - Done: the owner account exists (`/api/auth/status` → `setup_required: false`, checked 2026-11-04).
- **Forgotten password** (added 2026-11-04; the dashboard sends no email, Q53):
  1. cPanel → Terminal: `~/nodevenv/petra-api/20/bin/node ~/petra-api/reset-password.cjs` resets the owner; add an email to reset an editor. Use this Node 20 path: the Terminal's plain `node` is version 16, which cannot read `.env`.
  2. Type the new password twice (at least 12 characters). Nothing is shown while typing; only the person resetting types it.
  3. Every session of that account ends; the login limit for it is cleared; the change log records "password reset on the server" (never the password).
  - The tool (`scripts/reset-password.ts`, bundled to `reset-password.cjs`, file mode 600) only works with server access, which is the safeguard.
- **Sessions:**
  - A random token in an HTTP-only, Secure, SameSite=Strict cookie, sent only to `/api`. MySQL (`sessions`) stores only its SHA-256 hash.
  - A session ends after 7 days unused, and after 30 days in any case.
  - Changing the password signs out the other sessions. Disabling an editor signs them out at once.
- **Passwords:** bcryptjs, cost 12, 12 characters minimum (72 bytes maximum, bcrypt's limit).
- **Rate limit** (`login_attempts`), failures in 15 minutes: 5 per account from one address, 20 per account, 30 per address. Then 429 "try again in 15 minutes".
- **Cross-site protection:** every change must be JSON, and the browser's Origin must match the site.
- **Editors (Q52, Q53):**
  - Only the owner invites. The dashboard builds a one-time link (`/admin/#invite=…`) that Mohamad sends himself by WhatsApp.
  - The link works once, for 7 days. The token is in the part after `#`, so it never reaches server or Cloudflare logs.
  - A new link replaces the old one.
- **Local development:** `pnpm --filter @petra-city/api dev` uses MySQL if `apps/api/.env` has it. Otherwise it uses a local SQLite file (`apps/api/.data/`, git-ignored) and prints a local setup code.

### Uptime monitoring (Q50)
- UptimeRobot. Terms checked 2026-11-03: section 3 allows any use, including commercial. The free plan has 50 monitors and checks every 5 minutes.
- Monitor "Petra City API", **live since 2026-11-04** (created by Claude in Mohamad's account; first check Up):
  - Type **Keyword**.
  - URL `https://petracity.siqexperiance.com/api/health`.
  - Keyword `"database":"ok"`, condition "Start incident when keyword does not exist" (UptimeRobot shows it as "checking absence of").
  - Interval 5 minutes, default location, alerts to Mohamad's email (no delay, no repeat).
- Creating a monitor in the browser: open it from **New ▾ → Single monitor**. The plain New button and a direct `/monitors/new/…` link both bounce back to the list.
- If the monitor shows Down while `/api/health` opens fine in a browser, Cloudflare may be challenging UptimeRobot. Claude checks that read-only; any Cloudflare change needs Mohamad's approval.

### District map files (task 1.4)
- `public_html/admin/map/`: the district map (1.6 MB) and its label fonts (about 3 MB), deployed with the dashboard. Served as plain files; the map is read in parts (range requests), which Apache and Cloudflare support.
- `public_html/admin/.htaccess` declares the file types: `.mjs` (the map's worker script, which browsers run only as JavaScript), `.pmtiles`, `.pbf`.
- Refresh: `pnpm map:build`, then deploy as usual.

### The street map of Jordan (Stage H, Q330 A)
- `petracity.siqexperiance.com/content/map/`: our own street map of Jordan (`jordan-<build>.pmtiles`, about 51 MB) and its label fonts, for drivers' meeting and drop-off points outside the district. The app's point screen and a listing's or booking's own maps read it online (the manifest's folder + `map/`), and so does the dashboard (in development through Vite's `/content` proxy); without it they fall back to the district map. Inside the district the app keeps its bundled map, offline.
- Made by `pnpm map:jordan` into `data/map-jordan/` (kept out of main; `--local` also copies it into the local API's content folder for testing). `pnpm deploy:prepare` refuses to build without it, puts it in the deploy build as `content-map/`, and `deploy.sh` copies it into `content/map/`. Its `.htaccess` caches the files for a year: a new build has a new name, so it never changes in place.
- Older builds stay on the server, for apps that still read them (the file name is built into the app, `packages/shared/src/jordan-map.generated.ts`). Removing one is a cleanup Mohamad confirms, once no app in use reads it.
- If the content moves to another store (`STORAGE_DRIVER=s3`), `content/map/` moves with it, and the store must allow range requests (and, for the dashboard, its address).

### Draft photos and audio (task 1.6)
- `~/petra-uploads/media/` (`UPLOADS_DIR` in `.env` to change it): photos (WebP, converted in the editor's browser) and audio, each stored once under its SHA-256 fingerprint. Private: the API serves them only to signed-in editors.
- `~/petra-uploads/documents/<provider>/` (Stage F6): providers' licence documents (WebP or JPEG photos from the app, PDF, JPEG or PNG files Petra City uploads), opened only by the owner in the dashboard and by the provider in the app, never cached and never in the content pack. Deleted with the provider's account, a withdrawn approval and an application rejected 14 days earlier.
- Sizes: photos up to 3 MB (usually a few hundred KB), audio up to 40 MB. The folder is created on the first upload.
- Never deleted by the API: removing a photo from a place keeps the file. Cleanup comes with storage monitoring (1.10), and always needs Mohamad's confirmation.

### Weekly server job (task 1.9; since 2026-11-07 only the deletion of old rejected applications)
- `~/petra-api/stale-check.cjs` (deployed with the API) runs every Monday at 04:00 by cPanel cron:
  `/home/siqexper/nodevenv/petra-api/20/bin/node /home/siqexper/petra-api/stale-check.cjs >> /home/siqexper/petra-api/logs/stale-check.log 2>&1`
- It reads the database settings from `~/petra-api/.env` and deletes service-provider applications rejected more than 14 days ago, with their licence documents and files (Privacy Policy; the API does the same hourly while in use), each deletion in the change log; it changes no content record. Until 2026-11-07 it also listed records to check again by their verification date; that check went with sources (Q84). The file name and the cron line stay the same. Run it by hand the same way to check it.
- `~/petra-api/documents-check.cjs` (Stage F6, deployed with the API on 2026-11-21) is to run every day at 06:00 by cPanel cron, once Mohamad gives his OK (not added yet; the API's hourly check does the same meanwhile):
  `/home/siqexper/nodevenv/petra-api/20/bin/node /home/siqexper/petra-api/documents-check.cjs >> /home/siqexper/petra-api/logs/documents-check.log 2>&1`
- It sends the licence documents reminders that are due (the first notice, 7 days left, the day the listings leave; each once) and, when a business's 30 days end without a checked document, builds the content pack again without its listings (Q173, Q208). The API does the same hourly while in use. It needs `MAIL_FROM` in `.env` for the emails; without it the notices still reach the app.
- `~/petra-api/money-check.cjs` (C4.2, suggestions c and d; deployed with the API on 2026-12-02) runs every day at 07:00 server time (06:00 in Petra) by cPanel cron, added 2026-12-02 with that deploy on Mohamad's "deploy all"; its first run by hand that day exited 0 (no email to the owner; one provider asked for payout details):
  `/home/siqexper/nodevenv/petra-api/20/bin/node /home/siqexper/petra-api/money-check.cjs >> /home/siqexper/petra-api/logs/money-check.log 2>&1`
- It emails the owner 2 days before payout day (who the payout pays so far, and how) and each day while a refund waits for the owner (the payment company could not make it), and, once a payout's services have all started (from the 21st), asks each provider it pays who has no payout details for them, in the app and by email, once per payout. Unlike the documents check, the API does not do it while in use: without the cron line, none of it is sent (Mohamad's To do on the Money page still shows everything). It needs `MAIL_FROM` in `.env` for the emails.

### Elevation file (task 1.5a)
- `~/petra-api/elevation/` (1.6 MB, from `data/elevation`): read by the API for trail ascent and descent. Deployed with the API; refresh with `pnpm elevation:build`, then deploy.
- Without it the API still runs; ascent and descent then stay empty (the start log says "elevation file missing").

### Node.js on cPanel: known issues and fixes
- **`node_modules` in the app root:** CloudLinux's Node.js Selector manages it as a link to the app's virtual environment (`~/nodevenv/petra-api/20/`). Never create a real `node_modules` folder there; our bundle does not need one.
- **Restart after a deploy:** the Restart button in Setup Node.js App, or `touch ~/petra-api/tmp/restart.txt`.
- **Permissions:** files 644, folders 755, `.env` 600. A 500 error right after a deploy is often a permission or startup-file-name problem.
- **Startup file:** must match exactly (`server.cjs`). A wrong name makes the selector serve its placeholder page.
- **Working directory:** under Passenger it is *not* the app folder, so the API loads `.env` from next to `server.cjs` (fixed 2026-11-03).
- **Passwords with `#` in `.env`:** an unquoted `#` starts a comment, so the value is cut short ("Access denied … using password: YES"). Wrap such values in single quotes (found 2026-11-03).
- **MySQL needs the socket:** cPanel creates database users for `localhost` only, which MySQL matches for socket connections. Node's TCP connection to `localhost` arrives as `::1` and is refused ("Access denied … @'::1'"). Set `DATABASE_SOCKET=/var/lib/mysql/mysql.sock` in `.env` (found 2026-11-03).
- **Browser Terminal lag:** cPanel's web Terminal can drop characters of a long command. Keep commands short, and check the echoed line before trusting the output.
  - The echo can also lag a few characters behind what the shell received; the rest appears with the next key. Don't retype the "missing" end (it doubles); wait, or press Enter if the start is right.
  - The connection can drop mid-command ("connection … ended in failure (ABORTED)"): click Reconnect and check `git -C ~/petra-deploy log --oneline -1` before running anything again (2026-11-04: the first deploy of task 1.3 never started).
- **"Permission denied (publickey)" from GitHub, on and off (2026-11-04):** during a GitHub incident (githubstatus.com: Git Operations degraded), the same deploy key was accepted on some tries and refused on others, both from this computer and from the server. Check githubstatus.com first; then retry in a loop (`for i in 1 2 3 4 5 6 7 8; do git fetch -q --depth 1 origin deploy && break; sleep 20; done`). Never change the keys for this.
- **Server bot check (seen 2026-11-04):** after many requests from one computer, the server's anti-bot protection (Imunify360 style, from the host, not Cloudflare) answered that computer's command-line requests with "Please wait while your request is being verified…" instead of the API. Browsers passed normally, and UptimeRobot stayed Up. Never try to get around it. **Watch in Phase 2:** the app downloads content packs from this host without a browser; if the check catches app users, ask OrangeHost to exempt `/content/` and `/api/health`, or serve the packs from another host (`STORAGE_DRIVER=s3`).
- **The bot check caught the app (2026-11-13):** requests from Mohamad's network (this PC and his phone share one public address) got HTTP 200 with `{"message": "Access denied by Imunify360 bot-protection. IPs used for automation should be whitelisted"}` instead of the API and the content files. The app crashed on it until PR #39 (it now treats such a reply as the server not answering, and never saves it or replaces content with it). The block itself needs OrangeHost: ask them to exclude `/api/` and `/content/` on petracity.siqexperiance.com from Imunify360 bot-protection, or to whitelist the address. Changing the hosting's security settings is Mohamad's to do or ask for, never Claude's.
- **cPanel session:** the session expires; then cPanel asks for the account password, which only Mohamad types.
- **Logs:** the app's stdout and stderr (Passenger log) and cPanel → Errors. Claude reads them through the browser.
- **Libraries:** pure JavaScript only, no native add-ons that need compiling on the server (e.g. `bcryptjs`, not `bcrypt`; `mysql2`; `nodemailer`).

## Backups
- **OrangeHost:** daily off-site backups kept for 3 days. Their terms say these can fail and that the customer is responsible for their own copies, so we keep our own.
- **Database:** `~/petra-api/backup-db.sh` (source `scripts/server/backup-db.sh`) runs every day at 03:15 by cron into `~/backups/mysql/petracity-YYYY-MM-DD.sql.gz`, and keeps the newest 14 (Q35).
  - It reads `.env` on the server and puts the credentials in a private temporary option file. Nothing secret is on the command line or in the log.
  - It uses table locks, not `--single-transaction`: shared hosting has no RELOAD privilege.
  - A failed dump stops the script (exit ≠ 0), and no partial file is kept.
  - A second run on the same day overwrites that day's file. To keep the earlier one, first copy it to another `petracity-…` name (`cp -pn`); the copy counts toward the 14.
  - **Not running since 2026-12-03 (found 2026-12-08):** no cron job has run since the account was suspended that day, even while it was active again.
    - Every job's log stops on 2026-12-03, with no error.
    - Dumps were taken by hand on 2026-12-03 at 13:06 and 2026-12-09 at 00:07 (server time).
    - OrangeHost has to turn cron back on (ticket 163662).
    - Until then, take a dump by hand before any database change: `sh ~/petra-api/backup-db.sh` in cPanel → Terminal.
- **Photos and audio:** `~/petra-uploads/` is not in the database dump. Until the off-server copy exists, only OrangeHost's daily backups cover it (the files are named by their fingerprint, so copying the folder is enough).
- **Off-server copy:** nightly, pushed by the server to Mohamad's OneDrive with rclone. Set up as the last step, when the app is finished (Mohamad, 2026-11-03; Phase 6). **Until then there is no off-server copy**, only the daily dumps on the server and OrangeHost's 3-day backups, so the risk of losing data before Phase 6 is accepted.
- **Draft media:** included in the off-server copy.
- **Restore:** written down and tested once, when backups are first set up.

## Changes made by hand to live data
- **2026-12-09, between 00:07 and 00:24 server time** (Mohamad's request "clear the money and the booking and the provider … start new", confirmed 2026-12-03): the marketplace test data was deleted to start fresh.
  - **Deleted:**
    - the 2 visitor accounts, with their 2 provider applications (both already withdrawn), 1 session, 3 email codes and 23 notifications;
    - 3 sandbox bookings, with their 6 sandbox payments (4 charges, 2 refunds).
  - **Already empty:** licence documents, payout details, payouts, reviews and provider photos.
  - **Unchanged:** places, trails, photos, dashboard users and the change log. None of the deleted data was in the content pack, so no rebuild was needed.
  - **How:** phpMyAdmin, first as a dry run with "Rollback when finished", then for real, with foreign key checks on (they delete the linked rows). Mohamad pressed Go and OK.
  - **Before it:** the dump `petracity-2026-12-09-before-reset.sql.gz` (kept like the others, 14 dumps).
  - **After it:** the next receipt is R-000001.

## Risks and mitigations

| Problem | When it shows up | Mitigation |
|---|---|---|
| **Disk filling up** | As images, audio, content packs, logs and backups grow. They share 4.88 GB with the SIQ website, which already uses 1.61 GB. | Daily storage report with warnings at 70/85/95% and uploads blocked at 95% (Phase 1). Only the last 3 pack versions are kept. Images are compressed WebP. Audio is an optional download. Logs over 30 days and old packs are offered for cleanup. Media moves to object storage when content passes 50% of the disk (Migration plan, step 1). |
| **File count (inodes)** | Copying the repo or development `node_modules` to the server, which is tens of thousands of files. | OrangeHost's plan page says "Unlimited" (checked 2026-11-02), but cPanel shows no number, so we stay lean anyway. The API is one bundled file, with no `node_modules` on the server. The dashboard is about 10 files. The repo is never uploaded. |
| **1 GB RAM, 1 CPU, 10 MB/s I/O** | Image or audio processing on the server, large uploads, many requests at once. | Never process images on the server: conversion and compression happen on Mohamad's computer, or in GitHub Actions if GitHub is added (ask first). Database pool of at most 5 connections. Upload size limits. Heavy work (building a pack) runs in small steps. The terms forbid a process over 50% of resources for more than 60 seconds, and queries over 15 seconds. |
| **Node.js on cPanel** | Only Node 6 to 20 is offered (20.20.2 newest, end of life since April 2026). Node.js Selector quirks with `node_modules`, permissions and restarts. | The bundle targets Node 20. Pure-JavaScript libraries only (`bcryptjs`, `mysql2`, `nodemailer`). Fixes are documented above. Ask OrangeHost about Node 22 or 24. |
| **Cold start** | The app is stopped after idling; the first dashboard request takes a few seconds. | Acceptable for editors. Visitors are not affected: they never call the API, and content packs are static files behind Cloudflare. |
| **"Unlimited" bandwidth and fair use** | Many visitors downloading packs and audio. | OrangeHost calls it "Unmetered"; the terms have no fair-use clause but forbid image hosting scripts, file dump or mirror scripts, and commercial audio streaming on shared servers. Our files are the app's own content, cached by Cloudflare (most requests never reach the server), and audio is downloaded once, not streamed. If downloads grow, media moves to object storage (Migration plan, step 1). Asking OrangeHost support to confirm in writing would remove the doubt. |
| **SIQ website and the app on one account** | A hack, resource spike or full disk on one affects the other. Both are Node.js apps sharing 1 GB of memory and 20 entry processes. | Separate folders. The database user can only reach its own database. Strong, unique passwords that Mohamad sets, plus two-factor login on cPanel (still unavailable on 2026-12-08: the cPanel page says the feature is not enabled for the account; OrangeHost has to add it, ticket 163662). Move the app to its own account or server as it grows (Signs it's time to upgrade). |
| **Downtime** | The server or the Node.js app is down. | The app works offline, and safe points are bundled in it. Content packs already downloaded keep working. Alerts go out through Expo Push, but sending a *new* alert needs the API, so Phase 5 adds a fallback script that sends from Mohamad's computer. External uptime monitoring: Q50. |
| **Security** | Attacks on the dashboard or API. | HTTPS only (Cloudflare plus an origin certificate). Login rate limiting, editor roles, `bcryptjs` passwords, secure cookie sessions. Secrets only in `.env`. Daily off-server backups. |

## Signs it's time to upgrade
- cPanel → Resource Usage shows the memory, entry-process or process limits being hit repeatedly.
- 503 or 508 errors appear in the dashboard's error counter.
- Petra City content passes 50% of the disk.
- Any usage warning from OrangeHost.

Next step up on the same host: the Mini plan (10 GB disk, 2 GB RAM, per OrangeHost's plan page). Beyond that, follow the Migration plan.

## Migration plan (no rebuild needed)
1. **Images and content packs to object storage** (for example Cloudflare R2). **No downtime.**
   1. Create the bucket and its public custom domain. The DNS record needs Mohamad's approval. Mohamad types the access keys into `.env`.
   2. Run `scripts/migrate-storage.ts`: it copies everything and verifies counts and sizes. The old files keep serving meanwhile.
   3. Set `STORAGE_DRIVER=s3` and the new `CONTENT_BASE_URL`, then republish. The new manifest points to the new URLs, and installed apps pick it up on their next manifest check. The manifest URL itself does not change.
   4. Keep the old files for two weeks, then offer them for deletion.
2. **When needed: a small VPS for the API and database.** **Short downtime for editors only.**
   1. Set up the VPS with Node.js LTS and MySQL, and deploy the same API bundle. No downtime.
   2. Freeze dashboard edits, dump the database, and restore it on the VPS. **Editors cannot save for a few minutes.**
   3. Switch the Cloudflare DNS record for `petracity` to the VPS (proxied, so the change is near-instant), and test `/api/health` and the dashboard.
   4. Keep the old setup read-only for a week as a rollback, then shut it down.
   - Visitors see no downtime at any step: the app works offline, and content is on object storage.

## Logs and troubleshooting
- The Node.js app's logs (Passenger) and cPanel → Errors. Claude reads them through the browser and fixes the code.
- Raw access logs for the subdomain feed the 503/508 counter (Phase 1).
