# Phases

> **Current phase: 0 — Identity and foundation**
>
> - Work on the current phase only.
> - Every phase ends with a gate. The next phase starts only after Mohamad writes "approved".
> - Every task: short plan → approval → build → commit → 3–5 steps to try it.

---

## Phase 0 — Identity and foundation · in progress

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
- [ ] Mohamad wrote "approved"

---

## Phase 1 — Dashboard and data
(Details for each item in `DASHBOARD_GUIDE.md`)
- [ ] MySQL schema and migrations for all tables, with types and zod schemas in `packages/shared`
- [ ] Login in the API for Mohamad and invited editors (bcrypt, secure sessions or JWT, login rate limit)
- [ ] Trail editor: import GPX/KML, or draw on satellite imagery
- [ ] "Clean trail": remove GPS jumps, split the trail at junctions
- [ ] Drag points to correct them, tag nodes, fill in each segment's data
- [ ] Link trails to places, and "Preview in app" with a test of the Go button
- [ ] Editors for places, events, services, and alerts
- [ ] Temporarily close a segment, with a reason
- [ ] Change log (`audit_log`), and export as GeoJSON and JSON
- [ ] Refuse to publish anything outside the boundary, without a source, or containing `[TBD]`
- [ ] Publishing builds the content pack (`content/v{n}/` + `manifest.json`) automatically
- [ ] Weekly cron job lists stale records in the dashboard (over 90 days; events over 30 days)
- [ ] Dashboard deployed as static files to `public_html/admin`
- [ ] "User guide" page in English, with screenshots from the real dashboard
- [ ] "Record a trail" mode for editors inside the app (timing: Q11)
- [ ] Login uses `bcryptjs` (pure JavaScript, no native build on the server)
- [ ] Storage monitoring (see `HOSTING.md` → Storage monitoring):
  - Daily cron job: sizes of content packs, images, audio, logs, backups; MySQL size from `information_schema`; account total → `storage_usage` table with the date. Quota from `STORAGE_QUOTA_BYTES`.
  - Dashboard home card: progress bar with percentage and breakdown (content, images, audio, database, logs, backups, SIQ website + other).
  - Thresholds: 70% yellow; 85% red plus an email (Q47); 95% blocks new uploads with a clear message.
  - Cleanup suggestions: pack versions beyond the last 3, logs older than 30 days; nothing is deleted before Mohamad confirms; deletions go to `audit_log`.
  - Keep only the last 3 content pack versions.
  - 503 and 508 errors over the last 7 days, counted daily from the raw access log, shown in the same card.
- [ ] External uptime monitoring for the API, if wanted (Q50)

**Gate 1:** Mohamad adds and publishes two trails and two places by himself, without help.

---

## Phase 2 — Core app
- [ ] Splash screen and onboarding
- [ ] Sections: Home, Map, Explore, Trails, Experiences and events, Services, My Trip (details in `SCOPE.md`)
- [ ] Map: bundled PMTiles clipped to the district, with layers
- [ ] Place page: photo gallery, description, audio, fact card, Go button, "Last verified", "Report an error"
- [ ] Search
- [ ] Favorites
- [ ] Content updates: read `manifest.json` when online and download only what changed into expo-sqlite
- [ ] Remaining images from `images/manifest.json`, generated and approved in batches
- [ ] "Artistic image" label on generated images of real landmarks (scope: Q38)

**Gate 2:** It looks premium and is easy to navigate.

---

## Phase 3 — Offline navigation
- [ ] A* in `packages/shared`, with tests
- [ ] 3 modes: shortest, fewer steps, stroller-friendly
- [ ] Step-by-step directions
- [ ] Snap to the trail when GPS is weak
- [ ] Off-route warning
- [ ] "Take me to the exit" before closing time
- [ ] Download pack
- [ ] Open Google Maps or Apple Maps outside the archaeological site

**Gate 3:** Mohamad field-tests the main trail and the Monastery trail in airplane mode.

---

## Phase 4 — Experiences and sources
- [ ] Verified events
- [ ] Viator tours
- [ ] Live Tripadvisor ratings
- [ ] Accommodation, food, and services inside the district

**Gate 4:** Every activity has a source and a verification date.

---

## Phase 5 — Safety and compass
- [ ] Free Firebase project for the FCM key only, and Expo Push set up
- [ ] Flood, heat, and closure alerts sent from the dashboard as instant push notifications
- [ ] Offline map of safe high ground, bundled in the app
- [ ] SOS sends coordinates by SMS
- [ ] Closing-time reminder
- [ ] Camera compass pointing to the next node at each `ar_waypoint`
- [ ] Automatic audio guide
- [ ] Day planner

**Gate 5:** No open safety questions, and the compass is tested at 3 points.

---

## Phase 6 — Polish and release
- [ ] Full design review
- [ ] Full consistency review of all images; store marketing graphics
- [ ] Performance and battery
- [ ] Privacy policy and permission texts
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
