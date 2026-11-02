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

### Plan (revised 2026-11-02, waiting for Mohamad's approval except 0.6)
- [ ] **0.1 Tooling:** install pnpm, shared strict `tsconfig`, ESLint and Prettier, Vitest for `pnpm test`.
- [ ] **0.2 App skeletons:**
  - `apps/mobile`: Expo SDK 58 + Expo Router + TypeScript strict + i18next (Arabic RTL first + English), one screen only.
  - `apps/dashboard`: React + Vite + TypeScript, one page only.
  - `apps/api`: Express + TypeScript with a `/api/health` endpoint and the database connection (ORM per Q31).
  - The real sections come in Phases 1 and 2.
- [ ] **0.3 Boundary:**
  - Download OSM relation 13376070 to `data/boundary/petra-district.geojson`, with provenance fields and `confidence: needs_check`.
  - Boundary utilities in `packages/shared` (is a point or shape inside the district?) with tests.
  - A map page showing the boundary, the seven areas as named in OSM, and which of them fall inside.
  - The Petra Archaeological Park boundary as a separate layer, if it exists in OSM.
- [ ] **0.4 Content check:** `pnpm check:content` fails on `[TBD]`, a record without a source, or a record outside the boundary. Release mode (`--release`) also fails while any [safety] question is open.
- [ ] **0.5 Hosting setup** (OrangeHost cPanel, through the browser; see `HOSTING.md`):
  - Read the Micro plan limits from cPanel (Q28).
  - MySQL database and user.
  - Node.js app (Setup Node.js App) serving `/api/health`.
  - Files folders.
  - HTTPS (SSL certificate).
  - Cloudflare in front (DNS changes only after approval).
  - Cron job for the daily MySQL backup.
- [ ] **0.6 Colors and fonts:**
  - [x] SIQ design system received and extracted to `brand/siq/source/`. (2026-11-02)
  - [x] `brand/tokens.json` as the single source: SIQ primitives + 3 candidate palettes (dark and light) + 3 Arabic type pairings. (2026-11-02)
  - [x] Automatic WCAG AA check: `node brand/scripts/build.mjs`. All 3 palettes pass in both modes. (2026-11-02)
  - [x] `brand/options.html` shows the palettes and pairings on sample screens. (2026-11-02)
  - [ ] Mohamad picks a palette (Q02) and an Arabic pairing (Q29).
  - [ ] Generate a TypeScript tokens file for the app and CSS variables for the dashboard from the chosen tokens; move the contrast check into `pnpm test`.
- [ ] **0.7 Logo** (needs the palette, fonts, Arabic name (Q05), and direction (Q04)):
  - 3 SVG concepts in `brand/logo-concepts/` + `preview.html` (light and dark, app icon at 1024 and 48 px, splash screen, name in Arabic and English).
  - Stop for Mohamad's choice → at most 2 revision rounds → export every Android and iOS size.

### Gate 0
- [ ] Logo approved
- [ ] Colors approved
- [ ] Fonts approved
- [ ] District boundary approved
- [ ] The API runs on the hosting (`/api/health` over HTTPS)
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
- [ ] "User guide" page in Arabic, with screenshots from the real dashboard
- [ ] "Record a trail" mode for editors inside the app (timing: Q11)

**Gate 1:** Mohamad adds and publishes two trails and two places by himself, without help.

---

## Phase 2 — Core app
- [ ] Splash screen and language choice
- [ ] Sections: Home, Map, Explore, Trails, Experiences and events, Services, My Trip (details in `SCOPE.md`)
- [ ] Map: bundled PMTiles clipped to the district, with layers
- [ ] Place page: photo gallery, description, audio, fact card, Go button, "Last verified", "Report an error"
- [ ] Search in Arabic and English
- [ ] Favorites
- [ ] Content updates: read `manifest.json` when online and download only what changed into expo-sqlite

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
- [ ] Performance and battery
- [ ] Privacy policy and permission texts
- [ ] Store pages in Arabic and English
- [ ] TestFlight and Google Play Internal Testing with 10 visitors

**Gate 6:** Mohamad approves the public release.

---

## Phase 7 — Excellence
- [ ] Ground-anchored AR arrows (ARCore Geospatial, after testing coverage in Petra)
- [ ] "Window to the past" with SIQ models
- [ ] Local crafts market, ordering through WhatsApp
- [ ] Nabataean passport
- [ ] More languages
