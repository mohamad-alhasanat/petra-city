# Scope

## The district
The app covers Petra District (لواء البتراء) only:
- Wadi Musa (the center)
- Umm Sayhoun
- Al-Baidha
- Al-Taybeh
- Al-Rajif
- Dlagha
- The Petra Archaeological Park

> The list is waiting for Mohamad's confirmation (Q06).

## Boundary
- File: `data/boundary/petra-district.geojson` (not created yet, task 0.3).
- Candidate source: OpenStreetMap relation **13376070**, "لواء البتراء / Petra District", `admin_level=5`, inside Ma'an Governorate (`admin_level=4`). Wikidata: Q27126245.
  - The relation's existence was checked through Overpass on 2026-11-02. Its geometry has not been downloaded yet.
  - OSM has a lower level inside it (`admin_level=6`), including relation 13376076 "Petra Sub-District".
- Steps: download → show on a map to Mohamad → approve, or Mohamad draws it by hand in the dashboard if it is not accurate.
- Every map, search result, place, and event must be inside the boundary. Anything outside is refused at publish time or flagged.
- Places outside the district: external link, or left out? Decision pending (Q07).

## Sections (first release)
- **Home:** photo of the moment, safety alert, plan your day, today's highlights.
- **Map:** offline, with layers: landmarks, trails, services, food, accommodation, safe points.
- **Explore:** the archaeological site, the district's villages, nature and viewpoints.
- **Trails:** a card per trail: distance, time, ascent, steps, difficulty, Start button.
- **Experiences and events:** Petra by Night, cooking, Turkish bath, Bedouin dinner, horses, craft workshops, the SIQ experience, Viator tours.
- **Services:** toilets, water, first aid, ATMs, pharmacies, transport, visitor center, SOS.
- **My Trip:** favorites, day plan, downloaded packs. (A language setting comes when Arabic is added.)

## Not in the first release
- Selling entry tickets (link to the official gateway only).
- Visitor accounts.
- In-app payment.
