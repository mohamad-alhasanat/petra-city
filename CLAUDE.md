# Petra City — Project Rules

A premium, easy-to-use mobile app (Android + iOS) for visitors to **Petra District (لواء البتراء), Jordan, and only Petra District**, plus a web dashboard for content management.
Owner: Mohamad Riyad, founder of SIQ Experience.

## Every session starts with
1. Read this file.
2. Read `docs/PHASES.md` (current phase + checklist) and `docs/OPEN_QUESTIONS.md`.
3. Read whichever of these the task touches: `docs/SCOPE.md`, `docs/BRAND.md`, `docs/DATA_SOURCES.md`, `docs/DASHBOARD_GUIDE.md`.
4. Keep the docs current as work progresses: tick checkboxes, record answers with dates, log decisions.

## Language
- Talk to Mohamad in **Arabic**.
- Code, code comments, commit messages, and this file: **English**.
- `docs/*.md` are written in Arabic (technical identifiers stay in English).
- All UI strings go through i18next, Arabic (RTL) + English, from day one. Never hard-code UI strings.

## Working rules
- **Strict phases.** Work on the current phase only. Each phase ends with a gate; never start the next phase until Mohamad writes «موافق».
- **Plan before executing.** For every task, write a short plan: files to touch + what Mohamad will be able to try. Wait for approval of any change to architecture, data model, or design.
- **Invent nothing.** No hours, prices, numbers, distances, step counts, routes, or descriptions from your own knowledge.
  - Missing or unverifiable → add to `docs/OPEN_QUESTIONS.md` and ask Mohamad (max 10 questions per round).
  - Temporary content is marked `[TBD]`. `pnpm check:content` blocks any release build that contains it.
- **Provenance on every record:** `source`, `source_url`, `verified_by`, `last_verified`, `confidence` (`confirmed` | `needs_check`).
- **Trails come from the field only.** Stairs, climbs, and paths missing from Google are entered by Mohamad via the dashboard. Never auto-generate a trail's shape.
- **Brand by approval.** The logo and any color or font change are presented as options. Never choose on Mohamad's behalf.
- **Scope is Petra District.** Map, search, places, and events must lie inside `data/boundary/petra-district.geojson`. Reject or flag anything outside.
- **After every feature,** tell Mohamad how to try it in 3–5 steps, in Arabic.
- **Commit after every task** (Conventional Commits, English).
- **Secrets** live in `.env` (git-ignored) and EAS secrets. Never in the repo.

## Tech stack
- Monorepo: pnpm workspaces: `apps/mobile`, `apps/dashboard`, `packages/shared`.
- **Mobile** (`apps/mobile`): Expo (latest stable SDK) + Expo Router + TypeScript strict.
  - Map: MapLibre React Native with local OpenStreetMap tiles (PMTiles) clipped to the district boundary. Requires a development build (not Expo Go).
  - Local data: expo-sqlite, synced from Firebase when online.
  - expo-location, expo-sensors, expo-camera, expo-notifications, expo-image, react-native-reanimated.
  - i18n: i18next, Arabic (RTL) and English.
- **Dashboard** (`apps/dashboard`): React + Vite + TypeScript + MapLibre GL JS with a satellite layer.
- **Backend:** Firebase (Auth, Firestore, Storage, Cloud Functions).
- **Shared** (`packages/shared`): types, zod schemas, A* routing, boundary utilities.
- **Design tokens:** `brand/tokens.json` is the single source for colors, fonts, spacing, and radii. No literal values in components.

## Commands (planned in Phase 0, not implemented yet)
- `pnpm test`: all unit tests.
- `pnpm check:content`: fails if any published record contains `[TBD]`, has no source, or lies outside the district boundary. In release mode it also fails while any `[سلامة]` question in `docs/OPEN_QUESTIONS.md` is open.

## Data model (Firestore). Changes need Mohamad's approval.
- Collections: `places`, `trails`, `trail_nodes`, `trail_edges`, `amenities`, `events`, `activities`, `alerts`, `sources`, `content_versions`.
- Text fields: `{ ar, en }`.
- Coordinates: WGS84, `[lng, lat]`.
- Units: lengths and elevations in meters, durations in minutes.
- Status: `draft` → `in_review` → `published`. The app only ever loads `published`.
- Trail edge (segment): `length_m`, `ascent_m`, `descent_m`, `steps_count` (nullable), `difficulty` (`easy`|`moderate`|`hard`), `shade` (`none`|`partial`|`full`), `stroller_ok`, `open`, `notes`.
- Node types: `junction`, `stairs_start`, `stairs_end`, `viewpoint`, `water`, `toilet`, `first_aid`, `safe_high_ground`, `ar_waypoint`.
- Every record also carries the provenance fields listed above.

## Data sources (details in `docs/DATA_SOURCES.md`)
Priority, highest first: Mohamad's field recording → official sources (visitpetra.jo, pdtra.gov.jo, visitjordan.com) → licensed tour guide → OpenStreetMap → Viator Partner API → Tripadvisor Content API → Google Places.
On conflict, or when a fact exists only in an unofficial source: ask Mohamad.
Review each provider's current terms before implementing against it.

## UX non-negotiables (details in `docs/BRAND.md`)
RTL first · one primary action per screen · «انطلق» button within thumb reach · touch targets ≥ 44pt · WCAG AA contrast · large imagery, generous whitespace · tokens only.

## Repo layout
```
apps/mobile        Expo app
apps/dashboard     React + Vite dashboard
packages/shared    types, zod schemas, A* routing, boundary utils
brand/             tokens.json, siq/ (SIQ design-system sources), logo-concepts/
data/boundary/     petra-district.geojson
docs/              PHASES, OPEN_QUESTIONS, SCOPE, BRAND, DATA_SOURCES, DASHBOARD_GUIDE
```

## Never
- Copy text, photos, or reviews from other websites into our database, or scrape websites. Write facts in our own words with a link.
- Sell entry tickets in the app. Link to the official gateway only.
- Put API keys or secrets in the repo.
- Ship a release build containing `[TBD]` or with an open `[سلامة]` question.
- Invent any route or fact.

## Environment notes
- Dev machine: Windows 11, Node 26 (ships without corepack, so pnpm is installed via npm).
