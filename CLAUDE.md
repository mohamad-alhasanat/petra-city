# Petra City — Project Rules

A premium, easy-to-use mobile app (Android + iOS) for visitors to **Petra District, Jordan, and only Petra District**, plus a web dashboard for content management.
Owner: Mohamad Riyad, founder of SIQ Experience.

## Every session starts with
1. Get the latest work: `git status`, `git fetch`; on `main` run `git pull --ff-only`, on a task branch `git rebase origin/main`. Two accounts work on this repo (see "Two accounts"). Then read this file (again, if the pull changed it).
2. Read `docs/PHASES.md` (current phase + checklist) and `docs/OPEN_QUESTIONS.md`.
3. Read whichever of these the task touches: `docs/SCOPE.md`, `docs/BRAND.md`, `docs/IMAGE_STYLE.md`, `docs/DATA_SOURCES.md`, `docs/DATA_MODEL.md`, `docs/HOSTING.md`, `docs/DASHBOARD_GUIDE.md`, `docs/DEV_SETUP.md`.
4. Keep the docs current as work progresses: tick checkboxes, record answers with dates, log decisions.

## Language
- Talk to Mohamad in **English**. Code, comments, commit messages, and all docs: English.
- **The product is English only for now** (app, dashboard, dashboard user guide). Arabic may be added later.
  - All UI strings still go through i18next (English only), never hard-coded, so Arabic can be added without rewrites.
  - Use start/end layout properties (not left/right) so a future RTL version costs little.

## Working rules
- **Strict phases.** Work on the current phase only. Each phase ends with a gate; never start the next phase until Mohamad writes "approved".
- **Plan before executing.** For every task, write a short plan: files to touch + what Mohamad will be able to try. Wait for approval of any change to architecture, data model, or design.
- **Invent nothing.** No hours, prices, numbers, distances, step counts, routes, or descriptions from your own knowledge.
  - Missing or unverifiable → add to `docs/OPEN_QUESTIONS.md` and ask Mohamad (max 10 questions per round).
  - Temporary content is marked `[TBD]`. `pnpm check:content` blocks any release build that contains it.
- **No source tracking** (Mohamad, 2026-11-07, Q84): records carry no source, source link, verifier, verification date or confidence, in the dashboard or the app, and nothing requires them (publishing, the content pack, `pnpm check:content`). The old columns stay in the database, optional and hidden, so older values are kept. "Invent nothing" still holds: facts still come from Mohamad or a real source; they are just not recorded per record.
- **Trails come from the field only.** Stairs, climbs, and paths missing from Google are entered by Mohamad via the dashboard. Never auto-generate a trail's shape.
  - Routing (Go) also uses OpenStreetMap's walking paths where no recorded path goes (Mohamad, 2026-11-05): carried in the app (`data/paths/`), preferred less than recorded paths, never stroller-friendly, and always shown as "not checked in the field". They are never turned into trails.
- **Brand by approval.** The logo and any color or font change are presented as options. Never choose on Mohamad's behalf.
- **Five colors only:** `#000000`, `#1b1d26`, `#932207`, `#d45e22`, `#fac56e`, used the way siqexperiance.com uses them (see `docs/BRAND.md`), plus neutral white and greys. Dark theme by default, light theme available. Never show "by SIQ".
- **Scope is Petra District.** Map, search, places, and events must lie inside `data/boundary/petra-district.geojson`. Reject or flag anything outside.
  - Exception (Mohamad, 2026-11-18, Q158): a transport listing may name a pickup or drop-off outside the district (an airport, Amman, Aqaba…) as typed words. It never becomes a pin or appears on the map.
  - Changed for the new Driver (Mohamad, 2026-12-21/23, Q303, Q327; Stage H, design approved 2026-12-24): each route of a driver's listing has a meeting point and a drop-off point that the driver sets in words and as exact pins, anywhere in Jordan; visitors only see them and book. They appear only on that listing's own maps and its bookings, never as places on the Map tab or in search, and are checked against Jordan, not the district. Live since 2026-12-25; the Q158 rule above still covers transport listings that are not booked as rides (rentals, bus seats, luggage only).
