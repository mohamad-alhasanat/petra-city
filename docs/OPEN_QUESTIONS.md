# Open questions

- At most 10 questions are asked per round.
- **[safety]**: a safety question. Release builds are blocked until it is answered (`pnpm check:content --release`).
- When answered: record the answer and date, and move the question to "Answered" at the bottom. Questions are never deleted.
- Each question lists the phase that needs it, and when it was asked (or "not asked yet").

---

## Asked (latest: round 3, 2026-11-02)

### Brand

#### Q40 · Color roles and text neutrals
- Phase: 0 · Asked: round 3
- Proposal (see `BRAND.md` and `brand/preview.html`):
  - red = primary action fill only, with a white label (red text or icons fail AA on black and dark);
  - sand = highlights, titles, active states, links, secondary buttons;
  - ember = warnings and attention;
  - black and dark = surfaces;
  - white and the website's greys (`#d1d5db`, `#9ca3af`) for text.
- Answer: —

#### Q39 · Dark only?
- Phase: 0 · Asked: round 3
- The website and the five colors are dark-first. Dark only for now, or should a light or high-contrast mode for midday sun be planned for later?
- Answer: —

#### Q41 · Fonts and icons
- Phase: 0 · Asked: round 3
- Cinzel (headings) + Arimo (everything else), and Lucide icons: the same as siqexperiance.com?
- Answer: —

#### Q03 · Does "by SIQ" appear, and where?
- Phase: 0 · Asked: rounds 1, 2, 3
- Options: splash screen, About page, store listing, next to the logo, or nowhere.
- Answer: —

#### Q04 · Logo direction
- Phase: 0 · Asked: rounds 1, 2, 3
- Abstract architectural mark, monogram, or rock strata?
- Proposal: one concept per direction, so the three concepts are truly different.
- Answer: —

#### Q36 · Monthly image generation budget
- Phase: 0 · Asked: round 3
- The maximum monthly spend on Gemini image generation.
- Update 2026-11-02: images are now made in the Gemini app on Mohamad's existing plan, so this only matters if the API is used later.
- Answer: —

### Scope

#### Q06 · Confirm the boundary and areas
- Phase: 0 · Asked: rounds 1, 2, 3
- Is the list of areas complete? Wadi Musa, Umm Sayhoun, Al-Baidha, Al-Taybeh, Al-Rajif, Dlagha, the Petra Archaeological Park.
- OpenStreetMap has relation 13376070, "Petra District" (admin_level 5, in Ma'an Governorate). It will be shown on a map in task 0.3.
- Answer: —

#### Q07 · Places outside the district
- Phase: 0 · Asked: rounds 1, 2, 3
- Show them as external links, or leave them out entirely?
- Answer: —

### Infrastructure

#### Q09 · GitHub repository
- Phase: 0 · Asked: rounds 1, 2, 3
- A private GitHub repo, or stay local for now?
- cPanel Git Version Control deploys by pulling from a remote repo, so deployment through it needs one. The alternative is FTP.
- Answer: —

#### Q30 · Domain
- Phase: 0 · Asked: rounds 2, 3
- Which domain will the hosting use (for HTTPS, Cloudflare, `/api`, `/admin`, and the content pack)? Is it already on OrangeHost?
- Answer: —

#### Q31 · Database library and dashboard login
- Phase: 0 · Asked: rounds 2, 3 (as part of the plan approval)
- Recommendation: **Knex** (pure JavaScript and light, which suits shared hosting and inode limits) and **secure cookie sessions** stored in MySQL (the dashboard and API share one domain, so cookies are simpler and safer than JWT here).
- Answer: —

#### Q35 · Backup retention
- Phase: 0 · Asked: rounds 2, 3 (as part of the plan approval)
- Proposal: keep the last 14 daily MySQL dumps on the server, and also copy them off the server regularly (backups on the same account don't survive losing the account).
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
- On every generated image, or only on generated images of real landmarks, with a general note in the About page?
- Answer: —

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
- Mohamad provided `SIQ Design System.zip`, extracted to `brand/siq/source/` (tokens, guideline cards, components, logos, photos, and the 11-page Brand Guidelines PDF).
- Fonts: Cinzel and Arimo, both Google Fonts under the SIL Open Font License. No font files included.

#### Q02 · What stays from SIQ (palette)
- Answered: 2026-11-02
- Mohamad chose five colors only: `#000000`, `#932207`, `#d45e22`, `#1b1d26`, `#fac56e`, used the way siqexperiance.com uses them. Round 1 palettes A/B/C are superseded. Role mapping: Q40.

#### Q08 · Firebase account and billing plan
- Answered: 2026-11-02 (superseded)
- Firebase is replaced by OrangeHost cPanel hosting. Only a free Firebase project for the Android FCM key remains (Phase 5).

#### Q42 · Style trial, round 1: pick one option per slot
- Answered: 2026-11-02
- Splash **A** (layered strata) and home-sunset **C** (rock-cut facades). Home C resembles real Petra tombs, so it carries the "Artistic image" label.

#### Q29 · Arabic type pairing
- Answered: 2026-11-02 (withdrawn)
- The product is English only for now. Arabic fonts will be chosen when Arabic is added.
