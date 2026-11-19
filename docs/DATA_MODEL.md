# Data model (MySQL)

> **Status: approved by Mohamad on 2026-11-03 (Q51); built in task 1.1.** Items marked **new** were added to the original table list with that approval. Nothing here is a fact about Petra; it is the structure the facts will go into.
>
> **Where it lives:**
> - Allowed values and zod schemas: `packages/shared/src/model.ts`, one definition for the API and the dashboard.
> - Migrations: `apps/api/src/migrations/` (`001_users_and_access`, `002_content`, `003_operations`, `004_published_copy`, `005_exit_points`, `006_recommended`, `007_offers`, `008_accounts`, `009_providers`, `010_legal_consent`, `011_guided_tours`, `012_provider_listings`, `013_no_archive`, `014_options`, `015_photos_and_visuals`, `016_listing_drafts_and_details`, `017_listing_availability`, `018_business_profile`, `019_notifications_and_updates`, `020_booking_rules`, `021_bookings`, `022_petra_city_cancels`, `023_reviews`, `024_review_notifications`, `025_review_decisions`, `026_tour_guides_apart`, `027_safe_points`, `028_option_suggestions`, `029_several_types`, `030_payments`, `031_first_published`, `032_listing_details`, `033_activity_options`).
> - Changes since approval: `published_data` on every content table (Q55, approved 2026-11-04); node type `exit` (Q62, 2026-11-05); `recommended` on places, events, activities and amenities (Q67, approved 2026-11-06); the `offers` table (Q75, approved 2026-11-06).
> - A test runs every migration and checks each table's columns, NULL rules and allowed values against the shared schemas, so the two cannot drift apart.
> - A migration is frozen once it has run on the server. Changes come as new migrations, with Mohamad's approval.

## Conventions
- **IDs:** ULIDs (26-character, sortable, safe in URLs), so records can be created offline (e.g. "Record a trail") without clashes.
- **Text:** localized JSON objects, `{ "en": "…" }` now, `ar` added later without a migration.
- **Coordinates:** WGS84 `[lng, lat]`. Points are stored as `lng` and `lat` numeric columns (fast bounding-box queries). Lines are GeoJSON in a JSON column. Standard MySQL only, no spatial extensions, so the database can move anywhere.
- **Units:** meters for lengths and elevations, minutes for durations.
- **Status** on every content record: `draft` → `in_review` → `published`. There is no archive (Q90, 2026-11-07, migration `013_no_archive`): deleting is permanent (`apps/api/src/content/delete.ts`).
- **Published copy** (`published_data`, JSON, Q55, 2026-11-04): the record exactly as it was last published.
  - From task 1.7 it also holds what the content pack needs from other tables, as it was at that moment: a place's `media` (gallery and audio ids, and each file's details) and a trail's `route` (segments in order, their segments and points), `linked_places` and point photos. A record published before 1.7 gets these at its next pack build.
  - The content pack is built from this copy: every record that has one.
  - Saving a published record makes the change a `draft`; the copy stays in the app until the change is published. "Discard changes" brings the copy back.
  - Deleting removes the record and its copy; its change-log lines go too, one line says who deleted it.
- **Workflow** (Q52; rules in `packages/shared/src/content.ts`):
  - Editors create drafts, edit, send for review, and take a record back to draft.
  - Only the owner publishes (from review, or a draft), sends back with a note, and deletes (after a second question).
  - Publishing needs a location for places and services (not for a transport service: a driver works across the district), a start time or a repeat for events, and at least one segment for trails, and no `[TBD]` anywhere. A place also needs at least one photo, the first a real photo, and a description for every photo (task 1.6). Alerts are never blocked by these rules. The boundary check joins in task 1.4.
