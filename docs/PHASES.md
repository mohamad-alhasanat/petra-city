# Phases

> **Current phase: 6 — Polish and release, not started** (Gate 3 approved on 2026-11-05; Phases 4 and 5 dropped by Mohamad on 2026-11-05). Mohamad approves Phase 6 once he has finished his own edits to the app; until then, Claude makes the edits he asks for.
>
> - Work on the current phase only.
> - Every phase ends with a gate. The next phase starts only after Mohamad writes "approved".
> - Every task: short plan → approval → build → commit → 3–5 steps to try it.
> - From 2026-11-06 Mohamad also works from a second GitHub account, in another Windows user with its own clone; it is the active account that week. Rules: `CLAUDE.md` → Two accounts; setup: `docs/DEV_SETUP.md`.

---

## Phase 0 — Identity and foundation · approved 2026-11-03

### Done
- [x] Repo skeleton: pnpm workspaces (`apps/mobile`, `apps/dashboard`, `packages/shared`), no code yet. (2026-11-02)
- [x] Instructions turned into permanent files: `CLAUDE.md` and `docs/`. (2026-11-02)
- [x] Docs switched to English; Firebase replaced by OrangeHost hosting; browser-automation rules added; `apps/api` and `docs/HOSTING.md` added. (2026-11-02)
- [x] Product set to English only for now; colors limited to the five brand colors; image-library plan added (`docs/IMAGE_STYLE.md`, `images/manifest.json`). (2026-11-02)

