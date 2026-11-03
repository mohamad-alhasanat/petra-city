# Data model (MySQL)

> **Status: approved by Mohamad on 2026-11-03 (Q51); built in task 1.1.** Items marked **new** were added to the original table list with that approval. Nothing here is a fact about Petra; it is the structure the facts will go into.
>
> **Where it lives:**
> - Allowed values and zod schemas: `packages/shared/src/model.ts`, one definition for the API and the dashboard.
> - Migrations: `apps/api/src/migrations/` (`001_users_and_access`, `002_content`, `003_operations`).
> - A test runs every migration and checks each table's columns, NULL rules and allowed values against the shared schemas, so the two cannot drift apart.
> - A migration is frozen once it has run on the server. Changes come as new migrations, with Mohamad's approval.

## Conventions
- **IDs:** ULIDs (26-character, sortable, safe in URLs), so records can be created offline (e.g. "Record a trail") without clashes.
- **Text:** localized JSON objects, `{ "en": "…" }` now, `ar` added later without a migration.
- **Coordinates:** WGS84 `[lng, lat]`. Points are stored as `lng` and `lat` numeric columns (fast bounding-box queries). Lines are GeoJSON in a JSON column. Standard MySQL only, no spatial extensions, so the database can move anywhere.
- **Units:** meters for lengths and elevations, minutes for durations.
- **Status** on every content record: `draft` → `in_review` → `published`, plus `archived` (**new**: replaces deleting; only `published` enters the content pack).
- **Provenance** on every content record: `source_id` (→ `sources`), `source_url`, `verified_by`, `last_verified` (date), `confidence` (`confirmed` | `needs_check`).
- **Bookkeeping** on every content record: `created_by`, `updated_by`, `created_at`, `updated_at`, `published_at`, `revision` (an integer, so two editors cannot silently overwrite each other).
- **Migrations:** Knex, plain MySQL 8 / MariaDB-compatible SQL; InnoDB, utf8mb4.
  - The API applies new migrations when it starts. `deploy.sh` backs up the database first and stops if the backup fails.
  - `/api/health` shows `"schema": "ok"` and the newest migration.
- **Times:** UTC, stored as `DATETIME(3)`. Every MySQL session uses time zone `+00:00`; the API sends ISO 8601 (`…Z`).
- **Allowed values** (status, categories, node types…) are database enums, so MySQL itself refuses anything else.

## Content tables

### `places`
- Name, summary, description (text).
- `category`, taken from `SCOPE.md`:
  - `landmark`, `village`, `nature_viewpoint`, `food`, `accommodation`, `visitor_center`;
  - `other` (needs approval).
- Location: `lng`, `lat`.
- `official_url`.
- Hours as structured JSON. Shown with "Last verified".
- `ticket_info` (text, sourced).
- `tripadvisor_location_id`: Phase 4, the only Tripadvisor field stored.
- Gallery: via `place_media`. The first image must be a real photo.
- Audio: via `place_media`, kind `audio`.

### `trails`
- Name, summary.
- Overall `difficulty`.
- `start_node_id`, `end_node_id`.
- `needs_guide`, `needs_extra_ticket` (Q17).
- Totals (`length_m`, `ascent_m`, `descent_m`, `steps_count`, `duration_min`) are **computed from its segments**, never typed by hand. `duration_min` stays `[TBD]` until it has a source.

### `trail_nodes`
- `type`: `junction`, `stairs_start`, `stairs_end`, `viewpoint`, `water`, `toilet`, `first_aid`, `safe_high_ground`, `ar_waypoint`.
- `lng`, `lat`, `elevation_m` (nullable).
- Optional name.
- `photo_media_id`: a real field photo.
- Notes.

### `trail_edges` (segments)
- `from_node_id`, `to_node_id`, `geometry` (GeoJSON LineString).
- `length_m`, `ascent_m`, `descent_m`, `steps_count` (nullable).
- `difficulty` (`easy` | `moderate` | `hard`), `shade` (`none` | `partial` | `full`).
- `stroller_ok`, `open`, `notes`.
- Segments form **one shared network**: two trails that use the same path share the same segment, which is what the A* route finder needs in Phase 3.

