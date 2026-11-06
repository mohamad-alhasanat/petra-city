# Scope

## The district
The app covers Petra District (لواء البتراء) only:
- Wadi Musa (the center)
- Umm Sayhoun
- Al-Baidha
- Al-Taybeh
- Al-Rajif
- The Petra Archaeological Park

> Mohamad (2026-11-02): "Petra gov only": the official government boundary of Petra District. Dlagha is far away and is not included.

## Boundary
- File: `data/boundary/petra-district.geojson` (`confidence: confirmed`, `verified_by: Mohamad`, `last_verified: 2026-11-02`).
- **Approved by Mohamad on 2026-11-02.** Source: OpenStreetMap relation **13376070**, "لواء البتراء / Petra District", `admin_level=5`, inside Ma'an Governorate (`admin_level=4`). Wikidata: Q27126245.
  - The relation's existence was checked through Overpass on 2026-11-02. Its geometry has not been downloaded yet.
  - OSM has a lower level inside it (`admin_level=6`), including relation 13376076 "Petra Sub-District".
- Downloaded 2026-11-02 (`pnpm boundary:fetch`): a single polygon with a 46-point outer ring, which is how detailed it is in OpenStreetMap.
- Checked 2026-11-02 (`data/boundary/preview.html`): the OSM points for Wadi Musa, Umm Sayhoun, Al-Baidha, Al-Taybeh and Al-Rajif are all inside.
  - **The Petra Archaeological Park** has no boundary in OpenStreetMap (Q44).
- Steps: download → show on a map to Mohamad → approve, or Mohamad draws it by hand in the dashboard if it is not accurate.
- Every map, search result, place, and event must be inside the boundary. Anything outside is refused at publish time or flagged.
- Places outside the district are left out (Q07, 2026-11-02).

## Sections (first release)
Bottom tabs: Home · Map · Explore · Trails · My Trip. Map, Explore and Home redesigned with Mohamad on 2026-11-06 (Q65–Q71).

- **Categories** (the map pills, the Explore cards and Home's Recommended row): Archaeological Sites, Things To Do (experiences and events), Restaurants, Accommodation, Viewpoints, Transportation, Services (toilets, water, first aid, ATMs, pharmacies, visitor centre, SOS), Offers (deals from restaurants, hotels and activity providers: data in a later task, Q66). Villages stay on the map and in search.
- **Home:** photo of the moment, safety alert, Recommended for You (one card per category, chosen in the dashboard, Q67), the Offers card, today's events, Services. No search on Home (Q70). Plan your day is left out of the first release.
- **Map:** offline, with category pins (an icon per category; no ratings, Q65). Six filter pills at the bottom: Archaeological Sites, Things To Do, Restaurants, Accommodation, Viewpoints, Services (transport shows under Services). Tapping a pin shows a preview card (picture, close, save, name, category, straight-line distance, open now). Round buttons at the top: show where I am, Layers (trails and safe points, Q71), the exit.
- **Explore:** search at the top (Q70), then the eight category cards; each opens its own page.
- **Trails:** a card per trail: distance, time, ascent, steps, difficulty, Start button.
- **Things To Do** (was Experiences and events): Petra by Night, cooking, Turkish bath, Bedouin dinner, horses, craft workshops, the SIQ experience; events.
- **My Trip:** favorites, downloaded packs. (A language setting comes when Arabic is added.)

## Not in the first release
- Selling entry tickets (link to the official gateway only).
- Visitor accounts.
- In-app payment.