### Plan (approved by Mohamad on 2026-11-02)
- [x] **0.1 Tooling:** pnpm 12.16.1, shared strict `tsconfig.base.json` (TypeScript 6.0; TypeScript 7 is not yet supported by typescript-eslint), ESLint 10 + typescript-eslint, Prettier, Vitest 5 for `pnpm test`. (2026-11-02)
- [x] **0.2 App skeletons:**
  - [x] `apps/mobile`: Expo SDK 58 (RN 0.88, React 19.3) + Expo Router + i18next (English), one screen with the logo; final icons, adaptive icon (#1b1d26), splash and bundled Cinzel/Arimo; Android bundle builds; expo-doctor 20/20. (2026-11-02)
  - [x] `apps/dashboard`: React 19 + Vite 8, served at `/admin/`, one page: logo, API status, dark/light switch; Latin-only self-hosted fonts; build 345 KB. (2026-11-02)
  - [x] `apps/api`: Express 5 + Knex/mysql2, `/api/health` reports the database; bundled to one CommonJS file for Node 20. (2026-11-02)
  - The real sections come in Phases 1 and 2.
- [x] **0.3 Boundary:**
  - [x] `pnpm boundary:fetch` downloads OSM relation 13376070 to `data/boundary/petra-district.geojson` (46-point outer ring), with provenance and `confidence: needs_check`; area places to `osm-places.geojson`. (2026-11-02)
  - [x] Boundary utilities in `packages/shared` with tests (9 passing). (2026-11-02)
  - [x] `pnpm boundary:preview` builds `data/boundary/preview.html`: the line on an OSM map, with Wadi Musa, Umm Sayhoun, Al-Baidha, Al-Taybeh and Al-Rajif all inside. (2026-11-02)
  - [x] Dlagha is far away and not included (Mohamad). The Petra Archaeological Park has no boundary in OpenStreetMap (Q44). (2026-11-02)
  - [x] Mohamad approved the line. (2026-11-02)
- [x] **0.4 Content check:** `pnpm check:content` checks published records in `data/content/` for `[TBD]`, missing provenance, and coordinates outside the boundary; `pnpm check:release` also fails while the boundary is unconfirmed or any [safety] question is open (today: Q21–Q23). Logic in `packages/shared` (16 tests). (2026-11-02)
- [x] **0.5 Hosting setup** (OrangeHost cPanel, through the browser; see `HOSTING.md`):
  - [x] Read the Micro plan limits from cPanel (Q28). (2026-11-02)
  - [x] Created the subdomain `petracity.siqexperiance.com` in cPanel. (2026-11-02)
  - [x] Cloudflare DNS record `petracity` → 209.172.2.60, proxied (Claude filled it, Mohamad saved it). (2026-11-02)
  - [x] MySQL database `siqexper_petracity`. (2026-11-02)
  - [x] MySQL user `siqexper_pcapi` (password typed by Mohamad), ALL PRIVILEGES on `siqexper_petracity` only. (2026-11-02)
  - [x] Node.js app `petra-api` created (Node 20.20.2, production, `petracity.siqexperiance.com/api`); placeholder answers over HTTPS. (2026-11-02)
  - [x] Deploy method: private GitHub repo + build-only `deploy` branch + cPanel Git Version Control (`pnpm deploy:prepare`). (2026-11-02)
  - [x] Code on GitHub; server pulls the build-only `deploy` branch; API and dashboard deployed; `/api/health` returns our JSON over HTTPS. (2026-11-03)
  - [x] Database connected: password in `.env` (Mohamad), MySQL socket, quoted value → `/api/health` shows `database: ok`. (2026-11-03)
  - [x] Daily MySQL backup cron (03:15, newest 14 kept), first run verified. (2026-11-03)
  - [x] Cloudflare SSL mode: Full. "Full (strict)" and caching rules for `content/` are later items. (2026-11-03)
  - Files folders.
  - HTTPS (SSL certificate).
  - Domain: a subdomain of `siqexperiance.com` (Mohamad's, on the same cPanel).
  - Cloudflare in front (DNS changes only after approval).
  - Cron job for the daily MySQL backup.
- [x] **0.6 Colors and fonts:**
  - [x] SIQ design system received and extracted to `brand/siq/source/`. (2026-11-02)
  - [x] Round 1 options (3 palettes, Arabic pairings) presented. Superseded: Mohamad chose the colors directly. (2026-11-02)
  - [x] Mohamad chose five colors: `#000000`, `#932207`, `#d45e22`, `#1b1d26`, `#fac56e`. `brand/tokens.json` rebuilt with only these plus the site's text neutrals; dark theme; all contrast rules pass AA. (2026-11-02)
  - [x] `brand/preview.html` shows the colors on a sample app screen, with usage rules and contrast. (2026-11-02)
  - [x] Mohamad approved the color roles (Q40) and asked for a light version next to the default dark theme (Q39). Light theme added; both pass AA. (2026-11-02)
  - [x] Fonts Cinzel + Arimo and Lucide icons kept (Q41). (2026-11-02)
  - [x] `pnpm brand` also writes `packages/shared/src/design-tokens.ts` (apps) and `apps/dashboard/src/tokens.css` (CSS variables, dark and light). (2026-11-02)
- [x] **0.7 Logo** (needs the approved colors and fonts, and the direction, Q04):
  - 3 SVG concepts in `brand/logo-concepts/`, one per direction (architectural mark, monogram, rock strata) + `preview.html` (light and dark, app icon at 1024 and 48 px, splash screen, the name "Petra City"). No "by SIQ".
  - [x] Round 1 built: Gate, Monogram, Strata; `node brand/scripts/build-logos.mjs` generates the SVGs and `brand/logo-concepts/preview.html`. (2026-11-02)
  - [x] Mohamad chose Concept 2 (Monogram): no red icon background, add a Petra element. (2026-11-02)
  - [x] Revision round 1 of 2: 2 (monogram on dark), 2A (Treasury silhouette above the monogram), 2B (monogram carved into a crow-step facade). (2026-11-02)
  - [x] Mohamad chose **2A · Treasury**. (2026-11-02)
  - [x] Final logo in `brand/logo/` (`pnpm brand`): marks (dark, light, mono), horizontal and stacked lockups with the wordmark outlined from Cinzel Bold, icon sources, and 38 PNGs for iOS (20–1024, opaque RGB), Android (legacy, round, adaptive foreground and monochrome per density, Play Store 512) and Expo. (2026-11-02)
- [x] **0.8 Image style trial** (see `IMAGE_STYLE.md`):
  - [x] Generation tool: the Gemini app through Claude in Chrome, on Mohamad's account (Mohamad's request). (2026-11-02)
  - [x] Round 1: 3 options each for `splash` and `home-sunset`, recorded in `images/manifest.json`. (2026-11-02)
  - [x] `images/review.html` + `scripts/images/build-review.mjs` show each option inside the app screen. (2026-11-02)
  - [x] Mohamad picked splash A and home-sunset C. Home C resembles real tombs, so it carries the "Artistic image" label. (2026-11-02)
  - [x] Approved images exported to WebP at 1x/2x/3x (450/900/1350 px wide; home cropped to 4:5) in `images/approved/`. (2026-11-02)
  - [x] Mohamad approved `docs/IMAGE_STYLE.md` (master style prompt). (2026-11-02)

- [x] **0.9 Storage layer and migration readiness** (built 2026-11-02: `apps/api/src/storage/`, `local` + `s3` drivers on one 4-test contract, 33 tests in total; `scripts/migrate-storage.ts` also bundled as `dist/migrate-storage.cjs`) (see `HOSTING.md` → Storage layer):
  - One interface in the API (`put`, `get`, `delete`, `url`) with a `local` driver (used now) and an `s3` driver for Cloudflare R2 or any S3-compatible store (ready, not enabled), chosen by `STORAGE_DRIVER` in `.env`; the same tests for both drivers.
  - Every file URL built from `CONTENT_BASE_URL`; the app knows only the manifest URL.
  - `scripts/migrate-storage.ts`: copies `local` → `s3` and verifies counts and sizes before any switch.
  - Deploy only the built API bundle (no repo, no `node_modules` on the server).

### Gate 0
- [x] Logo approved: 2A · Treasury (2026-11-02)
- [x] Colors approved (2026-11-02)
- [x] Fonts approved (2026-11-02)
- [x] District boundary approved (2026-11-02)
- [x] The API runs on the hosting (`/api/health` over HTTPS) (2026-11-03)
- [x] Mohamad wrote "approved" (2026-11-03)

---

## Phase 1 — Dashboard and data · approved 2026-11-05 (plan approved 2026-11-03)
(Details in `DASHBOARD_GUIDE.md`; tables in `DATA_MODEL.md`.)

- **Seeing the app** (Mohamad, 2026-11-04): on his phone through **Expo Go** (option 1). The computer runs `pnpm --filter @petra-city/mobile start` and the phone, on the same Wi-Fi, opens it in Expo Go. Until Phase 2 it shows the Phase 0 start screen; when the MapLibre map arrives in Phase 2, a development build from EAS replaces Expo Go. Seeing entered content as the app will show it comes with task 1.8 (preview in the dashboard).

- [x] **1.1 Data model:** Knex migrations for every table in `DATA_MODEL.md`, with matching TypeScript types and zod schemas in `packages/shared` (one definition, used by the API and the dashboard). Migrations run on deploy. (2026-11-03)
  - 22 tables in 3 migrations. Tests run them on SQLite and check every column, NULL rule and allowed value against the shared schemas.
  - Live: `/api/health` shows `"schema": "ok"`, `"migration": "003_operations"`; MySQL has the 22 tables (plus Knex's 2).
  - `deploy.sh` backs up the database before every deploy and stops if the backup fails; verified on the server.
- [x] **1.2 Login and editors:** (built and deployed 2026-11-03; details in `HOSTING.md` → Dashboard login)
  - Login with `bcryptjs` passwords, secure HTTP-only cookie sessions stored in MySQL, and a login rate limit.
  - Roles: `owner` (Mohamad) and `editor`.
  - First owner account: a one-time setup page, open only while no user exists and protected by a setup code that Mohamad types into `.env`. He chooses his own password there.
  - Invite flow for editors.
  - Live: the dashboard shows the setup page; the login answers correctly behind Cloudflare. 20 tests; the whole flow was also tried in a browser on a local test database.
  - [x] Mohamad adds `SETUP_CODE` to the server `.env` and creates his owner account (account exists, checked 2026-11-04).
- [x] **1.3 Dashboard shell:** sign-in screen, navigation (Trails, Places, Events, Experiences, Services, Alerts, Sources, Change log, Storage, Guide), list → edit screens, provenance fields on every form, and the status workflow (`draft` → `in_review` → `published`). (built 2026-11-04)
  - Side menu (folds behind a Menu button on a phone); every screen has its own link.
  - Lists with status filters and search; edit forms with "Source and verification" on every record; Sources; Change log; Storage and Guide say which task fills them.
  - Workflow from Q52, live copy from Q55 (migration `004_published_copy`). Details in `DATA_MODEL.md` → Conventions.
  - Not yet: map picking (1.4), trail shapes (1.5), photos, audio, hours, event repeats, links between records and alert scope (1.6).
  - 27 new tests (161 in all); the whole flow was tried in a browser on a local test database, as owner and as editor, in both themes and at phone width.
  - Deployed 2026-11-04: database backed up first; live `/api/health` shows `"migration": "004_published_copy"`, and the dashboard serves the new build.
- [x] **1.4 Map:** MapLibre in the dashboard with the OpenStreetMap base map (no satellite imagery: Q54, 2026-11-03) and the approved district boundary always shown. (built 2026-11-04)
  - Our own map file (Q54, 2026-11-04): `pnpm map:build` cuts `data/map/petra-district.pmtiles` (1.6 MB, zoom to 15) from the Protomaps OpenStreetMap build of 2026-11-04, plus the label fonts it needs (33 small files). The app will carry the same files.
  - Served from our hosting (`/admin/map/`); nothing loads from third parties. "© OpenStreetMap contributors" always visible.
  - Places, Services, Events and Experiences: click the map or drag the pin; the numbers stay editable. A point outside the district turns ember with a warning, and **publishing refuses it** (`outside_boundary`).
  - Map look in dark and light, from our tokens only: approved by Mohamad on 2026-11-05 (Q56).
  - Deployed 2026-11-04 (database backed up first): the live dashboard shows the map; the worker is served as JavaScript, the map file in parts (206), and the fonts load.
  - [x] Mohamad approves the map's look (Q56, 2026-11-05).
- [x] **1.5 Trail editor:** (split in two, 2026-11-04)
  - [x] **1.5a Import and clean** (built 2026-11-04): import GPX/KML in the browser; "Clean trail" flags GPS jumps (speed, adjustable, default 3 m/s) and repeated points; drag or delete points; save joins the shared network (reuses segments it runs along, splits segments it crosses, closes loops); length measured, ascent and descent from the Copernicus elevation model (Q57, `needs_check`); a route outside the district blocks publishing. Tried locally with Mohamad's OsmAnd test recording (kept on his computer only). Deployed 2026-11-04 (database backed up first; elevation file on the server checked).
  - [x] **1.5b Describe** (built 2026-11-04, no separate plan at Mohamad's request): click a segment or point on the route map. Segments: steps, difficulty, shade, stroller-friendly, ascent and descent (elevation model; a typed figure replaces it), notes, source. Points: kind (stairs start/end, viewpoint, water, toilet, first aid, safe high ground, AR waypoint, junction), name, notes, source; add a point on a segment (splits it) or remove one (joins the two segments). Temporary closures by the owner, with a reason and an optional end, history kept. Places linked to a trail (start, along the way, end). Point photos come with 1.6. Tried locally in the browser (describe, add and remove a point, close and reopen, link a place); deployed 2026-11-04.
  - Import GPX or KML from field recordings (no satellite imagery, Q54).
  - **"Clean trail":** removes GPS jumps (points implying an impossible walking speed or distance) and splits the trail where it meets another trail.
  - Drag points to correct them.
  - Tag nodes: stairs, junction, viewpoint, water, toilet, first aid, safe high ground, AR waypoint.
  - Fill in each segment's data, and link the trail to places.
  - Close a segment temporarily, with a reason.
  - Shapes always come from the file or from Mohamad's drawing, never generated.
- [x] **1.6 Other editors:** places (with a photo gallery and audio), events, experiences, services, alerts, and sources. (built 2026-11-04, no separate plan at Mohamad's request)
  - **Photos and audio for places.** Photos are turned upright, scaled to at most 2048 px and saved as WebP in the browser. Saving them again also drops hidden camera details such as where the photo was taken. Audio (MP3, M4A, AAC, OGG) is sent as recorded.
    - Each file is stored once, by its SHA-256 fingerprint (Q34), in the private `~/petra-uploads/` folder, and served only to signed-in editors.
    - Gallery order; a description (needed to publish) and a credit for each file. "Remove from this place" keeps the file and its record.
    - Publishing a place now needs at least one real photo, and a description for every photo.
  - **Opening hours** for places and services: one or more periods (the whole year, or seasons by month and day). Each day is open with times, closed, or not known yet. Exceptions are written in words.
  - **Events:** a linked place, and repeats (every day, or every week on chosen days; a start time, an optional end time and an optional date range). A repeat counts as the start for publishing.
  - **Experiences:** a linked place.
  - **Alerts:** the whole district, or chosen trails and segments (click segments on the path-network map).
  - **Trail points:** a field photo.
  - Links must point at existing records; a point photo must be an uploaded image.
  - 6 new tests (204 in all). Tried locally in the browser with a generated test pattern and a test tone (not real content): photo and audio upload, description, hours, a repeating event linked to a place, an alert on a chosen segment, and a point photo. The same photo used twice was stored once.
  - Deployed 2026-11-04 (database backed up first): `/api/health` ok, the dashboard serves the new build, and the media routes answer on the live site (a fake file is refused; no test file was uploaded there).
- **Every refusal says why** (Mohamad, 2026-11-04): a refused publish, save, upload or point removal shows "Not published, for these reasons:" (or "Not saved…") followed by each reason as "Field: reason", with where to fix it. Every check the API makes sends a reason code, zod's built-in checks included (`packages/shared/src/messages.ts`). The test `scripts/i18n/reasons.test.ts` fails if any error or reason code, or any form field, has no words in the dashboard. Deployed 2026-11-04 (database backed up first).
- [x] **1.7 Publish:** (built 2026-11-04, no separate plan at Mohamad's request)
  - The same checks as `pnpm check:content`: refuse anything outside the boundary, without a source, or containing `[TBD]`.
  - Then build the content pack (`content/v{n}/` + `manifest.json`), keep the last 3 packs, and write `audit_log`.
  - Photos and audio (from 1.6): published files are copied from the private uploads folder into the pack. A place's gallery, its audio and point photos have no live copy yet: a change to them returns a published place to draft, so 1.7 must take the gallery as it was when the place was last published.
  - Change-log screen, and export as GeoJSON and JSON.
  - **Built:**
    - Publishing a record, archiving a published one, and closing or reopening a segment build the next version at once.
    - Format in `packages/shared/src/pack.ts`, layout in `HOSTING.md` → Content pack: one JSON file per kind of record, the path network, closures and media details; a manifest with each file's SHA-256; photos and audio stored once by fingerprint (Q34).
    - Only published copies go in. A trail's route, points and linked places, and a place's photos, are copied into the published copy when it is published, so later changes wait for review (Q55). Closures apply at once.
    - Every record is checked again with `checkRecord` (the `pnpm check:content` rules; a field recording needs no link, as when publishing). One that fails is **left out, with its reasons** shown on Home, so one bad record never holds back a safety update. Alerts are never held back.
    - Who verified a record stays in the dashboard; the app gets the source, the date and the confidence.
    - Home → **App content**: the current version, what is in it, what was left out and why, recent versions with the reason for each, "Update the app's content now" (owner), and downloads as JSON and GeoJSON.
    - Versions are never deleted automatically: the last 3 are what matters, and older ones are offered for cleanup with storage monitoring (1.10), removed only after Mohamad confirms.
    - 7 new tests (217 in all). Tried locally in the browser: publishing an alert built version 1, a manual update built version 2, and both downloads worked.
    - Deployed 2026-11-04 (database backed up first): the live API answers `/content-pack` and Home shows App content. Version 1 was built on the live site on 2026-11-04 and checked: the manifest is never cached, version files and photos are cached as unchanging, folder listing is refused (403), The Treasury went in with its photo, and who verified it is not public.
- [x] **1.8 Preview in app:** a phone-sized preview of a trail or place in the dashboard, including a test of the Go button along the trail. (built 2026-11-04, no separate plan at Mohamad's request)
  - Place and trail pages → **Preview in app**: the saved version in a 390 px phone frame, in the app's dark or light theme, built by the same code as the content pack (`prepareRecord`), so what it shows is what the app would get. It also says whether the record would be left out of the app, and why.
  - Place: photos, category, name, today's opening hours (taken in Petra's time zone, from the hours typed), summary, audio, tickets, website, description, "Last verified", "Report an error", Go.
  - Trail: route map (closed parts dashed), facts, closures, points along the way with distances, linked places. **Go test**: a walker follows the saved route; the panel shows the next point and its distance, the segment's facts, closures here or ahead, distance walked and arrival. It shows distances only: walking times would be invented.
  - The layout is a proposal for Phase 2 (Q58).
  - 5 new tests (222 in all). Tried locally in the browser: a trail's Go test from start to arrival, and a place in dark and light.
  - Deployed 2026-11-04 (database backed up first); the live preview of a published place answers with no problems.
- [x] **1.9 Stale records:** weekly cron job; the dashboard lists records last verified more than 90 days ago (events: 30 days). (built 2026-11-04)
  - Rules in `packages/shared/src/stale.ts`: records in the app (trails, places, events, experiences, services) whose published copy was last verified more than 90 days ago, events 30. Alerts are left out: they are time-bound safety notices with their own end.
  - Home → **Records to check again**: always computed fresh, most overdue first, with a link to each and what to do; a record checked again but not yet published says so. Section lists mark them **Check again**; a record's page says when it was last verified and what to do.
  - Weekly check: `stale-check.cjs` (from `scripts/stale-check.ts`) runs by cPanel cron and writes the result to the change log ("ran the weekly check: n records to check again"); Home shows when it last ran. It changes no record and sends no email (Q53).
  - The change log now names app content versions ("updated the app content to version 3").
  - 2 new tests (224 in all). Tried locally: the Home card, and the weekly check's line in the change log.
  - Deployed 2026-11-04 (database backed up first). Cron added in cPanel: `0 4 * * 1` (Mondays 04:00, server time), output to `~/petra-api/logs/stale-check.log`. Run once by hand on the server: it found 1 record, The Treasury, last verified 2026-04-11.
- [x] **1.10 Storage monitoring** (see `HOSTING.md` → Storage monitoring): (built 2026-11-04)
  - Daily cron job: sizes of content packs, images, audio, logs, backups; MySQL size from `information_schema`; account total → `storage_usage` table with the date. Quota from `STORAGE_QUOTA_BYTES`.
  - Dashboard home card: progress bar with percentage and breakdown (content, images, audio, database, logs, backups, SIQ website + other).
  - Thresholds: 70% yellow; 85% red plus an email to Mohamad; 95% blocks new uploads with a clear message.
  - Cleanup suggestions: pack versions beyond the last 3, logs older than 30 days. Nothing is deleted before Mohamad confirms; deletions go to `audit_log`.
  - 503 and 508 errors over the last 7 days, counted daily from the raw access log, shown in the same card.
  - **Built:**
    - `storage-report.cjs` (from `scripts/storage-report.ts`), daily by cPanel cron after the backup: one `storage_usage` row (app content, photos, audio, database, logs, backups; the account total is the home folder, walked without following links and stopped after 40 s, plus the database; "SIQ website and other" is the rest, including the app's own server files), and the week's 503 and 508 answers from cPanel's monthly access log archives in `~/logs` (there is no live log folder on this host).
    - At 85% or more it emails `ALERT_EMAIL` through `/usr/sbin/sendmail`, at most once a week, sooner if it reaches 95%; each email goes to the change log.
    - At 95% the API refuses new photo and audio uploads (`storage_full`, with the reason in words).
    - Dashboard: **Storage** screen (bar, breakdown, errors, cleanup) and a Home card. Colours: the first warning is sand, from 85% ember (five colours only).
    - Cleanup: app content versions beyond the last 3 published, and Petra City logs older than 30 days. The owner confirms ("Yes, delete") before anything is deleted; each deletion goes to the change log. Emptied folders are removed too.
    - 5 new tests (229 in all). Tried locally: measuring and the breakdown.
    - Deployed 2026-11-04 (database backed up first). Cron added: `45 3 * * *`, output to `~/petra-api/logs/storage-report.log`. First run by hand on the server: 7.5 s; 1,726 MB used (35% of 4.88 GB), matching cPanel's own 1.68 GB; 2 answers 503 and none 508 in the last 7 days. The 85% email has not been sent (not needed); a test email waits for Mohamad's yes.
- [x] **1.11 User guide page** in the dashboard, in English, with screenshots from the real dashboard (outline in `DASHBOARD_GUIDE.md`). (built 2026-11-04)
  - Guide screen (menu → Guide): 14 sections, from signing in to common mistakes, with 9 screenshots (`apps/dashboard/public/guide/`, WebP, about 200 KB in all). Texts are in the locale file.
  - Screenshots come from the live dashboard where they show no photos or private data, and from local test records otherwise. No email addresses, invitation links or account pages are shown.
  - The trail sections (import, describe, close) have their text; their screenshots wait for the first real trail, because the only trail so far is a private test walk.
  - The "coming soon" placeholder screen is gone: Storage and Guide are built.
  - Deployed 2026-11-04: the live Guide shows its 14 sections and all 9 screenshots load.
- [ ] **1.12 Recording trails in the field** (Q11), and external uptime monitoring for the API, if wanted (Q50).
  - [x] Uptime monitoring: UptimeRobot keyword monitor on `/api/health`, live since 2026-11-04.
  - [x] How to record a trail with OsmAnd (Q11): written in the dashboard Guide → "Recording a trail in the field" (2026-11-04).
  - [ ] Mohamad records the first real trails in the field (part of Gate 1). Then the Guide's trail screenshots are added.

**Gate 1:** Mohamad adds and publishes two trails and two places by himself, without help.
- **Approved by Mohamad on 2026-11-05** ("approved"), before the gate test: he chose to start Phase 2 now and to add and publish the two trails and two places alongside it.

---

## Phase 2 — Core app · approved 2026-11-05 (plan approved 2026-11-05)

Decisions (Mohamad, 2026-11-05): Android phone (Q13); bottom tabs **Home · Map · Explore · Trails · My Trip**, with Experiences and events and Services reached from Home, Explore and the map's layers; "Plan your day" left out of the first release; "Report an error" opens an email (Q33, address Q59); the Artistic image rule as in CLAUDE.md (Q38); images in batches in the Gemini app on his account.

Tasks:
- [x] **2.1 Foundation:** bottom tabs, screen layout, themes, fonts, shared components, all text through i18next. (built 2026-11-05)
  - Tabs Home · Map · Explore · Trails · My Trip (Lucide icons, outline, 2 px); Experiences and events and Services open from Home. Building blocks in `apps/mobile/src/ui` from the design tokens only; type sizes set once there. Dark or light follows the phone.
- [x] **2.2 Content on the phone:** read the manifest, download what changed into expo-sqlite, photos to the phone (audio on request), offline. (built 2026-11-05)
  - `apps/mobile/src/content`: the manifest address comes from `app.json` → `extra.manifestUrl` (the only address the app knows). On start, and when the app comes back after 15 minutes, it compares each file's SHA-256 and downloads only what changed into `content.db`; photos are saved under their fingerprint and removed when no longer used; audio waits until asked for. Offline, or on any error, the phone keeps what it has. My Trip shows the version and "Check for updates".
  - 4 new tests (the download plan). The Android bundle builds; tried on the phone by Mohamad: waiting.
- [x] **2.3 Place and trail pages** (layout approved, Q58), plus event, experience and service pages. (built 2026-11-05)
  - Place: photos swiped sideways ("Artistic image" on generated art), category, name, today's hours in Petra time, summary, audio guide (downloaded only when asked, then plays offline), Good to know (week's hours, tickets, official website), description, "Last verified", "Report an error" (an email to info@siqexperiance.com, Q59), Go at the bottom.
  - Trail: a drawing of the recorded route (closed parts dashed in ember) until the map comes with the development build (2.8); facts, closures, points along the way with distances, linked places, Go.
  - Event (when, in words, from what was entered; place; booking), experience (provider, length; booking), service (today's hours, notes). Booking opens the provider's page: no sales in the app.
  - Go shows that walking directions come with offline navigation (Phase 3).
  - The opening-hours and route-walking helpers moved to `packages/shared` (shared with the dashboard preview). The Android bundle builds; tried on the phone by Mohamad: waiting.
- [x] **2.4 Lists:** Explore, Trails cards, Experiences and events, Services. (built 2026-11-05)
  - Explore: filter chips by kind, large place cards (first photo, summary, today's hours). Trails: cards with facts, "Part closed now" (ember) and "A guide is needed". Experiences and events: today's events first, then the other events, then experiences by kind. Services: by kind with Lucide icons and today's hours.
- [x] **2.5 Home:** photo of the moment, active safety alert, today's events. (built 2026-11-05)
  - The home image changes with the hour in Petra (morning 05–15, sunset 15–19, night after); only approved images are used, so for now the approved sunset image shows all day, with its "Artistic image" label. Approved images reach the app with `pnpm images:app`. Today's events use `happensOn` (shared, tested): one-off dates or repeats, in Petra time.
- [x] **2.6 Search and My Trip:** offline search, favourites, downloaded content. (built 2026-11-05)
  - Search on Home and Explore: names, summaries, descriptions and notes, offline. A heart on every record page saves it to My Trip (on the phone only; no accounts). My Trip: favourites, and the content on the phone with "Check for updates".
- [x] **2.7 Splash and onboarding.** (built 2026-11-05)
  - Three screens on first launch (welcome, works without internet, walk with care), with Skip; the first uses the approved splash art, the others show the logo until their images are approved (2.9). The native splash stays the logo on black.
  - 3 new tests (236 in all). The Android bundle builds; tried on the phone by Mohamad: waiting.
- [x] **2.8 Map** (development build with EAS: Mohamad creates a free Expo account). (done 2026-11-05)
  - Expo account: **mohamadriyad** (Mohamad, 2026-11-05). App package name `com.siqexperiance.petracity` (Android and iOS): proposed, and permanent once the app is in Google Play.
  - Map tab (code done 2026-11-05): the approved map look (Q56) from the map file inside the app, copied once into the app's folder (MapLibre reads it in pieces). Layers as in SCOPE.md: landmarks, trails, services, food, places to stay, safe points (safe high ground from the path network), each switched on or off, each in a token colour. Tap a point or trail: its name and Open. "Show where I am": the map stays inside the district and says so when the visitor is outside it. "© OpenStreetMap contributors · Protomaps" always shown.
  - Trail page: the real map of the route (closed parts dashed in ember) in the test app; Expo Go keeps the drawing.
  - `pnpm map:app` writes the app's map styles and file list from `data/map` (run it after `pnpm map:build`). @maplibre/maplibre-react-native 11.5.0; build profiles in `apps/mobile/eas.json`. 5 new tests (241 in all).
  - [x] Development build on EAS (2026-11-05): project @mohamadriyad/petra-city, Android APK (profile `development`, build 1, 20 minutes, no queue). Signing key generated and kept by Expo. expo-doctor 20/20 after aligning the Expo packages with SDK 58.
  - [x] Installed on Mohamad's Android phone and the map tried (2026-11-05: "its good"). He found published places missing: the map read `lng`/`lat`, the pack gives `location` (fixed in 8d3a9f9, a test now uses a real pack record). Waiting: Mohamad sees The Treasury on the map after Reload.
  - [x] Decision (Mohamad, 2026-11-05): the map look stays as approved; OpenStreetMap "archaeological site" names stay hidden. Mohamad adds the sites he wants as places in the dashboard.
- [x] **2.9 Images** in batches, each approved by Mohamad. (all 28 approved, 2026-11-05)
  - Batch 1 (2026-11-05): onboarding-1, 2, 3, home-morning, home-night, 3 options each in the Gemini app, in `images/review.html`. Natural landscape only, so no "Artistic image" label (Mohamad). **Approved 2026-11-05:** splash B (replaces A), onboarding-1 C, onboarding-2 B, onboarding-3 C, home-morning A, home-night A; home-sunset C kept (it keeps its label). In the app since `pnpm images:app`; 21 slots still planned.
  - Batch 2 (2026-11-05): the 8 section covers, 2 options each (Mohamad), subjects confirmed by him; archaeological site = rock-cut façades (A), no label. **Approved 2026-11-05:** explore B, archaeological-site A, villages B, nature A, trails B, experiences B, services B, my-trip A; in the app. The app shows each cover at the top of its screen (Explore switches with the Archaeological site, Villages and Nature filters; Trails, Experiences and events, Services, My Trip), approved images only (`apps/mobile/src/ui/Cover.tsx`).
  - Batch 3 (2026-11-05): the last 13 images (7 experience moods, empty/offline/download screens, flood/heat/closure alerts), 2 options each; subjects written by Claude under the image rules at Mohamad's request ("do the rest"); Petra by Night checked against visitpetra.jo. **Approved 2026-11-05:** Petra by Night A, cooking A, Turkish bath B, Bedouin dinner A, horse riding A, craft A, SIQ A, empty A, offline B, download B, flood B, heat B, closure A. In the app as proposed: each experience page shows its type's picture; empty lists show the empty picture; the content notice shows the offline or download picture; a safety alert on Home shows its type's picture (`apps/mobile/src/ui/Art.tsx`). Chrome blocks repeated downloads from Gemini, so each file is downloaded from a fresh tab.

- [x] Splash screen and onboarding
- [x] Sections: Home, Map, Explore, Trails, Experiences and events, Services, My Trip (details in `SCOPE.md`)
- [x] Map: bundled PMTiles clipped to the district, with layers
- [x] Place page: photo gallery, description, audio, fact card, Go button, "Last verified", "Report an error"
- [x] Search
- [x] Favorites
- [x] Content updates: read `manifest.json` when online and download only what changed into expo-sqlite
- [x] Remaining images from `images/manifest.json`, generated and approved in batches (all 28 approved, 2026-11-05)
- [x] "Artistic image" label: none on any image (Mohamad, 2026-11-05, Q38); removed from Home, onboarding, place galleries and the dashboard preview

**Gate 2:** It looks premium and is easy to navigate.
- **Approved by Mohamad on 2026-11-05** ("approved"), after trying the app on his Android phone (test build).

---

## Phase 3 — Offline navigation · approved 2026-11-05 (plan approved 2026-11-05)

Plan (approved by Mohamad on 2026-11-05). Decisions: stroller routes use only segments marked "stroller OK" (Q60); an unrecorded step count may have steps (Q61); new point type "Exit" (Q62); closing reminder 90 minutes before (Q63); Mohamad draws the archaeological park boundary in the dashboard (Q44); the "my home" trail stays for testing (Q64).
- [x] **3.1 Route engine** (`packages/shared`): A* over the published path network; closed segments left out; three modes: shortest, fewer steps, stroller-friendly. Tests. (built 2026-11-05)
  - `packages/shared/src/routing.ts`: `buildGraph` / `graphFromPack`, `findRoute` (A*, costs compared in order: fewer steps = recorded steps, then segments without a recorded count, then length), `nearestNode`. Climb is summed in the walking direction, and left empty when a segment on the way has none. 7 tests.
  - Dashboard → **Route test** (`#/routes`): click two points, pick a mode, see distance, climb, recorded steps and segments without a step count. GET /network now carries each segment's figures and whether it is closed now (test added).
- [x] **3.2 Go:** from where the visitor is (or a chosen start) to a place or a trail; the route on the map; step-by-step directions built only from entered data (segment lengths, point names, recorded steps). Distances only, no walking times. (built 2026-11-05)
  - Go on a place, service or trail page opens the route screen: mode (shortest, fewer steps, stroller), start (where I am, or a place on the paths), distance, climb, recorded steps, the route on the map, and the directions.
  - Start: the visitor is snapped to the nearest point on any open segment and walks along it to the better end (`snapToNetwork`, `findRouteFrom`). A place, or the visitor, more than 150 m from the recorded paths gets no route (to be tuned in the Gate 3 field test).
  - Directions (`packages/shared/src/directions.ts`): turns only where three or more segments meet, worked out from the shapes 12 m before and after; stairs from recorded counts or a "stairs start" point; named points passed. 8 new tests (258 in all).
  - Not tried on a phone yet: the app server on the computer was stopped for low memory; in Expo Go, Go starts from a place only.
- [x] **3.3 Following the route:** position snapped to the path when GPS is weak; off-route warning and a new route; arrival. (built 2026-11-05)
  - Go → **Start**: the map fills the screen and follows the visitor; the panel shows the next instruction, its distance and the distance to the end; **Stop**.
  - `packages/shared/src/follow.ts`: each fix is matched to the route near the last match (a route that passes near itself does not jump). Shown on the route within 25 m or the fix's accuracy; off the route beyond 40 m and the accuracy for 3 fixes in a row, then **New route from here**; arrived within 20 m of the end. Starting values, to be tuned in the Gate 3 field test. 5 new tests (263 in all).
- [x] **3.4 Take me to the exit:** route to the nearest point marked "Exit". The reminder before closing time is dropped (Mohamad, 2026-11-05). (built 2026-11-05)
  - New point type **Exit** (Q62): migration `005_exit_points` (MySQL changes the column in place; SQLite rebuilds the table, test added). Dashboard: a point's type can be Exit.
  - App: Map tab → the door button (shown once exits are marked) → Go to the nearest exit in the chosen mode, from where the visitor is or a chosen place (`bestRoute`, test added).
- [x] **3.5 Download pack:** one button for everything offline (photos and audio guides), with its size. (built 2026-11-05)
  - My Trip → "For your visit offline": how many photos and audio guides are not on the phone yet and their size, and "Download everything (N MB)" with progress. A failed file stops the run; what is already on the phone is kept.
- ~~3.6 Outside the archaeological site: open the route in Google Maps or Apple Maps.~~ Dropped by Mohamad on 2026-11-05 ("i dont need this feature"); no park record or boundary.
- Gate 3 needs the main trail and the Monastery trail recorded in the field by Mohamad and published.

- [x] A* in `packages/shared`, with tests
- [x] 3 modes: shortest, fewer steps, stroller-friendly
- [x] Step-by-step directions
- [x] Snap to the trail when GPS is weak
- [x] Off-route warning
- [x] "Take me to the exit" (no closing-time reminder: dropped by Mohamad, 2026-11-05)
- [x] Download pack
- ~~Open Google Maps or Apple Maps outside the archaeological site~~ (dropped by Mohamad, 2026-11-05)

- **OpenStreetMap paths for Go** (after Gate 3, approved by Mohamad on 2026-11-05: "yes, use OpenStreetMap paths"): Go said the Treasury was "not on a recorded path", because only the test path at home was recorded. Go now also routes on OpenStreetMap's walking paths in the district, carried in the app (`pnpm paths:build`, `data/paths/osm-paths.json`: 7,768 points, 8,352 segments, 58 on stairways; OpenStreetMap data of 2026-11-05).
  - Recorded paths are preferred: an OpenStreetMap path counts 1.2 times its length.
  - A recorded point within 25 m of an OpenStreetMap path is joined to it.
  - A place's route ends at whichever path point within 150 m gives the best whole route, the walk off the paths counted 3 times. The nearest point alone gave a 2.3 km detour to the Theatre along a side path.
  - Every route says how much of it is on OpenStreetMap paths "not checked in the field"; the directions say where it goes onto them and back. A stairway mapped there is announced, without a count. They are never used for strollers.
  - Also fixed after the first test: maps stay north-up with a direction arrow (the map turned with GPS noise), and a GPS line shows accuracy and the age of the last fix.
  - To tune in the field: 25 m, 1.2, 3 and 150 m.

**Gate 3:** Mohamad field-tests the main trail and the Monastery trail in airplane mode.

- **Approved by Mohamad on 2026-11-05** ("approved for Gate 3"), before the field test: he records and tests the main trail and the Monastery trail alongside Phase 5, and anything the test finds is fixed then.

Field test (prepared 2026-11-05):
- **Before going:**
  1. Record the main trail and the Monastery trail on foot (a GPS recording, GPX), import each in the dashboard, describe the segments (steps, difficulty, shade, stroller OK) and the points (stairs start and end, water, toilets, first aid, safe high ground, **Exit**), and publish both trails.
  2. Install the **preview** build (standalone, everything inside: it works without the computer). Open it once online: My Trip → Check for updates, then **Download everything**.
  3. Optional: close one segment in the dashboard, to see the route go around it.
- **In Petra, airplane mode on** (GPS keeps working):
  1. Map: the dot follows you smoothly; the trails, places and services show; Show where I am keeps you in view.
  2. Go from where you stand to the Treasury and to the Monastery: the distances look right, the turns at junctions and the stairs match the ground.
  3. Start: the next instruction and its distance update as you walk; the dot stays on the path when GPS is weak.
  4. Step about 50 m off the route: the warning comes after a few seconds; New route from here works; the arrival message comes at the end.
  5. Fewer steps and Stroller-friendly give routes that make sense; the closed segment is avoided.
  6. From the Monastery: the door button → Take me to the exit.
- **Report:** a screenshot and a few words for anything wrong, and whether the starting distances feel right (on the route within 25 m; off the route beyond 40 m for 3 readings; arrived within 20 m; 150 m from the paths for a route at all).

---

## Phase 4 — Experiences and sources · dropped by Mohamad on 2026-11-05

Mohamad: "phase 4 i dont want it at all". No Viator tours, no live Tripadvisor ratings, no featured-business work; events, experiences, food, places to stay and services are entered in the dashboard as they are now (with their sources). The items below are kept for the record only.

- [ ] Verified events
- [ ] Viator tours
- [ ] Live Tripadvisor ratings
- [ ] Accommodation, food, and services inside the district

**Gate 4:** Every activity has a source and a verification date.

---

## Phase 5 — Safety and compass · dropped by Mohamad on 2026-11-05

Mohamad: "i dont want it at all". No push alerts, no SOS, no camera compass, no automatic audio guide; Q21 and Q23 closed as not needed. What stays: alerts published in the dashboard and shown in the app after its content update, and the safe high ground points on the map (Q22 still open: it blocks a release build until answered). The items below are kept for the record only.

- [ ] Free Firebase project for the FCM key only, and Expo Push set up
- [ ] Flood, heat, and closure alerts sent from the dashboard as instant push notifications
- [ ] Offline map of safe high ground, bundled in the app
- [ ] SOS sends coordinates by SMS
- ~~Closing-time reminder~~ (dropped by Mohamad on 2026-11-05, Phase 3)
- [ ] Camera compass pointing to the next node at each `ar_waypoint`
- [ ] Automatic audio guide
- ~~Day planner~~ (left out of the first release by Mohamad on 2026-11-05)

**Gate 5:** No open safety questions, and the compass is tested at 3 points.

---

## Phase 6 — Polish and release

### Mohamad's edits before Phase 6
- [x] **Map, Explore and Home redesign** (asked by Mohamad 2026-11-06; plan approved with Q65–Q71 the same day; branch `feat/map-explore-home`). Built 2026-11-06:
  - **Categories** (`apps/mobile/src/content/categories.ts`, tested): Archaeological Sites, Things To Do, Restaurants, Accommodation, Viewpoints, Transportation, Services, Offers, read from the existing content (DATA_MODEL.md → App categories).
  - **Map:** six filter pills at the bottom (one at a time; tap again for all), pins with the category's Lucide icon drawn by the map itself and tinted from the tokens (`pnpm map:pins` makes the images), no ratings (Q65). A pin opens a preview card in place of the pills: picture, X, heart, name, category, distance in a straight line once Show where I am is on, and open now from the entered hours (`openNow` in `packages/shared/src/hours.ts`, tested). Round buttons at the top: Show where I am, Layers (trails, safe points: Q71), the exit. Trail viewpoints show under Viewpoints and open their trail.
  - **Explore:** search at the top, then eight category cards (cover, icon, how many); each opens `/category/[key]` in the current card layout. The Experiences and Services screens became the Things To Do and Services pages.
  - **Home:** no search; Recommended for You (one card per category from what Mohamad ticks, Q67); the Offers card (Offers page: "No offers right now", Q66); today's events; Services.
  - **Dashboard:** a Recommended tick box on places, events, experiences and services (migration `006_recommended`, Q67, test added); place categories read Archaeological site, Viewpoint, Restaurant.
  - Tried: tests, types and lint pass (287 tests, with new ones for the categories, the pins, open now and the tick box); the Android bundle builds with the pin images; in the local dashboard (test database) the tick box saves and shows ticked, with no console errors. Not tried on a phone yet.
  - [x] Mohamad tried it on his phone (2026-11-06: "The UI updates look great!").
  - [x] Deployed 2026-11-06 with the next task (build of main `8d2b476`): migration 006 is live.
  - [ ] Covers for Restaurants, Accommodation, Transportation and Offers: an image batch for Mohamad's approval. Until then those cards show the icon only.
  - [x] Offers: data model and dashboard fields (Q66): done in the next task (Q75).
- [x] **Explore first, an Account tab, a dashboard menu that matches the app, and Offers** (asked by Mohamad 2026-11-06; plan approved with Q72–Q75 the same day; branch `feat/account-and-categories`). Built 2026-11-06:
  - **App tabs:** Explore (the first screen) · Map · Trails · My Trip · Account. Home is gone: Explore has search, safety alerts, Recommended for You, the Offers banner and the eight category cards, Offers before Services (Q72: the photo of the moment and today's events were left out; today's events are in Things To Do).
  - **Account:** Sign in / Create Account and the gold "Become a Service Provider in Petra" banner, both "Coming soon" with nothing to tap (Q73); Theme (phone setting, dark, light; saved on the phone); the content on this phone and Download everything (moved from My Trip, which keeps the saved places); app version and map credits.
  - The round gear seen on the phone is Expo's developer "Tools button" in the development build only, never in preview or store builds: switch it off in the developer menu → Tools button.
  - **Left to right only**, even on a phone set to Arabic: `expo-localization` with `supportsRTL: false` in `app.json` (from the first launch, in builds made from now on), and `I18nManager` in the app (the current development build, from its second launch).
  - **Dashboard menu:** APP CATEGORIES (the same eight pages as Explore, from the same rules in `packages/shared/src/categories.ts`; Things To Do has Experiences and Events tabs, Services has Services and Visitor centres tabs), MAP & NAVIGATION (Trails, Safety alerts, Villages & other places (Q74), Route test), RECORDS and SYSTEM unchanged. No table changed: pages filter places by category and services by type. Add on a page starts the record in its category. Home counts records per page.
  - **Offers** (Q75, migration `007_offers`): title, details, one restaurant or place to stay or one experience, first day (optional), last day (required). Published only while the provider is in the app and before the last day; the content pack leaves out ended offers; the app shows the ones on today (Petra date, works offline) on the Offers page, the Explore banner (how many) and the provider's page. Archive takes one out early.
  - Tried: tests, types and lint pass (302 tests, with new ones for the categories, the dashboard menu, offers in the API, the shared date rule and the app).
  - [ ] Mohamad tries the app (Reload in the development build: everything works except the first-launch LTR, which needs the next build) and the local or deployed dashboard.
  - [x] Deployed 2026-11-06 (merged as PRs #1 and #3; deploy build `e3ca6f4` of main `8d2b476`, database backed up first): `/api/health` → schema ok, migration `007_offers`; the live dashboard shows the new menu, with no console errors.
  - [ ] A new development or preview build (EAS), only when Mohamad asks: it carries `expo-localization` (LTR from the first launch).

### Accounts and marketplace (asked by Mohamad 2026-11-07: "start implementing Step 1 right away")
Mohamad's spec: accounts for visitors and service providers, provider approval, provider listings, bookings with a 20% platform commission (80% to the provider), native ratings and reviews, and a web app on the same backend. Split into steps. **The first public release waits until the marketplace is ready (Q76, 2026-11-07).** Rules that stay: browsing works offline without an account; the content pack is unchanged; Petra entry tickets stay link-only (CLAUDE.md → Never).
- **M1 — Accounts and provider onboarding** (Mohamad's Step 1)
  - [x] **M1.1 Accounts in the API** (2026-11-07, branch `feat/accounts-step1`, migration `008_accounts`): sign-up with a 6-digit code by email (10 minutes, 5 tries), sign-in, sign-out, forgot and reset password, change password, change name, delete the account. Sessions are random tokens kept in the phone's secure storage (only a hash on the server; 90 days without use, a year at most), separate from the dashboard's users and sessions. Passwords: bcrypt, at least 8 characters. Limits on sign-ins, sign-ups and codes. Nothing reveals whether an email has an account. Tests: 9 (323 in all). Locally, the codes are printed in the API's terminal.
  - [x] **M1.2 Provider applications** (2026-11-07, migration `009_providers`): text only (Mohamad, 2026-11-07: no licence or document upload): category (Driver / Transportation, Tour Guide, Restaurant, Accommodation, Things To Do), name or business name, phone, WhatsApp (optional), description, location in words. One per account; a rejected applicant changes the details and applies again; approved details stay as approved (changes come with M2). Dashboard **MARKETPLACE → Service Providers** (owner only): waiting (oldest first), approved and rejected; details with phone and WhatsApp links; Approve, Reject or Withdraw approval with a reason; the applicant gets an email and sees it in the app; the change log records it. The dashboard decides on the version it showed. No payout details (Q78). Tests: 3 more (329 in all); tried in the local dashboard (reject with a reason, then approve; no console errors).
  - [x] **M1.3 App** (2026-11-07): the Account tab as guest (Sign in, Create account, and the gold banner), signed in (profile, the gold banner or the application's status and reason) and, for an approved provider, the **Provider Mode** switch at the top (Provider Mode shows the business; listings come with M2). Screens: sign in, create an account, the email code, forgot password, account settings (name, password, sign out, delete the account), and the provider application. The token is kept in the phone's secure storage (`expo-secure-store`); the profile opens offline from what the phone saved. A build without that module says "Signing in needs the newest version of the app" instead of crashing. Typed, linted, and the Android bundle builds; not tried on a phone yet (needs the new build).
  - [x] Merged (PRs #4 and #5) and deployed 2026-11-07: deploy build `e33f40a` of main `040d406`, database backed up first; `MAIL_FROM="Petra City <info@siqexperiance.com>"` added to the server's `.env`; `/api/health` → schema ok, migration `009_providers`, `"mail": "ok"`.
  - [x] EAS development build started 2026-11-07 from main `040d406` (Android, profile `development`; carries `expo-secure-store` and `expo-localization`): [build dfb7e21e](https://expo.dev/accounts/mohamadriyad/projects/petra-city/builds/dfb7e21e-03d1-4446-b12a-941fb23c11d4).
  - [x] Mohamad tried M1.3 on his phone with the new development build and the live API (2026-11-07: "its work"): account with the emailed code, provider application, approval in the dashboard, Provider Mode.
  - [ ] M1.4 Google and Apple sign-in, once Mohamad has set up Google Cloud and Apple Developer sign-in (Apple requires Sign in with Apple whenever Google sign-in is offered). The accounts table already allows an account without a password.
  - [x] Legal texts finalised 2026-11-07 with Mohamad's values ([Terms of Use, Privacy Policy, Provider Agreement](https://claude.ai/artifact/GsFkghb9trB89eW29oxT7X); Q79).
  - [x] Mohamad, 2026-11-07: late cancellations and no-shows are not refunded and are paid out 80/20 as completed bookings, unless the listing says otherwise; rejected applications are kept **14 days** (not 90); the legal texts go into the app.
  - [x] **Legal texts in the app** (2026-11-07, migration `010_legal_consent`): `docs/legal/*.md` → `pnpm legal:build` → the app's Account → Legal screens (offline). Sign-up: "By creating an account, you agree to the Terms of Use and the Privacy Policy" (links); the provider application: "I am at least 18 years old, and I accept the Provider Agreement" (required). The API records the accepted version (`LEGAL_VERSION`, 2026-11-07) and time; the dashboard shows the provider's acceptance.
  - [x] **Rejected applications deleted 14 days after the rejection** (2026-11-07): the API checks hourly while in use, the weekly server job (`stale-check.cjs`) too; each deletion is in the change log.
  - [x] Merged (PR #7) and deployed 2026-11-07: deploy build `2aef5c2` of main `8848489`, database backed up first; `/api/health` → schema ok, migration `010_legal_consent`, `"mail": "ok"`.
  - [ ] The off-server backup copy (Phase 6) must be overwritten within 30 days, as the Privacy Policy says (the server keeps 14 daily dumps, OrangeHost 3 days).
  - [ ] Before accounts go public: the legal texts on the website too (M5); a delivery test of the code emails to Gmail (`MAIL_FROM` is set); account deletion also on the web (Google Play asks for a web page).
- **M2 — Provider listings and offers** (asked by Mohamad 2026-11-07; plan sent the same day, questions Q81–Q87 answered the same day). An approved provider, in Provider Mode, creates and edits their own listings and offers; each new listing or change waits in the dashboard until Mohamad approves and publishes it (or rejects it with a reason), while the app keeps the approved version (Q86). Listings use the existing content tables, so a published listing reaches the app's guide (and the offline content pack) like any record.
  - [x] **Sources and verification removed** (Q84, 2026-11-07): no RECORDS → Sources page, no "Source and verification" box on records or trail parts, no stale-record card or badges, no "Verified" line in the app; publishing, the content pack and `pnpm check:content` need no source. The columns stay in the database, optional and hidden. The weekly server job now only deletes old rejected applications.
  - [x] **Tour Guides, a ninth category** (Q82, 2026-11-07, migration `011_guided_tours`): a guide's tours are experiences of the kind "guided tour"; an Explore card, a map pill with a flag pin, and MENU → APP CATEGORIES → Tour Guides in the dashboard. Things To Do keeps the other experiences and the events; drivers stay under Transportation.
  - [x] **M2.1 Data and API** (2026-11-07, migration `012_provider_listings`): places, experiences, services and offers can belong to a provider (`provider_id`; deleting the account keeps the record, unowned); `review_note` (why Mohamad sent it back, for the provider); phone, WhatsApp, one price in JOD with its unit (kept in fils, Q83), a restaurant's price range in words, website and weekly hours on experiences (Q85); `created_by` may be empty (a provider's listing has no dashboard author). `/account/listings` and `/account/offers` (approved providers only, their own records only, revision checked): every new listing or change goes to review, a live version stays in the app (Q86); no source needed (Q84). What each category lists: restaurant and accommodation → places (pin needed), experience → experiences (cooking, Turkish bath, Bedouin dinner, horses, craft workshop: Q88), tour guide → guided tours, transport → transport services (no pin needed; such a service shows in the Transportation list, not on the map). Publishing or sending back emails the provider. Deleting a provider account takes their listings and offers off the app (archived, kept). Migration 012 can run again if MySQL stops halfway. Tests: 6 more.
  - [x] **M2.2 Dashboard** (2026-11-07): MARKETPLACE → **Listings to review** (owner only; every provider listing, offer or change waiting, oldest first), each opening its normal record page with a **Service provider** card (business; for the owner their phone, WhatsApp, email and application). Publish = approve; **Send back** asks for the reason the provider sees. Record forms gain phone, WhatsApp, website, price and unit, a price range and experiences' hours, so a dashboard save keeps what providers entered. Lists show "By <business>". Tried in the local dashboard (queue, provider card, price saved as 12500 fils, Send back box; no console errors).
  - [x] **M2.3 App, Provider Mode** (2026-11-07): Account → Provider Mode → **My listings and offers** (each with its state and the reason when not approved; loading, empty and error states); add or change a listing following the provider's category (pin chosen on the district map, only inside Petra District; contact; price; length; a simple week of hours, Q85); add or change an offer. Visitors see a listing's price and Call, WhatsApp and Website on place, experience and service pages. Typed, linted and unit-tested (4 more tests, 344 in all); not tried on a phone yet (the next development build, with M2.4).
  - [x] Merged (PRs #8 and #10; #9 was closed by GitHub when #8's branch was deleted, and reopened as #10), 2026-11-07.
  - [x] **Mohamad's changes of 2026-11-07** (on the M2 work):
    - **Q89, contact for Petra City only:** a provider's phone, WhatsApp and website are never in the content pack or the app (the app shows the price only); the dashboard keeps them. A phone number, link or email in a listing's text is refused when sent, and stops publishing. Privacy Policy and Provider Agreement updated (legal version `2026-11-07.2`).
    - **Q90, no archive:** statuses are draft, in review and published (migration `013_no_archive`; records archived until then are deleted). The owner deletes a record permanently after a second question, with what belongs only to it (a place's offers and links, an experience's offers, a trail's route list and the segments and points no other trail uses) and the photos nothing else uses (files too); its change-log lines go, one line says who deleted it. Removing a photo deletes it when unused. A replaced route or a removed trail point deletes unused segments and points. Deleting a provider account, or withdrawing an approval, deletes that provider's listings and offers.
    - **Q88, choice lists:** SYSTEM → Choice lists (migration `014_options`): open lists (experience, accommodation, restaurant and transport types, price units) take options of Mohamad's own; built-in lists are renamed and reordered. Forms in the dashboard and the app's Provider Mode use them; the content pack carries them (`options.json`).
    - **App visuals:** SYSTEM → App visuals (migration `015_photos_and_visuals`): Mohamad's photo for each category cover and the Trails and My Trip covers replaces the built-in image through the content pack (`visuals.json`).
  - [x] **M2.4 Photos from the phone** (Q81, 2026-11-07, migration `015_photos_and_visuals`): the provider picks a photo, the phone makes it at most 2048 px and WebP (`expo-image-picker`, `expo-image-manipulator`), and sends it; the change waits for review. Experiences and services have photos now, like places (dashboard, content pack, app pages). Typed, linted, tested (362 tests); the phone part needs the new development build.
  - [x] Merged (PR #11), 2026-11-07.
  - [x] Deployed 2026-11-07 (build `89fe541` of main `b837ecd`; database backed up first): `/api/health` shows migration `015_photos_and_visuals`, schema, database and mail ok.
  - [x] EAS development build from `main` (Q87), 2026-11-07: Android, build `e9df87a2` of `b837ecd` (with the image picker and image tools).
  - [x] Tried on a phone and in the dashboard, 2026-11-07, against a local test API:
    - **Live site:** read-only checks.
    - **Dashboard:** Chrome, every page.
    - **Phone:** the development build on an Android 15 emulator installed on `D:\Android`. Sign-up, applying, Provider Mode, a listing, photos from the system photo picker (3000×2000 shrunk to 2048×1365 WebP), removing a photo, the map pin.
    - **Fixed after the test** (PR #14):
      - Withdrawing an approval says first what it deletes, with counts, and after what was deleted.
      - Every photo of an experience or a service needs a description before publishing, as on places (photos stay optional there).
      - The change log words the M2 actions (choice lists, app visuals, a provider's changes from the app: "A provider").
      - Choice lists: Petra City's own experience kinds have no "Providers can choose it" box; a refusal shows in the option's row; the delete question no longer squeezes the row.
      - Photo texts on experiences and services no longer say "place".
      - A cover without a built-in image offers "Remove your photo".
      - A sent-back listing "needs a change" (email and app), not "was not approved".
      - The provider forms name the boxes to check next to the button ("Check above: Description.").
      - The local API watches only its own source (a fresh install restarted it mid-migration).
      - The guide no longer mentions Archive.
    - [x] Merged (PRs #13 and #14) and deployed, 2026-11-07:
      - Build `3e7a8c3` of main `e6fc44e`; the database was backed up first.
      - `/api/health` shows migration `015_photos_and_visuals`, with schema, database and mail ok.
      - The live dashboard is that build, with the fixes' words.
      - The deploy script's fresh-clone fix (#13) made this deploy continue GitHub's deploy branch.
- **M3 — Bookings, payments and the 80/20 split** (Steps 3.2, 2.2, 2.3): book and pay, booking codes the provider checks, the provider confirms; every booking records the price, the 20% commission and the provider's 80% (amounts in fils, 1 JOD = 1,000 fils); the provider's wallet; dashboard Bookings & Commissions and payouts. Before M3: a payment provider that serves a business in Jordan, an accountant's view on collecting payments for providers (invoices, tax), cancellation and refund rules, and moving the API off the shared plan (HOSTING.md → Migration plan, step 2).
- **M4 — Ratings and reviews** (Step 3.1): 1–5 stars and text from signed-in visitors on places, restaurants, accommodation, things to do and transportation; moderation in the dashboard; the rating badge on pins and cards once ratings exist.
- **M5 — Web app** (Step 4): the app on the web at petracity.siqexperiance.com, with the same API, accounts, content and bookings (sessions by secure cookie on the web).

### Account pages, provider workspace and dashboard (asked by Mohamad 2026-11-08; his choices made 2026-11-08; stage A approved 2026-11-08)
Mohamad asked for a premium Account area on the phone, more features modelled on the Viator Supplier Center, a step-by-step way for providers to add a listing, and a premium dashboard, all working together. Stage A is being built, one part at a time. The design is on the canvas [Petra City · Account pages](https://claude.ai/artifact/HArNJua4HJnZ1gP7ENUNFf): 35 screens on 4 pages (Choose the layout, Traveller, Provider, Dashboard). Mohamad edits the text in place and answers Q91–Q100 (questions 1–10 on the canvas). Names and numbers on the screens are samples.
- **Answered 2026-11-08** (on the canvas and in the chat): Provider Mode with its own tabs (Q91); all six provider features (Q92); calendar changes at once (Q93); 3 photos to send a listing (Q94); the public "Hosted by" card (Q95); the new listing fields now (Q96); no messages inside a booking (Q97); no push notifications and no Firebase, only Notifications in the app and email (Q98); all five traveller features and the photo of the moment as the Account header, as on the old Home (Q99); provider updates on Today, in Notifications and by email (Q100). Open: Q101 (Duplicate, needed for stage B only). Mohamad also confirmed who adds what: providers and he add Things To Do, Accommodation, Restaurant, Tour Guide, Driver / Transportation and Offers; Viewpoints, Services and the other categories are his only, as the app already works (`categories.ts` and the provider categories).
- **What Viator showed** (read-only tour of Mohamad's supplier account and of viator.com, 2026-11-08):
  - Supplier site: Dashboard (what needs you, quality, next payout), Bookings (9 statuses; Today, Tomorrow, Next 7 days), Products (quality badge; Improve, Manage, Clone), Availability (Sold out or Not operating, per day), Performance, Reviews (public replies), Finance (payouts, payout methods, tax form, invoices), Account (details, verification).
  - Create a product: 5 steps with a % bar and Save & exit (Basics, Product content, Schedules & pricing, Booking & tickets, Finish). The type chosen first changes the next questions; at least 3 photos to continue; live character counters; fixed lists for what is included; every accessibility question answered; the price and "Amount you will get paid" side by side; timing by start times, opening hours or a time agreed with the traveller; cut-off time, instant or manual confirmation, 24-hour cancellation; a 29 USD submission fee at the end. Petra City stays free to list and earns 20% only on bookings.
  - A test draft "TEST - Petra City research - do not publish" (5701002P9) is in Mohamad's Viator products for him to delete; nothing was submitted or paid.
  - Product pages for visitors: one template, with parts by type (a sample menu for food, an itinerary with "admission ticket not included" for tours, pickup points for transfers). Viator lists no hotels or restaurants as places.
- **Proposed stages.** Each starts with a short plan for approval, on its own branch, merged only when Mohamad says.
  - **A · no data change:** the Account tab redesign (the photo of the moment as header, as on the old Home (Q99), monogram, grouped settings, Walking preferences saved on the phone, Help & contact); Provider Mode with its own tabs (Q91); Today from the existing listings and offers; the listing editor in sections; the quality score (`packages/shared/src/quality.ts`, also shown in Listings to review); the provider application in 4 steps; the dashboard's new look (Marketplace first in the menu with counts, Home, Listings to review with a review panel, one page per provider).
  - **B · data changes, each approved first** (migration numbers read from `origin/main`; next is 016): drafts for provider listings and Add a listing in 5 steps (the `draft` status exists; the provider API and the review queue change), with 3 photos needed to send (Q94), no Duplicate (Q101, 2026-11-09); the calendar (`listing_availability`; a day's change applies at once, Q93); the business profile (fields on `providers`, reviewed like listings; the public "Hosted by" card, Q95); Notifications and Provider updates (`account_notifications`, `provider_updates`; updates also by email, Q100); the new listing fields (Q96: now).
  - **C · with M3:** bookings, booking codes and check-in, earnings and payouts, booking rules (cut-off time, confirmation, most guests, timing), no messages (Q97: "Email Petra City about this booking" instead), and no push notifications (Q98: Notifications in the app and email). Proposed 2026-11-09 in four parts; Mohamad answered Q104–Q110 on 2026-11-10 (Things To Do and Tour Guides first, then Transportation, then Accommodation and Restaurants; paying when booking; "Confirm instantly" allowed per listing; no answer in 24 hours cancels the booking; C1 and C2 now, without money; cPanel for now). Q102 (the payment company) is open; Q103 (the accountant) is answered in part on 2026-11-10 (no invoice to providers, no sales tax for now, the receipt as Claude recommended; whether SIQ's registration allows collecting for providers still to confirm); the screens missing from the canvas (booking a listing, the booking rules, the payout method) are drawn there for approval before each part:
    - [x] **C1 · Booking rules on listings** (plan approved 2026-11-10, PR #28, migration 020; Things To Do and Tour Guides first): the timing (set start times, or any time in the opening hours), book until (0–72 hours before the start), the most guests (1–99), "Confirm instantly" or the provider confirms within 24 hours, and the meeting point (the listing's pin and a line of words), in Add a listing (step 4 becomes "Price and booking") and Change a listing; needed to send such a listing, a change waits for review; the dashboard record's boxes and the review panel's "How it is booked" and "Meeting point" lines; visitors see "How booking works" on the listing page. Tested on the Android test phone (a draft through step 4, the start times in order, a wrong time, the steppers, the pin, the change to a live listing sent, published, the provider's notification, the visitor's card after a content update; light and dark). In Chrome: the record page's booking boxes with the listing's values, and the review panel's "How it is booked" line before and after a change (most guests 6 → 8); no console errors.
    - **C2 · Bookings without money** (proposed 2026-11-10 in three parts, each its own pull request; Mohamad answered Q111–Q118 the same day, all as recommended: the total per price unit, "Places at each time" so instant bookings never overbook, a start every 30 minutes in the opening hours, up to a year ahead, the provider sees "Sara M." and no contact, a provider may cancel with a reason, scanning the QR code with a new build, check-in without signal): **C2.1** booking a listing and My bookings (the bookings table, Book on a listing, the booking with its code and QR code, My bookings offline, cancelling, Notifications and emails, the switch that keeps it off for real visitors); **C2.2** Provider Mode → Bookings (to confirm, upcoming, past; confirm or decline, check-in, Today's "bookings to confirm", expiry after 24 hours); **C2.3** the dashboard's Bookings list. In full (a data change): Book on a listing (a day from the calendar, a time, guests, the total); confirmed at once when the listing says "Confirm instantly", otherwise by the provider within 24 hours, or cancelled automatically; the booking code and its QR code; My bookings with the codes offline and "Go to the meeting point"; Provider Mode → Bookings (to confirm, upcoming, past; confirm or decline within 24 hours); check-in by typing or scanning the code; cancelling under the 24-hour rule; each step in Notifications and by email; the dashboard's Bookings list. Every booking keeps the price, the 20% and the 80% in fils. Switched off for real visitors until C3 (Q109).
      - [x] **C2.1 · Booking a listing and My bookings** (plan approved 2026-11-10, PR #30, migration 021): **Places at each time** (for "any time in the opening hours": places for the whole day, Q112) in Add a listing, Change a listing and the dashboard (the record page and the review panel's booking line), needed to send such a listing; **Book** on the listing's page: a day from the calendar (today to a year ahead, Q114; a day marked sold out or not operating is crossed out), a start time with the places left (the listing's start times, or every 30 minutes in the opening hours, Q113; not later than "book until"), the guests (up to the most guests and the places left) and the total (Q111), then the check (when, guests, the meeting point, who hosts it, who confirms, the refund rule, the Terms of Use) and **Book**; confirmed at once with "Confirm instantly" (Q106), otherwise waiting for the provider until 24 hours after booking or the start, then expired (Q107); the booking: where it stands, the code ("PC-" and four characters) and its QR code, the details, "Email Petra City about this booking", **Cancel** (a full refund 24 hours or more before the start, otherwise none; recorded now, paid with C3) and "Go to the meeting point"; Account → **My bookings** (Upcoming and Past, saved on the phone so the codes show without signal); Notifications and emails to the visitor and the provider; a deleted listing's upcoming bookings are cancelled by Petra City with a full refund, a deleted visitor's under the refund rule. `BOOKINGS_OPEN` keeps booking off on the live server until payments (Q109); it is on in local development. Tested on the Android test phone (places sent from the phone and published in the dashboard; 2 guests at 10:00 confirmed at once with the code and QR code; the same time again showing 2 places left, the guests stopped at 2; the day marked not operating crossed out; My bookings and the booking with no connection; Go to the meeting point; cancelling with a full refund; the provider's "New booking" and "A visitor cancelled a booking"; the emails to both; the empty My bookings; light and dark) and in Chrome (the review panel's "4 places at each time").
      - [x] **C2.2 · Bookings in Provider Mode** (plan approved 2026-11-10, PR #31, no data change): a **Bookings** tab for Things To Do and Tour Guides (Today · Bookings · Calendar · Listings · Account) with how many wait for an answer: **To confirm** (Decline with a reason, or Confirm, within 24 hours, Q107), **Upcoming** (Today, Tomorrow, Next 7 days) and **Past**, a search by code or name, and **Check in a visitor** within thumb reach; a booking (where it stands, reply-by with the hours left, the listing, the visitor as "Sara M." with no contact (Q115), guests, meeting point, booked on, checked in; the total, Petra City's 20% and what the provider earns; "Email Petra City about this booking"; Confirm, Decline, Check in on its day, Cancel with a reason before it starts: a full refund, Q116); the reason (required, at most 300 characters, no phone numbers, links or emails, Q89), which the visitor reads in Notifications, by email and on the booking; check-in by the four characters after PC- or by scanning the QR code (Q117: `expo-camera`, scanning comes with the next development build), only for confirmed bookings on their day; without signal (Q118) the phone checks the code against the bookings it saved and sends the check-in later with its own time, and one that did not go through is shown once; Today's "N bookings to confirm"; the provider's booking notifications open the booking; the visitor sees the provider's reason and when they were checked in. Tested on the Android test phone (bookings confirmed from the list and from a booking; one declined and one cancelled with a reason, a phone number in the reason refused; check-in typed, again ("Already checked in"), with an unknown code and with a cancelled booking; a check-in without signal, sent when back online with its own time; a booking cancelled by the visitor while the provider had no signal, shown once; Today's row and the tab's count; a notification opening the booking; the visitor's reason and check-in time; light and dark). Scanning: the development build of 2026-11-11 (EAS, from `main`) has the camera; on the test phone the Scan button, the camera's permission and its picture work (the scan screen became its own screen, and a button label no longer loses its last word); reading a real QR code is checked on a phone.
      - [x] **C2.3 · The dashboard's Bookings list** (plan approved 2026-11-11, PR #33, migration 022; Q119 B, Q120 A, Q121 A, taken as recommended): **MARKETPLACE → Bookings** (owner only): this month by the booking's day (bookings, booked, Petra City's 20%, providers' 80%, counting the bookings that stand, labelled "booked" until payments, Q121); the days (all, today, tomorrow, next 7 days, this month) and where it stands, each with its count; a search by code (with or without "PC-"), visitor, listing or provider; the list (code, listing and provider, when, guests, total, 20%, status, with the hours left while waiting); one booking (the visitor's name and email for the owner, Q120; listing and provider links; meeting point; money as booked; history; **Cancel for Petra City** with a reason, asked once more: a full refund, both told in the app and by email, in the change log, Q119). The menu counts bookings not answered after 20 hours, Home shows them with this month's line, and a provider's page shows their bookings in numbers with how often they cancel the bookings they confirmed (Q116). Migration `022_petra_city_cancels` adds the provider's notification when Petra City cancels. Tested in Chrome on the local test data (the month's figures against the bookings, the filters and their counts, a search by code, a booking, cancelling one for Petra City, the change log line, Home, a provider's numbers and their filtered list, dark and light, phone width).
    - **C3 · Payments** with the provider chosen (Q102, Q103): paying when booking (Q105), refunds by the rules, receipts. The API stays on cPanel for now; the move is asked again before payments go live (Q110).
    - **C4 · Earnings and payouts:** the provider's Earnings and payout method (bank or CliQ, stored encrypted, Q78); the dashboard's weekly payouts with "Mark as paid" and statements.
  - **D · with M4:** reviews, public replies, reported reviews in the dashboard. Proposed 2026-11-11 (Mohamad: "reviews") in three parts, each its own plan, pull request and try-out; Mohamad answered Q122–Q125 the same day, all as recommended: a bookable listing is reviewed after a checked-in booking, restaurants, accommodation and transportation by any signed-in visitor once each, archaeological sites, viewpoints and services not at all; a review shows at once and reported ones are decided in the dashboard; the rating shows on cards and pins from the third review; the visitor's first name only. Already settled: 1–5 stars from signed-in visitors (M4); the Terms of Use §5 (reviews of places and providers the visitor used, honest, no insults, personal data or advertising; Petra City may refuse or remove a review and never changes what it says; the visitor keeps ownership); the Privacy Policy (shown with the first name or display name); no fake reviews (Provider Agreement); no copied ratings from other sites (Q65); deleting is permanent (Q90); no push (Q98). The canvas has the provider's Reviews (P11: the average, the stars in bars, All, Not replied, 1 to 3 stars, Reply publicly, Report) and a Reviews tile on the visitor's Account (T2); the visitor's and the dashboard's review screens are drawn there for approval before each part.
    - [x] **D1 · Writing and reading reviews** (plan approved 2026-11-11, PR #35, migration 023): a review is 1–5 stars and, if the visitor wants, up to 1,000 characters without phone numbers, links or emails (Q89); the visitor can change or delete it at any time, and deleting their account deletes their reviews. Who can review what (Q122) and when it shows (Q123). A listing's page shows its average, how many, the stars in bars and the reviews, newest first; the rating on cards and pins (Q124); the name shown (Q125). Account → **My reviews**. A checked-in booking offers "Write a review". The reviews travel with the content in a file of their own, refreshed with each content check like the calendar (B2), so they show without signal and the app never reads the database while touring. A provider never reviews their own listing (no fake reviews, Provider Agreement). Tested on the Android test phone (a restaurant reviewed, refused with a phone number or a link in the words, then changed; a Things To Do listing reviewed from My reviews and from a checked-in booking, marked "Booked through Petra City", with no words too; the average, the stars in bars (half stars for 3.5) and the rating on the card and the map's preview card from the third review; Show all; a review deleted, its booking waiting again; the empty My reviews; the restaurant's own provider refused next to the button; light and dark).
    - [x] **D2 · Replies and reports in Provider Mode** (plan approved 2026-11-11 with Q126 A, Q127 A, Q128 A; PR #36, migration 024; the canvas's P11, P11A and P11B): Provider Mode → Account → **Reviews** (the row says how many wait for a reply), for every provider category: the numbers of all their listings (the average and the stars in bars, with "Visitors see your rating from the third review" before then, Q124), All · Not replied · 1 to 3 stars, and each review (stars, month, the visitor's first name and the listing, "Booked through Petra City", the words, "Changed after your reply" when the visitor changed it after the reply); **Reply publicly** (one reply per review, up to 1,000 characters, no phone numbers, links or emails, Q89), shown at once under the review on the listing's page and in the visitor's My reviews as "Reply from" the provider's shown name; **Change my reply** (Save reply, Remove my reply: Q126); **Report** with a reason in the provider's own words (up to 500 characters, Q127): the review stays in the app and its card says "Reported · Petra City is checking it", one report at a time, until Mohamad decides in D3. "New review" to the provider in Notifications and by email, opening Reviews; "The provider replied" to the visitor in Notifications and by email for the first reply only (not a change, nor a reply written again after removing one), opening My reviews. Today shows "N reviews to reply to", opening Reviews on Not replied (Q128). Replies, changes, removals and reports are in the change log as the provider's. Migration `024_review_notifications` adds the two notification kinds and the "review" target; the reviews table is unchanged (023 has the reply and report columns). Tested on the Android test phone against the local API (a test restaurant with two reviews: Today's "2 reviews to reply to" opening Not replied; Reviews with the average from 2 reviews, the bars and the filters; a reply with an email refused in words, then posted; Change my reply filled in, Save reply, Remove my reply; a report with its reason, then "Reported" on the card without Report; the Account row's line; the provider's "New review" notifications opening Reviews; the visitor's "The provider replied" opening My reviews, and the reply under the review on the restaurant's page, the reported review still shown; a provider with no reviews: the empty state and "See your listings"; light and dark), and one email to each visitor, for the first reply only. Fixed after the test: Reply no longer promises the business name, since a reply shows as "Reply from the host" until the provider's business profile is published (the canvas's P11A says the same now).
    - [ ] **D3 · Reviews in the dashboard** (plan approved 2026-11-12 with Q129 A, Q130 A, Q131 A, Q132 A; migration 025; the canvas's DR1): MARKETPLACE → **Reviews** (owner only, `reviews.manage`): **Reported**, the reviews a provider reported, the oldest report first, each with the provider's reason, decided in place: **Keep it** (it stays in the app; the provider is told in Notifications and by email, Q129, and cannot report it again unless the visitor changes it, Q130) or **Remove…** with a reason the visitor reads in Notifications and by email (the review is deleted, Q90; the provider who reported it is told, Q129; the visitor may write a new one); **All reviews**, newest first, by stars (each with how many), listing, provider and a search (listing, provider, the visitor's first name, the words), each opening its own page, where any review can be removed the same way (Q131) and its provider's public reply removed with a reason the provider reads (Q132; the review stays). A decision is taken on the version shown: when the visitor changed the review (or the provider the reply) meanwhile, the dashboard says so and reads it again. The menu and Home's "Needs you" count the reported reviews waiting; a provider's page shows their average, how many reviews, how many they reported that wait, and opens their reviews. The change log shows each decision under the owner's name, on the listing, with the reason; a provider's replies and reports show as "A provider". The Guide has a Reviews section. In the app, the decisions reach people as four new notifications (your review was removed, with the reason, opening My reviews; the review you reported stays, or was removed; your reply was removed, with the reason, opening Reviews), and the provider's card says "Petra City checked this review and kept it" instead of Report until the visitor changes it. Migration `025_review_decisions` adds `reviews.report_kept_at` and the four notification kinds. Tried so far in Chrome on the local data (the menu's and Home's count; the reported review kept, with its notice and the provider's notification and email; a reply removed with a reason; the stars filter and its counts; a provider's numbers and their filtered list; the change log; the Guide; light theme) and on the Android test phone (the provider's two decision notifications, and the kept line on their card without Report). Fixed after: Keep it is the primary button; the provider's two decision notifications read in short; a removed review's or reply's reason shows whole in Notifications. Still to try: removing a review in Chrome and the visitor's notification on the phone; the provider's Report back after the visitor's change; the dashboard at phone width.
- [x] Mohamad answers Q91–Q100 (2026-11-08).
- [x] Mohamad answers Q101 (2026-11-09: Duplicate not needed).
- [x] A short plan for stage A, then approval (Mohamad, 2026-11-08: four parts, each its own pull request, tried before the next).
- [x] A1 · The Account tab (PR #17): the photo of the moment as header; the guest's way in or the visitor's card (monogram, member since, Edit); settings as rows (Theme and Walking preferences on their own screens, the content on this phone, Download everything); Help & contact (email Petra City, report a problem with the app's version, legal texts); a Legal screen; Account settings in the new look; Sign out on the tab too. Go starts every route with the walking choice. Tested on the Android test phone, light and dark, signed out, signed in and as a provider.
- [x] A2 · Provider Mode with its own tabs (PR #18): Today · Listings · Account (a restaurant also Offers; Calendar with stage B, Bookings with M3), opened at launch in the saved mode and left from Today or Account; Today (greeting, the business and how many listings are live, what needs the provider: sent back with the reason, offers ending within 7 days; what waits for review); Listings with filters, "Listings | Offers", each listing's photo, state and quality; the quality score in `packages/shared/src/quality.ts` (Q94; hours count for restaurants and Things To Do); the listing form in sections with the quality card and its tips. Tested on the Android test phone, light and dark.
- [x] A3 · Become a provider in 4 steps (PR #19): what you offer (each category with a line), your business, where you work and your phone, then the answers to check (each with Change) and the Provider Agreement; answers kept going back and forth, a refused answer opens its step; "Your application" (status, what happens next with the sent date, what was sent), opened after sending and from Account. The decision says "By email" until Notifications (stage B). A reusable step header for stage B's Add a listing. Tested on the Android test phone with a new local test account (a restaurant): applied, approved on the local server, then Provider Mode with the restaurant's Offers tab.
- [x] A4 · The dashboard's new look (PR #20): Marketplace first in the menu with what waits; Home's "Needs you" (listings and offers to review, applications to decide); Listings to review with a review panel beside the queue (what changed against the version in the app, photos before and now, the checks, the quality, Publish or Send back with a reason, the full record one link away); a provider's page lists their listings and offers with where each stands and its quality (server: `items` on GET /providers/:id, tested). Tested in Chrome on the local test data (publish, a change with its differences, send back), at phone width and in both themes. Stage A is done.
- **Stage B, proposed 2026-11-09** (four parts, each a data change with its own plan for approval, pull request and try-out; migrations from `origin/main`, the next is 024):
  - [x] B1 · Add a listing in 5 steps, with drafts and the new listing fields (Q94, Q96; plan approved and merged 2026-11-09, PR #22, migration 016): the basics, photos, details, price and hours, check and send, saved at every Continue ("Finish later"); a draft is the provider's alone (not in Listings to review, no Publish or Send back in the dashboard) and shows as "Not sent yet" in Listings and on Today, continuing at the step that still needs something; "Send for review" needs every field and 3 photos; the price step shows what the provider gets after the 20% commission; a change can be saved without sending ("Live · change not sent yet"). What's included and not included, languages, who can join (wheelchair users, strollers), from the open lists "What's included" and "Languages" (empty until Mohamad fills them), in the dashboard (record tick boxes, review panel) and on the app's listing pages. For development, the local API serves its content pack at /content and `EXPO_PUBLIC_MANIFEST_URL` points the test phone at it (DEV_SETUP). Tested on the Android test phone (Finish later, continue, 3 photos, send, publish, the visitor page, a change saved then sent; light and dark) and in Chrome.
  - [x] B2 · The calendar (Q93; plan approved 2026-11-09, migration 017): a Calendar tab in Provider Mode (Today · Calendar · Listings · Account; not for restaurants): pick a listing, the month (Sunday first, today to a year ahead), a day, then Available, Sold out or Not operating, with "Same for all my listings" and "Save this day"; it applies at once, without review, and is in the change log as the provider's. Phones get the days in the content pack's calendar file, refreshed with the manifest and no new version. A listing's page shows "Next 2 weeks" when one of those days is marked (sold out filled in gold, not operating outlined and crossed out). The dashboard's record page lists the next marked days. Deleting a listing deletes its days. Also: the change log now says when a provider started, saved or sent a listing (B1). Tested on the Android test phone (marking, all listings, back to available, the visitor's two weeks after a content update, a restaurant account without the tab; light and dark).
  - [x] B3 · The business profile and the "Hosted by" card (Q95; plan approved 2026-11-09, migration 018): in Provider Mode, Account → Business profile (cover photo and logo from the phone, the name shown to visitors, a short about with no phone numbers, links or emails, the languages they speak, what they offer, a preview of the card; Send for review, or save without sending), on Today when sent back or not started. Mohamad reviews it on the provider's page in the dashboard (what changed, the contact check, Publish or Send back with a reason, emailed), counted in the menu and on Home. Visitors see the "Hosted by" card on the provider's listings (it replaces the plain business name on Things To Do), opening their page (cover, logo, name, languages, about, their listings), offline from the content pack's hosts file. Withdrawing the approval or deleting the account deletes the profile and its photos. Tested on the Android test phone (a logo and cover with crop, send, publish in the dashboard, the card and the page, a change sent back with a reason on Today; light and dark) and in Chrome.
  - [x] B4 · Notifications and Provider updates (Q98, Q100; plan approved 2026-11-09, merged the same day, PR #25, migration 019): an inbox in the app, Account → **Notifications** (a bell with a dot on the Account tab, a row with how many are new, also on Provider Mode's Account): an application approved, not approved or withdrawn, a listing, offer or business profile live or sent back (with the reason), and Petra City's updates, newest first in Today and Earlier; opening one marks it read and opens what it is about; **Mark all as read**. No push and no Firebase (Q98): the phone reads the inbox when Account, Today or Notifications opens, and every decision still goes by email. In the dashboard, MARKETPLACE → **Provider updates**: a title, a message, who sees it (all providers or some categories, with how many), a preview, **Send to N providers**; providers see it on Today ("Updates from Petra City", the newest 3, opening the whole message), in Notifications and by email (Q100); the Sent list shows how many have seen each. Tested on the Android test phone (an update to Things To Do on Today and opened; a listing published and another sent back with a reason, in Notifications; opening one; Mark all as read; the bell's dot in Tourist Mode after an update to all providers; the empty inbox of an account with none; light and dark) and in Chrome (sending to one category and to all providers, Seen 1 of 1). Stage B is done.

### Phase 6 checklist
- [ ] Full design review
- [ ] Full consistency review of all images; store marketing graphics
- [ ] Performance and battery
- [ ] Privacy policy and permission texts
- [ ] Credits and legal notice in the app: "© OpenStreetMap contributors", and the Copernicus notice and liability sentence (Q57)
- [ ] Store pages
- [ ] TestFlight and Google Play Internal Testing with 10 visitors
- [ ] Last step: nightly off-server backups to Mohamad's OneDrive (rclone from the server, he authorises OneDrive once) (Q48)

**Gate 6:** Mohamad approves the public release.

---

## Phase 7 — Excellence
- [ ] Ground-anchored AR arrows (ARCore Geospatial, after testing coverage in Petra)
- [ ] "Window to the past" with SIQ models
- [ ] Local crafts market, ordering through WhatsApp
- [ ] Nabataean passport
- [ ] Arabic and other languages
- [ ] Visitor accounts, with ratings and reviews written in the app (Mohamad, 2026-11-06, Q65). This changes the "no visitor accounts" rule (CLAUDE.md, SCOPE.md) and the privacy policy when it comes.
