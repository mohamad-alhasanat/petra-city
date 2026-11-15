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
  - **Forgotten password:** reset on the server in cPanel → Terminal (`~/nodevenv/petra-api/20/bin/node ~/petra-api/reset-password.cjs`); steps in `HOSTING.md` → Dashboard login.
  - **Invitation page:** an editor opens the link and chooses a password.

### Content screens (built in task 1.3, 2026-11-04)
- **Menu** (redesigned in E1, 2026-11-13, from the canvas Mohamad approved that day; the categories still follow `packages/shared/src/categories.ts`): six groups, each with its own Lucide icon. Home · **Marketplace** (Listings to review, Service providers, Bookings, Reviews, Provider updates; owner only) · **App content** (the app's Explore categories, in the same order and with the app's own icons: Archaeological Sites, Things To Do, Tour Guides, Restaurants, Accommodation, Viewpoints, Transportation, Offers, Services) · **Map & safety** (Trails, Villages & other places, Safety alerts, Route test) · **Change log** · **Settings** (Storage, and for the owner Choice lists, App visuals and Editors; then the Guide). A group opens in place and the group of the open page stays open; a number shows what waits. The menu **folds to its icons** (the button at its top; the browser keeps the choice); a folded group's icon opens the full menu on that group. Your name, role and Account sit at its foot with Sign out. On a phone the menu slides in from the side (the menu button at the top; Escape, the close button or the dimmed page closes it).
- **Top bar** (E1): **where you are** (the group and the page; on a record, a provider, a booking or a review, the page links back), the **search** box (Q135: pages and records by name, and for the owner service providers by business or applicant name or email, and bookings by code, the visitor's name or the listing; Enter opens the results, each opening its page; **Ctrl K** puts the cursor in it from anywhere), the theme and the Guide.
  - The tables did not change: Archaeological Sites, Restaurants, Accommodation and Viewpoints list places by category; Transportation lists services of type transport; Services lists the other services, with a second tab for visitor centres (places, Q74); Things To Do has Experiences and Events tabs; Villages & other places lists places marked Village or Other.
  - **Add** on a page starts the record in that page's category (New restaurant is already a Restaurant). The category stays editable; after saving, the record shows on its new page. A record keeps its address (`#/places/ID`), whichever page lists it.
- **Home** (redesigned in E2, 2026-11-14): the greeting with the date (Petra time) and what needs you, with how long the oldest has waited. **Needs you** (owner): five cards (listings to review, provider applications, business profiles to review, reported reviews, bookings not answered after 20 hours), each with how many, how long the oldest has waited, and one button; the first card where something waits has the screen's red button. **Marketplace this month** (owner): providers live, the providers' listings and offers live in the app (Q134), bookings this month, and Petra City's 20% (booked, not paid until payments start), with a link to Bookings. **Recent activity**: the last five lines of the change log. **App content**: the version phones download and what was left out, with **Update the app's content now** (owner); what is in it, the JSON and GeoJSON downloads and the recent versions open under their own lines. **System**: the hosting's disk and whether the server, the database and mail answer. **App content at a glance**: the nine categories with their icons, how many are published and how many wait for review. An editor sees the greeting, activity, app content, system and categories. On a phone the cards and figures sit two to a row.
- **Settings → Choice lists** (owner, Q88): the options of every dropdown. Open lists (experience, accommodation, restaurant and transport types, price units, and from 2026-11-09 **What's included** and **Languages**, which start empty) take options of your own: add, rename, reorder, delete (only when no record uses it). From 2026-11-15 (Q142, Q150) the built-in options of these lists can be deleted too, except the price units per person, per hour and per night (bookings count with them, "Needed for bookings"), and providers can choose every option: there is no "Providers can choose it" box any more; delete an option you don't want. Experience types show the picture the app uses for each built-in type. Built-in lists are renamed and reordered.
- **Settings → App visuals** (owner): upload your own photo for each category cover and the Trails and My Trip covers; phones show it at their next content update. "Back to the built-in image" undoes it (your photo is deleted).
- **Photos** on experiences and services too (M2.4); a provider's own photos arrive with their listing, credited to them. A provider's phone, WhatsApp and website are for you only: the app never shows them (Q89).
- **MARKETPLACE → Listings to review** (owner only, step M2.2, 2026-11-07): every new listing, offer or change sent by a service provider from the app, oldest first, with the provider and whether it is new or a change to a live listing. Open one: the record page shows a **Service provider** card (business and category; phone, WhatsApp, email and a link to their application). Correct it if needed (a place still needs its first real photo), then **Publish**, or **Send back** with the reason the provider sees. The provider is told by email either way. A change to a live listing waits the same way: the app keeps the published version until you publish it. From 2026-11-09 (B1) providers add a listing in steps and save it as they go: a listing they have not sent yet shows as a draft with no Publish or Send back, and reaches this list when they send it with its 3 photos. Listings also carry what is included and not included, the languages and who can join (wheelchair users, strollers), shown in the review panel and on the record page. From 2026-11-09 (B2) providers also mark days in their calendar (sold out, or not operating); it applies at once, without review (Q93), and the record page lists the next marked days under **Calendar**. The change log shows it as "marked days in the calendar of". From 2026-11-09 (B3) providers also write a **business profile** (the name shown to visitors, a logo and cover photo, a short about and the languages they speak): it waits on their page under **Service Providers** (a "Profile to review" mark in the list, and in the menu count and on Home), with what changed against the version in the app and the check for phone numbers, links and emails. **Publish** puts the "Hosted by" card on their listings and their page in the app; **Send back** returns it with your reason. They are told by email either way. From 2026-11-09 (B4) every decision you take on an application, listing, offer or business profile also reaches the provider in the app's **Notifications** (Q98: no push), with your reason when you send something back. From 2026-11-10 (C1) Things To Do and Tour Guides listings carry their **booking rules**: when visitors can come (set start times, or any time in the opening hours), how many hours before the start booking closes, the most guests in one booking, whether bookings are confirmed instantly or by the provider within 24 hours, and the meeting point in words (the pin under Location is where they meet). Providers must fill them in to send such a listing. The review panel shows them on the **How it is booked** and **Meeting point** lines, and the record page has the same boxes (start times typed as "10:00, 18:30"). The app shows them to visitors as "How booking works". From 2026-11-10 (C2.1) they also have **Places at each time** (for "any time in the opening hours": places for the whole day): visitors book in the app (a day from the calendar, a start time, guests), and bookings stop when the places are taken. Booking is switched off on the live server until payments work; the bookings are listed under **MARKETPLACE → Bookings** (C2.3, below).
- **MARKETPLACE → Bookings** (owner only, C2.3, 2026-11-11, Q119–Q121): every booking made in the app. At the top, **this month** by the booking's day: how many bookings, the total booked, Petra City's 20% and the providers' 80%. They count the bookings that stand (waiting, confirmed, checked in, and late cancellations with no refund); nothing is paid until payments work. Choose the **days** (all, today, tomorrow, the next 7 days, this month) and **where it stands** (each with how many), or **search** a code (with or without "PC-"), a visitor's name or email, a listing or a provider: an email about "booking PC-7K2Q" finds it at once. The list shows the code, the listing and provider, when, guests, the total, the 20% and where it stands (a booking waiting for the provider shows the hours left). Open one for the visitor (name and email, for you only), the listing and provider (each a link), the meeting point, the money as booked, and its history (booked, the time to answer by, confirmed, checked in, cancelled with the reason). **Cancel for Petra City** (a waiting or confirmed booking, before it starts): write the reason, which the visitor and the provider read in the app and by email; the visitor gets a full refund. The dashboard asks once more, and the change log shows it. The menu counts the bookings a provider has not answered after 20 hours (they have 24); Home shows them under **Needs you**, with this month's bookings. A provider's page lists their bookings in numbers, with how often they cancel the bookings they confirmed (Q116), and opens their bookings in the list.
- **MARKETPLACE → Reviews** (owner only, D3, 2026-11-12, Q129–Q132): visitors' reviews of providers' listings show in the app at once (Q123); a provider can reply publicly and report a review with a reason. **Reported** lists the reported ones, the oldest report first, with the provider's reason: **Keep it** (it stays in the app; the provider is told, and cannot report it again unless the visitor changes it) or **Remove…** with a reason the visitor reads in the app and by email (the review is deleted for good; the provider who reported it is told). **All reviews**: every review, newest first, by stars (with how many of each), or found by listing, provider, the visitor's first name or the words; open one to remove it the same way even when nobody reported it, or to **Remove the reply…** of its provider with a reason they read (the review stays). If the visitor changed the review, or the provider the reply, while you were reading it, the dashboard says so and shows it again before you decide. The menu and Home count the reported reviews waiting; a provider's page shows their average, how many reviews, how many they reported, and opens their reviews. The change log shows each decision with your reason.
- **MARKETPLACE → Provider updates** (owner only, B4, 2026-11-09, Q100): write to providers once. A title, the message, and **Who sees it**: all approved providers, or those of some categories (each shows how many it has). The preview shows it as providers see it on Today. **Send to N providers** sends it: they find it on Today in Provider Mode and in Notifications, and by email. An update cannot be changed once sent. **Sent** lists each update with who it was for, when and by whom, and how many providers have seen it ("2 of 5"). The change log shows it as "sent the update to providers".
- **A provider's page** (redesigned in E4, 2026-11-14): at the top their mark (their logo once their business profile is in the app), the business name, category, state and who decided, with **Email the provider** and the decision (**Approve**, **Reject…** or **Withdraw approval…**). Below, tabs (the tab is kept in the address, so a link can open one): **Overview** (a business profile waiting, with Review it; the application with the contact only you see; their listings live and in review, their rating, and **Their 80%** of this month's bookings that stand: booked, not paid until payments start (Q137); their next closed days), **Listings** (each with where it stands and its quality), **Business profile** (Publish or Send back), **Calendar** (every closed or sold-out day ahead, each opening its listing), **Bookings** and **Reviews** (in numbers, each opening the full list filtered to them), **Activity** (the change log about them: their application and profile, their listings and offers with the reviews on them, their bookings). An application shows Overview and Activity only. Home's Business profiles card opens the provider's profile tab when one waits.
- **MARKETPLACE → Service Providers** (owner only, step M1.2, 2026-11-07): the applications sent from the app's Account tab, in three lists: Waiting (oldest first), Approved, Rejected. An application shows the category, name or business name, phone and WhatsApp (as links), location, description, and the applicant's name and email. **Approve** (the applicant gets an email and can switch to Provider Mode), **Reject** or **Withdraw approval**, with a reason the applicant sees. The change log records each decision. Removing a provider (Q148, 2026-11-15): Withdraw approval deletes their listings, offers and business profile from the app, and they get the reason by email; deleting one listing never removes its provider. Their account stays for browsing and booking; only they can delete it, in the app (Account → Settings → Delete my account).
- **A category's page** (redesigned in E3, 2026-11-14; also Trails, Villages & other places and Safety alerts): the category's icon, how many are published and how many wait for review, and the red **New …** button. Below: **search** by name, the filters **All, Published, In review, Draft** (each with how many), **sort** (last changed first, or name A to Z; where providers have listings, also quality, best first), and **list or cards** (the browser keeps the choice). Each record shows its first photo (or the category's icon), who added it (the provider, or Petra City), where it stands and when it last changed; a provider's listing also shows its **quality** (Excellent, Good or Needs work, Q94, as the provider sees it). "+ live version" marks a record whose published version is in the app while a change waits. When nothing matches, **Show all** clears the search and the filter.
- **Edit page:**
  - The status panel says where the record stands and what the app shows, lists what still stops publishing, and offers only the actions the person may take now. Status actions wait until changes are saved.
  - Details and Location on every record. No source or verification fields (removed 2026-11-07, Q84).
  - **Location** (task 1.4): the district map (our own map file, the district line always shown). Click to place the pin, drag to correct it, or type the numbers. Plain scrolling scrolls the page; Ctrl + scroll zooms the map (two fingers on a phone). A point outside the district turns ember, with a warning, and Publish refuses it.
  - Delete permanently asks once more (Q90: there is no archive); Send back asks for a note for the editor or provider.
  - Two people editing at once: the second save is refused with "Reload", never silently overwritten.
- **Change log:** who did what and when, with the changed fields and send-back notes. Editors see content; the owner also sees account changes.
- **Tour Guides** (Q82, 2026-11-07): a tour guide's tours. Since 2026-11-15 (Q149) Tour Guides does not depend on the experience types: a tour guide's tours, and the records made with New on this page, carry the Tour Guides mark automatically, and their form shows "A tour guide's tour (Tour Guides)" instead of the experience types. Things To Do lists every other experience, and events.

### Trail editor
- **Built in 1.5b (2026-11-04):** on a saved route, click a **segment** (steps, difficulty, shade, stroller-friendly, ascent and descent, notes; owner: close it for now with a reason and an optional end, open it again) or a **point** (kind, name, notes; remove it to join its two segments). "Add a point" on a segment: choose the kind, then click the spot on the segment. Closed segments show dashed in orange. Below the route, **Places on this trail** links places as Start, Along the way or End.
- **Built in 1.5a (2026-11-04):** the trail page has a **Route** section. Import a GPX or KML file (read in the browser; only the cleaned line is sent). The walk shows on the map with every point; "Clean trail" marks GPS jumps and repeated points in orange (Remove them, or change the walking-speed setting); drag a point to move it, click it to select and delete it; rings show where it will join existing trails. Save route is allowed once no orange points remain and the details form is saved. The saved route shows its length, ascent and descent ("needs check") and the Copernicus credit.
- Import GPX or KML from field recordings, shown on the OpenStreetMap base map. No satellite imagery and no tracing (Q54, 2026-11-03).
- **"Clean trail":** removes GPS jumps and splits the trail at junctions.
- Drag points to correct them.
- Tag nodes: `junction`, `stairs_start`, `stairs_end`, `viewpoint`, `water`, `toilet`, `first_aid`, `safe_high_ground`, `ar_waypoint`.
- Fill in each segment's data: length, ascent, descent, step count (optional), difficulty, shade, stroller-friendly, open, notes.
- Link the trail to places.
- "Preview in app," including a test of the Go button.
- **Built in 1.8 (2026-11-04):** on a place or trail page, **Preview in app → Show the preview** shows the saved version in a phone frame (Dark or Light), and says whether it would be left out of the app and why. On a trail, **Go** starts the Go test: a dot walks the saved route on the map while the panel shows the next point and its distance, the segment's facts, closures, and arrival; Pause, speed and the slider move it; Stop ends it.
- A trail's shape is never generated automatically. Trails come from the field only.

### Other editors
- Places, events, services, alerts.
- Sending an alert also sends an instant push notification through Expo Push.
- **Built in 1.6 (2026-11-04):**
  - **Photos and audio** (place page): Add photos converts each photo in the browser (upright, at most 2048 px, WebP) before sending it. The first photo opens the place in the app. Each photo has a description (needed to publish) and a credit; Move earlier / Move later set the order. An optional audio guide (MP3, M4A, AAC, OGG) is sent as recorded. "Remove from this place" keeps the file.
  - **Opening hours** (places and services): Add opening hours, then a period per season or one for the whole year. Each day is Open (with times), Closed, or Not known yet. "Copy Monday to every day" saves typing. Exceptions go in words.
  - **Events:** Place (optional) and Repeats: every day or every week on chosen days, a start time, and an optional end time and date range.
  - **Experiences:** Place (optional).
  - **Offers** (Q75, 2026-11-06): the deal in the provider's words, one restaurant or place to stay or one experience (published first), first day (optional) and last day (required), details. Publishing is refused after the last day; the app stops showing it after that day, even offline. Delete permanently takes one out early.
  - **Alerts:** "Where it applies": the whole district, or chosen trails and segments. Segments are clicked on the path-network map, which zooms to the paths.
  - **Trail points:** Add a photo in the point panel, then Save.
- **Recommended** (Q67, 2026-11-06): a tick box on places, events, experiences and services. A ticked record shows in "Recommended for You" on the app's Explore screen, one card per category; several ticked in one category take turns day by day. Like any change, it reaches the app when it is published. The place categories now read as the app names them: Archaeological site, Viewpoint, Restaurant.

### Temporary closure
- Close a segment temporarily, with a reason.

### Storage (built in 1.10, 2026-11-04)
- **Storage** (menu, and a card on Home): how full the hosting disk is, what takes the space, the week's server errors, and cleanup suggestions.
- At 70% a sand warning, at 85% an ember warning and an email to Mohamad, at 95% new uploads pause.
- Cleanup: old app content versions and logs older than 30 days. Only the owner can delete them, after "Yes, delete"; each deletion is in the change log.

### Log and export
- Change log (`audit_log`).
- Export as GeoJSON and JSON.

### Publishing rules
- **Every refusal says why** (2026-11-04): when Publish, Save, an upload or removing a point is refused, the red box lists each reason as "Field: reason" and where to fix it (for example "Photos: every photo needs a description: type it under the photo in Photos and audio, then click the Save button under that photo"). The status panel also lists what still stops publishing before you click.
- Status: `draft` → `in_review` → `published`. **Delete permanently…** (owner, at the bottom of a record) asks once more, then removes the record from the app and the database with its offers and the photos nothing else uses (Q90: there is no archive).
- Publishing is refused if anything is outside the boundary (from task 1.4) or contains `[TBD]`. No source is needed (Q84). The full list is in `DATA_MODEL.md` → Conventions → Workflow.
- A change to a published record waits as a draft; the published version stays in the app until the change is published (Q55).
- After publishing, the content pack is built automatically: `content/v{n}/` (JSON + images) and `content/manifest.json`.
- **Built in 1.7 (2026-11-04):** after Publish, Delete (Archive until Q90), or closing or reopening a segment, the page says "The app's content is now version n", or why it could not be updated. Home → **App content** shows the version phones get, what is in it, any record left out and why, recent versions, "Update the app's content now" (owner), and downloads as JSON and GeoJSON.

### Staleness (removed 2026-11-07)
- Built in 1.9 (2026-11-04): Home → Records to check again, by each record's verification date. Removed with sources and verification (Q84, Mohamad 2026-11-07): no list, no Check again mark.

### Inside the app
- "Record a trail" mode for editors (timing: Q11).

---

## B. "User guide" outline

Each section is written after its screen is built, with a real screenshot. The page is in English.

**Written 2026-11-04 (task 1.11):** the Guide screen covers every item below, plus places (hours, photos, audio), other records, preview, app content, records to check again and storage. Screenshots for Import, Clean, Tag and Close are added once the first real trail is in the dashboard.

- [x] **Signing in and editors:** first setup, signing in, inviting an editor by WhatsApp, disabling an editor, changing your password.
- [x] **Field recording:** a point with a photo at every stair, junction, viewpoint, water point, and safe point.
  - Recording app (Q11): **OsmAnd** (free on Android and iOS), checked 2026-11-03.
  - Trip recording and GPX export are in the free version. The free version allows 7 map downloads on Android and 5 on iOS; Jordan needs one.
  - Recording can continue with the screen off. iOS may pause background apps, so keep the app open while recording.
- [ ] **Import:** GPX and KML files.
- [ ] **Clean:** removing jumps and splitting at junctions.
- [ ] **Tag:** nodes and segment data.
- [x] **Preview:** in the app, with a test of the Go button.
- [x] **Publish:** and why it may be refused.
- [ ] **Close:** temporarily closing a segment, with a reason.
- [x] **Send an alert.**
- [x] **Common mistakes:**
  - Jumps in the Siq.
  - Two junctions too close together.
  - A disconnected segment.
