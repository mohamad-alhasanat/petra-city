# Open questions

- At most 10 questions are asked per round.
- **[safety]**: a safety question. Release builds are blocked until it is answered (`pnpm check:content --release`).
- When answered: record the answer and date, and move the question to "Answered" at the bottom. Questions are never deleted.
- Each question lists the phase that needs it, and when it was asked (or "not asked yet").

---

## Open

### Infrastructure

---

### Hosting

#### Q50 · Free external uptime monitoring?
- Phase: 1 · Asked: 2026-11-03 (Phase 1, round 1)
- A free outside service (for example UptimeRobot) checks `https://petracity.siqexperiance.com/api/health` every few minutes and emails Mohamad if it goes down. It needs an account in Mohamad's name.
- Answer: —

#### Q51 · Approve the data model
- Phase: 1 · Asked: 2026-11-03 (Phase 1, round 1)
- `docs/DATA_MODEL.md`: every original table plus the **new** ones marked there (trail segments and places links, segment closures, media, invitations, sessions, login attempts, server error counts), ULID ids, `{en}` text, `archived` instead of deleting.
- Answer: —

#### Q52 · Who may publish?
- Phase: 1 · Asked: 2026-11-03 (Phase 1, round 1)
- Proposal: editors create and edit drafts and send them for review; only Mohamad (owner) publishes, closes segments and sends alerts. Or may editors publish too?
- Answer: —

#### Q53 · How are editors invited?
- Phase: 1 · Asked: 2026-11-03 (Phase 1, round 1)
- Proposal: the dashboard makes a one-time invite link that Mohamad sends himself (WhatsApp or email), so the server sends no mail. Or should the server email it (it needs a sender address on siqexperiance.com)?
- Answer: —

---

## Deferred to later phases (not asked yet)

### Images

#### Q37 · Real photos: which places have them, which need shooting
- Phase: 2 · Not asked yet
- Real photos are required for the first gallery image of every place, node photos, and service photos.
- Answer: —

#### Q38 · Scope of the "Artistic image" label
- Phase: 2 · Not asked yet
- On every generated image, or only on generated images of real landmarks, with a general note in the About page? (The approved home image already needs it.)
- Answer: —

### Scope

#### Q44 · Source for the Petra Archaeological Park boundary
- Phase: 3 (needed for "open Google/Apple Maps outside the archaeological site") · Not asked yet
- It has no boundary in OpenStreetMap. Is there an official map (PDTRA), or should it be drawn in the dashboard from the field?
- Answer: —

### Infrastructure

#### Q10 · Satellite imagery provider for the dashboard
- Phase: 1 · Asked: 2026-11-03 (Phase 1, round 1)
- Needs an account and key with a provider. Current terms are reviewed and options presented at the start of Phase 1.
- Answer: —

#### Q11 · When to build "Record a trail" inside the app
- Phase: 1 · Asked: 2026-11-03 (Phase 1, round 1)
- It is listed with the dashboard items (Phase 1), but the app is built in Phase 2. Build an early editor-only version in Phase 1, or wait and record in the field with an external GPX app until then?
- Answer: —

#### Q12 · Source of ascent and descent per segment
- Phase: 1 · Asked: 2026-11-03 (Phase 1, round 1)
- From field recording only (GPS altitude can be inaccurate), or computed from an open elevation model and marked `needs_check` until Mohamad verifies?
- Answer: —

#### Q32 · Storing push tokens
- Phase: 1 (schema), used in Phase 5 · Not asked yet
- Sending alerts through Expo Push needs each device's push token. That means a `push_tokens` table and a public, rate-limited endpoint where the app registers its token (anonymous, no visitor accounts). This adds a table and must be mentioned in the privacy policy.
- Answer: —

#### Q33 · How "Report an error" works
- Phase: 2 · Not asked yet
- A rate-limited API endpoint + `reports` table shown in the dashboard, or a link that opens email or WhatsApp?
- Answer: —

