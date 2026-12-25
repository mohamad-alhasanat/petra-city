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
- Exception (Mohamad, 2026-11-18, Q158): a transport listing (a transfer or a driver) may name a pickup or drop-off outside the district, such as an airport, Amman or Aqaba, as typed words. It is never stored as coordinates and never shown on the map.
- Changed for the new Driver (Mohamad, 2026-12-21/23, Q303, Q327; Stage H, design approved 2026-12-24): a driver's routes may start and end anywhere in Jordan. Each route's meeting point and drop-off point are set by the driver in words and as exact pins; visitors see them on the listing and on their booking, and can't move them. They are never places on the Map tab or in search. Live since 2026-12-25; the rule above still covers transport listings that are not booked as rides (rentals, bus seats, luggage only).
- Places outside the district are left out (Q07, 2026-11-02).

## Sections (first release)
Bottom tabs: Explore (the first screen) · Map · Trails · My Trip · Account (Mohamad, 2026-11-06, Q72–Q75; Map and Explore redesigned the same day, Q65–Q71). The app is left to right only until Arabic is added.

- **Categories** (the map pills, the Explore cards, the Recommended row, and the dashboard's menu): Archaeological Sites, Things To Do (experiences and events), Restaurants, Accommodation, Viewpoints, Transportation, Offers (deals from restaurants, places to stay and experiences, each shown until its last day, Q75), Services (toilets, water, first aid, ATMs, pharmacies, visitor centre, SOS). Villages stay on the map and in search.
- **Explore** (the first screen): search at the top (Q70), safety alerts, Recommended for You (one card per category, chosen in the dashboard, Q67), the Offers banner (how many are on today), then the eight category cards; each opens its own page. There is no Home tab (Q72). Plan your day is part of My Trip (the trip planner, Stage G, 2026-12-10).
- **Map:** offline, with category pins (an icon per category; no ratings, Q65). Six filter pills at the bottom: Archaeological Sites, Things To Do, Restaurants, Accommodation, Viewpoints, Services (transport shows under Services). Tapping a pin shows a preview card (picture, close, save, name, category, straight-line distance, open now). Round buttons at the top: show where I am, Layers (trails and safe points, Q71), the exit.
- **Trails:** a card per trail: distance, time, ascent, steps, difficulty, Start button.
- **Things To Do** (was Experiences and events): Petra by Night, cooking, Turkish bath, Bedouin dinner, horses, craft workshops, the SIQ experience; events.
- **My Trip** (Stage G, 2026-12-10, Q277–Q289): **Plan my trip**: the visitor gives dates (1–7 days), who is coming, interests, pace, needs, the stay and transfers, and a budget in JOD; our own planner (no AI company, Q279) builds a day-by-day plan from published records, shown with day tabs, numbered cards and a map, and changed with Swap, Move, Remove and Add; a plan is booked and paid in one payment, each provider confirming their own booking (Q278). Also Your plans, Saved places (the favourites), **Ask about Petra** (what Petra City published, then "Search Google for this", Q277) and the weather (MET Norway, Q281). Planning needs no account (Q280); booking a plan needs sign-in.
- **Account:** Sign in / Create Account and "Become a Service Provider in Petra", both "Coming soon" (Q73); then settings: theme (phone setting, dark, light), the content on this phone and Download everything, app version and credits. (A language setting comes when Arabic is added.)

## Not in the first release
- Selling Petra entry tickets on their own (link to the official gateway only). This stays true in the marketplace too. Since 2026-11-18 (Q161) a provider's tour may include the entry ticket in its own price, shown as "Petra entry ticket included", and since 2026-11-19 (Q188) a Things To Do listing may too; whether this is allowed by the authorities is still to verify (Q174).
- (Changed 2026-11-07, Q76: visitor accounts, the service-provider marketplace and bookings with in-app payment are now part of the first release, which waits until they are ready. PHASES.md → Accounts and marketplace.)
