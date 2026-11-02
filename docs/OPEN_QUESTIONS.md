# Open questions

- At most 10 questions are asked per round.
- **[safety]**: a safety question. Release builds are blocked until it is answered (`pnpm check:content --release`).
- When answered: record the answer and date, and move the question to "Answered" at the bottom. Questions are never deleted.
- Each question lists the phase that needs it, and when it was asked (or "not asked yet").

---

## Asked (round 1: 2026-11-02, round 2: 2026-11-02)

### Identity

#### Q02 · Palette: what stays from SIQ and what changes
- Phase: 0 · Asked: round 1, again in round 2
- Proposal: keep Cinzel + Arimo, SIQ's spacing, radii, and motion, and SIQ sand as the gold.
- Choose palette A, B, or C in `brand/options.html`.
- Answer: —

#### Q03 · Does "by SIQ" appear, and where?
- Phase: 0 · Asked: round 1, again in round 2
- Options: splash screen, About page, store listing, next to the logo, or nowhere.
- Answer: —

#### Q04 · Logo direction
- Phase: 0 · Asked: round 1, again in round 2
- Abstract architectural mark, monogram, or rock strata?
- Proposal: one concept per direction, so the three concepts are truly different.
- Answer: —

#### Q05 · The app's Arabic name
- Phase: 0 · Asked: round 1, again in round 2 · Blocks task 0.7
- Needed for the logo, the splash screen, and the store pages. Examples for comparison only: «بترا سيتي», «مدينة البتراء».
- Answer: —

#### Q29 · Arabic type pairing
- Phase: 0 · Asked: round 2
- SIQ has no Arabic typeface, and Cinzel and Arimo have no Arabic letters. Choose pairing 1, 2, or 3 in `brand/options.html`.
- Answer: —

### Scope

#### Q06 · Confirm the boundary and areas
- Phase: 0 · Asked: round 1, again in round 2
- Is the list of areas complete? Wadi Musa, Umm Sayhoun, Al-Baidha, Al-Taybeh, Al-Rajif, Dlagha, the Petra Archaeological Park.
- OpenStreetMap has relation 13376070, "لواء البتراء / Petra District" (admin_level 5, in Ma'an Governorate). It will be shown on a map in task 0.3.
- Answer: —

#### Q07 · Places outside the district
- Phase: 0 · Asked: round 1, again in round 2
- Show them as external links, or leave them out entirely?
- Answer: —

### Infrastructure

#### Q09 · GitHub repository
- Phase: 0 · Asked: round 1, again in round 2
- A private GitHub repo, or stay local for now?
- cPanel Git Version Control deploys by pulling from a remote repo, so deployment through it needs one. The alternative is FTP.
- Answer: —

#### Q30 · Domain
- Phase: 0 · Asked: round 2
- Which domain will the hosting use (for HTTPS, Cloudflare, `/api`, `/admin`, and the content pack)? Is it already on OrangeHost?
- Answer: —

#### Q31 · Database library and dashboard login
- Phase: 0 · Asked: round 2 (as part of the plan approval)
- Recommendation: **Knex** (pure JavaScript and light, which suits shared hosting and inode limits) and **secure cookie sessions** stored in MySQL (the dashboard and API share one domain, so cookies are simpler and safer than JWT here).
- Answer: —

#### Q35 · Backup retention
- Phase: 0 · Asked: round 2 (as part of the plan approval)
- Proposal: keep the last 14 daily MySQL dumps on the server, and also copy them off the server regularly (backups on the same account don't survive losing the account).
- Answer: —

---

## Deferred to later phases (not asked yet)

### Infrastructure

#### Q28 · Micro plan limits
- Phase: 0 · Not asked: Claude reads them from cPanel once Mohamad logs in
- Disk space, monthly transfer, inodes, number of Node.js apps.
- Answer: —

#### Q10 · Satellite imagery provider for the dashboard
- Phase: 1 · Not asked yet
- Needs an account and key with a provider. Current terms are reviewed and options presented at the start of Phase 1.
- Answer: —

#### Q11 · When to build "Record a trail" inside the app
- Phase: 1 · Not asked yet
- It is listed with the dashboard items (Phase 1), but the app is built in Phase 2. Build an early editor-only version in Phase 1, or wait and record in the field with an external GPX app until then?
- Answer: —

#### Q12 · Source of ascent and descent per segment
- Phase: 1 · Not asked yet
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
- Phase: 1 · Not asked yet
- Copying all images into every `content/v{n}/` repeats unchanged images in each version and uses disk space. Proposal: store each image once by a content hash and have `v{n}` reference them, so the app only downloads new images.
- Answer: —

#### Q13 · Expo, Apple, and Google Play accounts
- Phase: 2 · Not asked yet
- An Expo account to build the development build with EAS (the MapLibre map does not run in Expo Go). Apple Developer and Google Play Console accounts are needed in Phase 6.
- Answer: —

### Trails

#### Q14 · GPX files for the trails
- Phase: 1 · Not asked yet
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

#### Q25 · Photo sources and filming permission
- Phase: 2 · Not asked yet
- Includes whether SIQ's own photos (`brand/siq/source/assets/images/`) can be used in the app.
- Answer: —

#### Q26 · Viator and Tripadvisor accounts
- Phase: 4 · Not asked yet
- Answer: —

#### Q27 · Local businesses to feature
- Phase: 4 · Not asked yet
- Answer: —

---

## Answered

#### Q01 · SIQ design system files
- Answered: 2026-11-02
- Mohamad provided `SIQ Design System.zip`, extracted to `brand/siq/source/` (tokens, guideline cards, components, logos, photos, and the 11-page Brand Guidelines PDF).
- Fonts: Cinzel (headlines) and Arimo (H2 and body), both Google Fonts under the SIL Open Font License, so they can be bundled in the app. No font files were included; they will be fetched from Google Fonts.
- SIQ has no Arabic typeface → Q29.

#### Q08 · Firebase account and billing plan
- Answered: 2026-11-02 (superseded)
- Firebase is replaced by OrangeHost cPanel hosting. Only a free Firebase project for the Android FCM key remains (Phase 5).