#### Q34 · Images in content packs
- Phase: 1 · Asked: 2026-11-03 (Phase 1, round 1)
- Copying all images into every `content/v{n}/` repeats unchanged images in each version and uses disk space. Proposal: store each image once by a content hash and have `v{n}` reference them, so the app only downloads new images.
- Answer: —

#### Q13 · Expo, Apple, and Google Play accounts
- Phase: 2 · Not asked yet
- An Expo account to build the development build with EAS (the MapLibre map does not run in Expo Go). Apple Developer and Google Play Console accounts are needed in Phase 6.
- Answer: —

### Trails

#### Q14 · GPX files for the trails
- Phase: 1 · Asked: 2026-11-03 (Phase 1, round 1)
- Main trail, Monastery (Ad Deir), back trail to the Monastery, High Place of Sacrifice, Wadi al-Farasa, Al-Khubtha, Umm al-Biyara, Al-Madras, Little Petra.
- Answer: —

#### Q15 · Approved step count for each trail, and its source
- Phase: 1 · Not asked yet
- Answer: —

#### Q16 · Locations of stair starts and confusing junctions
- Phase: 1 · Not asked yet
- Answer: —

#### Q17 · Trails that need a guide or an extra ticket
- Phase: 1 · Not asked yet
- Answer: —

#### Q18 · Stroller-friendly trails
- Phase: 1 · Not asked yet
- Answer: —

### Services

#### Q19 · Locations of toilets, water, and first aid
- Phase: 1 · Not asked yet
- Answer: —

#### Q20 · Approved horse and carriage prices
- Phase: 4 · Not asked yet
- Answer: —

### Safety

#### Q21 · Approved emergency numbers [safety]
- Phase: 5 · Not asked yet
- Answer: —

#### Q22 · Safe high-ground points [safety]
- Phase: 5 · Not asked yet
- Answer: —

#### Q23 · Link with the Petra Development and Tourism Region Authority's early warning system, and who sends alerts [safety]
- Phase: 5 · Not asked yet
- Answer: —

### Content

#### Q24 · Who reviews the historical descriptions?
- Phase: 2 · Not asked yet
- Answer: —

#### Q25 · Photo permissions
- Phase: 2 · Not asked yet
- Permission to photograph inside the archaeological park for commercial use, and any other permissions needed for real photos.
- Answer: —

#### Q26 · Viator and Tripadvisor accounts
- Phase: 4 · Not asked yet
- Answer: —

#### Q27 · Local businesses to feature
- Phase: 4 · Not asked yet
- Answer: —

### Arabic (when Arabic is added)

#### Q05 · The app's Arabic name
- Deferred: the product is English only for now (2026-11-02).
- Answer: —

---

## Answered

#### Q01 · SIQ design system files
- Answered: 2026-11-02
- Mohamad provided `SIQ Design System.zip`, extracted to `brand/siq/source/`. Fonts: Cinzel and Arimo, both OFL Google Fonts.

#### Q02 · What stays from SIQ (palette)
- Answered: 2026-11-02
- Five colors only: `#000000`, `#932207`, `#d45e22`, `#1b1d26`, `#fac56e`, used the way siqexperiance.com uses them.

#### Q40 · Color roles and text neutrals
- Answered: 2026-11-02
- "Use the colors I gave you." Roles as proposed (red fill for the main action, sand accent, ember attention, black/dark surfaces, white and grey text).

#### Q39 · Dark only?
- Answered: 2026-11-02
- Dark theme is the default, plus a light version. Light theme added to `tokens.json` (red becomes the text accent; sand stays a fill).

#### Q03 · Does "by SIQ" appear?
- Answered: 2026-11-02
- No. "by SIQ" is not shown anywhere.

#### Q04 · Logo direction
- Answered: 2026-11-02
- "Make our new logo." No direction given, so three concepts are made, one per proposed direction (architectural mark, monogram, rock strata).

