# Petra City — Project Rules

A premium, easy-to-use mobile app (Android + iOS) for visitors to **Petra District (لواء البتراء), Jordan, and only Petra District**, plus a web dashboard for content management.
Owner: Mohamad Riyad, founder of SIQ Experience.

## Every session starts with
1. Read this file.
2. Read `docs/PHASES.md` (current phase + checklist) and `docs/OPEN_QUESTIONS.md`.
3. Read whichever of these the task touches: `docs/SCOPE.md`, `docs/BRAND.md`, `docs/DATA_SOURCES.md`, `docs/HOSTING.md`, `docs/DASHBOARD_GUIDE.md`.
4. Keep the docs current as work progresses: tick checkboxes, record answers with dates, log decisions.

## Language
- Talk to Mohamad in **English**.
- Code, comments, commit messages, and all docs: **English**.
- Product UI (app and dashboard) is bilingual, Arabic (RTL) + English, via i18next from day one. Never hard-code UI strings. The in-dashboard user guide page is written in Arabic.

## Working rules
- **Strict phases.** Work on the current phase only. Each phase ends with a gate; never start the next phase until Mohamad writes "approved" («موافق»).
- **Plan before executing.** For every task, write a short plan: files to touch + what Mohamad will be able to try. Wait for approval of any change to architecture, data model, or design.
- **Invent nothing.** No hours, prices, numbers, distances, step counts, routes, or descriptions from your own knowledge.
  - Missing or unverifiable → add to `docs/OPEN_QUESTIONS.md` and ask Mohamad (max 10 questions per round).
  - Temporary content is marked `[TBD]`. `pnpm check:content` blocks any release build that contains it.
- **Provenance on every record:** `source`, `source_url`, `verified_by`, `last_verified`, `confidence` (`confirmed` | `needs_check`).
- **Trails come from the field only.** Stairs, climbs, and paths missing from Google are entered by Mohamad via the dashboard. Never auto-generate a trail's shape.
- **Brand by approval.** The logo and any color or font change are presented as options. Never choose on Mohamad's behalf.
- **Scope is Petra District.** Map, search, places, and events must lie inside `data/boundary/petra-district.geojson`. Reject or flag anything outside.
- **After every feature,** tell Mohamad how to try it in 3–5 steps.
- **Commit after every task** (Conventional Commits).
- **Secrets** live only in `.env` on the server (and local `.env`, git-ignored) and in EAS secrets. Never in the repo.

## Architecture
- **The visitor app never talks to the database while touring.** It works offline from:
  - a bundled base map (PMTiles clipped to the district, shipped inside the app, never downloaded from hosting),
  - a bundled safe-high-ground map,
  - a static **content pack** downloaded when online: it reads `content/manifest.json` and fetches only what changed in `content/v{n}/`.
- **Safety never depends on the hosting being up:** the safe-points map is in the app, and safety alerts arrive as push notifications.
- **The database serves the dashboard only:** drafts, review, sources, change log, alerts, editors.
- Hosting is OrangeHost cPanel (Micro plan). Details in `docs/HOSTING.md`.

## Tech stack
- Monorepo: pnpm workspaces: `apps/mobile`, `apps/dashboard`, `apps/api`, `packages/shared`.
- **Mobile** (`apps/mobile`): Expo (latest stable SDK) + Expo Router + TypeScript strict.
  - Map: MapLibre React Native with bundled OpenStreetMap PMTiles. Requires a development build (not Expo Go).
  - Local data: expo-sqlite, filled from the content pack.
  - expo-location, expo-sensors, expo-camera, expo-notifications, expo-image, react-native-reanimated.
  - i18n: i18next, Arabic (RTL) and English.
- **Dashboard** (`apps/dashboard`): React + Vite + TypeScript + MapLibre GL JS with a satellite layer. Built to static files, deployed to `public_html/admin`.
- **API** (`apps/api`): Node.js + Express, run by cPanel "Setup Node.js App".
  - MySQL (cPanel) via Prisma or Knex, with migrations (choice: Q31).
  - Auth inside the API: bcrypt + secure sessions or JWT, login rate limiting. Users are Mohamad and editors he invites. No visitor accounts.
  - Publishing builds the content pack. Sends push via the Expo Push service.
- **Files:** a folder on the hosting. Images as compressed WebP. Audio is an optional per-language download. Cloudflare (free) in front as CDN.
- **Scheduled jobs:** cPanel Cron: daily MySQL backup, weekly stale-records check.
- **Push:** Expo Push. Android needs an FCM key from a free Firebase project used for FCM only (no database, no storage).
- **Shared** (`packages/shared`): types, zod schemas, A* routing, boundary utilities.
- **Design tokens:** `brand/tokens.json` is the single source for colors, fonts, spacing, radii, and motion. No literal values in components.

