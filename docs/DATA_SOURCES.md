# Data sources

## Priority (highest first)
1. Mohamad's field recording.
2. Official sources: visitpetra.jo, pdtra.gov.jo, visitjordan.com.
3. A licensed tour guide.
4. OpenStreetMap (storage allowed, with attribution).
5. Viator Partner API (not used: Phase 4 dropped, 2026-11-05).
6. Tripadvisor Content API (not used: Phase 4 dropped, 2026-11-05).
7. Google Places.

## General rules
- Tripadvisor, Viator, Google, and others are used for research and cross-checking.
- On conflict between sources, or when a fact exists only in an unofficial source: ask Mohamad and add the question to `OPEN_QUESTIONS.md`.
- Never copy text, photos, or reviews from any website into our database, and never scrape websites. Write the fact in our own words, with a link.
- Browser research (Claude in Chrome) is for cross-checking only: no copying, no bulk collection.
- Every place page has a "Report an error" button (mechanism: Q33).
- Before integrating with any provider: review its current terms and record the review date in its section below.
- **Images:** never from the internet or stock libraries. App images are either AI-generated art or Mohamad's real photos (see `IMAGE_STYLE.md`).

## No source tracking per record (Q84, Mohamad, 2026-11-07)
- Records carry no source, source link, verifier, verification date or confidence, in the dashboard or the app, and nothing requires them: publishing, the content pack and `pnpm check:content` do not check them. The rules above still say where facts may come from.
- Until 2026-11-07 every record had these provenance fields, and a weekly job flagged records last verified more than 90 days ago (events: 30). The columns (`source_id`, `source_url`, `verified_by`, `last_verified`, `confidence`) and the `sources` table stay in the database, optional and hidden, so older values are kept; the stale check is gone.

---

## Provider rules

> These are our starting policies as set by Mohamad. They do not replace the official terms, which are reviewed before implementation.

### OpenStreetMap
- Storage allowed with attribution. License: ODbL. The credit "© OpenStreetMap contributors" appears in the app and the dashboard.
- App map: PMTiles clipped to the district, bundled inside the app.
- Currently used for the district boundary: relation 13376070 (see `SCOPE.md`).
- **Base map** (task 1.4, Q54): `data/map/petra-district.pmtiles`, cut by `pnpm map:build` from the Protomaps daily build of OpenStreetMap (`build.protomaps.com`, list at `build-metadata.protomaps.dev/builds.json`). An ODbL Produced Work: the credit "© OpenStreetMap contributors" is always visible. Protomaps asks users to copy the file to their own storage, which is what we do. `data/map/map.json` records the build, its date and checksums.
- **Walking paths for routing** (Mohamad, 2026-11-05: "yes, use OpenStreetMap paths"): `data/paths/osm-paths.json`, built by `pnpm paths:build` from the Overpass API (footpaths, tracks, stairways and streets inside the district; ways closed to people on foot are left out). The file records the OpenStreetMap data's date, the licence and the attribution; every figure is `needs_check`. Lengths come from the paths' shapes, ascent and descent from Copernicus GLO-30. The app carries the file and Go uses it only where no recorded path goes, saying so on every route. It is a derivative database under the ODbL: it is kept separate from our own records, and if the app is published it must be offered under the ODbL on request (to be written into the legal notice, Phase 6).
- Map label fonts: Noto Sans glyphs from `github.com/protomaps/basemaps-assets` (SIL Open Font License), only the ranges our labels use.
- Terms last reviewed: 2026-11-04 (Protomaps downloads page; OpenStreetMap tile policy 2026-11-03).

### Copernicus DEM GLO-30 (elevation, Q57)
- Used only for segment ascent and descent, and point heights: `data/elevation/` (`pnpm elevation:build`, 1.6 MB, the district's window of tile N30 E035 from AWS Open Data). Every figure is `needs_check` until Mohamad confirms it.
- Licence: ESA "COP-DEM-GLO-30-F", free, commercial use allowed; accepted by Mohamad on 2026-11-04. Notices in `data/elevation/elevation.json`; the app's legal notice must carry them (Phase 6).
- Terms last reviewed: 2026-11-04.

### Viator Partner API
- Not used. Phase 4 ("Viator tours", "live Tripadvisor ratings") was dropped by Mohamad on 2026-11-05: no Viator tours are shown and no commission is earned through Viator. The columns `activities.viator_product_code` and `activities.booking_url` stay, unused.
- Viator is used only as a **design model**: its supplier product builder (read in Mohamad's own supplier account, never submitted) and its public product pages. We learn the structure, never the content. Research: `docs/research/booking-benchmark.md` (2026-11-08, 2026-11-17/18).
- Terms last reviewed: —

### Tripadvisor Content API
- Not used (Phase 4 dropped, 2026-11-05). No ratings from other sites are shown (Q65); reviews are Petra City's own (Stage D). The column `places.tripadvisor_location_id` stays, unused.
- Its AI Assistant's itinerary view (results beside the chat, day tabs, numbered cards, numbered map pins) is a **design model** for the trip planner (Stage G), from Mohamad's screenshot of 2026-12-10: structure only, nothing copied.
- Terms last reviewed: —

### Booking.com
- Not a data source: nothing from it is stored or shown. Its public property pages were studied as a **design model** for places to stay (room table, house rules, search by dates and guests), 2026-11-17. Research: `docs/research/booking-benchmark.md`.

### Google Places
- Its content is not shown on top of a non-Google map.
- Coordinates are stored for 30 days at most.
- So we use an "Open in Google Maps" button, or a live display that credits Google.
- Terms last reviewed: —

### Official sources
- visitpetra.jo, pdtra.gov.jo, visitjordan.com: write the fact in our own words, with the link.

### MET Norway (weather forecast, Stage G3, Q281)
- The forecast on each trip-plan day and on My Trip comes from MET Norway's `locationforecast` API (api.met.no). Free; the data is licensed under CC BY 4.0 and NLOD 2.0, which allow commercial use with credit. The credit "Based on data from MET Norway" is shown under every forecast. It must never suggest that MET Norway endorses Petra City, and the name "Yr" and its logo are never used.
- Called only from our API, never from the phone. Each request carries:
  - a User-Agent naming the app and a contact (`WEATHER_CONTACT`, Mohamad's choice);
  - coordinates with at most 4 decimals.
- Each answer is kept until its `Expires` time and asked for again with `If-Modified-Since`. MET Norway's limit is 20 requests a second for all users together; we send about one an hour. No visitor data is sent.
- Shown, never stored as content, and never a safety warning: warnings stay with Petra City's alerts and the safe-points map.
- Open-Meteo was not chosen: its free API is for non-commercial use only.
- Terms last reviewed: 2026-12-10 (api.met.no terms of service and licence pages). Read again before G3 is built.

### Google Search (Ask about Petra, Stage G3, Q277)
- "Search Google for this" opens Google in the visitor's own browser, with their words and "Petra". Petra City fetches nothing from Google and stores or shows nothing from it.