- **After every feature,** tell Mohamad how to try it in 3–5 steps.
- **Commit after every task** (Conventional Commits). Stage files **by name** after reading `git status`: never `git add -A` or `git commit -a`, because Mohamad edits files at the same time and a secret can slip in. `pnpm test` fails if an example env file holds a secret or a private key is tracked.
- **Secrets** live only in `.env` on the server (and local `.env`, git-ignored) and in EAS secrets. Never in the repo. This includes `GEMINI_API_KEY`.

## Two accounts (Mohamad, 2026-11-06)
Mohamad works from two GitHub accounts, each in its own Windows user on the same PC, with its own clone and its own Claude Code session. Setup and the git commands: `docs/DEV_SETUP.md`.
- **Main account:** `mohamad-alhasanat` (repo owner), Windows user `moham`. **Second account:** a collaborator, another Windows user.
- **Active account:** the main account, from 2026-11-11 (before that, the second account from 2026-11-06). Mohamad changes this line when it changes.
- Approvals ("approved", gates, choices) always come from Mohamad, whichever account he uses.
- **Never two sessions in one folder.** Each account works only in its own clone.
- Claude Code's notes are per Windows user: Mohamad's working rules and the testing know-how both sessions need are in `docs/DEV_SETUP.md` → 8 (read it when starting on the other account).
- **The second account never pushes to `main`:** one branch per task (`feat/…`, `fix/…`, `docs/…`) from the latest `main`, then a pull request (`gh pr create`). It is merged only when Mohamad says so; then the session merges it (`gh pr merge --merge --delete-branch`) and pulls `main`. The main account may keep committing to `main`, after pulling it first.
- **Numbers that must not clash:** the next question number (`docs/OPEN_QUESTIONS.md`), the next migration number (`apps/api/src/migrations/NNN_*.ts`), and new image slot names (`images/manifest.json`). Read them from the latest `origin/main` just before taking one. If two branches still clash, the branch merged second renumbers. A migration that has been deployed is never renamed or edited.
- On a merge conflict in `docs/PHASES.md` or `docs/OPEN_QUESTIONS.md`, keep both accounts' lines.
- **Production work only from the active account:** deploying (`pnpm deploy:prepare`, pushing `deploy`, the cPanel step), EAS builds, EAS updates and store submissions, cPanel, Cloudflare, and the production database. Only from an up-to-date `main` with every task merged, and only when Mohamad asks.

## Images (details in `docs/IMAGE_STYLE.md`)
- Every app image is exclusive to Petra City. No internet or stock images.
- **App visuals** (Mohamad, 2026-11-07): the category covers, the Trails and My Trip covers, and the Account tab's morning, sunset and night photos (Q145 A, 2026-11-16) can be replaced from the dashboard (Settings → App visuals) with Mohamad's own photos; phones get them with the content pack, and the built-in image stays as the fallback.
- **AI-generated art** (Gemini / Nano Banana, `ai_generated: true`): splash, onboarding, home by time of day, section covers, experience moods, empty/offline/download states, alert illustrations, store marketing graphics.
- **Real photos only** (Mohamad's, or a provider's own photos of their own listing, reviewed before publishing: Q81, 2026-11-07): first gallery image of every place, node photos, service photos, store screenshots. Light and color correction only, and only after approval. Never add or remove any architectural or natural element.
- No "Artistic image" label is shown on any image (Mohamad, 2026-11-05, Q38). A generated image is still never used as a place's photo: a place's first photo is always a real photo (Mohamad's, or the provider's own for their listing, Q81). No AI note in the credits either (Mohamad, 2026-11-05).
- One fixed master style prompt for every request. No text inside images.
- Every image is tracked in `images/manifest.json`. No image is used in the app before its status is `approved`. At most 2 revision rounds per image.
- Never remove the SynthID watermark. Generated people are fictional, with accurate, respectful local dress and no stereotypes.

