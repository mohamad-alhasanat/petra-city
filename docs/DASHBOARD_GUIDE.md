# Dashboard and its guide

> This file has two parts:
> - **A.** The dashboard specification (built in Phase 1).
> - **B.** The outline of the in-dashboard "User guide" page. The guide page itself is written in English (the product is English only for now), with screenshots from the real dashboard, after each screen is built.

---

## A. Specification

### Hosting
- Static build deployed to `public_html/admin`. Talks only to our API (`/api`). See `HOSTING.md`.

### Access (built in task 1.2, 2026-11-03; details in `HOSTING.md` → Dashboard login)
- Mohamad (owner), and editors he invites.
- Login handled by the API: bcryptjs passwords, secure cookie sessions stored in MySQL (Q31), login rate limiting.
- **Roles (Q52):** editors write drafts and send them for review. Only the owner publishes, closes segments, sends alerts and manages editors.
- **Pages so far:**
  - **Setup:** once, creates the owner account; needs `SETUP_CODE`.
  - **Sign in.**
  - **Home:** API status.
  - **Editors** (owner only): invite with a one-time link, disable or enable.
  - **Account:** change password.
  - **Invitation page:** an editor opens the link and chooses a password.

### Trail editor
- Import GPX or KML from field recordings, shown on the OpenStreetMap base map. No satellite imagery and no tracing (Q54, 2026-11-03).
- **"Clean trail":** removes GPS jumps and splits the trail at junctions.
- Drag points to correct them.
- Tag nodes: `junction`, `stairs_start`, `stairs_end`, `viewpoint`, `water`, `toilet`, `first_aid`, `safe_high_ground`, `ar_waypoint`.
- Fill in each segment's data: length, ascent, descent, step count (optional), difficulty, shade, stroller-friendly, open, notes.
- Link the trail to places.
- "Preview in app," including a test of the Go button.
- A trail's shape is never generated automatically. Trails come from the field only.

### Other editors
- Places, events, services, alerts.
- Sending an alert also sends an instant push notification through Expo Push.

### Temporary closure
- Close a segment temporarily, with a reason.

### Log and export
- Change log (`audit_log`).
- Export as GeoJSON and JSON.

### Publishing rules
- Status: `draft` → `in_review` → `published`.
- Publishing is refused if anything is outside the boundary, has no source, or contains `[TBD]`.
- After publishing, the content pack is built automatically: `content/v{n}/` (JSON + images) and `content/manifest.json`.

### Staleness
- A weekly cron job lists records last verified more than 90 days ago (events: 30 days).

### Inside the app
- "Record a trail" mode for editors (timing: Q11).

---

## B. "User guide" outline

Each section is written after its screen is built, with a real screenshot. The page is in English.

- [ ] **Signing in and editors:** first setup, signing in, inviting an editor by WhatsApp, disabling an editor, changing your password.
- [ ] **Field recording:** a point with a photo at every stair, junction, viewpoint, water point, and safe point.
  - Recording app (Q11): **OsmAnd** (free on Android and iOS), checked 2026-11-03.
  - Trip recording and GPX export are in the free version. The free version allows 7 map downloads on Android and 5 on iOS; Jordan needs one.
  - Recording can continue with the screen off. iOS may pause background apps, so keep the app open while recording.
- [ ] **Import:** GPX and KML files.
- [ ] **Clean:** removing jumps and splitting at junctions.
- [ ] **Tag:** nodes and segment data.
- [ ] **Preview:** in the app, with a test of the Go button.
- [ ] **Publish:** and why it may be refused.
- [ ] **Close:** temporarily closing a segment, with a reason.
- [ ] **Send an alert.**
- [ ] **Common mistakes:**
  - Jumps in the Siq.
  - Two junctions too close together.
  - A disconnected segment.