## Commands
- `node brand/scripts/build.mjs`: validates `brand/tokens.json` (WCAG AA for every palette and mode) and syncs `brand/options.html`.
- Planned in Phase 0 (not implemented yet):
  - `pnpm test`: all unit tests.
  - `pnpm check:content`: fails if any published record contains `[TBD]`, has no source, or lies outside the district boundary. In release mode it also fails while any `[safety]` question in `docs/OPEN_QUESTIONS.md` is open.

## Data model (MySQL). Changes need Mohamad's approval.
- Tables: `places`, `trails`, `trail_nodes`, `trail_edges`, `amenities`, `events`, `activities`, `alerts`, `sources`, `content_versions`, `users`, `audit_log`.
- Text fields: `{ ar, en }`.
- Coordinates: WGS84, `[lng, lat]`.
- Units: lengths and elevations in meters, durations in minutes.
- Status: `draft` → `in_review` → `published`. Only `published` records enter the content pack.
- Trail edge (segment): `length_m`, `ascent_m`, `descent_m`, `steps_count` (nullable), `difficulty` (`easy`|`moderate`|`hard`), `shade` (`none`|`partial`|`full`), `stroller_ok`, `open`, `notes`.
- Node types: `junction`, `stairs_start`, `stairs_end`, `viewpoint`, `water`, `toilet`, `first_aid`, `safe_high_ground`, `ar_waypoint`.
- Every content record also carries the provenance fields listed above.

## Data sources (details in `docs/DATA_SOURCES.md`)
Priority, highest first: Mohamad's field recording → official sources (visitpetra.jo, pdtra.gov.jo, visitjordan.com) → licensed tour guide → OpenStreetMap → Viator Partner API → Tripadvisor Content API → Google Places.
On conflict, or when a fact exists only in an unofficial source: ask Mohamad.
Review each provider's current terms before implementing against it.

## UX non-negotiables (details in `docs/BRAND.md`)
RTL first · one primary action per screen · "Go" («انطلق») button within thumb reach · touch targets ≥ 44pt · WCAG AA contrast · large imagery, generous whitespace · tokens only.

## Browser automation (Claude in Chrome)
Do everything that can be done on the web yourself, through Mohamad's browser, instead of asking him to do it:
- **OrangeHost cPanel:** create the MySQL database and link its user, Setup Node.js App, Cron Jobs, SSL certificate, Git Version Control deploys, read error logs and fix the code.
- **Cloudflare:** add the domain, DNS and caching setup (any DNS change needs Mohamad's approval first).
- **Expo/EAS:** create the project, secret variables, follow builds.
- **Firebase Console:** the FCM-only project.
- **Google Play Console and App Store Connect:** fill in app pages, descriptions, and screenshots.
- **Testing:** the dashboard and the web build of the app; read console errors, then fix the code.
- **Research:** cross-check facts on visitpetra.jo, pdtra.gov.jo, Tripadvisor, Google Maps, and Viator. Cross-checking only: no copying, no bulk collection (follow `docs/DATA_SOURCES.md`).
- **OpenStreetMap:** download the Petra District boundary.

Stop and hand over to Mohamad for:
- Login pages, two-factor authentication, CAPTCHA.
- Any password, API key, or secret token. Mohamad types it into the field himself. Never repeat it in chat or write it to any file other than `.env`.
- Creating new accounts, any payment (e.g. Apple and Google Play fees), accepting terms or agreements.
- Any irreversible action: deleting files or databases, DNS changes, submitting the app for review or publishing it, sending messages or email.

How to work in the browser:
- Before each task: say what you will do and which sites you will open. After it: summarize what was done and where, with a screenshot when useful.
- Never upload `.env` files or keys through the browser. Deploy code with cPanel Git Version Control or FTP (browser uploads are limited to 10 MB at a time).
- If the browser connection drops, tell Mohamad to run `/chrome` and choose "Reconnect extension".

## Repo layout
```
apps/mobile        Expo app (visitor)
apps/dashboard     React + Vite dashboard (static build → public_html/admin)
apps/api           Node.js + Express API (cPanel Setup Node.js App)
packages/shared    types, zod schemas, A* routing, boundary utils
brand/             tokens.json, options.html, scripts/, siq/source/ (SIQ design system), logo-concepts/
data/boundary/     petra-district.geojson
docs/              PHASES, OPEN_QUESTIONS, SCOPE, BRAND, DATA_SOURCES, HOSTING, DASHBOARD_GUIDE
```

## Never
- Copy text, photos, or reviews from other websites into our database, or scrape websites. Write facts in our own words with a link.
- Sell entry tickets in the app. Link to the official gateway only.
- Put API keys, passwords, or secrets in the repo, in chat, or upload them through the browser.
- Ship a release build containing `[TBD]` or with an open `[safety]` question.
- Invent any route or fact.

## Environment notes
- Dev machine: Windows 11, Node 26 (ships without corepack, so pnpm is installed via npm).