## Architecture
- **The visitor app never talks to the database while touring.** It works offline from:
  - a bundled base map (PMTiles clipped to the district, shipped inside the app, never downloaded from hosting),
    - Exception (Mohamad, 2026-12-24, Q330; Stage H): the street map of Jordan, for drivers' meeting and drop-off points outside the district, is our own PMTiles cut from the same OpenStreetMap build, kept on our hosting next to the content and read online, only on the driver's point picker and on a listing's or booking's own maps. Inside the district they still use the bundled map, offline.
  - a bundled safe-high-ground map,
  - a static **content pack** downloaded when online: it reads `content/manifest.json` and fetches only what changed in `content/v{n}/`.
- **Safety never depends on the hosting being up:** the safe-points map is in the app, and safety alerts arrive as push notifications.
- **The trip planner** (Stage G, Mohamad, 2026-12-10, Q279):
  - **How plans are made:** our own rules (`packages/shared/src/planner/`), run on the phone from the content pack, offline. No AI company, no running cost.
  - **What a plan may contain:** only published records. Its times, prices, places left, distances and climbs come from our data and shared functions; a card's reasons come from the record's own fields.
  - **Picks:** fit first, then the Petra City order; never paid placement (Q172).
  - **Booking:** a plan is booked and paid in one payment (Q278), and each booking keeps its own charge, receipt, refunds and payout.
  - **AI later:** it may be added on top only with Mohamad's approval and budget.
- **The database serves the dashboard** (drafts, review, sources, change log, alerts, editors) **and visitor accounts** (Mohamad, 2026-11-07: sign-in now; provider applications, bookings and reviews later). Browsing never needs it or an account.
- **The server only receives finished files.** Never process images or audio on the server; convert and compress them locally.
- **Only the built API is deployed** (one bundled file): never the repo or development `node_modules`. Pure-JavaScript libraries only (e.g. `bcryptjs`, not `bcrypt`).
- **Nothing is tied to this host:** files go through the API's storage layer (`STORAGE_DRIVER`: `local` now, `s3` ready); every file URL is built from `CONTENT_BASE_URL`, never a hard-coded hostname; MySQL only through Knex migrations, no host-specific features.
- **Never delete files or data without Mohamad's confirmation** (cleanup suggestions in the dashboard need a confirm click).
- **No archive (Mohamad, 2026-11-07, Q90):** deleting is permanent, everywhere: the record leaves the database with what belongs only to it, and its photos once nothing else uses them (their files too). The dashboard asks once more before it deletes. A provider deleting their account, or Mohamad withdrawing an approval, deletes that provider's listings and offers.
- **A provider's contact stays with Petra City (Q89; changed by Mohamad 2026-11-29, C4):** the phone, WhatsApp and website on a provider's application and listings are never shown to visitors and never enter the content pack; visitors book in the app. A listing's text with a phone number, link or email cannot be sent or published. Only the provider's **phone for visitors** (required before their listings take bookings), with the visitor's name and phone, is shared, through a confirmed booking (never a listing or the content pack), once its free cancellation has ended (at confirmation for non-refundable bookings and bookings made after that time), until 3 days after the service ends; hidden at once if the booking is cancelled.
- **Choice lists (Q88):** every dropdown's options live in the `options` table, edited in the dashboard (Settings → Choice lists). Never hard-code a new option in the code; built-in values the app relies on stay in `packages/shared/src/options.ts`.
- Hosting is OrangeHost cPanel (Micro plan): 4.88 GB disk shared with the SIQ website, 1 GB RAM, Node.js 20. Risks, monitoring and the migration plan are in `docs/HOSTING.md`.

## Tech stack
- Monorepo: pnpm workspaces: `apps/mobile`, `apps/dashboard`, `apps/api`, `packages/shared`.
- **Mobile** (`apps/mobile`): Expo (latest stable SDK) + Expo Router + TypeScript strict.
  - Map: MapLibre React Native with bundled OpenStreetMap PMTiles. Requires a development build (not Expo Go).
  - Local data: expo-sqlite, filled from the content pack.
  - expo-location, expo-sensors, expo-camera, expo-notifications, expo-image, react-native-reanimated.
  - i18n: i18next, English only for now.