#### Q06 · Boundary and areas
- Answered: 2026-11-02
- "Area: Petra gov only." Read as: only the official government boundary of Petra District (OSM relation 13376070, to be confirmed on the map in task 0.3). If Mohamad meant the Petra Development and Tourism Region Authority's boundary instead, this changes.

#### Q07 · Places outside the district
- Answered: 2026-11-02 (from Q06)
- Left out: Petra District only.

#### Q09 · GitHub repository
- Answered: 2026-11-02
- Not now. If a remote repo becomes necessary, ask Mohamad first. Deploy without GitHub (see `HOSTING.md`).

#### Q30 · Domain
- Answered: 2026-11-02
- Mohamad's domain `siqexperiance.com`, already on the OrangeHost cPanel. Claude may create subdomains through the browser.

#### Q31 · Database library and dashboard login
- Answered: 2026-11-02 (approved with the Phase 0 plan)
- Knex, and secure cookie sessions stored in MySQL.

#### Q35 · Backup retention
- Answered: 2026-11-02 (approved with the Phase 0 plan)
- Keep the last 14 daily MySQL dumps on the server, plus a regular copy off the server.

#### Q36 · Monthly image generation budget
- Answered: 2026-11-02 (not needed)
- Images are made in the Gemini app on Mohamad's existing plan.

#### Q42 · Style trial, round 1
- Answered: 2026-11-02
- Splash A (layered strata) and home-sunset C (rock-cut facades). Home C resembles real Petra tombs, so it carries the "Artistic image" label.

#### Q28 · Micro plan limits
- Answered: 2026-11-02 (read from cPanel)
- Disk 4.88 GB (1.61 GB used), MySQL 3.28 GB, memory 1 GB, bandwidth unlimited, 100 processes. No inode or Node.js app limit shown. Newest Node.js: 20.20.2. Details in `HOSTING.md`.

#### Q41 · Fonts and icons
- Answered: 2026-11-02
- Keep them: Cinzel (headings), Arimo (everything else), Lucide icons.

#### Q43 · Dlagha
- Answered: 2026-11-02
- Far away; not included in the app's scope.

#### Q45 · Logo concept
- Answered: 2026-11-02
- Concept 2 (Monogram). No red app-icon background. Add a Petra element to represent the app. Revision round 1 of 2 follows.

#### Q49 · Inode limit of the Micro plan
- Answered: 2026-11-02 (from OrangeHost's plan page; cPanel shows no number)
- "File Limit (Inode): Unlimited" on https://www.orangehost.com/web-hosting. We still deploy only the bundled API (no `node_modules`, no repo).

#### Q46 · How to copy code to the server
- Answered: 2026-11-02
- GitHub for the code (private repo `mohamad-alhasanat/petra-city`, build-only `deploy` branch); the server receives only the built files over SSH with one key (see `HOSTING.md` → Deploying). Mohamad: "you can do everything without my permission"; granting access (keys) stays with him because the permission system blocks Claude from doing it.

#### Q47 · Email address for storage alerts
- Answered: 2026-11-02
- Mohamad's Gmail address (kept only in the server's `.env` as `ALERT_EMAIL`, not in the repo).

#### Q48 · Off-server backups
- Answered: 2026-11-03
- To Mohamad's OneDrive, pushed nightly by the server (method A: rclone, his one-time OneDrive authorisation). He wants it set up **as the last step, when the app is finished** (Phase 6). Until then: daily MySQL dumps on the server plus OrangeHost's 3-day backups only.

#### Q08 · Firebase account and billing plan
- Answered: 2026-11-02 (superseded)
- Firebase is replaced by OrangeHost cPanel hosting. Only a free Firebase project for the Android FCM key remains (Phase 5).

#### Q29 · Arabic type pairing
- Answered: 2026-11-02 (withdrawn)
- The product is English only for now.