- **Provider listings** (migration `012_provider_listings`, 2026-11-07, M2): `places`, `activities`, `amenities` and `offers` have `provider_id` (→ `providers`, set to empty when the provider's application is deleted) and `review_note` (why Mohamad sent it back; shown to the provider, cleared when sent again or published, never in the content pack). `created_by` may be empty on these four tables: a provider's listing has no dashboard author. Places, experiences and services have `phone`, `whatsapp`, `price_fils` (one price in JOD, in fils: 1 JOD = 1,000 fils, Q83) and `price_unit` (`person` | `night` | `trip` | `hour` | `group`); places `price_info` (a restaurant's price range in words); experiences and services `website`; experiences `hours` (Q85). A provider writes only their listing's own fields (`packages/shared/src/listings.ts`); every change goes to review (`in_review`), and the published copy stays in the app meanwhile (Q86).
- **Provenance (hidden since 2026-11-07, Q84):** the columns `source_id` (→ `sources`), `source_url`, `verified_by`, `last_verified` (date) and `confidence` stay on every content record, optional, so older values are kept; the dashboard and the app no longer show them and nothing requires them (a new record gets `confidence: needs_check`).
- **Bookkeeping** on every content record: `created_by`, `updated_by`, `created_at`, `updated_at`, `published_at`, `revision` (an integer, so two editors cannot silently overwrite each other: every save and status change needs the revision the person saw, and raises it by one).
- **Migrations:** Knex, plain MySQL 8 / MariaDB-compatible SQL; InnoDB, utf8mb4.
  - The API applies new migrations when it starts. `deploy.sh` backs up the database first and stops if the backup fails.
  - `/api/health` shows `"schema": "ok"` and the newest migration.
- **Times:** UTC, stored as `DATETIME(3)`. Every MySQL session uses time zone `+00:00`; the API sends ISO 8601 (`…Z`).
- **Allowed values** (status, categories, node types…) are database enums, so MySQL itself refuses anything else.
- **Recommended** (`recommended`, boolean, not null, default false; Q67, migration `006_recommended`, 2026-11-06): on places, events, activities and amenities. Mohamad ticks it in the dashboard; the app's Explore screen shows "Recommended for You", one card for each of six categories (Archaeological Sites, Things To Do, Restaurants, Accommodation, Viewpoints, Transportation). When several records of a category are ticked they take turns, one a day (Petra time). It is part of the record, so a change reaches the app when it is published (Q55).
- **App categories** (Mohamad, 2026-11-06; no data change, rules in `packages/shared/src/categories.ts`, used by the app and by the dashboard's menu so the two match): the app groups the content as Archaeological Sites (places `landmark`), Things To Do (events and activities), Restaurants (`food`), Accommodation (`accommodation`), Viewpoints (`nature_viewpoint`, plus trail points of type `viewpoint` on the map, Q68), Transportation (amenities `transport`), Offers (the `offers` table, Q75) and Services (the other amenities and places `visitor_center`, Q69). Villages and `other` places belong to none; they stay on the map and in search, and in the dashboard under Map & navigation → Villages & other places (Q74).

## Content tables

### `places`
- Name, summary, description (text).
- `category`, taken from `SCOPE.md`:
  - `landmark`, `village`, `nature_viewpoint`, `food`, `accommodation`, `visitor_center`;
  - `other` (needs approval).
- Location: `lng`, `lat`.
- Restaurants and places to stay: `kinds`, up to 3 values of `restaurant_type` or `accommodation_type`, in the order chosen (Part 5, Q144 B, migration `029_several_types`); `kind` is the first of them, kept for app builds made before.
- `official_url`.
- Hours as structured JSON (see Structured fields below).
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
- `type`: `junction`, `stairs_start`, `stairs_end`, `viewpoint`, `water`, `toilet`, `first_aid`, `safe_high_ground`, `ar_waypoint`, `exit` (Q62, approved 2026-11-05; migration `005_exit_points`).
- `lng`, `lat`, `elevation_m` (nullable).
- Optional name.
- `photo_media_id`: a real field photo.
- Notes.

### `safe_points` (**new**, Q139 A, Q22; Mohamad 2026-11-14/16, migration `027_safe_points`)
- High ground visitors can climb to in a flash flood, marked on the dashboard's Safe points page anywhere in the district (until then only as `trail_nodes` of type `safe_high_ground`).
- `name` (localized), `notes` (localized, nullable: how to reach it and what to do there, shown on its card in the app), `lng`, `lat` (required), `photo_media_id` (nullable: a real photo of the spot).
- A content record like the others: provenance (hidden, Q84), `status` draft → in review → published, bookkeeping and `published_data` (Q55); no archive (Q90): deleting removes it and its photo once nothing else uses it.
- The content pack's `safe_points` file carries the published copies; the app's Safe points layer shows them with the trails' safe high ground. Publishing refuses a spot outside the district.

### `trail_edges` (segments)
- `from_node_id`, `to_node_id`, `geometry` (GeoJSON LineString).
- `length_m`, `ascent_m`, `descent_m`, `steps_count` (nullable).
- `difficulty` (`easy` | `moderate` | `hard`), `shade` (`none` | `partial` | `full`).
- `stroller_ok`, `open`, `notes`.
- Segments form **one shared network**: two trails that use the same path share the same segment, which is what the A* route finder needs in Phase 3.
- **Saving a route** (task 1.5a, rules in `packages/shared/src/network.ts`): a walk joins the network within the join distance (default 10 m): it uses existing points, reuses segments it runs along, and splits segments it crosses (the first part keeps the segment's id; other trails then walk the parts; a step count is cleared on a split because it cannot be divided). New points start as `junction`. Length is measured from the line; ascent and descent come from the elevation model (Q57) and are `needs_check`. Segments and points no trail uses any more are deleted (Q90), with their closures and the photos only they used.
- **Describing** (task 1.5b): adding a point on a segment splits it (as above); removing a point joins its two segments (step counts add up when both are known). Any change to a trail's segments, points or linked places recomputes its totals and returns a published trail to draft (Q55). Closures do not, so they reach visitors without waiting for review.

### `trail_segments` (**new**)
- `trail_id`, `edge_id`, `position`, `direction`.
- The ordered segments that make up each trail.

### `trail_places` (**new**)
- `trail_id`, `place_id`, `role` (`start` | `along` | `end`).

### `segment_closures` (**new**)
- Built in 1.5b: the owner closes a segment with a reason (visitor-facing text) and an optional end; it takes effect at once, without review (safety). Opening it again sets `reopened_at`; the history stays. The content pack (1.7) works out "closed now" from the closures, so a closure whose end has passed counts as open.
- `edge_id`, `reason` (text), `starts_at`, `ends_at` (nullable), `created_by`, `reopened_at`.
- Keeps the history. `trail_edges.open` follows the active closure.

### `amenities` (services)
- `type`, taken from `SCOPE.md`: `toilet`, `water`, `first_aid`, `atm`, `pharmacy`, `transport`, `visitor_center`, `sos`.
- `lng`, `lat`, name, hours (JSON), notes.
- Transport services: `kinds`, up to 3 values of `transport_type` in the order chosen (Part 5, migration `029_several_types`); `kind` is the first.

### `events`
- Title, description.
- `starts_at`, `ends_at`, `recurrence` (JSON, nullable).
- `place_id` or `lng`/`lat`.
- `booking_url`, `price_info` (text, sourced).
- Stale after 30 days.

### `activities` (experiences)
- Title, description, `kind`, taken from `SCOPE.md`: `petra_by_night`, `cooking`, `turkish_bath`, `bedouin_dinner`, `horses`, `craft_workshop`, `siq_experience`, `viator_tour`; and `guided_tour` (Q82, migration `011_guided_tours`, 2026-11-07): a tour guide's tours, shown in the app's Tour Guides category. Since 2026-11-15 (Q149, migration `026_tour_guides_apart`) `guided_tour` is only the Tour Guides mark (`TOUR_GUIDE_KIND`), set automatically on a tour guide's listings and on the dashboard's Tour Guides records; it is no longer an experience type in the choice lists.
- `provider`, `place_id` or location.
- `booking_url` or `viator_product_code` (Phase 4).
- `duration_min`, `price_info` (sourced).

### `offers` (**new**, Q66, Q75, migration `007_offers`, 2026-11-06)
- `title` (the deal in the provider's own words, required), `details` (what is included, conditions, how to claim).
- Exactly one of `place_id` (a place of category `food` or `accommodation`) and `activity_id` (an experience). The API refuses any other place, or both, or neither.
- `starts_on` (date, optional: shown as soon as published) and `ends_on` (date, required). Dates are calendar dates in Petra.
- Status, published copy and provenance as on every content record. Publishing needs the provider to be published, and today to be on or before `ends_on`.
- No picture (the app shows the provider's own photo), no price or percentage field (the deal is written in the title), no location (it is wherever the provider is).
- In the content pack: published offers, except those whose `ends_on` has passed. The app shows the ones on today (its own date in Petra, so offline too) on the Offers page, the Explore banner and the provider's page.

### Visitor accounts (**new**, Mohamad 2026-11-07, step M1.1, migration `008_accounts`)
Separate from the dashboard's `users`, `sessions` and `login_attempts`: a visitor or provider account never opens the dashboard.
- `accounts`: `email` (unique, lowercase), `name`, `password_hash` (bcrypt; empty for a Google or Apple account later; never sent), `email_verified_at`, `status` (`active` | `disabled`), `last_login_at`, times.
- `account_sessions`: `token_hash` (SHA-256 of the token the phone keeps in its secure storage), `account_id`, `client` (`app` | `web`), `created_at`, `last_seen_at`, `expires_at` (90 days without use, a year at most), `ip`, `user_agent`.
- `account_codes`: the 6-digit email codes, `purpose` (`verify_email` | `reset_password`), `code_hash`, `attempts` (5 at most), `expires_at` (10 minutes), `used_at`.
- `account_attempts`: sign-ups, sign-ins, codes sent and wrong codes, for the limits (`kind`, `email`, `ip`, `at`, `success`; kept 30 days).
- `providers` (**new**, step M1.2, migration `009_providers`): one service-provider application per account: `category` (`transport` | `tour_guide` | `restaurant` | `accommodation` | `experience`), `business_name`, `phone`, `whatsapp` (optional), `description`, `location` (in words), `status` (`pending` | `approved` | `rejected`), `review_note` (the reason, shown to the applicant), `reviewed_by` (a dashboard user), `reviewed_at`, `submitted_at`. Text only: no documents (Mohamad, 2026-11-07). Payout details come with bookings (Q78, M3). A rejected application is deleted 14 days after the rejection (Privacy Policy).
- Legal consent (migration `010_legal_consent`, 2026-11-07): `accounts.terms_version` and `terms_accepted_at` (the Terms of Use and Privacy Policy accepted at sign-up), `providers.agreement_version` and `agreement_accepted_at` (the Provider Agreement, with the 18-or-over confirmation). The version is `LEGAL_VERSION` (`packages/shared/src/legal.ts`), the date of the texts.
- Deleting an account deletes its sessions, codes and provider application (ON DELETE CASCADE).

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

- Uploads through the dashboard (task 1.6) are always `real_photo`; AI-generated art comes through the image library (`images/`).
  - Images: WebP, converted in the browser, at most 2048 px on the long side and 3 MB.
  - Audio: MP3, M4A, AAC or OGG, at most 40 MB.
  - The API checks a file's first bytes against its type.
  - Draft files live in the private uploads folder (`UPLOADS_DIR`, default `~/petra-uploads/`) as `media/<sha256>.<ext>`.

### `place_media` (**new**)
- `place_id`, `media_id`, `position`, `role` (`gallery` | `audio_guide`).
- A gallery photo must be an image and an audio guide a recording. Adding, reordering or removing returns a published place to draft.

### Structured fields (task 1.6)
Rules in `packages/shared/src/content.ts`. Every time and date is typed by an editor from a source.
- **Opening hours** (`places.hours`, `amenities.hours`): `{ periods: [{ label, from, to, days }], note }`.
  - 1 to 6 periods. `from` and `to` are month and day (`MM-DD`), both empty for the whole year.
  - `days` has `mon` to `sun`. Each is `{ open: "HH:MM", close: "HH:MM" }`, `"closed"`, or `null` (not known yet).
  - `label` (such as "Summer") and `note` (exceptions such as holidays) are localized text.
- **Event repeats** (`events.recurrence`): `{ freq, days, from, until, start_time, end_time }`.
  - `freq` is `daily` or `weekly`; weekly needs at least one day (`mon` to `sun`).
  - `from` and `until` are optional dates; `until` may not be before `from`. `start_time` is required, `end_time` optional (`HH:MM`).
- **Alert scope** (`alerts.scope`): `{ district: true }` (the default), or `{ trails: [ids], edges: [ids] }` with at least one id. Every id must exist.
- **Links:** `events.place_id` and `activities.place_id` must name a place that exists; deleting the place clears the link.
- **Choice lists** (`options`, migration `014_options`, Q88): `list`, `value` (never changes), `label` (localized), `position`, `system` (built in), `providers` (no longer used since 2026-11-15, Q150: providers can choose every option; the column stays), `suggested_by` and `waiting` (migration `028_option_suggestions`, Part 4, Q143 A: a provider's own option typed in the app, used at once by their listings only and waiting for Mohamad's review; approved, it is an ordinary option; put aside for one of his, its listings switch to his and it is deleted; it is deleted too once no listing uses it, Q90). An open list's option, built in or not, is deleted once no record uses it (Q142), except the price units `person`, `hour` and `night` (bookings count with them); a built-in list's values are renamed and reordered only. Open lists: `activity_kind`, `accommodation_type`, `restaurant_type`, `transport_type`, `price_unit` (their columns are free text checked by the API: `activities.kind`, `price_unit`, and the new `places.kind`, `amenities.kind` types); built-in lists: `place_category`, `amenity_type`, `alert_type`, `alert_severity`, `node_type`, `difficulty`, `shade`, `provider_category`.
- **Photos of experiences and services** (`activity_media`, `amenity_media`, migration 015, M2.4): like `place_media` (gallery only). `media.created_by` may be empty: a provider's photo from the app.
- **App visuals** (`app_visuals`, migration 015): `slot` (`cover.<category>`, `cover.trails`, `cover.my_trip`; `moment.morning`, `moment.sunset`, `moment.night` from Part 3, 2026-11-16, Q145 A: text, no migration), `media_id`, `updated_by`, `updated_at`; in the content pack as `visuals.json`.
- **Listing drafts and details** (migration `016_listing_drafts_and_details`, B1, approved 2026-11-09): `places`, `activities` and `amenities` have `provider_draft` (the provider saved it in Add a listing and has not sent it yet: status `draft`, not in Listings to review, no Publish or Send back in the dashboard, never in the content pack), `included` and `not_included` (lists of `included_item` values), `languages` (a list of `language` values), and `wheelchair` and `stroller` (yes, no, or empty when not said; Q96). `included_item` and `language` are open choice lists that start empty: Mohamad fills them. A listing is sent for review with all its fields and at least 3 photos (Q94).
- **The calendar** (`listing_availability`, migration `017_listing_availability`, B2, approved 2026-11-09): `listing_type` (`places` | `activities` | `amenities`), `listing_id`, `day` (a date in Petra), `status` (`sold_out` | `not_operating`), `updated_at`; one row per listing and marked day, a day with no row is available. Set by the provider in the app from today to 365 days ahead (not restaurants) and applied at once, without review (Q93). Phones get it in the content pack's calendar file (`content/v{n}/availability-{fingerprint}.json`): each change writes a new file and points the manifest to it, with no new version; old files go with their version in Storage's cleanup. Deleting a listing deletes its days (Q90).
- **The business profile** (on `providers`, migration `018_business_profile`, B3, approved 2026-11-09, Q95): `display_name` (the name shown to visitors; it starts as `business_name`), `about` (localized, at most 600 characters, no phone numbers, links or emails, Q89), `languages` (values of the `language` list), `logo_media_id` and `cover_media_id` (the provider's own photos; no foreign key, kept while the profile or its approved copy uses them), `profile_status` (`draft` | `in_review` | `published`, empty before the first save), `profile_published` (the approved copy the app shows: name, about, languages, logo, cover, when), `profile_review_note`, `profile_revision`, `profile_sent_at`. Reviewed by Mohamad on the provider's page; the content pack's `hosts` file carries the approved profiles and their photos. Withdrawing the approval or deleting the account deletes the profile and its photos (Q90).
- **Notifications and Provider updates** (migration `019_notifications_and_updates`, B4, approved 2026-11-09, Q98, Q100): `account_notifications` is each account's inbox in the app: `account_id`, `kind` (`application_approved` | `application_rejected` | `approval_withdrawn` | `listing_live` | `listing_sent_back` | `offer_live` | `offer_sent_back` | `profile_live` | `profile_sent_back` | `update`), `subject` (the business, listing, offer or update's name at the time), `note` (Petra City's reason, or an update's opening lines), `target_type` and `target_id` (what it opens), `created_at`, `read_at`. Every decision that sends an email also leaves one; the app shows the newest 100 and reads them when Account, Today or Notifications opens (no push, no Firebase: Q98). `provider_updates` holds what Mohamad sends from the dashboard: `title`, `message`, `audience` (provider categories, or empty for all approved providers), `recipients` (how many received it), `created_by`, `created_at`. An update is never changed once sent; each recipient gets a notification and an email (Q100), and "seen" counts the notifications read. Deleting an account deletes its notifications.
- **Booking rules** (on `activities`, migration `020_booking_rules`, C1, approved 2026-11-10, Q104–Q108): `booking_timing` (`start_times` | `opening_hours`; empty: not bookable yet), `start_times` (Petra time, "18:30", in the order of the day, at most 12), `book_until_hours` (booking closes this many hours before the start, 0–72), `max_guests` (1–99 in one booking), `instant_confirm` (bookings confirmed at once, Q106; otherwise the provider confirms within 24 hours), `meeting_point` (localized, at most 160 characters, no phone numbers, links or emails, Q89). The listing's pin (`lng`, `lat`) is the meeting point. A provider's Things To Do and Tour Guides listings need them to be sent for review (Q104: those two categories first; `LISTING_RULES.bookable`); a change waits for review like the rest of the listing (Q86). The content pack carries them with the published copy. Bookings themselves come with C2. From migration `021_bookings` (C2.1, Q112): `places` (1–999), places at each start time, or per day for "any time in opening hours"; needed to send such a listing too.
- **Bookings** (`bookings`, migration `021_bookings`, C2.1, approved 2026-11-10, Q104–Q118): `code` ("PC-" and four characters without 0, O, 1 or I; unique), `account_id` (the visitor; empty once they delete their account), `provider_id` (empty once the provider is deleted), `listing_type` and `listing_id` (empty once the listing is deleted), `listing_name` and `provider_name` (kept with it), `day` and `start_time` (Petra) and `starts_at` (UTC; Petra is UTC+3 all year), `guests`, `price_fils` and `price_unit` as booked, `total_fils` (Q111), `commission_fils` (20%) and `provider_fils` (80%), `meeting_point`, `lng`, `lat` (as booked), `instant` (confirmed at once, Q106), `status` (`waiting` | `confirmed` | `declined` | `expired` | `cancelled` | `checked_in`), `reply_by` (24 hours after booking, or the start if sooner, Q107), `cancelled_by` (`visitor` | `provider` | `petra_city`), `cancel_reason` (from C2.2: the provider's reason when they decline or cancel it, which the visitor reads, Q116; no phone numbers, links or emails, Q89), `refund` (`full` | `none`, Q79; paid with C3), `confirmed_at`, `ended_at`, `checked_in_at` (from C2.2: on the booking's day in Petra; a check-in made without signal keeps the time on the provider's phone and is sent later, Q118), `created_at`, `updated_at`. A booking holds places while waiting, confirmed or checked in; a new one is refused when its guests are more than the places left at that time (or that day). A waiting booking past `reply_by` expires (checked when bookings are read, and at most once a minute while the API is in use). A deleted listing's upcoming bookings are cancelled by Petra City with a full refund; a deleted visitor account's upcoming bookings are cancelled as if the visitor did. In Provider Mode (C2.2, no data change): the provider confirms or declines a waiting booking (declined: a full refund), cancels a confirmed one before it starts (a full refund), and checks visitors in by their code, only once confirmed and on the booking's day; they see the visitor as their first name and initial ("Sara M.", Q115), never their email. From C2.3 (2026-11-11, Q119) the owner may cancel a waiting or confirmed booking for Petra City from the dashboard before it starts, with a reason (`cancelled_by` `petra_city`, `cancel_reason`, `refund` `full`); migration `022_petra_city_cancels` adds the provider's notification `booking_petra_city_cancelled` (the visitor gets `booking_cancelled`), and the change log records it (`booking.cancel`). The dashboard counts this month's bookings that stand (waiting, confirmed, checked in, and late cancellations with no refund, Q121) by their day in Petra. Records are kept as Jordanian accounting law requires (Privacy Policy). `account_notifications` gains the booking kinds (`booking_waiting`, `booking_confirmed`, `booking_declined`, `booking_expired`, `booking_cancelled` to the visitor; `booking_new`, `booking_request`, `booking_visitor_cancelled`, `booking_missed` to the provider) and the target `booking`.
- **Payments** (`payments`, migration `030_payments`, Part 6, approved 2026-11-17 with Q152 A and Q153 A; Q102's sandbox, Q103, Q105 A): `booking_id`, `kind` (`charge`: the visitor's payment of the whole total when booking; `refund`: paying a charge back, by the rules of Q79), `status` (`pending`: on the payment page, or waiting for the company's answer | `done`: paid, or paid back | `failed`: did not go through, nothing charged | `cancelled`: left on the page, another page opened, or the booking's 15 minutes ran out), `amount_fils`, `company` (`sandbox` only, until the real company is chosen, Q102), `company_ref` (the company's own reference), `method` ("Card (test)" in the sandbox; the card's last 4 digits once the company gives them, Q103), `receipt_no` (once done: one sequence for payments and refunds, each number once, in order, printed "R-000124"; unique), `refund_of` (a refund: the charge it pays back), `token_hash` (the payment page's key, as a SHA-256 only; never sent), `created_at`, `updated_at`, `done_at`. Kept with the booking, as Jordanian accounting law requires. `bookings.status` gains `paying` (waiting for its payment; it holds its places for 15 minutes from `created_at`, Q152 A; its provider never sees it) and `unpaid` (not paid in time, or left by the visitor: nothing charged, its places given back; kept apart in the dashboard, left out of My bookings). Once paid, a booking is `confirmed` (Confirm instantly) or `waiting` with `reply_by` 24 hours from the payment, or the start if sooner. A booking whose `refund` becomes `full` is paid back at once in the sandbox, with its own receipt.
- **Reviews** (`reviews`, migration `023_reviews`, D1, approved 2026-11-11, Q122–Q125): `account_id` (the visitor; their reviews are deleted with their account), `listing_type` and `listing_id` (a provider's listing; its reviews are deleted with it), `provider_id` (empty once the provider is deleted), `booking_id` (the checked-in booking it was written after, one review per booking; empty for a restaurant, place to stay or transport, which a signed-in visitor reviews once, Q122), `stars` (1–5), `text` (optional, at most 1,000 characters, no phone numbers, links or emails, Q89), `reply_text` and `replied_at` (the provider's public reply, D2: one per review, changed or removed at any time, Q126; a reply leaves `updated_at` as the visitor's, so a review changed after the reply shows "Changed after your reply" to the provider), `report_reason` and `reported_at` (the provider's report, D2, with a reason in their own words, Q127; one at a time, until Petra City decides in D3), `created_at`, `updated_at`. Archaeological sites, viewpoints, services and Petra City's own records are never reviewed, and a provider never reviews their own listing (no fake reviews, Provider Agreement). A review shows at once (Q123): the content pack's reviews file (`reviews-{fingerprint}.json`, written like the calendar, without a new version) is written again whenever a review is written, changed or deleted. It holds each reviewed listing in the app: how many, the average (one decimal), the stars in bars (5 to 1) and its newest 50 reviews with the visitor's first name only (Q125), whether it was booked through Petra City, and the reply. The app shows the average from the third review (Q124). The visitor changes or deletes a review at any time; deleting is permanent (Q90). Migration `024_review_notifications` (D2, approved 2026-11-11): `account_notifications.kind` gains `review_new` (to the provider, for every new review of their listings) and `review_replied` (to the visitor, for the provider's first reply only, Q126), and `target_type` gains `review`. Migration `025_review_decisions` (D3, approved 2026-11-12, Q129–Q132): `reviews.report_kept_at` (when Petra City kept a reported review: it is not reported again unless the visitor changes it, that is unless `updated_at` is later; a new report empties it), and `account_notifications.kind` gains `review_removed` (to the visitor, with Petra City's reason), `review_report_kept` and `review_report_removed` (to the provider who reported it) and `review_reply_removed` (to the provider, with the reason). A review Petra City removes is deleted like any other (Q90): the change log keeps who removed it, when, why, its stars and whether it was reported, never its words.
- **Stage F: the five provider categories (decisions of 2026-11-18, Q154–Q173).** Each change below comes with its own part's plan and Mohamad's approval, and takes its migration number from `origin/main` then (032 is next after F1's 031). Plan: PHASES.md → Stage F. Research: `docs/research/booking-benchmark.md`.
  - **Category answers** (F3; built 2026-11-19, migration `032_listing_details`): `details` (JSON, nullable) on `places`, `activities` and `amenities`, the answers to the category's questions, checked by one definition per category in `packages/shared/src/questions/`; text answers localized like every other text. A tour guide's tour keeps `details.tour` (`questions/tour.ts`): `private`, `pickup`, `entry_ticket`, `uneven`, `after_dark` (yes, no or not said); `transport`, `bring`, `not_suitable` (values of the choice lists How visitors get around, What to bring and Not suitable for: open, empty at first; a provider may add their own, Part 4); `fitness` (`easy` | `moderate` | `challenging`, the built-in list Fitness); `pickup_info` (words, only with a pickup); `end` (`meeting_point` | `elsewhere`) with `end_info` and `end_location` `[lng, lat]` only when elsewhere (Q184); `stops` (up to 20, in order: `name`, `location` `[lng, lat]` inside the district, `minutes` 1–600 or none, Q183); `trail_id` (a published trail). Every answer is optional (Q182); null means not said, and a listing with nothing said keeps `details` null. Provider Mode writes `details` only when the app sends the answers, so an app made before F3 keeps them. The content pack carries `details`; `check:content` checks the end's and the stops' spots; the answers count in a tour's listing quality (the ranking's 30% part). Choice values in use cannot be deleted, and Part 4's swap replaces them in `details` too.
  - **Things To Do answers and food** (F4; built 2026-11-19, Q185–Q193, migration `033_activity_options`): a tour also keeps `food` (yes, no or not said) with, only when yes, `menu` (the sample menu in the provider's words, up to 1,000 characters, Q186) and `dietary` (values of the open list Dietary options, Q187). Every other experience (a Things To Do listing) keeps `details.experience` (`questions/tour.ts`): all of a tour's answers (Q188 B), and its own `participation` (`hands_on` | `watch` | `both`, Q190), `led_by` (one value of the open list Led by, Q191), `venue` (`meeting_point` | `elsewhere`) with `venue_info` and `venue_location` `[lng, lat]` inside the district only when elsewhere (Q189). A tour never keeps `experience`, nor a Things To Do listing `tour`: the dashboard keeps the one that fits the listing's kind. Migration 033 starts the two open lists, Dietary options (Vegetarian, Vegan, Halal, Gluten-free) and Led by (Guide, Instructor, Chef, Host); providers may add their own (Part 4). Answers saved before F4 read the new questions as not said. `check:content` also checks the place's spot. A Things To Do listing's quality counts the answers that fit every experience (private or shared, hotel pickup, fitness, steps, after dark, food, how visitors take part, who leads it, where it takes place), never stops, the trail, the entry ticket or where it ends.
  - **Prices:** private listings take **one group price for up to N people** (Q160; it replaces Q147's counting of groups for that unit); a **child price** for an age range the provider sets and **free infants** on per-person prices (Q157); transport **per vehicle** (Q159); places to stay **per room per night** (Q155); **up to 3 versions** of a listing, each with its own price, times and places (Q163).
  - **Cancellation per listing** (Q156): free until 24 hours before, or non-refundable; places to stay free until 1, 3, 7 or 14 days before, or non-refundable. Stored with each booking as booked (the Terms already say "unless the listing says otherwise").
  - **Places to stay** (F8–F9): room types (how many, whole place and bedrooms, beds, adults and children, size, features, price per night, breakfast, extra bed), house rules, facilities; bookings gain a check-out day, room type and number of rooms; guests pay in the app (Q154).
  - **Official rating** (Q164–Q167): 1–5 stars, "Not rated" or one of Mohamad's own classes (a choice list), set **only by the owner** from the place's own certificate, in a column a provider's save can never touch, live at once without review; optional, expiry not tracked. A place with no certificate shows nothing about stars (Q166 as changed 2026-11-18).
  - **Licence documents** (F6, Q162, Q173): private files per provider, seen only by the owner, required for Tour Guides, Transportation and Places to stay (listings already live get 30 days), deleted with the provider (Q90).
  - **Ranking** (F1, Q170–Q172; built 2026-11-18, migration `031_first_published`): `first_published_at` on `places`, `activities` and `amenities` (an extra column: never sent to the dashboard nor in the pack's records), set at a record's first publish and never changed by later ones; records already live took the first `content.publish` of the change log, else their last publish. The content pack's ranking file (`ranking-{fingerprint}.json`, written like the reviews file, without a new version, with each publish, review change, provider answer to a booking, expiry and instant confirmation) holds, for each live listing on the five provider pages, its guest rating part and quality part (0–1, 3 decimals), its reliability (0–1 in steps of 5%, on pages booked in the app; null elsewhere) and its first publish. The phone adds "New on Petra City" by whole days in Petra and sorts offline with the shared `packages/shared/src/ranking.ts`, as the server does for a provider's place in the list (GET `/account/listings` → `rank`, their own numbers only). The bookings behind reliability never leave the server; nobody pays for placement.

## Support tables
- **`sources`** (hidden since 2026-11-07, Q84: no page in the dashboard; kept for older records):
  - `name`;
  - `type`: `field` | `official` | `licensed_guide` | `osm` | `viator` | `tripadvisor` | `google`, with the priority order from `DATA_SOURCES.md`;
  - `url`, `terms_reviewed_at`, `notes`.
- **`content_versions`:** `n`, `status` (`building` | `published` | `failed`), `manifest` (JSON), `files`, `bytes`, `published_by`, `published_at`, `notes`. Only the last 3 published packs are needed; older ones are offered for cleanup (task 1.10).
  - `notes` (JSON, task 1.7): why the version was built (`places.publish`, `segment.close`, `manual`…), the records left out with their reasons, and any missing files; or the error when it failed.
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