- **Dashboard** (`apps/dashboard`): React + Vite + TypeScript + MapLibre GL JS on the OpenStreetMap base map (no satellite imagery, Q54). Built to static files, deployed to `public_html/admin`.
- **API** (`apps/api`): Node.js + Express, run by cPanel "Setup Node.js App".
  - MySQL (cPanel) via Prisma or Knex, with migrations (choice: Q31).
  - Auth inside the API: bcrypt + secure sessions, login rate limiting. Dashboard users are Mohamad and editors he invites.
  - Visitor accounts (2026-11-07, step M1.1): separate tables (`accounts`, `account_sessions`, `account_codes`, `account_attempts`), random bearer tokens kept in the phone's secure storage (only hashes stored), 6-digit email codes (`MAIL_FROM`), at least 8-character passwords. They never open the dashboard.
  - Google sign-in (M1.4, 2026-12-02, Q269–Q275): the app sends Google's ID token, the API checks it with `jose` against `GOOGLE_CLIENT_IDS` and links the account by `google_sub`. Android only until Sign in with Apple is added (the App Store requires it next to Google).
  - Publishing builds the content pack. Sends push via the Expo Push service.
- **Files:** a folder on the hosting. Images as compressed WebP. Audio is an optional download. Cloudflare (free) in front as CDN.
- **Scheduled jobs:** cPanel Cron: daily MySQL backup, weekly stale-records check.
- **Push:** Expo Push. Android needs an FCM key from a free Firebase project used for FCM only (no database, no storage).
- **Images:** generated in the Gemini app (gemini.google.com) through Claude in Chrome on Mohamad's account. Drafts go to `images/drafts/` (git-ignored). The Gemini API (`@google/genai`) is an option for large batches later.
- **Shared** (`packages/shared`): types, zod schemas, A* routing, boundary utilities.
- **Design tokens:** `brand/tokens.json` is the single source for colors, fonts, spacing, radii, and motion. No literal values in components.
- **Icons:** Lucide, outline, 2px stroke (same set as siqexperiance.com; proposal).

## Commands
- `node brand/scripts/build.mjs`: validates `brand/tokens.json` (WCAG AA for every contrast rule) and syncs `brand/preview.html`.
- `node scripts/images/build-review.mjs`: syncs `images/review.html` from `images/manifest.json` after each image batch.
- `pnpm test` (Vitest), `pnpm typecheck`, `pnpm lint` (ESLint), `pnpm format` / `pnpm format:check` (Prettier; Markdown docs are formatted by hand).
- `pnpm brand`: rebuilds the color preview, the token files for the apps, and the final logo files and icon exports (`brand/logo/`, copied into `apps/mobile/assets/`).
- Apps: `pnpm --filter @petra-city/mobile start` (Expo), `pnpm --filter @petra-city/dashboard dev`, `pnpm --filter @petra-city/api dev`; `build` in the dashboard and API.
  - Without MySQL settings in `apps/api/.env`, the dev API uses a local SQLite file (`apps/api/.data/`, git-ignored) and prints a local setup code. Tests use in-memory SQLite (`node:sqlite`), so they need no MySQL.