### `trail_segments` (**new**)
- `trail_id`, `edge_id`, `position`, `direction`.
- The ordered segments that make up each trail.

### `trail_places` (**new**)
- `trail_id`, `place_id`, `role` (`start` | `along` | `end`).

### `segment_closures` (**new**)
- `edge_id`, `reason` (text), `starts_at`, `ends_at` (nullable), `created_by`, `reopened_at`.
- Keeps the history. `trail_edges.open` follows the active closure.

### `amenities` (services)
- `type`, taken from `SCOPE.md`: `toilet`, `water`, `first_aid`, `atm`, `pharmacy`, `transport`, `visitor_center`, `sos`.
- `lng`, `lat`, name, hours (JSON), notes.

### `events`
- Title, description.
- `starts_at`, `ends_at`, `recurrence` (JSON, nullable).
- `place_id` or `lng`/`lat`.
- `booking_url`, `price_info` (text, sourced).
- Stale after 30 days.

### `activities` (experiences)
- Title, description, `kind`, taken from `SCOPE.md`: `petra_by_night`, `cooking`, `turkish_bath`, `bedouin_dinner`, `horses`, `craft_workshop`, `siq_experience`, `viator_tour`.
- `provider`, `place_id` or location.
- `booking_url` or `viator_product_code` (Phase 4).
- `duration_min`, `price_info` (sourced).

### `alerts`
- `type` (`flood` | `heat` | `closure` | `other`), `severity` (`info` | `warning` | `danger`).
- Title, message.
- Scope: whole district, or listed trails/segments (JSON).
- `starts_at`, `ends_at`, `push_sent_at`, `created_by`.
- Alerts are **safety**: they are never blocked by `[TBD]`-style content rules, but the text must be written by an editor.

### `media` (**new**)
- `kind` (`image` | `audio`), `sha256`, `storage_key`, `mime`, `bytes`, `width`, `height`, `duration_s`.
- `alt` (text).
- `origin`: `real_photo` | `ai_generated`, plus `depicts_real_landmark` and `artistic_label`.
- `credit`, provenance, status.
- Stored once, by its hash (Q34).

### `place_media` (**new**)
- `place_id`, `media_id`, `position`, `role` (`gallery` | `audio_guide`).

## Support tables
- **`sources`:**
  - `name`;
  - `type`: `field` | `official` | `licensed_guide` | `osm` | `viator` | `tripadvisor` | `google`, with the priority order from `DATA_SOURCES.md`;
  - `url`, `terms_reviewed_at`, `notes`.
- **`content_versions`:** `n`, `status` (`building` | `published` | `failed`), `manifest` (JSON), `files`, `bytes`, `published_by`, `published_at`, `notes`. Only the last 3 published packs are kept on disk.
- **`users`:** `email` (unique), `name`, `role` (`owner` | `editor`), `password_hash` (bcryptjs), `status` (`invited` | `active` | `disabled`), `invited_by`, `last_login_at`.
- **`invitations`** (**new**): `email`, `role`, `token_hash` (the link itself is never stored), `expires_at`, `used_at`, `created_by`.
- **`sessions`** (**new**): the login session store (secure, HTTP-only cookies; Q31).
- **`login_attempts`** (**new**): `email`, `ip`, `at`, `success`. The rate limit lives in the database, because cPanel may run several app processes.
- **`audit_log`:** `at`, `user_id`, `action`, `entity_type`, `entity_id`, `before` (JSON), `after` (JSON), `note`. Every change, publish, closure and confirmed cleanup.
- **`storage_usage`:** `measured_at`, bytes per category (content, images, audio, database, logs, backups, SIQ + other), `total`, `quota`.
- **`server_error_counts`** (**new**, proposed in `HOSTING.md`): `date`, `status` (503 | 508), `count`.

## Deferred (not created in Phase 1)
- `push_tokens` (Q32): Phase 5, with the alert notifications.
- `reports` for "Report an error" (Q33): Phase 2, if the endpoint route is chosen.
