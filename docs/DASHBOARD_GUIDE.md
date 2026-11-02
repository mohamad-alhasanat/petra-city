# Dashboard and its guide

> This file has two parts:
> - **A.** The dashboard specification (built in Phase 1).
> - **B.** The outline of the in-dashboard "User guide" page. The guide page itself is written in English (the product is English only for now), with screenshots from the real dashboard, after each screen is built.

---

## A. Specification

### Hosting
- Static build deployed to `public_html/admin`. Talks only to our API (`/api`). See `HOSTING.md`.

### Access
- Mohamad, and editors he invites.
- Login handled by the API: bcrypt passwords, secure sessions or JWT (Q31), login rate limiting.

### Trail editor
- Import GPX or KML, or draw on satellite imagery (provider: Q10).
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

- [ ] **Field recording:** a point with a photo at every stair, junction, viewpoint, water point, and safe point.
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