- `pnpm check:content`: fails if any published record in `data/content/` contains `[TBD]`, or has a coordinate outside the district boundary.
- `pnpm check:release`: the same, plus fails while the boundary is unconfirmed or any `[safety]` question in `docs/OPEN_QUESTIONS.md` is open. Every release build runs it.
- Deploy: `pnpm deploy:prepare` → `git push origin main deploy` → in cPanel → Terminal (browser): `cd ~/petra-deploy && git fetch --depth 1 origin deploy && git reset --hard origin/deploy && sh deploy.sh` → check `/api/health`. (Direct SSH into the server is blocked; see `docs/HOSTING.md` → Deploying.) When the app's code changed, send it to the preview app on Mohamad's phone: `eas update --channel preview` from a fresh clone of `main` (`docs/DEV_SETUP.md` → 3).
- `pnpm boundary:fetch` / `pnpm boundary:preview`: re-download the OSM boundary (resets it to `needs_check`) / rebuild the boundary map. After an approved boundary change, `node scripts/boundary/write-shared.ts` copies it into `packages/shared` (a test fails until it matches).
- `pnpm paths:build`: re-download OpenStreetMap's walking paths in the district into `data/paths/osm-paths.json` (Overpass; `--input <file>` builds from a saved response), with ascent and descent from the elevation file. The app carries the file; rebuild the app after it changes.
- `pnpm elevation:build`: re-cut the district elevation file (`data/elevation/`, Copernicus GLO-30, Q57) used for trail ascent and descent.
- `pnpm map:build`: re-cut our district base map (`data/map/`: PMTiles, label fonts, `map.json` provenance) from the latest Protomaps OpenStreetMap build. Needs the `pmtiles` tool (`%LOCALAPPDATA%/petra-city/tools/go-pmtiles/pmtiles.exe`, or `PMTILES_BIN`).
- `pnpm map:app`: after `pnpm map:build`, rewrites the app's map styles and map file list (`apps/mobile/src/map/`).
- `pnpm map:jordan` (Stage H): cuts our street map of Jordan into `data/map-jordan/` (about 51 MB, kept out of main; `--local` copies it into the local API for testing). `pnpm deploy:prepare` needs it and puts it on the server in `content/map/` (`docs/HOSTING.md` → The street map of Jordan). `node scripts/boundary/jordan.ts` re-downloads Jordan's outline (`data/boundary/jordan.geojson`, also copied into `packages/shared`).
- `pnpm map:pins`: draws the map's pin icons (Lucide, as tintable SDF images) into `apps/mobile/assets/map-pins/` and writes `apps/mobile/src/map/pins.generated.ts`. Run it after changing the glyph list in `scripts/map/pins.ts`.
- `pnpm images:app`: copies the approved AI images into the app (`apps/mobile/assets/images/`).
- `pnpm legal:build`: copies the legal texts (`docs/legal/*.md`: Terms of Use, Privacy Policy, Provider Agreement) into `packages/shared/src/legal.generated.ts` for the app. After a change to a text, run it and raise `LEGAL_VERSION` in `packages/shared/src/legal.ts`.

## Data model (MySQL). Changes need Mohamad's approval. Full proposal: `docs/DATA_MODEL.md`.
- Tables: `places`, `trails`, `trail_nodes`, `trail_edges`, `amenities`, `events`, `activities`, `alerts`, `sources`, `content_versions`, `users`, `audit_log`, `storage_usage` (Phase 1); `offers` (Q75, 2026-11-06); visitor accounts: `accounts`, `account_sessions`, `account_codes`, `account_attempts`, and service-provider applications `providers` (2026-11-07); `provider_documents` (Stage F6, 2026-11-20: licence documents, seen only by Mohamad, Q162, Q173, Q202–Q211); `options` (Q88), `app_visuals`, `activity_media`, `amenity_media` (2026-11-07); `safe_points` (Q139, approved 2026-11-16); `payments` (Part 6, approved 2026-11-17: charges and refunds with their receipts; the sandbox until the real payment company, Q102); `stay_nights`, `room_nights` (Stage F9, approved 2026-11-26: the rooms each stay takes and each place keeps back, night by night, Q230); `payout_details`, `payouts` (C4, approved 2026-11-29: providers' payout details, sealed with `PAYOUT_KEY`, and the payouts Petra City marks paid, Q246–Q268).
- The app's categories (Explore, map pills, Recommended) and the dashboard's menu come from one set of rules, `packages/shared/src/categories.ts`: change them there only.
- Text fields are localized objects; only `en` is filled for now (`ar` later). Proposal pending approval.
- Coordinates: WGS84, `[lng, lat]`.
- Units: lengths and elevations in meters, durations in minutes.
- Status: `draft` → `in_review` → `published`; no archive (Q90): deleting is permanent. Only published versions enter the content pack: each record's `published_data` copy (Q55), so a change to a published record waits as a draft while the app keeps the published version.
- Trail edge (segment): `length_m`, `ascent_m`, `descent_m`, `steps_count` (nullable), `difficulty` (`easy`|`moderate`|`hard`), `shade` (`none`|`partial`|`full`), `stroller_ok`, `open`, `notes`.
- Node types: `junction`, `stairs_start`, `stairs_end`, `viewpoint`, `water`, `toilet`, `first_aid`, `safe_high_ground`, `ar_waypoint`, `exit` (Q62, migration 005).

## Data sources (details in `docs/DATA_SOURCES.md`)
Where facts come from (no source is recorded per record, Q84). Priority, highest first: Mohamad's field recording → official sources (visitpetra.jo, pdtra.gov.jo, visitjordan.com) → licensed tour guide → OpenStreetMap → Viator Partner API → Tripadvisor Content API → Google Places.
On conflict, or when a fact exists only in an unofficial source: ask Mohamad.
Review each provider's current terms before implementing against it.
Weather (Stage G, Q281) comes from MET Norway's forecast:
- through our API only, cached until its `Expires` time;
- always with the credit "Based on data from MET Norway";
- never stored as content, and never a safety warning.

Ask about Petra's "Search Google for this" (Q277) only opens Google in the visitor's browser.

## UX non-negotiables (details in `docs/BRAND.md`)
Dark UI by default, light theme available · one primary action per screen · "Go" button within thumb reach · touch targets ≥ 44pt · WCAG AA contrast · large imagery, generous whitespace · tokens only.

## UI/UX and frontend standards (Mohamad, 2026-11-07)
Apply these on every new or changed screen, without being asked: the mobile app, the dashboard, and the web app (M5).
- **Brand tokens only, never a new palette.** The deep charcoal and obsidian backgrounds, warm gold accents, serif display headings (Cinzel), clean sans-serif body text (Arimo) and Lucide icons, all from `brand/tokens.json`. Never generic blue, purple or green UI colours, a framework's default theme, or an unapproved font.
- **Hierarchy and editorial taste.**
  - Generous whitespace and breathing room: no cramped cards, no cluttered borders.
  - At most 3–4 clear data points per card or row, so a screen can be scanned at a glance.
  - Subtle elevation, soft hairline borders and high-contrast type, not heavy drop shadows.
- **Touch and pointer targets.**
  - Every button, pill, toggle and input is at least 44×44 pt in the app and 48×48 px on the web, with clear pressed, hover and focus feedback.
  - Primary actions (Submit, Book Now, Approve, Save) are anchored or reachable without awkward scrolling (in the app: the screen's footer, within thumb reach).
- **Every state designed, no raw screens.** Each data-driven screen and form handles four states:
  - **Loading:** a clean skeleton or spinner in the dark theme.
  - **Empty:** a helpful message, an icon and a clear next action.
  - **Error:** human-readable words inline, never a raw server code.
  - **Populated / success.**

  Submit buttons are disabled while a request is in flight, so nothing is sent twice.
- **Platform-appropriate components.**
  - **Mobile app:** React Native / Expo primitives and the shared components in `apps/mobile/src/ui/` only. Never web-only DOM or Tailwind patterns.
  - **Dashboard and web app (M5):** accessible patterns in the manner of shadcn/ui and Anthropic's frontend layout principles: full keyboard navigation, visible focus rings, labelled controls, responsive grid breakpoints for phone, tablet and desktop browsers. Styled only with the Petra City dark-and-gold tokens. Adding a UI library itself (for example shadcn/ui with Tailwind) is an architecture change: ask first.

## Browser automation (Claude in Chrome)
Do everything that can be done on the web yourself, through Mohamad's browser, instead of asking him to do it:
- **OrangeHost cPanel:** create the MySQL database and link its user, Setup Node.js App, Cron Jobs, SSL certificate, Git Version Control deploys, read error logs and fix the code.
- **Cloudflare:** add the domain, DNS and caching setup (any DNS change needs Mohamad's approval first).
- **Expo/EAS:** create the project, secret variables, follow builds.
- **Firebase Console:** the FCM-only project.
- **Gemini app (gemini.google.com):** generate images with the master style prompt, download them, and record them in the manifest. Decline promotional offers.
- **Google AI Studio** (only if the API is used): open the API key and billing pages, then stop; Mohamad creates the key and enables billing himself.
- **Google Play Console and App Store Connect:** fill in app pages, descriptions, and screenshots.
- **Testing:** the dashboard and the web build of the app; read console errors, then fix the code.
- **Research:** cross-check facts on visitpetra.jo, pdtra.gov.jo, Tripadvisor, Google Maps, and Viator. Cross-checking only: no copying, no bulk collection (follow `docs/DATA_SOURCES.md`).
- **OpenStreetMap:** download the Petra District boundary.

Stop and hand over to Mohamad for:
- Login pages, two-factor authentication, CAPTCHA (except local testing, below).
- Any password, API key, or secret token. Mohamad types it into the field himself. Never repeat it in chat or write it to any file other than `.env`.
- **Local testing only (Mohamad, 2026-11-10):** Claude signs in itself on the local development servers (the dashboard at `http://localhost:5173/admin/`, the local API, and the development build on the Android test emulator) with the local test accounts in `apps/api/.data/local-test-login.txt` (git-ignored; local test database only). Never shown in chat. Never used on the live site, cPanel or any other service: every real password stays Mohamad's to type.
- Creating new accounts, any payment (e.g. Apple and Google Play fees, Gemini billing), accepting terms or agreements.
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
brand/             tokens.json, preview.html, scripts/, fonts/, logo/ (final logo + icon exports), siq/source/ (SIQ design system)
images/            manifest.json (AI image library), review.html, drafts/ (git-ignored)
scripts/images/    build-review.mjs
data/boundary/     petra-district.geojson
data/map/          petra-district.pmtiles, fonts/, map.json (our district base map, pnpm map:build)
data/elevation/    petra-district.bin, elevation.json (heights for ascent/descent, pnpm elevation:build)
data/paths/        osm-paths.json (OpenStreetMap walking paths for routing, pnpm paths:build)
docs/              PHASES, OPEN_QUESTIONS, SCOPE, BRAND, IMAGE_STYLE, DATA_SOURCES, HOSTING, DASHBOARD_GUIDE, DEV_SETUP
```

## Never
- Show a provider's phone, WhatsApp or website to visitors (Q89), apart from their phone for visitors on a booking, as the Q89 rule above says.
- Copy text, photos, or reviews from other websites into our database, or scrape websites. Write facts in our own words with a link.
- Use internet or stock images in the app, or present a generated image of a real landmark as a real photo.
- Sell Petra entry tickets on their own in the app. Link to the official gateway only. (Mohamad, 2026-11-18, Q161: a provider's tour may include the entry ticket in its own price, shown to visitors as "Petra entry ticket included"; since 2026-11-19, Q188, a Things To Do listing may too.)
- Let anyone pay to appear higher in a list (Q172): the order comes only from the published ranking and Mohamad's labelled picks.
- Put API keys, passwords, or secrets in the repo, in chat, or upload them through the browser.
- Ship a release build containing `[TBD]` or with an open `[safety]` question.
- Invent any route or fact.

## Environment notes
- Dev machine: Windows 11, Node 26 (ships without corepack, so pnpm is installed via npm). Two Windows users work on it; pnpm, eas-cli, the Android SDK, the pmtiles tool, SSH keys and the Chrome profile are per user (`docs/DEV_SETUP.md`). Node 26 runs `.ts` scripts directly (type stripping), so repo scripts can be TypeScript; imports use explicit `.ts` extensions.
- Server: Node.js 20.20.2 is the newest on the cPanel host, so the API is bundled to JavaScript targeting Node 20.
- TypeScript is pinned to 6.0 (typescript-eslint does not support 7 yet).
