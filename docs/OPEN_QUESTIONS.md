# Open questions

- At most 10 questions are asked per round.
- **[safety]**: a safety question. Release builds are blocked until it is answered (`pnpm check:content --release`).
- When answered: record the answer and date, and move the question to "Answered" at the bottom. Questions are never deleted.
- Each question lists the phase that needs it, and when it was asked (or "not asked yet").

---

## Open

### Stage C: bookings and payments, with M3 (asked 2026-11-09)
Plan: PHASES.md → Account pages, provider workspace and dashboard → Stage C. Already settled: the 20% commission of the listed price and 80% to the provider; providers confirm within 24 hours; a full refund when the visitor cancels at least 24 hours before or the provider cancels, no refund for later cancellations and no-shows unless the listing says otherwise; weekly payouts for services completed at least 3 days before, from a balance of 20 JOD, by bank transfer or CliQ (Q79); payout details collected in M3 and stored encrypted (Q78); no messages (Q97); no push (Q98); "Go to the meeting point" from a booking (Q99). The canvas already shows My bookings, a booking, the provider's Bookings, a booking, Check in, Earnings, and the dashboard's Bookings & payouts.

#### Q102 · The payment provider
- Phase: M3 (needed for C3) · Asked 2026-11-09
- Which company takes the visitors' card payments for SIQ? It must serve a business registered in Jordan, accept cards from abroad, settle in JOD, and refund by API.
- Found on 2026-11-09, from the companies' own pages (terms, fees and licensing still to confirm with each): PayTabs (JOD, Visa and Mastercard, a refund API); MEPS (a payment service provider licensed by the Central Bank of Jordan, offered through Jordanian banks); Telr (in Jordan since October 2024); Amazon Payment Services (its Middle East business is being bought by PayTabs). Stripe does not serve businesses in Jordan (third-party sources).
- Recommended: Mohamad asks SIQ's own bank and PayTabs for a merchant offer; Claude then compares their current terms and developer documentation (hosted payment page, refunds, webhooks) before anything is built against one.
- Status (2026-11-10): not decided yet. C3 waits for it; C1 and C2 go ahead without money (Q109).
- Status (2026-11-15), Mohamad: "not ready; make a sandbox and do the UI and UX and everything of this stage before we test with a real payment provider". C3 is built first against a sandbox (a pretend payment provider, no real money), with every screen and step; the provider is chosen and tested later.
- Status (2026-11-17): the sandbox is built (Part 6, PR #51, migration `030_payments`): paying when booking, refunds by the rules, numbered receipts. The real company plugs in where the sandbox is (`apps/api/src/payments/`) once chosen.
- Note (2026-12-10, Stage G, Q278): a trip plan is paid in one payment that covers several bookings. The real company must also allow several partial refunds against one card payment for up to 365 days (otherwise refunds go by hand), a payment session that ends before our 15-minute hold, and chargebacks split per booking.
- Answer: —

### Stage F: the five provider categories (asked 2026-11-18)
Plan: PHASES.md → Stage F. Decisions Q154–Q173 and F1's Q175–Q177 are under Answered.

#### Q174 · Licences, permits and documents to verify
- Phase: 6 (Stage F6, before transport, places to stay and tours take real bookings) · Asked 2026-11-18
- Nothing here is assumed; Mohamad checks each with the authorities or an adviser, and the answers decide which documents the app asks for (Q162, Q173):
  - Tour guides in Petra and the Archaeological Park: which licence, who issues it, and must a platform check it? [TBD]
  - Drivers carrying visitors for money, and on airport or intercity transfers: which licence or permit? [TBD]
  - Places to stay (hotels, guesthouses, camps, homestays): which classification or licence, and may an unlicensed homestay be listed? [TBD]
  - Which document to ask for in each category (licence card, permit, classification certificate…)? [TBD]
  - May a tour, or a Things To Do listing, include and resell the Petra entry ticket in its price (Q161, Q188)? [TBD]
  - Does taking bookings and payments for tours, transport and places to stay need a tourism or travel-agency licence, and does SIQ's registration cover it (Q103 covered collecting payments only)? [TBD]
  - Must businesses listed in the district register with PDTRA? [TBD]
  - Rides with animals (horses, donkeys, camels) inside the park: any rules for listing them? [TBD]
  - Cooking experiences: food permits for the host? [TBD]
- Answer: —

### Account pages, provider workspace and dashboard (asked 2026-11-08)
On the canvas [Petra City · Account pages](https://claude.ai/artifact/HArNJua4HJnZ1gP7ENUNFf) Q91–Q100 are questions 1–10, all answered on 2026-11-08; Q101 came from Mohamad's note on the canvas, answered 2026-11-09 (all under Answered). Plan: PHASES.md → Account pages, provider workspace and dashboard.

### Infrastructure

---

### Hosting

---

### Infrastructure

#### Q32 · Storing push tokens
- Phase: 1 (schema), used in Phase 5 · Not asked yet
- Sending alerts through Expo Push needs each device's push token. That means a `push_tokens` table and a public, rate-limited endpoint where the app registers its token (anonymous, no visitor accounts). This adds a table and must be mentioned in the privacy policy.
- Answer: —


### Safety

#### Q22 · Safe high-ground points [safety]
- Phase: 5 · Asked 2026-11-05, partly answered
- Partial answer (2026-11-05): **keep the "Safe points" layer**; Mohamad marks the safe high ground points on the paths. Stays open (and blocks a release build) until he confirms the points are marked and checked.
- Note (2026-11-15): Mohamad asked for a Safe points page under Map & safety in the dashboard, to add the points himself (Q139 A); planned as Part 2. Q22 stays open until the points are marked and checked.
- Note (2026-11-16): the Safe points page is built (Part 2, PR #46) and live the same day (deploy build `b719f4a`): Map & safety → Safe points. Q22 stays open until Mohamad confirms the points are marked and checked.

### Arabic (when Arabic is added)

#### Q05 · The app's Arabic name
- Deferred: the product is English only for now (2026-11-02).
- Answer: —

---

## Answered

### Stage H: the new Driver, point to point (asked 2026-12-21 to 2026-12-24; design approved 2026-12-24)
Mohamad (2026-12-21) asked for a new Driver (Transportation) listing that does one job, point to point, with private and shared rides. It was drawn first as an interactive prototype in a canvas of its own, for both sides (the driver setting it up, the visitor booking it), and was to be integrated only after his "approved". The questions below were asked in five rounds while the prototype was drawn, with the recommended choice marked and the answer in bold. He approved the design on 2026-12-24 ("APPROVED BUILD IT"). It is now row 4 of the canvas Petra City · All designs → [Transportation](https://claude.ai/artifact/1zQ92cWfCpdR7zaETeX9M3#page-f7), marked "Not built yet". Plan: PHASES.md → Stage H. Q330–Q335 were asked in the build plan on 2026-12-24, and Q336–Q339 (gaps found when starting H1) right after; all were answered the same day.

#### Q303 · Pins outside Petra District (changes Q158)
- Phase: Stage H · Asked and answered 2026-12-21
- Today a place outside the district is typed words only, never a pin (Q158). A. Pins only inside the district; Amman, Aqaba or the airport are typed (recommended). B. Pins anywhere in Jordan; this changes the rule that the map covers only Petra District, and needs an online map of Jordan.
- Answer (2026-12-21): **B**. The driver also needs to go to the pickup point, and the visitor gets a button to go to it after booking. CLAUDE.md and SCOPE.md now say so.

#### Q304 · Where the kilometres come from
- Phase: Stage H · Asked and answered 2026-12-21
- A. A road-routing service, through our server and online only (recommended). B. Only the driver's routes, each with a distance the driver enters. C. Straight-line distance.
- Answer (2026-12-21): **A**. Replaced on 2026-12-22 by Q309: with no price per km, no distance is needed.

#### Q305 · How rides are priced
- Phase: Stage H · Asked and answered 2026-12-21
- Today: one price per vehicle per trip, by the hour or a full day (Q159, Q212). A. Per km only, point to point; by the hour and full day go (recommended, as Mohamad asked). B. Per km, next to today's trips.
- Answer (2026-12-21): **A**. Replaced on 2026-12-22 by Q309: fixed prices.

#### Q306 · Shared rides
- Phase: Stage H · Asked and answered 2026-12-21
- Today seats sold one at a time can't be booked in the app (Q213). A. **The driver sets shared departures (route, date, time); visitors join seat by seat, and the seat icons count that departure's passengers** (recommended). B. Others join any booking, with detours. C. Private rides only for now.
- Answer (2026-12-21): **A**.

#### Q307 · Vehicles per listing
- Phase: Stage H · Asked and answered 2026-12-21
- Today a listing has up to 3 vehicles (Q212). A. **One vehicle per listing; a second car is a second listing** (recommended, as Mohamad asked). B. Keep up to 3.
- Answer (2026-12-21): **A**.

#### Q308 · Features, what's included and what's not
- Phase: Stage H · Asked and answered 2026-12-21
- A. **Petra City's Choice lists with "Add your own", shown to visitors as bullets** (recommended). B. Free text bullets, with no phone numbers, links or emails.
- Answer (2026-12-21): **A**.

#### Q309 · The lowest price of a booking (asked for prices per km)
- Phase: Stage H · Asked 2026-12-21 · Answered 2026-12-22
- A. The driver sets a minimum per booking (recommended). B. No minimum. C. One minimum for all drivers, set by Mohamad.
- Answer (2026-12-22): none of these. Prices per km are cancelled: each ride has one fixed price, a seat on a shared departure (his example 20 JOD) and the whole car (his example 100 JOD). This replaces Q304 and Q305; Q319 puts both prices on each route.

#### Q310 · Rounding prices
- Phase: Stage H · Asked 2026-12-21 · Answered 2026-12-22
- A. **To the nearest whole JOD** (recommended). B. To the nearest 0.5 JOD. C. Exact, to the fils.
- Answer (2026-12-22): **A**: prices are whole JOD.

#### Q311 · Return trips
- Phase: Stage H · Asked 2026-12-21 · Answered 2026-12-22
- A. "Add the way back" in the same booking (recommended). B. One way only.
- Answer (2026-12-22): **B**: the way back is a second booking.

#### Q312 · A shared departure that doesn't fill
- Phase: Stage H · Asked 2026-12-21 · Answered 2026-12-22
- A. **The driver sets a minimum number of passengers and a deadline. If the minimum isn't reached, the departure is cancelled and everyone gets a full refund, automatically** (recommended). B. It always runs.
- Answer (2026-12-22): **A**.

#### Q313 · Pickups on shared rides
- Phase: Stage H · Asked 2026-12-21 · Answered 2026-12-22
- A. **One meeting point at each end, named by the driver, with no detours** (recommended). B. Each passenger types their own pickup, and the driver plans the order.
- Answer (2026-12-22): **A**. Q327 and Q328 then gave every route exact points.

#### Q314 · Shared and private rides in one listing
- Phase: Stage H · Asked 2026-12-21 · Answered 2026-12-22
- A. **One listing offers both. A private booking blocks shared departures at that time, and the other way round** (recommended). B. Each listing is one or the other.
- Answer (2026-12-22): **A**: the car is never booked twice.

#### Q315 · The map of Jordan and place search
- Phase: Stage H · Asked 2026-12-21 · Answered 2026-12-22
- A. A short comparison of OpenStreetMap-based services and Google Maps Platform first (terms, cost), then Mohamad chooses (recommended). B. OpenStreetMap-based services only. C. Google only.
- Answer (2026-12-22): **B**.

#### Q316 · "Go to the pickup point"
- Phase: Stage H · Asked 2026-12-21 · Answered 2026-12-22
- A. Inside the district it opens Go; outside, the phone's maps app (recommended). B. Always the phone's maps app.
- Answer (2026-12-22): **B**.

#### Q317 · Today's transport listings
- Phase: Stage H · Asked 2026-12-21 · Answered 2026-12-22
- A. **The new listing replaces one-way, return, by the hour and full day. Drivers re-enter their prices, and their listings stay hidden until then. Rentals, bus seats and luggage-only listings stay as today** (recommended). B. Keep both side by side.
- Answer (2026-12-22): **A**.

#### Q318 · Waiting time and stops on the way
- Phase: Stage H · Asked 2026-12-21 · Answered 2026-12-22
- A. **Not in the first version: A to B only** (recommended). B. The driver sets a price per hour of waiting. C. Stops are added as extra km.
- Answer (2026-12-22): **A**.

#### Q319 · Where the prices live
- Phase: Stage H · Asked and answered 2026-12-22
- A. **On each route, a whole-car price and a seat price: Airport → Petra can cost more than Petra → Wadi Rum** (recommended). B. One whole-car price and one seat price for all routes. C. The seat price on each departure, the whole-car price on each route.
- Answer (2026-12-22): **A**.

#### Q320 · A trip that isn't one of the driver's routes
- Phase: Stage H · Asked and answered 2026-12-22
- A. **It can't be booked** (recommended). B. The visitor asks, and the driver answers with a price in the app.
- Answer (2026-12-22): **A**.

#### Q321 · Where a whole-car pickup and drop-off can be
- Phase: Stage H · Asked and answered 2026-12-22
- A. Anywhere the visitor chooses, such as their hotel, near the route's ends; a far pin is flagged and the driver may refuse it (recommended). B. Only at the route's ends.
- Answer (2026-12-22): **A**. Replaced on 2026-12-23 by Q327: visitors can't move the driver's points.

#### Q322 · How long a route takes
- Phase: Stage H · Asked and answered 2026-12-22
- It is needed so the car is never booked twice. A. **The driver types it on each route ("about 3 h")** (recommended). B. Any booking blocks the driver's whole day.
- Answer (2026-12-22): **A**.

#### Q323 · Where a departure's minimum and deadline are set
- Phase: Stage H · Asked and answered 2026-12-22
- A. **On each departure** (recommended). B. One rule for the whole listing.
- Answer (2026-12-22): **A**.

#### Q324 · The time between two rides
- Phase: Stage H · Asked and answered 2026-12-22
- After Airport → Petra the car is in Petra, not at the airport. A. **Each ride keeps the car for the trip and the way back, twice the route's time; it never accepts a booking the car can't reach** (recommended). B. Only the trip's own time; the driver refuses what they can't reach. C. The driver sets a rest time after each ride.
- Answer (2026-12-22): **A**.

#### Q325 · Luggage on shared seats
- Phase: Stage H · Asked and answered 2026-12-23
- Mohamad's note (2026-12-23): the car's luggage space is set in large suitcases and small or carry-on bags ("6 bags total: 4 large + 2 small"); each seat on a shared departure has an allowance ("Allowed: 1 large + 1 small bag per seat"); "Extra small items must fit on your lap, or you can book an extra seat for additional luggage."; each departure shows "Seats left: 3/6 | Bags left: 3 large, 3 small".
- How each seat's allowance is worked out: A. **The bags ÷ the seats, rounded up, while the departure has bags left: 4 large and 2 small bags with 6 seats is 1 large + 1 small per seat** (recommended). B. Rounded down, so every seat's share is always free. C. The driver types the allowance.
- Answer (2026-12-23): **A**. Also on the canvas as Claude's choices, approved with the design: a seat booked for luggage is a paid seat with its own allowance and counts toward the departure's minimum; large and small bags are counted apart.

#### Q326 · How far from a route's end counts as "far"
- Phase: Stage H · Asked and answered 2026-12-23
- A. One distance for all drivers, set by Mohamad in the dashboard (recommended). B. Each driver sets it for each route. C. Any pin moved away from the route's end waits for the driver.
- Answer (2026-12-23): **B**. Withdrawn the same day by Q327: visitors can't move the points, so nothing is far.

#### Q327 · Who sets the meeting and drop-off points
- Phase: Stage H · Asked and answered 2026-12-23
- Mohamad's note (2026-12-23): the driver sets the meeting point in words and exactly on the map, where the car will be, and the same for the drop-off point. Visitors see the routes; opening one shows the meeting point and the drop-off point.
- Asked: A. Shared rides always use them; a whole car starts there too, and the visitor can still move its pins (recommended). B. Shared rides only.
- Answer (2026-12-23): "The visitor can't edit the pins or add their own. It's simple: the driver sets the driving route, and the visitor sees and books." The driver's points are used by every ride, the whole car and a shared seat alike. This replaces Q321 and withdraws Q326, and every booking is confirmed at once: nothing waits for the driver.

#### Q328 · Must every route have both points
- Phase: Stage H · Asked and answered 2026-12-23
- A. Yes on every route with shared rides; optional on whole-car-only routes (recommended). B. Yes, on every route. C. Never required; without a pin, visitors see the words only.
- Answer (2026-12-23): **B**.

#### Q329 · A point the driver changes after someone booked
- Phase: Stage H · Asked 2026-12-23 · Answered 2026-12-24
- A. **The visitor keeps the point they booked; the change applies to new bookings only** (recommended, as drawn). B. The visitor gets the new point, with a notification. C. The driver can't change a point while the route has upcoming bookings.
- Answer (2026-12-24): **A**.

#### Q330 · The street map outside Petra District
- Phase: Stage H1 · Asked and answered 2026-12-24 (in the build plan)
- With Q303 B and Q315 B, a driver's points can be anywhere in Jordan, on OpenStreetMap-based services. The app's map covers the district only and is carried in the app (offline).
- A. **Our own street map of Jordan, cut from the same OpenStreetMap build as the district map, with the same look. It is kept with the app's content on our hosting and read online, only for points outside the district. Measured on 2026-12-24: about 184 MB with full street detail. It goes on the server once, from cPanel's Terminal, at deploy. No account, no key, no running cost. Inside the district nothing changes (the map in the app, offline)** (recommended). B. A map company's street map (for example MapTiler or Stadia Maps): Mohamad's account and key, free up to a monthly limit, then paid.
- Answer (2026-12-24): **A**. CLAUDE.md now says so: the district map stays in the app and offline; only the Jordan map for drivers' points is read online from our hosting.

#### Q331 · Finding a place when the driver sets a point
- Phase: Stage H1 · Asked and answered 2026-12-24 (in the build plan)
- A. **As today's pin screen (M2.3): move the map, "Use where I am", or paste a map link, a Plus Code or coordinates (read on the phone, even offline). No search service** (recommended). B. Also a search by name with OpenStreetMap's Nominatim, through our server: at most one search a second, results kept.
- Answer (2026-12-24): **A**.

#### Q332 · Shared departures once a listing is live
- Phase: Stage H3 · Asked and answered 2026-12-24 (in the build plan)
- A. **The driver adds, changes and cancels departures in Provider Mode. They apply at once, without review, like the calendar (Q93). A departure that has bookings can only be cancelled, and everyone on it is refunded in full. Routes, prices, points and the car still go through Mohamad's review** (recommended). B. Every new or changed departure waits for Mohamad's review.
- Answer (2026-12-24): **A**.

#### Q333 · Child seats and flight numbers
- Phase: Stage H2 · Asked and answered 2026-12-24 (in the build plan)
- Today's transport has free child seats (Q218) and an optional flight box (Q219 B). The approved design shows neither.
- A. Keep both, as today. The driver says how many child seats the car carries, free, and a whole-car booking asks how many are needed. Every booking, a shared seat too, has the optional flight box (recommended). B. Only the flight box. C. **Neither.**
- Answer (2026-12-24): **C**. The new Driver has no child seats and no flight box. Today's trips keep theirs until they leave the app (Q317), and their bookings keep what was given.

#### Q334 · Children on a shared seat
- Phase: Stage H3 · Asked and answered 2026-12-24 (in the build plan)
- A shared seat has one price (Q309). Q157 gives child prices to per-person prices; Q218 counts everyone, babies too, toward a vehicle's seats.
- A. **Everyone, babies too, takes a seat and pays the seat price, so the seats on the car are never more than its passengers** (recommended). B. The driver may set a lower child price, for an age they set. C. Babies under 2 travel free on a lap, with no seat.
- Answer (2026-12-24): **A**.

#### Q335 · Transfers in trip plans (Stage G, live)
- Phase: Stage H2 · Asked and answered 2026-12-24 (in the build plan)
- Today a plan's arrival or leaving transfer is one of today's one-way transfers, matched by words (Stage G1). Those listings leave the app with Stage H (Q317).
- A. A plan's transfer becomes a whole-car ride on a driver's route that ends (arriving) or starts (leaving) inside Petra District, by its pin, and whose other end matches the place the visitor typed. Shared seats are not planned yet (recommended). B. Also a shared seat when a departure leaves at the visitor's time. C. No transfers in plans until later.
- Answer (2026-12-24), Mohamad: "The trip plan: we will come to it later. There is another plan for it; we will redesign it later." Stage H leaves trip plans as they are. Once today's trips with a driver leave the app (Q317), a plan finds no transfer and says so, as it does today when none fits, until the trip planner is redesigned.

#### Q336 · How a rental, bus seats or luggage only is still added
- Phase: Stage H1 · Asked and answered 2026-12-24 (gaps found when starting H1)
- Today a Transportation listing is booked in the app (one-way transfer, return trip, driver by the hour or for a day) or not booked in the app (a car rental, a bus sold per seat, luggage only: visitors see the price but book outside the app). The new Driver replaces the booked kinds; the others stay as today (Q317 A). The design starts at "Rides you offer", so a car rental had no way in.
- A. **"Add a listing" first asks what it is: "Rides you drive, booked in the app" (the new 8 steps) or "Not booked in the app: car rental, bus seats or luggage only" (today's steps)** (recommended). B. Only the new Driver can be added; those already in the app stay. C. A third choice on step 1, Rides you offer.
- Answer (2026-12-24): **A** (asked a second time with this explanation, after "Explain what you mean").

#### Q337 · A ride's cancellation rule
- Phase: Stage H1 · Asked and answered 2026-12-24
- Every booking has a cancellation rule its provider picks: free cancellation until 24 hours before, or non-refundable (Q156). The design showed none.
- A. **The driver picks, as today, on step 8. It covers the whole car and seats, and visitors see it before they pay** (recommended). B. Every ride has free cancellation until 24 hours before.
- Answer (2026-12-24): **A**.

#### Q338 · How late a ride can be booked
- Phase: Stage H1 · Asked and answered 2026-12-24
- Today a driver sets "Book until … hours before" the pickup. The design showed none, so a visitor could book a car for 15 minutes from now.
- A. The driver sets it, as today, on step 8 (recommended). B. One rule for all drivers, set by Mohamad in Settings.
- Answer (2026-12-24), Mohamad: "They can book any time, but it can't be refunded, because the 24 hours before are already passed." No "Book until": a ride can be booked up to its pickup (a shared seat up to its departure). A booking made after its free cancellation has ended can't be refunded when the visitor cancels (Q156, Q337), and its contact details open at once, as today (Q89).

#### Q339 · The Vehicle features list
- Phase: Stage H1 · Asked and answered 2026-12-24
- Step 4's "Vehicle features and services" needs a new Choice list.
- A. **The canvas's four: Air conditioning, Wi-Fi, USB chargers and Phone holder (Child seat left out, after Q333 C). Mohamad renames, adds or deletes them in Settings → Choice lists; drivers add their own, as today (Q143)** (recommended). B. It starts empty.
- Answer (2026-12-24): **A**.

#### Q340 · Must a ride end inside the driver's working hours
- Phase: Stage H2 · Asked 2026-12-24 (found in the H2 try-out) · Answered 2026-12-25
- Pickups run every 30 minutes from the start of the working hours to 30 minutes before their end, as the old transfers' pickup times. With working hours 07:00–21:00, a ride to the airport (about 3 h 30) can start at 20:30: the driver arrives about 00:00 and the car is kept until about 03:30 (Q324).
- A. The ride must end by the end of the working hours; the way back may go later (recommended): on that route the last pickup is 17:30. B. The pickup only must be inside the working hours (as built). C. The ride and the way back must both end by then: the last pickup is 14:00.
- Answer (2026-12-25): **B**. Only the pickup must be inside the working hours, as built: a ride and the way back may end after them, and the car stays kept for them (Q324).

### Stage H, from his own phone try-out (asked and answered 2026-12-25)
Mohamad tried the live new Driver on his phone on 2026-12-25 evening and wrote: on step 2 "save or cancel the route you add first" appeared although both points were set and saved, so he couldn't go to the next step; the map doesn't show the places around, which visitors need to decide whether a point suits them and drivers need to see exactly where; and "add search for the driver and the visitor". Q341–Q344 were asked the same evening in two dialogs.

#### Q341 · Next on Routes and prices
- Phase: Stage H (fix) · Asked and answered 2026-12-25
- Found: his two points were saved into the route form, but the route itself was only added to the list by the form's own button, "Add the route"; Next then stopped with "Save or cancel the route you are writing first", though no button is called Save.
- A. **Next adds a complete route by itself and goes on; when something is missing, Next says exactly what** (recommended). B. Only "Add the route" adds it; the message names that button and the screen scrolls to it.
- Answer (2026-12-25): "i think there is a error need to fix". Taken as **A**, the fix: Next (and Finish later) adds a complete route, or saves the change to one opened with Edit; otherwise it stays and says what is missing, above Next and in the form, with "To leave it out, tap Cancel the change". Number boxes also read digits typed on an Arabic keyboard (١٠٠ is 100), so a price typed that way is no longer refused.

#### Q342 · The places around a ride's points
- Phase: Stage H (H4) · Asked 2026-12-25 ("need explain", then asked again with an example) · Answered 2026-12-25
- Our map file holds OpenStreetMap's named places, but the map's look (Q56) draws only a few kinds and never hotels. Inside the district that leaves out 86 named places to stay (59 hotels, 13 hostels, 7 guest houses, 5 camps, 2 apartments), 45 ruins, sites, tombs and viewpoints, and pharmacies, ATMs, banks, police, a mosque and the bus stations; within 500 m of the Petra Visitor Centre, 20 of them (Mövenpick Resort Petra, Petra Moon Hotel, Crowne Plaza, the JETT bus terminal…). Counted on 2026-12-25 from our Jordan map file (build 20261223).
- A. **Show them, each with a small grey icon and its name, on the ride maps only: the driver's point screen, the visitor's meeting and drop-off maps, and the dashboard's points map. The Map tab and Go stay as approved** (recommended). B. The same on every map, the Map tab and Go too. C. Keep the maps as they are.
- Answer (2026-12-25): **A**.

#### Q343 · Searching for a place on the ride maps (asked again after Q331)
- Phase: Stage H · Asked and answered 2026-12-25
- A. Our own list of about 16,000 named places in Jordan, made from the same OpenStreetMap map file, with street names and Petra City's own places first: downloaded once (about 0.5 MB) and searched on the phone (recommended). B. OpenStreetMap's Nominatim through our server (one search a second for the whole app, no search as you type). Google's search was not offered: its terms forbid showing its results on a non-Google map and keeping their coordinates longer than 30 days.
- Answer (2026-12-25): **"cancel the search"**. No search: Q331 A stays (move the map, "Use where I am", or paste a place).

#### Q344 · What the visitor's search would do
- Phase: Stage H · Asked and answered 2026-12-25
- A. Find a place on the point map, with the straight-line distance to the point (recommended). B. The same, without the distance. C. Search the rides by place in Explore → Transportation.
- Answer (2026-12-25): **"cancel"**. No search for visitors either (Q343).

### Photo descriptions, from his publishing (asked and answered 2026-12-26)

#### Q345 · A description on every photo before publishing
- Phase: Stage H (fix) · Asked and answered 2026-12-26
- Found: Mohamad could not publish: "Photos: every photo needs a description". Since task 1.6 (places) and M2.4 (experiences and services, 2026-11-07), every photo needed a description for screen readers before publishing. Providers add their photos in the app, which has no box for one: a photo added there takes the listing's name as its description, and only if the listing has a name by then.
- Answer (2026-12-26): **"make the image desc optional, there is no text box for the provider to add the desc for image"**. A photo's description is optional everywhere; it can still be typed under the photo in the dashboard. A place still needs a first photo that is a real photo. In the app, a photo without a description is read by screen readers as "Photo 1 of 4".

### From his booking try-out (asked and answered 2026-12-27)
Mohamad tried to book the published driver listing "Mercedes 2026" on his phone in tourist mode, signed in with the driver account, and stopped at step 1 of 3: "Booking in the app is not open yet". On the live server only the accounts named in `BOOKING_TESTERS` could book while payments are the sandbox (Q153 A), and it named one address. A test account's password codes never arrived: Gmail refused its address as not existing.

#### Q346 · Helping people who mistype their email
- Phase: Stage H (follow-up) · Asked 2026-12-27
- Found: an account works only once the 6-digit code from its inbox is typed (M1.3), so a mistyped address never becomes a working account, but the person is not told why no code comes. The server learns that Gmail refused a code only later, from a reply to info@siqexperiance.com, and the app never shows it.
- A. **The code screen shows the address in large type with "Wrong email? Change it"; before sending, common misspellings are caught ("Did you mean …@gmail.com?") and addresses at domains that cannot receive email are refused** (recommended; no running cost; a typo in the name part still gets through). B. A, plus the app says when the code email bounced ("We couldn't deliver the code to …"): the server reads the "delivery failed" replies sent to info@siqexperiance.com (more work, and the server needs that mailbox's password). C. Keep it as it is.
- Not offered: asking the other mail server whether an address exists before sending. Most providers do not answer honestly, and it can get the server flagged as a spammer.
- Answer: open.

#### Q347 · Booking open for every account
- Phase: Stage H (follow-up) · Asked and answered 2026-12-27
- Until then, booking on the live server was fixed off for everyone except `BOOKING_TESTERS`, until the real payment company (Q102, Q109, Q153 A).
- Answer (2026-12-27): **"make it public there is now one have the app exept me"**. A server setting, `BOOKINGS_OPEN=true` in `~/petra-api/.env`, opens booking to every account. Payments stay the sandbox (pretend: no money moves). It must be off (the line removed, then the API restarted) before anyone but Mohamad gets the app, unless the real payment company is connected (Q102). When it is off, `BOOKING_TESTERS` applies again.

### From his Provider Mode try-out (asked and answered 2026-12-27)

#### Q348 · Provider Bookings: bookings further ahead
- Phase: Stage H (follow-up) · Asked and answered 2026-12-27
- Found: in Provider Mode → Bookings → Upcoming, the pills are Today, Tomorrow and Next 7 days. With no pill on, the list already shows every coming booking, soonest first (the server sends them all), but nothing on the screen says so: there is no "All" pill, no date between bookings, and once a pill is on, later bookings stay hidden until it is tapped again. Mohamad (2026-12-27): "if the book is for month forward it not shown", and he asked for interactive designs with more than one option.
- Designs: the All designs canvas, Provider Mode page, boards 19–21 (interactive, with sample bookings).
- A. **An "All" pill, on when the tab opens; "Later" for bookings after the next 7 days; each pill shows its count; a date line over each day's bookings** (recommended: the smallest change, nothing hidden by default, the same for every kind of provider). B. A month calendar on top: days with bookings show their number, a tap shows only that day, and the arrows go up to a year ahead (finds one date fastest, but takes half the screen and looks like the Calendar tab). C. No day pills: the list is grouped by month, with a chip for each month that has bookings (good for places to stay booked months ahead, slower for "who comes today").
- In every option the tab still opens on To confirm when a booking waits for the provider's answer, and the search stays.
- Answer (2026-12-27): **A**. When the chosen days or the search leave nothing, the list says "No bookings match." with **Show all** or **Clear search** (as on board 19).

### Stage G1: the plan's entry ticket line (asked 2026-12-11, answered 2026-12-12)

#### Q302 · The link to the official Petra ticket site
- Phase: Stage G1 · Asked 2026-12-11 · Answered 2026-12-12
- The approved canvas shows "Open the official site" under a plan's entry ticket line. No address for the official ticket site is recorded anywhere in the project, and Claude does not invent one, so G1 shows the line without the link: "Petra entry ticket: not sold in Petra City. Buy it on the official site before you go."
- A. **Mohamad sends the official ticket page's address; Claude adds it as one box in Settings → Trip planner ("Official ticket site"), so he can change it later without a new app; the line shows "Open the official site" once it is filled** (recommended). B. The address written into the app (a new app build to change it). C. No link: the line stays as it is.
- Answer (2026-12-12): Mohamad sent the official ticket page, https://petrapass.pdtra.gov.jo/Online/Index (no letter given, so the recommended **A**): it is the starting value of the Official ticket site box in Settings → Trip planner, and a plan's ticket line shows "Open the official site". Emptying the box shows the line without a link.

### Stage G1: meal times and events in a plan (asked and answered 2026-12-11)
Asked in the G1 plan as Claude's recommendations, after the canvas showed a plan's times. Mohamad approved the plan ("approved") the same day without separate answers, so the recommended A applies to both, approved with the plan (as for Q281–Q289). Plan: PHASES.md → Stage G → G1.

#### Q300 · When lunch and dinner can start
- Phase: Stage G1 · Asked and answered 2026-12-11 (recommended in the G1 plan, approved with it)
- F10 gives a restaurant its meals and its opening hours, not the hours of each meal; Q299 set how long a meal takes, not when it can start.
- A. **Lunch starts between 12:00 and 14:30 and dinner between 18:30 and 20:30, at a restaurant that serves the meal and is open for all of it; both windows in Settings → Trip planner** (recommended). B. Mohamad's own times.
- Answer (2026-12-11): **A** (approved with the G1 plan).

#### Q301 · Events with no end time
- Phase: Stage G1 · Asked and answered 2026-12-11 (recommended in the G1 plan, approved with it)
- An event's end (`ends_at`) is optional, so the planner cannot know when such an event ends.
- A. **Planned only as a day's last stop, after dinner, so nothing can overlap it** (recommended). B. Left out of plans until it has an end time.
- Answer (2026-12-11): **A** (approved with the G1 plan).

### Stage G: times in a plan (asked and answered 2026-12-11)
Mohamad (2026-12-11), on the canvas page G: "its good". He asked that a plan's times always work: a visitor gets more than one activity in a day only when there is time for them, a long activity leaves enough time around it, and nothing overlaps or disrupts the program. The approved plan only kept 1 hour between two bookings (Q283) and showed no walking minutes (Q282), so a long activity or a long walk could still collide with the next stop. The fix: every stop gets a start and an end, and the planner counts the walks, a margin, opening hours, meal hours and the day's hours, on the phone and again on the server before a plan is booked. He answered "all recommended" the same day. Plan: PHASES.md → Stage G → G1.

#### Q290 · Walking time between stops (reopens Q282)
- Phase: Stage G1 · Asked and answered 2026-12-11
- A. **Worked out from the path's distance and climb with a walking pace Mohamad sets (Settings → Trip planner); each walk shows "about 25 min · 1.2 km · ↑ 85 m" (to the nearest 5 minutes) and each card its start and end time** (recommended). B. Worked out the same way but used only inside the planner: visitors see start times, not walking minutes. C. Distance and climb only, as in Q282 (the planner then cannot promise that the times work).
- Answer (2026-12-11): **A** ("all recommended").

#### Q291 · How long at a place
- Phase: Stage G1 · Asked and answered 2026-12-11
- Archaeological Sites and Viewpoints have no visiting time today (a trail takes its walking time; tours and Things To Do their own duration).
- A. **A time per category in Settings → Trip planner, plus an optional "Time to allow" on any place in the dashboard that wins over it (for the big sites)** (recommended). B. Only a time per place; a place without one is left out of plans. C. One time for every place.
- Answer (2026-12-11): **A** ("all recommended").

#### Q292 · Tours and Things To Do with no duration
- Phase: Stage G1 · Asked and answered 2026-12-11
- "How long" (`duration_min`, on the listing or a version) is optional today, so the planner cannot know when such an activity ends.
- A. **"How long" becomes required for tours and Things To Do; a published listing without it stays as it is but is left out of plans until it is added (Provider Mode and the dashboard say so)** (recommended). B. It stays optional; listings without it are left out of plans, with the same note. C. Planned as half a day.
- Answer (2026-12-11): **A** ("all recommended").

#### Q293 · Meals in a plan
- Phase: Stage G1 · Asked and answered 2026-12-11
- A. **Lunch and dinner are timed: inside the restaurant's meal hours (F10), for the time Mohamad sets for a meal** (recommended). B. Not timed: "Lunch nearby" suggestions between stops.
- Answer (2026-12-11): **A** ("all recommended").

#### Q294 · The day's hours
- Phase: Stage G1 · Asked and answered 2026-12-11
- A. **Step 4 asks "Start my day around" and "Finish around" (defaults from Settings); dinner and evening events may come after "Finish"** (recommended). B. The same hours for every visitor, from Settings.
- Answer (2026-12-11): **A** ("all recommended").

#### Q295 · Time kept free between stops (changes Q283's 1-hour gap)
- Phase: Stage G1 · Asked and answered 2026-12-11
- A. **A short margin after every stop on top of the walk, and a longer one between two bookings with providers (meeting points, late starts)** (recommended). B. Only the walk. C. The same margin after every stop.
- Answer (2026-12-11): **A** ("all recommended").

#### Q296 · When a change doesn't fit
- Phase: Stage G1 · Asked and answered 2026-12-11
- Move, Add and Swap, or an online check that finds a start time taken.
- A. **Never saved with an overlap: the app says why (for example "Not enough time: the walk from the Treasury takes about 40 min and the cooking class starts at 14:00") and offers another day, taking a stop out, or leaving the plan as it was** (recommended). B. Saved with a warning; the visitor decides.
- Answer (2026-12-11): **A** ("all recommended").

#### Q297 · Bookings the visitor already has
- Phase: Stage G1 · Asked and answered 2026-12-11
- A. **When signed in, the planner puts the visitor's own bookings on those days as fixed stops and plans around them; booking a plan is refused if it overlaps one of them** (recommended). B. The planner ignores them.
- Answer (2026-12-11): **A** ("all recommended").

#### Q298 · Arriving and leaving
- Phase: Stage G1 · Asked and answered 2026-12-11
- A. **Step 5 asks when they reach Petra on the first day and when they leave on the last ("not sure yet" allowed: then the day's usual hours); with a transfer it asks the pickup time instead, and the arrival is that time plus the driver's drive time** (recommended). B. Not asked: the first and last days are planned as full days.
- Answer (2026-12-11): **A** ("all recommended").

#### Q299 · The starting numbers
- Phase: Stage G1 · Asked and answered 2026-12-11
- Planning margins, not facts about Petra; Mohamad changes any of them later in Settings → Trip planner.
- A. **Walking 12 min per km on the flat plus 10 min per 100 m climbed (Naismith's rule, a common hiking rule), 15 min per km at the Easy pace; a site 45 min, a viewpoint 20 min; lunch 60 min, dinner 90 min; 15 min after every stop and 60 min between two bookings; days from 08:00 to 18:00** (recommended to start). B. Mohamad's own numbers.
- Answer (2026-12-11): **A** ("all recommended").

### Stage G: My Trip, the trip planner (asked and answered 2026-12-10)
Mohamad (2026-12-10): My Trip should be the app's most-used feature. A visitor asks for a plan as from a real tourist company ("3 days in Petra"); it is made from the providers' listings, booked and paid in one go; the visitor can ask about Petra and the weather and sees the plan on the map. His inspiration: Tripadvisor's AI Assistant itinerary view (his screenshot: chat beside the results, day tabs, numbered cards, numbered map pins). Q277–Q280 were asked in question boxes; Q281–Q289 were Claude's recommendations in the plan, approved with it the same day (as for Q119–Q121). His note on the plan: the visitor also gives a budget in JOD. Plan: PHASES.md → Stage G.

#### Q277 · Where answers about Petra come from
- Phase: Stage G · Asked and answered 2026-12-10
- Asked for an AI assistant ("Invent nothing" applies): A. **Our published content and the weather first, then visitpetra.jo, pdtra.gov.jo and visitjordan.com, with a link under each answer** (recommended). B. Our content only. C. Anything the AI knows.
- Answer (2026-12-10): "from ours and the official site in Google". Asked to confirm which websites an answer may use: A. **Official sites only** (recommended). B. Any site Google finds, always with its link. Answer: **B**.
- Since Q279 leaves out AI, this becomes a **"Search Google for this"** button under Ask about Petra: Ask first searches what Petra City has published (on the phone, offline), and the button opens Google in the visitor's browser with their own words and "Petra". The visitor reads Google's results themselves; nothing from them is stored or shown in the app.

#### Q278 · Paying for a plan
- Phase: Stage G · Asked and answered 2026-12-10
- A. **One payment for every bookable item; each provider still confirms their own booking; a refused one is refunded on its own and another is offered. Restaurants and the Petra entry ticket are never booked (pay there; the official site)** (recommended). B. Each item booked and paid one by one.
- Answer (2026-12-10): **A**.

#### Q279 · An AI company, or our own planner
- Phase: Stage G · Asked and answered 2026-12-10
- First asked which AI model the assistant uses (Claude Opus 5.5 recommended; Sonnet 5.5 about half the cost; Haiku 5.5 a few cents a plan). Mohamad: "I don't have budget for that; what do you recommend for free use or our own AI".
- Found the same day: Claude has no free tier. Google Gemini has a free tier with daily limits, but Google may use free-tier chats to improve its products, and people may read them. Cloudflare Workers AI has a small free daily allowance of open models. Our own model cannot run on the current hosting (1 GB of memory), and a server with a graphics card costs more each month than paying an AI company.
- Asked again: A. **Our own planner plus Gemini's free tier** (recommended). B. Our own planner only, no AI. C. Gemini's free tier only. D. The cheapest paid model (Claude Haiku 5.5) with a monthly cap.
- Answer (2026-12-10): **B. Planner only, no AI.** The visitor picks dates, who is coming, interests, pace, needs and a budget in JOD; our planner builds the plan from published records; questions are answered from our content (Q277). No running cost and no visitor data sent to an AI company. The planner is built so that AI can be added on top later, when there is a budget (it would turn the visitor's words into the planner's choices).

#### Q280 · Who can use the planner
- Phase: Stage G · Asked and answered 2026-12-10
- A. **Signed-in visitors only, the test accounts first, with a daily limit** (recommended, for an AI's running cost). B. All signed-in visitors. C. Anyone, also without an account.
- Answer (2026-12-10): **C**. With no AI (Q279) there is no running cost: planning works for anyone, with no account, and the draft stays on the phone. Booking a plan still needs sign-in and follows the booking switch (testers only until bookings open).

#### Q281 · Where the forecast comes from
- Phase: Stage G3 · Asked and answered 2026-12-10 (recommended in the plan, approved with it)
- A. **MET Norway's forecast: free, data under CC BY 4.0, which allows commercial use with the credit "Based on data from MET Norway"; called only from our server and kept until its `Expires` time; the app never calls it** (recommended). B. Open-Meteo: its free API is for non-commercial use only, so a paid plan.
- Answer (2026-12-10): **A**. The contact named in the weather requests (`WEATHER_CONTACT`) is Mohamad's choice, asked when G3 is built.

#### Q282 · Time between stops
- Phase: Stage G1 · Asked and answered 2026-12-10 (recommended in the plan, approved with it)
- A. **Distance and climb only, as Go shows today, no walking minutes** (recommended; minutes would need a walking pace from Mohamad). B. Minutes from a walking pace Mohamad gives.
- Answer (2026-12-10): **A**.
- Changed (2026-12-11) by Q290: each walk shows about how many minutes it takes (from Mohamad's walking pace), with its distance and climb, and each stop its start and end time.

#### Q283 · Pace
- Phase: Stage G1 · Asked and answered 2026-12-10 (recommended in the plan, approved with it)
- A. **Mohamad's settings in the dashboard (Settings → Trip planner): stops a day and walking distance a day for Easy, Moderate and Full, and the gap kept between two timed bookings. Starting values on the canvas: 2 / 3 / 4 stops, 5 / 10 / 15 km, a 1-hour gap** (recommended). B. Fixed in the code.
- Answer (2026-12-10): **A**. The starting values are shown on the canvas for him to change.
- Changed (2026-12-11) by Q295 and Q299: 15 min kept free after every stop and 60 min between two bookings; Settings → Trip planner also holds the walking pace, the time at a place, meal times and the day's hours.

#### Q284 · Interests
- Phase: Stage G1 · Asked and answered 2026-12-10 (recommended in the plan, approved with it)
- A. **A choice list Mohamad edits: History and archaeology, Hiking and viewpoints, Food and cooking, Culture and local life, Family time, Evenings; each names the categories, kinds and trails it includes** (recommended). B. A fixed list in the code.
- Answer (2026-12-10): **A**.

#### Q285 · Where plans are kept
- Phase: Stage G1–G2 · Asked and answered 2026-12-10 (recommended in the plan, approved with it)
- A. **Drafts on the phone; a booked plan is kept with the account, so it shows on any phone after sign-in** (recommended). B. Every plan kept with the account.
- Answer (2026-12-10): **A**.

#### Q286 · How the planner chooses
- Phase: Stage G1 · Asked and answered 2026-12-10 (recommended in the plan, approved with it)
- A. **Only what fits (open that day, the party fits, the visitor's needs and interests); then the best interest match; then the Petra City order, with Mohamad's Recommended picks first when equal. Over the visitor's budget, the dearest booked item is swapped for the next cheaper one that fits, then paid extras are left out (never the stay or a transfer asked for); if even the cheapest plan is over, it says how much the plan needs. Never paid placement (Q172), and the Terms say so** (recommended). B. The lowest price first.
- Answer (2026-12-10): **A**, with Mohamad's budget note (the budget is the total for the whole group, in JOD, for everything Petra City books, and optional).

#### Q287 · How long a plan can be
- Phase: Stage G1 · Asked and answered 2026-12-10 (recommended in the plan, approved with it)
- A. **1 to 7 days, starting today up to a year ahead (as bookings)** (recommended). B. Up to 14 days.
- Answer (2026-12-10): **A**.

#### Q288 · Receipts for a plan
- Phase: Stage G2 · Asked and answered 2026-12-10 (recommended in the plan, approved with it)
- One card payment for a plan covers several bookings. A. **Each booking keeps its own numbered receipt, as today (Q103); the plan's page and its one email show them together under the one total paid** (recommended). B. One receipt for the whole plan.
- Answer (2026-12-10): **A**.

#### Q289 · When one provider of a booked plan refuses
- Phase: Stage G2 · Asked and answered 2026-12-10 (recommended in the plan, approved with it)
- A. **That booking is refunded in full on its own and Swap is offered; the plan's other bookings stay, each with its own cancellation rule; the visitor is told this before paying** (recommended). B. The visitor may cancel the whole plan with a full refund.
- Answer (2026-12-10): **A**.

### M1.4: the Google Cloud project for "Continue with Google" (asked and answered 2026-12-02)
Google sign-in needs a Google Cloud project with Petra City's sign-in settings (the app's name, the `/legal` links) and its client IDs. No Firebase or Google Cloud project exists yet (Q98: no push, no Firebase). Mohamad signs in and accepts Google's terms himself.

#### Q276 · Which Google account owns the project
- Phase: M1.4 · Asked and answered 2026-12-02
- The owner's email becomes the "user support email" that Google shows with Petra City's sign-in details, and the owner controls the sign-in settings. A. **A Google account on info@siqexperiance.com** (Google lets an existing address become a Google account without Gmail; Mohamad makes it, with the code Google emails there), so the project belongs to the business and visitors see the address the app already uses (recommended). B. Mohamad's own Google account, with its email shown to visitors. C. Mohamad's own Google account owns the project, and the support email is a Google Group he creates for Petra City.
- Answer (2026-12-02): **B**. The project belongs to Mohamad's own Google account, and its email is the user support email Google shows with Petra City's sign-in details.

### M1.4: Google sign-in details (asked and answered 2026-12-02)
Asked with the M1.4 plan and canvas ([Petra City · M1.4 Google sign-in](https://claude.ai/artifact/3ajJkS132o2uCSesjeLsRP), boards 1–8). The question box closed unanswered; the canvas showed the recommended answers, and Mohamad replied "deploy all and do the next" (2026-12-02), so the recommended answers were taken (as for Q119–Q121).

#### Q272 · A new account made with Google
- Phase: M1.4 · Asked and answered 2026-12-02
- A. **One tap: the name and email come from Google; the line under the button says that continuing accepts the Terms of Use and the Privacy Policy; the name can be changed later in Account settings** (recommended). B. One tap, then a Welcome step to check the name, with a "Create account" button.
- Answer (2026-12-02): **A**.

#### Q273 · Deleting an account that has no password
- Phase: M1.4 · Asked and answered 2026-12-02
- A. **Pick the Google account again: Google's sheet opens once more, and the same Google account confirms; accounts with a password keep the password box** (recommended). B. A 6-digit code by email.
- Answer (2026-12-02): **A**.

#### Q274 · A Google account on another address that already has an account
- Phase: M1.4 · Asked and answered 2026-12-02
- Google says it can vouch for an email only when it is a Gmail address or a work (Google Workspace) address. A. **For any other address that already has a Petra City account, a 6-digit code by email the first time; after that, Google opens the account directly. Gmail and work addresses open at once** (recommended). B. Every Google account opens the matching account at once.
- Answer (2026-12-02): **A**. It refines Q271 (the same email still opens the same account).

#### Q275 · The Terms of Use and the Privacy Policy on the web
- Phase: M1.4 · Asked and answered 2026-12-02
- Google's sign-in setup, and later Google Play and the App Store, ask for a public link to the Privacy Policy. A. **Now: two plain pages at petracity.siqexperiance.com/legal/terms and /legal/privacy, made from the same texts as the app, live only on "deploy"** (recommended). B. Later, at the store release.
- Answer (2026-12-02): **A**.

### M1.4: sign-in with Google (asked and answered 2026-11-29)
Mohamad (2026-11-29): visitors and providers should sign in with Google, to make access easy.

#### Q269 · Ways to sign in
- Phase: M1.4 · Asked and answered 2026-11-29
- A. **Google, Apple, and email with password** (recommended). B. The same, plus a 6-digit code by email. C. Google and email only.
- Answer (2026-11-29): **A**, with Apple later (Q270).

#### Q270 · When to build sign-in
- Phase: M1.4 · Asked and answered 2026-11-29
- A. **After C4; the Google Cloud project is set up meanwhile, in his Chrome (he signs in and accepts Google's terms himself)** (recommended). B. Before C4.
- Answer (2026-11-29): "except Apple just make Google, you can set it up as you like": **Google sign-in only for now, after C4**; Claude sets up the Google Cloud project. Apple comes later: the App Store requires Sign in with Apple whenever an iPhone app offers Google, so the iPhone app shows Google only once Apple is added.

#### Q271 · An email that already has an account
- Phase: M1.4 · Asked and answered 2026-11-29
- A. **Google confirms the email, so it opens the same account, with its bookings and Provider Mode** (recommended). B. Always a separate account.
- Answer (2026-11-29): **A**.

### C4: earnings and payouts (asked and answered 2026-11-29)

#### Q246 · When providers are paid
- Phase: M3 (C4) · Asked and answered 2026-11-29
- The Provider Agreement said weekly (Q79). Offered: Sunday, Monday, Thursday, or no fixed day.
- Answer (2026-11-29): **monthly, on the 22nd** (Mohamad: "the next payment will be 22/12/2026"). The Provider Agreement changes with C4.

#### Q247 · What providers give for payouts
- Phase: M3 (C4) · Asked and answered 2026-11-29
- A. **Their choice of bank transfer (account holder, bank name, IBAN, checked) or CliQ (the alias or the mobile number registered with CliQ, and the holder's name)** (recommended). B. Bank transfer only. C. CliQ only.
- Answer (2026-11-29): **A**. Stored encrypted (Q78); only Mohamad sees them in full. Mohamad, the same day: the provider enters an IBAN for a bank transfer, a CliQ alias, or the mobile number linked to CliQ.

#### Q248 · Payouts before the real payment company
- Phase: M3 (C4) · Asked and answered 2026-11-29
- A. **Try them now with sandbox bookings, each payout labelled "Sandbox · no real money"; only real payments count once the company is on** (recommended). B. Wait for real payments.
- Answer (2026-11-29): **A**.

#### Q249 · Deleting an account while owed money
- Phase: M3 (C4) · Asked and answered 2026-11-29
- A. **The app says how much is owed and when the last payout comes; the account can be deleted after it, and that payout is made even below 20 JOD** (recommended). B. Delete at once and keep the payout details until the last payout.
- Answer (2026-11-29): **A**.

#### Q250 · Which services a payout covers
- Phase: M3 (C4) · Asked and answered 2026-11-29
- Mohamad's rule (worded 2026-11-29): a provider is paid only after the service has started, never because of the booking or payment date.
- Answer (2026-11-29): **services up to the 20th are paid on the 22nd**. The 3-day wait of Q79 is dropped: a service on the 20th leaves one full day (the 21st) before the payout, 2 or 3 when it moves to a Sunday (Q251).

#### Q251 · A 22nd on a Friday or Saturday
- Phase: M3 (C4) · Asked and answered 2026-11-29
- A. **The next Sunday** (recommended). B. The Thursday before. C. Always the 22nd.
- Answer (2026-11-29): **A** (22 Jan 2027 is a Friday: Sun 24 Jan).

#### Q252 · Transfer fees
- Phase: M3 (C4) · Asked and answered 2026-11-29
- A. **Petra City pays them; providers get their full 80%** (recommended). B. Taken from the payout.
- Answer (2026-11-29): **A**. Mohamad records the fee he paid with each payout.

#### Q253 · Holding a booking after a complaint
- Phase: M3 (C4) · Asked and answered 2026-11-29
- Answer (2026-11-29): **no holds; complaints are handled outside the app.**

#### Q254 · The service date of a stay, or of a service lasting several days
- Phase: M3 (C4) · Asked and answered 2026-11-29
- Answer (2026-11-29): **the first day**: a stay's check-in day, the first day of a tour or trip of several days. Kept the same day, with his rule worded "a provider is paid only after the service has started".

#### Q255 · Refunds after the service
- Phase: M3 (C4) · Asked and answered 2026-11-29
- Answer (2026-11-29): **no refund once the service has started.** Refunds follow only the listing's cancellation rule before the service (24 hours, 3, 7 or 14 days, or non-refundable), or the provider cancelling. "Provider didn't show", which Petra City can mark until the booking's payout is marked paid, counts as the provider cancelling: a full refund, and the booking leaves the payout. The Terms of Use must say, before the visitor pays, that nothing is refunded once the service has started.

#### Q256 · The other refunds the app makes
- Phase: M3 (C4) · Asked and answered 2026-11-29
- Q255 names two refund cases. The app also refunds in full, always before the start, when the provider declines a booking or doesn't answer within 24 hours, when Petra City cancels (Q119), and when the listing leaves Petra City (the provider deletes their account, or Mohamad withdraws the approval).
- A. **Keep them all** (recommended). B. Keep all but Petra City's own cancellation.
- Answer (2026-11-29): **A**.

#### Q257 · "Visitor didn't show"
- Phase: M3 (C4) · Asked and answered 2026-11-29
- The app can't tell a visitor who didn't come from one who came but wasn't checked in (checking in is optional). Neither is refunded.
- A. **Show "Not checked in"** (recommended). B. Add a "Visitor didn't show" button for providers.
- Answer (2026-11-29): **A**.

#### Q258 · "Provider didn't show" on a checked-in booking
- Phase: M3 (C4) · Asked and answered 2026-11-29
- A. **Not offered once the provider has checked the visitor in** (recommended). B. Offered anyway.
- Answer (2026-11-29): **A**.

#### Q259 · A chargeback after the provider was paid
- Phase: M3 (C4) · Asked and answered 2026-11-29
- A visitor's bank can reverse a card payment even with the no-refund rule.
- A. **Taken from the provider's next payouts when the bank's reason is about the service (not delivered, not as described); card fraud stays Petra City's loss** (recommended). B. Always Petra City's loss. C. Always taken from the provider's next payouts. A and C add a line to the Provider Agreement.
- Answer (2026-11-29): **A**.

#### Q260 · The Bookings page and the Money page
- Phase: M3 (C4) · Asked and answered 2026-11-29
- Both would list every booking.
- A. **Bookings stays for running bookings (answers, Petra City cancels); Money has the money, and "Providers 80%" moves there** (recommended). B. One page for both.
- Answer (2026-11-29): **A**.

#### Q261 · Mohamad's suggestions a–e for the Money page
- Phase: M3 (C4) · Asked and answered 2026-11-29
- a. A payout-day Excel file (provider, IBAN or CliQ alias, amount). b. A monthly Excel report for the accountant (visitor payments, refunds, payouts, Petra City's 20%, fees). c. Emails to Mohamad: 2 days before each payout day, and whenever a refund needs him. d. A warning about providers with money ready and no payout details. e. Chargebacks on the page.
- A. **a, b, c and d now; e's place on the page and its Provider Agreement line now, its real handling with the payment company (Q102)** (recommended). B. Only a and d now. C. None now.
- Answer (2026-11-29): **A**.

Contact details between the visitor and the provider (asked and approved 2026-11-29; changes Q89 and Q97): the visitor and the provider see each other's name and phone, with Call and WhatsApp, only once the provider has confirmed and the free cancellation has ended (at confirmation for non-refundable bookings and bookings made after that time); before, questions go through Petra City; hidden 3 days after the service ends (check-out, a tour's last day); the provider sets a phone for visitors apart from their account phone; the visitor is told before paying; the Terms of Use, the Privacy Policy and the Provider Agreement say so (a booking made through Petra City is never moved outside it); the dashboard flags each booking the provider cancels after contact details were shared, with each provider's count. Canvas boards 7–10.

#### Q262 · The visitor's name before contact details open
- Phase: M3 (C4) · Asked and answered 2026-11-29
- Today (C2.2) the provider sees the visitor's short name ("Lea M.") from the booking.
- A. **Keep it; the full name and the phone come with the contact details** (recommended). B. Hide the name too: the booking code only until then.
- Answer (2026-11-29): **A**.

#### Q263 · A provider who has no phone for visitors
- Phase: M3 (C4) · Asked and answered 2026-11-29
- Answer (2026-11-29): **the provider must add one, before their listings take bookings**: a bookable listing can't be sent for review without it; providers already live get a task in Provider Mode to add it.

#### Q264 · Contact details on a cancelled booking
- Phase: M3 (C4) · Asked and answered 2026-11-29
- A. **Hidden at once, on both sides** (recommended). B. Kept until 3 days after the service would have ended.
- Answer (2026-11-29): **A**. Mohamad: contact details show only once the booking is confirmed and the free cancellation is over.

#### Q265 · "Provider didn't show" in the dashboard's count
- Phase: M3 (C4) · Asked and answered 2026-11-29
- A. **Counted on its own, next to "cancelled after contact details were shared"** (recommended). B. In the same count.
- Answer (2026-11-29): **A**.

#### Q266 · The visitor's phone
- Phase: M3 (C4) · Asked and answered 2026-11-29
- A. **Asked at Check and pay for every booking, required, with the country code; saved in their account for next time and changeable in Account** (recommended). B. Optional at Check and pay. C. Only in the account.
- Answer (2026-11-29): **A**.

#### Q267 · Cancelling after the free cancellation is over
- Phase: M3 (C4) · Asked and answered 2026-11-29
- A. **The visitor can still cancel, with no refund, which frees the place for others** (recommended). B. No Cancel once the free cancellation is over.
- Answer (2026-11-29): **A**. First answered with Petra City keeping 100%; changed the same day: **nothing is refunded, the provider keeps 80% and Petra City 20%, as before**.

#### Q268 · Cancelling a non-refundable booking
- Phase: M3 (C4) · Asked and answered 2026-11-29
- A. **The provider keeps 80%, Petra City 20%** (recommended). B. Petra City keeps 100%.
- Answer (2026-11-29): **A**.

### Stage F: the five provider categories, like Viator and Booking.com (asked and answered 2026-11-18)
Asked in five rounds while planning Stage F (PHASES.md → Stage F), where the recommended choice was always A, then in rounds before each part (F1 onwards, up to Q219 for F7), each with its recommended choice marked and the answer in bold. Research: `docs/research/booking-benchmark.md`.

#### Q154 · How a guest pays for a place to stay
- Phase: 6 (Stage F9) · Asked and answered 2026-11-18
- Places to stay are booked like on Booking.com (dates, rooms, guests).
- A. **Pay in the app when booking** (recommended), as tours already work; cancelling before the date the place sets is refunded in the app. B. Pay at the property; Petra City bills each place its 20% every month. C. Each place chooses.
- Answer (2026-11-18): **A**.

#### Q155 · How a place to stay prices its rooms
- Phase: 6 (Stage F8–F9) · Asked and answered 2026-11-18
- A. **Per room per night** (recommended): one price per room type per night; each room type says how many of it exist and how many adults and children fit, with an optional extra-bed price. B. By number of guests (Booking.com's occupancy prices). C. Per person per night.
- Answer (2026-11-18): **A**.

#### Q156 · Cancellation: one rule, or chosen per listing
- Phase: 6 (Stage F5, F7, F9) · Asked and answered 2026-11-18
- A. **Chosen per listing** (recommended): tours, activities and transport free until 24 hours before, or non-refundable; places to stay free until 1, 3, 7 or 14 days before, or non-refundable; the visitor sees an exact date and time. B. One rule for all (24 hours, as today).
- Answer (2026-11-18): **A**.

#### Q157 · Prices for children
- Phase: 6 (Stage F5) · Asked and answered 2026-11-18
- A. **A child price for an age range the provider sets, and free infants under an age** (recommended); booking asks for adults, children and infants. B. One price for all ages. C. Viator's five age bands.
- Answer (2026-11-18): **A**. It applies to per-person prices; per-vehicle, per-group and per-room prices stay the same, and children count toward the seats, the group limit or the room's capacity.

#### Q158 · Transfers to or from outside Petra District
- Phase: 6 (Stage F7) · Asked and answered 2026-11-18
- A. Allowed with one end in Petra District; the other end from a list kept in Choice lists, never on the map (recommended). B. Petra District only. C. Any place, typed by the driver.
- Answer (2026-11-18): **C**. CLAUDE.md and SCOPE.md now say so: typed words only, never a pin or a place on the map.
- Changed (2026-12-21 and 2026-12-23) by Q303 and Q327, for the new Driver (Stage H): each route's meeting point and drop-off point are set by the driver in words and as exact pins, anywhere in Jordan. Live since 2026-12-25; the typed words of this answer still cover transport listings that are not booked as rides (rentals, bus seats, luggage only).

#### Q159 · How drivers price a trip
- Phase: 6 (Stage F7) · Asked and answered 2026-11-18
- A. **Per vehicle** (recommended): one price for the car per trip, hour or day, for as many passengers as it seats. B. Per person.
- Answer (2026-11-18): **A**.

#### Q160 · Private tours and activities
- Phase: 6 (Stage F5) · Asked and answered 2026-11-18
- A. **One group price for up to N people** (recommended): the visitor enters how many people (up to the provider's limit) and pays the group price once. B. Count groups, as today (Q147).
- Answer (2026-11-18): **A**. It replaces Q147's counting of groups for private listings.

#### Q161 · The Petra entry ticket inside a tour's price
- Phase: 6 (Stage F3) · Asked and answered 2026-11-18
- A. Never: tours inside the park show "Petra entry ticket not included" with the official link (recommended; the rule then was never to sell entry tickets). B. Allowed, when the provider says it is included.
- Answer (2026-11-18): **B**. CLAUDE.md and SCOPE.md changed: Petra City never sells entry tickets on their own; a provider's tour may include it in its price, shown as "Petra entry ticket included". Whether this is allowed is still to verify (Q174).

#### Q162 · Licences of guides, drivers and places to stay
- Phase: 6 (Stage F6) · Asked and answered 2026-11-18
- A. A licence number per category, checked by Mohamad, never shown to visitors (recommended). B. The provider's word only (Provider Agreement §1). C. Upload documents (reverses "no documents" of 2026-11-07).
- Answer (2026-11-18): **C**. The Privacy Policy and the Provider Agreement change with F6 (new legal version).

#### Q163 · Versions of one listing
- Phase: 6 (Stage F5) · Asked and answered 2026-11-18
- Viator's "options", for example a 3-hour and a full-day version, or shared and private.
- A. One listing per version (recommended). B. Up to 3 versions per listing, each with its own price, start times and places.
- Answer (2026-11-18): **B**.

#### Q164 · The official star rating of a place to stay
- Phase: 6 (Stage F8) · Asked and answered 2026-11-18
- A. **1–5 stars, "Not rated", and Mohamad's own classes** (for example hotel apartments or camps) kept in Choice lists (recommended); the filters show each. B. 1–5 stars and "Not rated" only.
- Answer (2026-11-18): **A**.

#### Q165 · "Uploading the rating sheet"
- Phase: 6 (Stage F6, F8) · Asked and answered 2026-11-18
- A. **Each hotel's own certificate** (recommended): the hotel uploads it with its documents, or Mohamad uploads it in the dashboard; he reads it and sets the stars; providers can never set stars. B. One official list for all hotels, matched by name. C. Both.
- Answer (2026-11-18): **A**.

#### Q166 · Must a place to stay have the rating sheet before it is published
- Phase: 6 (Stage F8) · Asked and answered 2026-11-18
- A. **No, optional** (recommended): without it the place shows "Not rated" and the star filters hide it. B. Required for hotels only. C. Required for every place.
- Answer (2026-11-18): **A**, changed by Mohamad the same day (in the Stage F document, then confirmed): a place with no certificate shows **nothing** about stars, not "Not rated", and the star filters hide it. "Not rated" stays a value he can set when a certificate says so (Q164).

#### Q167 · The sheet's "valid until" date
- Phase: 6 (Stage F8) · Asked and answered 2026-11-18
- A. Track it; the provider is asked for a new sheet 30 days before, and the stars hide after it (recommended). B. Don't track it.
- Answer (2026-11-18): **B**. The stars stay until Mohamad changes them.

#### Q168 · "A two-room apartment"
- Phase: 6 (Stage F8–F9) · Asked and answered 2026-11-18
- A. **Both, like Booking.com** (recommended): a "Bedrooms: 1, 2, 3+" filter for whole places, and the search asks how many rooms. B. Only the bedrooms filter. C. Only the rooms count in the search.
- Answer (2026-11-18): **A**.

#### Q169 · A search bar on the Accommodation page
- Phase: 6 (Stage F9) · Asked and answered 2026-11-18
- A. **Yes, when online** (recommended): dates, rooms, adults and children show only places with free rooms and the stay's price; without signal every place shows and dates are checked on its page. B. No.
- Answer (2026-11-18): **A**.

#### Q170 · The order of the cards ("Petra City order")
- Phase: 6 (Stage F1) · Asked and answered 2026-11-18
- A. **Guest rating 40%, listing quality 30%, reliability 20%, new listing 10%** (recommended); restaurants, which are not booked, 55 / 35 / 10; ties by more reviews, then the older listing, then A–Z. B. Rating counts more (50 / 25 / 15 / 10). C. Equal parts.
- Answer (2026-11-18): **A**. The formula and how each part is measured: PHASES.md → Stage F.

#### Q171 · Mohamad's "Recommended" tick on category pages
- Phase: 6 (Stage F1) · Asked and answered 2026-11-18
- A. **Up to 3 pinned first in each category, labelled "Recommended by Petra City"** (recommended). B. Only in Explore's row.
- Answer (2026-11-18): **A**.

#### Q172 · Paying to appear higher
- Phase: 6 (Stage F1) · Asked and answered 2026-11-18
- A. **Never** (recommended); the app and the Provider Agreement say so. B. Later, as a labelled "Sponsored" place.
- Answer (2026-11-18): **A**. Added to CLAUDE.md → Never.

#### Q173 · Licence documents before a listing goes live
- Phase: 6 (Stage F6) · Asked and answered 2026-11-18
- A. **Required for Tour Guides, Transportation and Places to stay** (recommended); restaurants and Things To Do may upload; listings already live get 30 days (then they leave the app, back to draft, nothing deleted, until Mohamad checks the documents). B. Optional for all, as a badge. C. Required for all five.
- Answer (2026-11-18): **A**.

#### Q175 · Which category pages get filters, Sort and the Petra City order in F1
- Phase: 6 (Stage F1) · Asked and answered 2026-11-18
- A. **The five provider pages** (recommended): Tour Guides, Things To Do, Transportation, Places to stay, Restaurants; Archaeological Sites, Viewpoints, Services and Offers stay as they are. B. The same, plus "Open now" and "Nearest" on Archaeological Sites and Viewpoints. C. Only Tour Guides and Things To Do in F1, the others in F7, F8 and F10.
- Answer (2026-11-18): **A**.

#### Q176 · Things To Do: events and experiences on one page with filters
- Phase: 6 (Stage F1) · Asked and answered 2026-11-18
- A. **Events in a sideways row at the top, in date order, never changed by the filters; then every experience in one list in Petra City order, with a chip for each kind** (recommended). B. A heading per kind as today, ranked inside each kind. C. Events on a page of their own, reached from a card at the top.
- Answer (2026-11-18): **A**.

#### Q177 · The price filter when prices come in different units
- Phase: 6 (Stage F1) · Asked and answered 2026-11-18
- A. **One unit at a time** (recommended): places to stay per night, Tour Guides and Things To Do per person; when a page has more than one unit, a switch picks the unit and listings in the other unit are hidden while the price filter is on (the sheet says how many). B. No price filter yet; only "Price: low to high" in Sort until each category's part.
- Answer (2026-11-18): **A**. Restaurants keep no price filter until F10 (their price is in words).

#### Q178 · Which records get the dashboard's steps and live preview
- Phase: 6 (Stage F2) · Asked and answered 2026-11-18
- A. **The listings of the five provider pages** (recommended): Tour Guides, Things To Do, Transportation, Places to stay, Restaurants, whether Petra City's or a provider's; every other record keeps today's one page. B. Every record type, trails and alerts included.
- Answer (2026-11-18): **A**.

#### Q179 · How the steps work on a listing's page
- Phase: 6 (Stage F2) · Asked and answered 2026-11-18
- A. **One step at a time** (recommended): Basics, Details, Price and times, Booking, Location, Photos, Publish, with a step list to jump to any step; one Save keeps every step's changes. B. One page as today, with the step list as links to each part.
- Answer (2026-11-18): **A**.

#### Q180 · What the preview beside the steps shows
- Phase: 6 (Stage F2) · Asked and answered 2026-11-18
- A. **Live as you type** (recommended), marked "Not saved yet" until saved; the app's listing page, dark or light. B. Only the saved version, refreshed after each Save.
- Answer (2026-11-18): **A**.

#### Q181 · The score on the dashboard's five category pages
- Phase: 6 (Stage F2) · Asked and answered 2026-11-18
- A. **A Place column** (recommended): each listing's place (1st, 2nd…) and score, a click shows the four parts; "Petra City order" is a sort choice and "Last changed first" stays the default. B. The same column, with the lists opening in the Petra City order.
- Answer (2026-11-18): **A**. Canvas approved the same day: a 4th Recommended pick on a page is greyed out and refused by the server.

#### Q182 · Which tour questions must be answered before a tour is sent or published
- Phase: 6 (Stage F3) · Asked and answered 2026-11-19
- A. The key facts required (private or shared, hotel pickup, where it ends, entry ticket, fitness, steps or uneven ground, after dark), the rest optional (recommended). **B. All optional:** the app shows only what is answered, and a filter leaves out the tours that did not answer it. C. All required.
- Answer (2026-11-19): **B**. Tours already live stay live.

#### Q183 · Where a tour's stops come from
- Phase: 6 (Stage F3) · Asked and answered 2026-11-19
- A. Our places, else typed words without a pin (recommended). B. Our places only. C. Words only.
- Answer (2026-11-19), in Mohamad's words: **"they can put location for every stop, the can copy location from google map and paste it"**. Each stop has its name and its own spot: pasted from Google Maps (a Plus Code, coordinates or a link with the numbers in it) or chosen on the map, inside Petra District only; the minutes are optional.

#### Q184 · Hotel pickup and where a tour ends
- Phase: 6 (Stage F3) · Asked and answered 2026-11-19
- A. **Pickup yes or no and where in words; the end back at the meeting point, or somewhere else with its own pin and words, so Go works there too** (recommended). B. Both in words only. C. Pickup picked from our places to stay.
- Answer (2026-11-19): **A**. Canvas approved the same day.

#### Q185 · When a Things To Do listing asks about food
- Phase: 6 (Stage F4) · Asked and answered 2026-11-19
- A. **"Food served? Yes / No / Not said" first** (recommended): Yes opens the sample menu and the dietary options, for any type. B. Only types Mohamad marks as food in Choice lists. C. Always shown, all optional.
- Answer (2026-11-19): **A**.

#### Q186 · What a sample menu holds
- Phase: 6 (Stage F4) · Asked and answered 2026-11-19
- A. Up to 12 dishes in order, each a name and an optional short note (recommended). B. Dishes grouped by course. **C. One box of text** in the provider's words.
- Answer (2026-11-19): **C**.

#### Q187 · Dietary options
- Phase: 6 (Stage F4) · Asked and answered 2026-11-19
- A. **An open choice list starting with Vegetarian, Vegan, Halal, Gluten-free** (as in the approved plan; recommended): the provider ticks the needs its food can meet; Mohamad renames, adds or deletes; providers can add their own; a filter. B. The four, built in. C. An open list that starts empty.
- Answer (2026-11-19): **A**.

#### Q188 · Which tour questions Things To Do ask too
- Phase: 6 (Stage F4) · Asked and answered 2026-11-19
- A. Seven that fit any activity (recommended). **B. All of them:** private or shared, how visitors get around, hotel pickup, where it ends, the Petra entry ticket, fitness, steps or uneven ground, after dark, what to bring, not suitable for, stops on the map and the trail. C. Only four.
- Answer (2026-11-19): **B**. All optional, as Q182. This widens Q161: a Things To Do listing, like a tour, may include the Petra entry ticket in its own price.

#### Q189 · Where a Things To Do takes place
- Phase: 6 (Stage F4) · Asked and answered 2026-11-19
- A. **At the meeting point, or somewhere else with its own pin and words**, like a tour's end, so visitors can press Go to it (recommended). B. Somewhere else chosen from Petra City's places. C. Words only.
- Answer (2026-11-19): **A**.

#### Q190 · Hands-on or demonstration
- Phase: 6 (Stage F4) · Asked and answered 2026-11-19
- A. **Every Things To Do asks "How visitors take part: Hands-on / They watch / Both / Not said"**; Hands-on is a filter (recommended). B. Only when food is served. C. Not asked.
- Answer (2026-11-19): **A**.

#### Q191 · Who leads the experience ("Led by")
- Phase: 6 (Stage F4) · Asked and answered 2026-11-19
- A. **An open choice list starting with Guide, Instructor, Chef, Host** (as in the approved plan; recommended): one choice, shown as "Led by a chef". B. The four, built in. C. Not asked.
- Answer (2026-11-19): **A**.

#### Q192 · The Things To Do page's filters
- Phase: 6 (Stage F4) · Asked and answered 2026-11-19
- A. **The plan's five and the tour filters** (recommended): type, private or shared, price, how long, fitness, guest rating, language, dietary options, hands-on, hotel pickup, Petra entry ticket included, after dark, wheelchair, strollers, confirmed at once, offer today; each shown only when some listing answered it. B. Only the plan's five with today's.
- Answer (2026-11-19): **A**.

#### Q193 · The food questions on tours
- Phase: 6 (Stage F4) · Asked and answered 2026-11-19
- A. **Yes, tours too** (recommended): "Food served?", the sample menu and the dietary options, so a tour with a meal can show them; Tour Guides gets the Dietary options filter. B. Things To Do only.
- Answer (2026-11-19): **A**.

#### Q194 · What differs between a listing's versions
- Phase: 6 (Stage F5) · Asked and answered 2026-11-19
- With Q163 (up to 3 versions, each with its own price, start times and places).
- A. **Name, length, price and how it counts (per person or one group price), start times, places and the most per booking**; the words, photos, meeting point, answers and cancellation stay the listing's (recommended). B. Only name, price, start times and places. C. As A, but how the price counts stays the listing's.
- Answer (2026-11-19): **A**.

#### Q195 · Which price units become one price for the whole party
- Phase: 6 (Stage F5) · Asked and answered 2026-11-19
- With Q160 (a private listing: one group price for up to N people).
- A. **Every unit except per person, per hour and per night** (Per group, Per Family, Per trip and Mohamad's own units): one price for the whole party, up to N people the provider sets; the visitor says how many people and pays once (recommended). B. Only Per group; the others keep counting their unit (Q147).
- Answer (2026-11-19): **A**. It replaces Q147's counting for those units.

#### Q196 · What a group price's places count
- Phase: 6 (Stage F5) · Asked 2026-11-19 · Answered the same day, after Mohamad asked for examples
- A. **Groups** (recommended): each group booking uses one place at its start time; "up to N people" is the size of one group (2 places at 09:00 = 2 private groups). B. People: a group of 5 uses 5 places.
- Answer (2026-11-19): **A**.

#### Q197 · How booking asks for children and infants
- Phase: 6 (Stage F5) · Asked 2026-11-19 · Answered the same day, after Mohamad asked for examples
- With Q157 (a child price for ages the provider sets, infants free under an age; per-person prices only).
- A. **Only when the version has a child price** (recommended): booking then asks for adults, children and infants; without one it asks how many people. Everyone, infants too, uses a place and counts toward the most per booking; at least one adult. B. Always adults, children and infants. C. As A, but infants take no place (on a lap).
- Answer (2026-11-19): **A**.

#### Q198 · The cancellation rule of listings already live
- Phase: 6 (Stage F5) · Asked and answered 2026-11-19
- With Q156 (each listing: free cancellation until 24 hours before, or non-refundable).
- A. **They keep free cancellation until 24 hours before** (recommended); a provider can switch to non-refundable in a change Petra City reviews; every booking keeps the rule it was made with. B. Booking pauses until the provider chooses.
- Answer (2026-11-19): **A**.

#### Q199 · The order of the booking screen with versions
- Phase: 6 (Stage F5) · Asked and answered 2026-11-19
- A. **The day and who is coming first, then each version as a card with its start times, places left and its total for that party** (recommended, as on Viator). B. The version first, then the day, the time and who is coming.
- Answer (2026-11-19): **A**.

#### Q200 · The provider's calendar with versions
- Phase: 6 (Stage F5) · Asked and answered 2026-11-19
- A. **One calendar for the whole listing** (recommended): marking a day sold out or not operating closes every version that day; each version keeps its own start times and places. B. A calendar per version.
- Answer (2026-11-19): **A**.

#### Q201 · The price on cards and in the filters when versions differ
- Phase: 6 (Stage F5) · Asked and answered 2026-11-19
- A. **"From" the lowest version price, with its unit** (recommended); the price filter and Sort by price look at every version: a listing matches when one of its versions fits. B. The first version's price only.
- Answer (2026-11-19): **A**.

#### Q202 · Which document types providers upload
- Phase: 6 (Stage F6) · Asked and answered 2026-11-20
- Q174's licence facts are still to be confirmed, so nothing is assumed. A. **A Document types list in Settings → Choice lists**, starting empty, that Mohamad fills in as he confirms Q174 (e.g. the guide licence); providers pick a type when uploading (recommended). B. No list: providers describe each file in a few words. C. Build F6 only after Q174 is answered.
- Answer (2026-11-20): **A**.
- Live list (2026-12-09, Mohamad's OK): nine general types added on the live dashboard: Tour guide licence, Driving licence, Vehicle registration, Vehicle insurance, Classification certificate (stars), Commercial registration, Tourism licence, Business licence, Other licence or permit. They only label each file for Mohamad's check (one checked document of any type covers a business); which documents each category must send is still Q174. No ID card or passport type: the Privacy Policy covers licence documents only. The same day How visitors get around, What to bring and Not suitable for got their first options (the animal rides there name how a tour moves; Q174's rule on listing them is still open).

#### Q203 · Who a licence document belongs to
- Phase: 6 (Stage F6) · Asked and answered 2026-11-20
- Example: a business runs Hotel A and Hotel B. A. **The business**, and a document may name one of its listings (e.g. Hotel A's certificate); one checked document covers the business (recommended). B. The business only. C. Each listing needs its own checked document.
- Answer (2026-11-20): **A**.

#### Q204 · A new listing before any document is checked
- Phase: 6 (Stage F6) · Asked and answered 2026-11-20
- On Tour Guides, Transportation or Places to stay. A. **The provider can write and send it; Mohamad cannot publish it until one of the business's documents is checked**; Publish names "Licence documents: none checked yet" (recommended). B. Send stays off until a document is uploaded.
- Answer (2026-11-20): **A**.

#### Q205 · Expiry dates of documents
- Phase: 6 (Stage F6) · Asked and answered 2026-11-20
- A. **No date**: a document stays checked until Mohamad un-checks it or the provider replaces it, as with the hotel certificates (Q167) (recommended). B. An expiry date with a reminder 30 days before; after it, the listings get 30 days, then leave the app.
- Answer (2026-11-20): **A**.

#### Q206 · When providers upload their documents
- Phase: 6 (Stage F6) · Asked and answered 2026-11-20
- A. After approval, in Provider Mode → Account → Documents (recommended). B. **With the application**: applicants for Tour Guides, Transportation and Places to stay upload before Mohamad approves them.
- Answer (2026-11-20): **B**.

#### Q207 · A sign for visitors that documents were checked
- Phase: 6 (Stage F6) · Asked and answered 2026-11-20
- A. **Nothing is shown**: documents stay between the provider and Petra City, so Petra City never seems to vouch for a licence (recommended). B. The listing page says "Licence checked by Petra City".
- Answer (2026-11-20): **A**.

#### Q208 · Telling providers about the 30 days (Q173)
- Phase: 6 (Stage F6) · Asked and answered 2026-11-20
- For listings already live on the three pages when F6 goes live. A. **Three times, in the app and by email**: when F6 goes live, when 7 days are left, and the day a listing leaves the app (back to draft, nothing deleted) (recommended). B. Once, when F6 goes live.
- Answer (2026-11-20): **A**.

#### Q209 · People who accepted the old legal texts
- Phase: 6 (Stage F6) · Asked and answered 2026-11-20
- The Provider Agreement, Terms of Use and Privacy Policy change (licence documents, how listings are ordered, no paid placement). A. **Providers accept the new Provider Agreement once in the app before their next send or change; visitors see a one-time notice with links** (recommended). B. A notice for everyone, no one accepts again. C. Everyone accepts again before going on.
- Answer (2026-11-20): **A**.

#### Q210 · Which files providers upload from the phone
- Phase: 6 (Stage F6) · Asked and answered 2026-11-20
- A. **Photos only** (camera or gallery, made smaller on the phone); a PDF a provider emails is uploaded by Mohamad in the dashboard (recommended). B. Photos and PDFs in the app (a file picker: a new development build first).
- Answer (2026-11-20): **A**.

#### Q211 · A business that loses its last checked document
- Phase: 6 (Stage F6) · Asked and answered 2026-11-20
- Mohamad un-checks it, or the provider deletes it. A. Its live listings on the three pages get 30 days again, then leave the app (recommended). B. They leave the app at once. C. **Nothing happens to live listings; only new ones wait for a checked document**.
- Answer (2026-11-20): **C**.

#### Q212 · What one transport listing sells
- Phase: 6 (Stage F7) · Asked and answered 2026-11-21
- A. **One service per listing, chosen first: a one-way transfer, a return the same day, by the hour, or a full day; its versions (up to 3, Q163) are vehicles**, each with its seats, bags, air conditioning, child seats, wheelchair access, its price per vehicle and how many of it the driver has; a return on another day is two bookings (recommended). B. Services as versions, the vehicle described once for the listing. C. No fixed services: the driver describes the service in words.
- Answer (2026-11-21): **A**.

#### Q213 · Which transport types visitors book in the app
- Phase: 6 (Stage F7) · Asked and answered 2026-11-21
- The Transport types list mixes trips with a driver, rentals (self-drive car, bicycle), shuttle and public buses (JETT) and luggage transfer. A. **Trips with a driver for people, priced per vehicle** (private car, taxi, airport and border transfers, 4x4, minivan, minibus, coach, golf cart, VIP, full-day chauffeur); self-drive and bicycle rentals, shuttle and public buses sold per seat, and luggage-only transfers stay listings without a Book button for now (recommended). B. Also shuttles per seat (widens Q159). C. Every type, rentals and luggage transfers too.
- Answer (2026-11-21): **A**.

#### Q214 · Where the visitor is picked up and dropped off
- Phase: 6 (Stage F7) · Asked and answered 2026-11-21
- With Q158 (any place, typed in words, never a pin). A. **The driver names the trip's two ends (e.g. Queen Alia Airport and hotels in Wadi Musa) and whether it runs both ways; the visitor picks the direction and types the exact pickup and drop-off (hotel, terminal)**; by the hour and full day the driver names the area and the visitor types the pickup; phone numbers, links and emails are refused in these boxes (recommended). B. One direction per listing. C. The visitor picks from places the driver lists; nothing typed.
- Answer (2026-11-21): **A**.

#### Q215 · When a visitor can be picked up
- Phase: 6 (Stage F7) · Asked and answered 2026-11-21
- A. **The driver chooses for each listing, as tours do: set departure times, or any time in their hours every 30 minutes**, booked at least the hours ahead they set (recommended). B. Any time in their hours only. C. Set times only.
- Answer (2026-11-21): **A**.

#### Q216 · How long a vehicle is taken by a booking
- Phase: 6 (Stage F7) · Asked and answered 2026-11-21
- A. **For the trip's length**: the driver sets how long each trip takes the vehicle, there and back (e.g. 4 h 30 to the airport and back); by the hour and full day, the hours booked; visitors see only times when one of those vehicles is free, so a vehicle is never booked twice (recommended). B. The whole day: one booking per vehicle per day. C. Never blocked: no instant confirmation, the driver declines clashes.
- Answer (2026-11-21): **A**.

#### Q217 · Paying for a driver by the hour
- Phase: 6 (Stage F7) · Asked and answered 2026-11-21
- A. **The visitor picks the hours (from the driver's minimum, e.g. 2, up to 12) and pays them in the app; nothing is paid to the driver on the day; more time is a new booking in the app if a vehicle is free** (recommended). B. Also an extra-hour price paid to the driver in cash on the day. C. Fixed lengths only (e.g. 4 hours, 8 hours).
- Answer (2026-11-21): **A**.

#### Q218 · Passengers, bags and child seats
- Phase: 6 (Stage F7) · Asked and answered 2026-11-21
- With Q157 (children count toward the seats; the price per vehicle stays the same). A. **The visitor gives passengers (everyone, babies too, counts toward the seats) and bags (up to the vehicle's); the driver says how many child seats they carry, free, and the visitor asks for the number needed; a party bigger than one vehicle picks a bigger one or books twice** (recommended). B. Child seats at a price the driver sets. C. Passengers only.
- Answer (2026-11-21): **A**.

#### Q219 · Flights on airport trips
- Phase: 6 (Stage F7) · Asked and answered 2026-11-21
- A. The driver marks a listing as an airport trip; the visitor then must give the flight number and the time it lands or takes off; for an arrival the pickup time is the landing time, and the driver waits up to the free waiting time they set (recommended). B. **An optional flight box on every transport booking; nothing more.** C. No flight details.
- Answer (2026-11-21): **B**.

#### Q220 · How many room types a stay can list
- Phase: 6 (Stage F8) · Asked and answered 2026-11-24
- Versions elsewhere are capped at 3 (Q163). A. **Up to 10 room types, each with its name, beds, who fits, how many rooms of it and a price per night**; guesthouses and camps usually need 1 to 4 (recommended). B. Up to 3, as versions. C. Up to 20.
- Answer (2026-11-24): **A**.

#### Q221 · Who fits in a room
- Phase: 6 (Stage F8) · Asked and answered 2026-11-24
- With Q157 (children count toward a room's capacity). A. **"Sleeps N" and "at most A adults": children fill the other places** (e.g. "Sleeps 4 · up to 2 adults"), and F9's search can still match 2 adults and 2 children (recommended). B. Adults and children apart ("2 adults · 2 children"). C. "Sleeps N" only, everyone the same.
- Answer (2026-11-24): **A**.

#### Q222 · Extra beds and babies
- Phase: 6 (Stage F8) · Asked and answered 2026-11-24
- With Q155 (an optional extra bed). A. **Each room type may offer extra beds (how many, a price per bed per night, paid in the app with the stay) and say whether cribs are available, free; babies under 2 in a crib do not count toward who fits** (recommended). B. Extra beds and cribs only in words in the house rules, paid at the place; babies count like everyone. C. No extra beds; babies count like everyone.
- Answer (2026-11-24): **A**.

#### Q223 · Breakfast
- Phase: 6 (Stage F8) · Asked and answered 2026-11-24
- A. **For each room type: included in the price, not served, or available and paid at the place; a Breakfast included filter on Accommodation** (recommended). B. Included or not only. C. Included, or a price per person per night that the guest adds and pays in the app when booking (F9).
- Answer (2026-11-24): **A**.

#### Q224 · The new Choice lists for stays
- Phase: 6 (Stage F8) · Asked and answered 2026-11-24
- Facilities (the place: pool, parking, Wi-Fi…), Room features (private bathroom, air conditioning, balcony…) and Bed types (single, double, sofa bed…). A. **They start with short starter options proposed on the F8 canvas, which Mohamad approves, renames or deletes, and adds to in Settings → Choice lists; providers can pick from day one** (recommended). B. They start empty, as What's included did.
- Answer (2026-11-24): **A**.

#### Q225 · A room type's price per night
- Phase: 6 (Stage F8) · Asked and answered 2026-11-24
- A. **One usual price per night now; prices for chosen dates (seasons, holidays) come with F9's booking calendar** (recommended). B. One price, always; the provider changes it, and each change waits for review. C. A weekday and a weekend price.
- Answer (2026-11-24): **A**.

#### Q226 · Room photos
- Phase: 6 (Stage F8) · Asked and answered 2026-11-24
- A listing has at most 12 photos. A. **Each room type picks up to 3 of the listing's own photos, and a stay may have up to 20 photos instead of 12**: nothing extra to upload or review, more hosting disk (recommended). B. The same, at most 12 photos. C. No room photos.
- Answer (2026-11-24): **A**.

#### Q227 · Opening hours on a stay
- Phase: 6 (Stage F8) · Asked and answered 2026-11-24
- Today a stay has opening hours, so the app can show "Open now" on a hotel. A. **Check-in (from–until) and check-out (until) replace the opening hours; no "Open now" on stays; hours already entered are kept, not shown** (recommended). B. Keep the opening hours as reception hours, and add check-in and check-out.
- Answer (2026-11-24): **A**.

#### Q228 · What's near a stay
- Phase: 6 (Stage F8) · Asked 2026-11-24, answered 2026-11-25 with the F8 canvas and plan ("approved")
- Worked out from our own map pins, never typed. A. **"1.2 km from the Petra Visitor Centre" (in a straight line) on the stay's card and page; Mohamad sets once which pin is the Visitor Centre** (recommended). B. A Nearby part on the stay's page: our 3 nearest places, each with its straight-line distance. C. Both. D. Not now.
- Answer (2026-11-25): **A**.

#### Q229 · What's included on a place to stay
- Phase: 6 (Stage F8) · Asked 2026-11-25 (from the F8 try-out), answered 2026-11-26
- A place to stay's Details step still offers the one shared What's included / Not included list, which also holds tour and transport items, and now overlaps the stay's Facilities and each room type's breakfast. A. **Places to stay no longer ask What's included / Not included: Facilities, room features and breakfast say it; items saved before stay in the database but are not shown** (recommended). B. Keep it on stays as it is; you tidy the list in Settings → Choice lists. C. Keep it, and give each item the categories it belongs to, so a stay sees only stay items.
- Answer (2026-11-26): **A**.

#### Q230 · Rooms a place also sells elsewhere
- Phase: 6 (Stage F9) · Asked and answered 2026-11-26
- Many places also sell rooms on other sites or to walk-in guests. A. **Provider Mode shows each night's rooms left per room type; the provider can lower it or close a room type on chosen nights. A booking is confirmed at once only when the provider ticks Confirm instantly (Q106); otherwise they accept it within 24 hours, and decline it if full** (recommended). B. Close whole days only, as today's calendar; Petra City counts only its own bookings. C. Every stay booking waits up to 24 hours for the provider (no instant confirmation).
- Answer (2026-11-26): **A**.

#### Q231 · Several room types in one booking
- Phase: 6 (Stage F9) · Asked and answered 2026-11-26
- A. **Like Booking.com: the stay's page lists its room types with how many of each to take; the app suggests a mix that fits the party; one booking, one payment, one cancellation rule** (recommended). B. One room type per booking; a second type is a second booking and payment.
- Answer (2026-11-26): **A**.

#### Q232 · Children's ages
- Phase: 6 (Stage F9) · Asked and answered 2026-11-26
- A. **The search asks each child's age (0 to 17), as Booking.com does: babies under 2 may sleep in a free crib (Q222), and a place's "children from age N" or "adults only" rule is checked before booking** (recommended). B. How many children and how many babies under 2 only; the age rule shown in words, not checked.
- Answer (2026-11-26): **A**.

#### Q233 · Prices for chosen dates
- Phase: 6 (Stage F9) · Asked and answered 2026-11-26
- With Q225 (dated prices come with F9). A. **Per room type, up to 10 date ranges with their own price per night (e.g. 20 Dec to 5 Jan: 60 JOD); every other night uses its usual price** (recommended). B. A price for any single night, set in the calendar. C. Not now.
- Answer (2026-11-26): **A**.

#### Q234 · Taxes and service charges
- Phase: 6 (Stage F9) · Asked and answered 2026-11-26
- A. **A room's price per night is all-in: every tax and service charge included, exactly what the guest pays; the provider's form says so** (recommended). B. The price before taxes, plus a tax and service percentage the place sets; guests see the total with them added.
- Answer (2026-11-26): **A**.

#### Q235 · A minimum number of nights
- Phase: 6 (Stage F9) · Asked and answered 2026-11-26
- A. **Each room type may require 1 to 14 nights at least; 1 by default** (recommended). B. One minimum for the whole place. C. No minimum.
- Answer (2026-11-26): **A**.

#### Q236 · Changing a booked stay
- Phase: 6 (Stage F9) · Asked and answered 2026-11-26
- A. **No changes in the app for now: to change dates or rooms, the guest cancels under the place's rule and books again** (recommended). B. The guest asks for new dates; the place accepts or declines; the price difference is paid or refunded in the app.
- Answer (2026-11-26): **A**.

#### Q237 · The longest stay and the largest booking
- Phase: 6 (Stage F9) · Asked and answered 2026-11-26
- A. **Up to 30 nights and 5 rooms in one booking; bigger groups write to Petra City** (recommended). B. 14 nights, 3 rooms. C. 60 nights, 10 rooms.
- Answer (2026-11-26): **A**.

#### Q238 · A restaurant's menu
- Phase: 6 (Stage F10) · Asked and answered 2026-11-27
- Written by its owner in Provider Mode, or by Mohamad in the dashboard. A. **Sections (Starters, Mains…) holding dishes: a name, a short description, an optional price and optional dietary tags (vegetarian, vegan, halal, gluten-free), shown as a menu on the restaurant's page, offline too** (recommended). B. One text box, like a Things To Do sample menu (Q186). C. Photos of the paper menu only.
- Answer (2026-11-27): **A**.

#### Q239 · Dish prices
- Phase: 6 (Stage F10) · Asked and answered 2026-11-27
- Restaurants are never paid in the app. A. **An optional price per dish in JOD as on the restaurant's menu, and one answer for the menu: tax and service included, or added to the bill** (recommended). B. All-in prices only, like places to stay (Q234). C. No dish prices; the price level only.
- Answer (2026-11-27): **A**.

#### Q240 · The price level
- Phase: 6 (Stage F10) · Asked and answered 2026-11-27
- Restaurants give a price range in words today (Q83). A. **Three levels chosen by the owner (Mohamad can change it): Budget, Mid-range, Upscale; cards and the filter show it in place of the words, which stay on the page** (recommended). B. Four levels, $ to $$. C. Worked out from the average main-course price, with limits Mohamad sets.
- Answer (2026-11-27): **A**.

#### Q241 · Meals served
- Phase: 6 (Stage F10) · Asked and answered 2026-11-27
- A. **Fixed choices, several allowed: Breakfast, Lunch, Dinner, Coffee and desserts (their words can be renamed in Choice lists), so the Meals filter always works** (recommended). B. An open Choice list.
- Answer (2026-11-27): **A**.

#### Q242 · Seating and features
- Phase: 6 (Stage F10) · Asked and answered 2026-11-27
- A. **A new open Choice list, Restaurant features, with starter options on the canvas (indoor, outdoor terrace, rooftop, view, family area, private room, takeaway, delivery, Wi-Fi, parking); owners tick theirs; Restaurants filters on it** (recommended). B. Fixed yes/no answers: outdoor seating, takeaway, delivery, family area.
- Answer (2026-11-27): **A**.

#### Q243 · Restaurants' dietary options
- Phase: 6 (Stage F10) · Asked and answered 2026-11-27
- A. **The Dietary options list Things To Do already uses (Vegetarian, Vegan, Halal, Gluten-free, and any Mohamad adds): one list for the whole app, and a Dietary filter on Restaurants** (recommended). B. A separate list for restaurants.
- Answer (2026-11-27): **A**.

#### Q244 · Alcohol
- Phase: 6 (Stage F10) · Asked and answered 2026-11-27
- A. **An optional answer, Alcohol served or No alcohol, shown on the restaurant's page; not a filter** (recommended). B. The same answer, also a filter. C. Not asked.
- Answer (2026-11-27): **A**.

#### Q245 · Reservations
- Phase: 6 (Stage F10) · Asked and answered 2026-11-27
- Restaurants are never booked in the app, and their phone is never shown (Q89). A. **One optional answer shown on the page: Walk-ins welcome, Reservations recommended or Reservations needed; visitors reserve at the restaurant** (recommended). B. Not asked.
- Answer (2026-11-27): **A**.

### Part 6: payments in a sandbox (asked and answered 2026-11-17)

#### Q152 · How long places are kept while the visitor pays
- Phase: 6 (Part 6, C3) · Asked and answered 2026-11-17
- A booking waits for its payment while its places are kept; not paid in time, the places go back to others.
- A. **15 minutes** (recommended). B. 30 minutes. C. 10 minutes.
- Answer (2026-11-17): **A**, 15 minutes.

#### Q153 · Where Mohamad can try the payment sandbox
- Phase: 6 (Part 6, C3) · Asked and answered 2026-11-17
- A. **On the live server too, only for the accounts Mohamad names in the server settings** (recommended); everyone else still cannot book (Q109). He books his own test listings, since the listing's provider gets the real notifications and emails.
- B. Only on this computer (tested in Chrome and on the emulator); the live server stays as now.
- Answer (2026-11-17): **A**.

### Going to a safe point (asked and answered 2026-11-17)

#### Q151 · Going to a safe point
- Phase: 6 · Asked and answered 2026-11-17
- Mohamad: "the user can't go to the safe point using the navigation". A safe point's card on the map (the points marked on the Safe points page, Part 2, and the trails' Safe high ground) had no Go, and a safe point has no page of its own.
- A. **Go on every safe point's card, and a "Take me to safe high ground" button on the map** (recommended), beside "Take me to the exit": one tap routes to the nearest safe point.
- B. Go on every safe point's card only.
- Answer (2026-11-17): **B**. Built as a fix (PR #50): a point marked on the page is reached as a place is (its route ends at the nearest known path within 150 m; farther, the app says it cannot give a route), a trail's Safe high ground straight on the trail. Q22 [safety] stays open.

### After testing the app, third round (asked and answered 2026-11-15)

#### Q150 · The pictures of the renamed experience types
- Phase: 6 · Asked and answered 2026-11-15 (after Q149)
- Each built-in experience type has its own picture in the app, shown on the experience's cards and on its page when it has no photos: "The SIQ experience" a visitor wearing a VR headset, "Turkish bath" a stone hammam, "Bedouin dinner" a Bedouin dinner, "Petra by Night" candles along the Siq. On 2026-11-14 "The SIQ experience" was renamed "Bedouin Dinner & Zarb" (so it shows the VR picture) and "Turkish bath" was renamed "VR & Immersive Experience" (so it shows the hammam).
- A. **Claude fixes it on the live dashboard** (recommended): "VR & Immersive Experience" moves to the type with the VR picture, "Bedouin Dinner & Zarb" to the type with the Bedouin-dinner picture (so there are no longer two Bedouin dinners), and "Turkish bath" gets its name back (Mohamad deletes it if he does not want it); the experience type "Tour Guide" is deleted (tour guides are a provider category, Q149). Once Part 1 is live, "Providers can choose it" is ticked on "Night Walk & Candlelight Experience" and "4x4 Jeep Safari / Off-Road Tour".
- B. Mohamad does it himself in Choice lists, where Part 1 shows each type's picture.
- Answer (2026-11-15): **A**, and no "Providers can choose it" box: "it's automatic, all of the choices can be chosen unless I delete the choice" (built in Part 1).
- Done on the live dashboard on 2026-11-15: "Turkish bath" back on the hammam type, "VR & Immersive Experience" on the type with the VR picture (The SIQ experience), "Bedouin Dinner & Zarb" on the Bedouin-dinner type; Mohamad had already deleted his own "Tour Guide" type that day; "Update the app's content now" built content version 28. Until Part 1 is live, "VR & Immersive Experience" is still kept from providers (it was one of Petra City's own types).

### After testing the app, second round (asked 2026-11-14, answered 2026-11-15)
Asked with Mohamad's answers to Q139–Q146. He answered on 2026-11-15: "Q149, there is no need to make the Provider categories / Tour Guide depend on Experience types … Q147,A Q148,A".

#### Q147 · The number on the booking screen (with Q146)
- Phase: 6 (before booking opens) · Asked 2026-11-14 · Answered 2026-11-15
- Q146: a booking's total is the price × the number the visitor enters. Per hour stays the price × the listing's length (the visitor does not choose hours); nothing is booked per night yet.
- A. **One number, counted in the listing's price unit** (recommended): the booking screen asks how many, with the unit ("2 × Per Family" is 2 families, 2 × the price). The listing's "up to … per booking" and its places at each start time count the same unit (families, vehicles…). The provider sees "2 × Per Family". No data change.
- B. **Two numbers**: the guests, as now (for the places and the limits), and how many of the unit, for the price ("6 guests · 2 × Per Family"). One new column in bookings.
- Answer (2026-11-15): **A**, as recommended.

#### Q148 · Removing a service provider
- Phase: 6 · Asked 2026-11-14 · Answered 2026-11-15 (point 3 of Mohamad's test)
- Deleting a listing removes only that listing. Today, Withdraw approval on the provider's page (with a reason, emailed to them) deletes their listings, offers and business profile from the app; their visitor account stays, and only they can delete it (the app: Account → Delete account).
- A. **Keep it so** (recommended); the Guide says it.
- B. Also a **Delete account** button for the owner on the provider's page: the account goes, with everything in it, permanently (Terms of Use: "We may suspend or close an account that breaks these terms, after telling you why").
- Answer (2026-11-15): **A**, as recommended: Withdraw approval stays the way to remove a provider; the Guide says it.

#### Q149 · The renamed experience types
- Phase: 6 · Asked 2026-11-14 · Answered 2026-11-15 (after Q142)
- On 2026-11-14 five built-in experience types got new names, and one option of Mohamad's repeats one of them. No record uses them yet.
  - "Guided tour" decides the Tour Guides page; it is now "Adventure, Nature & Cultural Activities", so those experiences would show under Tour Guides, and providers cannot choose it.
  - "Petra by Night", "The SIQ experience" and "Viator tour" are Petra City's own (providers cannot choose them); they are now "Night Walk & Candlelight Experience", "Bedouin Dinner & Zarb" and "4x4 Jeep Safari / Off-Road Tour".
  - "Turkish bath" is now "VR & Immersive Experience"; the app shows a Turkish-bath picture for it.
  - Mohamad's own "Tour Guide" puts its experiences under Things To Do, not Tour Guides.
- A. **Claude fixes them on the live dashboard now** (recommended): "Adventure, Nature & Cultural Activities", "Night Walk & Candlelight Experience", "4x4 Jeep Safari / Off-Road Tour" and "VR & Immersive Experience" become options of his own that providers can choose, in the same places in the list; "Bedouin dinner" is renamed "Bedouin Dinner & Zarb" (it keeps the Bedouin-dinner picture); "Guided tour" is renamed "Tour Guide" and his own "Tour Guide" is deleted; "Petra by Night", "The SIQ experience", "Viator tour" and "Turkish bath" get their first names back, and once Delete is there he deletes the ones he does not want.
- B. Leave them; Mohamad changes them himself.
- Answer (2026-11-15): neither A nor B. Mohamad: "there is no need to make the provider categories / Tour Guide depend on Experience types; each one serves a different thing; the options in Experience types are independent and we can use them if the provider chooses Things To Do". So Tour Guides no longer depends on an experience type: a tour guide's tours, and the records made on the Tour Guides page, are marked as Tour Guides automatically, as a tour guide's are today; "Guided tour" leaves Experience types, and its name "Adventure, Nature & Cultural Activities" stays as an ordinary type; no experience type is Petra City's own any more, and "Providers can choose it" decides for each. Built in Part 1. The pictures of the renamed types: Q150.

### After testing the app (asked and answered 2026-11-14)
Mohamad's eight points after testing the app on 2026-11-14. He answered: "Q139,A · Q140: no, I understand what happened, keep everything · Q141,B · (3) yes, the account is still there; I added two listings and they stick to the deleted account · Q142: add the Delete button to the open lists · Q143,A · Q144,B · (7) yes · Q145,A · Q146: the price × the number". What was found:
- (2) The trail "my home" was published on 4 November and has had changes in draft since: the app keeps the published version (Q55, Q64).
- (3) The listing was deleted on 2026-11-14 at 12:47 Petra time: it is no longer in the database or in content version 20. Its provider "Petra canion" stays approved: deleting a listing never removes its provider. Mohamad is asked what still shows. He answered that the account is still there, and the two listings he added stick to it: checked on the live dashboard on 2026-11-14, the listing deleted at 12:47 was "Petra canion"'s; the provider and its account stay, so the two listings added that evening ("Petra summit" and "Love Hotel", published at 18:45 and 19:10 Petra time) belong to it. Removing a provider: Q148.
- (6) Languages already allow several choices, in listings and business profiles.
- (7) Pasting a Plus Code or coordinates to set a location: in the plan, no question.
- (8) The app has three intro pages and three time-of-day images.

#### Q139 · Safe points away from the trails
- Phase: 6 · Asked and answered 2026-11-14 · Q22 [safety] stays open
- Today a safe point is a point on a recorded trail: Map & safety → Trails → a trail with a saved route → click a segment → Add a point → Safe high ground → click the spot. With no recorded trails yet (only the test trail "my home"), none can be added.
- A. **A Safe points page** under Map & safety (recommended): click anywhere inside the district to add one (name, notes, a photo if wanted); the app's Safe points layer shows them. Points on trails keep working. Data change (migration 026).
- B. Keep them on trails only; the Guide gets the steps.
- Answer (2026-11-14): **A**, as recommended.

#### Q140 · A published record with changes in draft
- Phase: 6 · Asked and answered 2026-11-14
- The app keeps a record's published version until its changes are published (Q55), so updating the app's content does not remove it; deleting does (Q90). The lists show such a record as "Draft + live version", which reads as "not in the app".
- A. **Keep the rule, and make the lists say it** (recommended): "In the app · changes in draft".
- B. A, plus a **Take out of the app** button: the record stays in the dashboard as a draft and leaves the app at the next content update; Publish puts it back.
- Answer (2026-11-14): keep everything as it is ("no, I understand what happened, keep everything"): neither A nor B; nothing changes.

#### Q141 · Delete the test trail "my home"
- Phase: 6 · Asked and answered 2026-11-14 (Q64)
- It shows the area of Mohamad's home to anyone with the app. Deleting is permanent (Q90).
- A. **Delete it now** (recommended). B. Keep it for testing; ask again before release.
- Answer (2026-11-14): **B**: "my home" stays for testing; ask again before release.

#### Q142 · Built-in options in the choice lists
- Phase: 6 · Asked and answered 2026-11-14
- Built-in options have no Delete. The code needs only some of them: the experience type "Guided tour" (it decides the Tour Guides page), Petra City's own kinds (Petra by Night, Siq experience, Viator tour), and the price units per person, per hour and per night (they work out a booking's total). The others are only the starting list.
- The names changed on 2026-11-14 changed meanings (no experience uses them yet):
  - "Guided tour" is now "Adventure, Nature & Cultural Activities": those experiences would show under Tour Guides, and providers cannot choose it.
  - The new option "Tour Guide" puts experiences under Things To Do, not Tour Guides.
  - "Turkish bath" is now "VR & Immersive Experience" but keeps the Turkish-bath picture in the app.
  - "Viator tour" is now "4x4 Jeep Safari / Off-Road Tour", "Siq experience" is "Bedouin Dinner & Zarb", "Petra by Night" is "Night Walk & Candlelight Experience": all three are Petra City's own, so providers cannot choose them.
- A. **Delete for the options the code does not need, and tidy the lists** (recommended): the options the code needs say what they do; with Mohamad's yes, the five built-in names go back, his new names become his own options offered to providers, "Bedouin Dinner & Zarb" becomes the name of "Bedouin dinner", and the duplicate "Tour Guide" is deleted.
- B. Only the Delete change; Mohamad tidies the lists himself.
- Answer (2026-11-14): the Delete button: "some of the open lists have no Delete button; add it so I can delete a choice I don't need". Read as the first part of A: every option in the open lists gets Delete except those the app needs (Guided tour; per person, per hour, per night), which say why. The renamed options are asked again as Q149.

#### Q143 · Providers adding their own options
- Phase: 6 · Asked and answered 2026-11-14
- A. **"Not in the list? Add it", with Mohamad's review** (recommended): in the app's lists (types, what is included, languages) the provider types a new option. It goes on their listing at once (with the same check for phone numbers, links and emails) and waits in Choice lists under "Suggested by providers"; once Mohamad approves it, every provider can choose it. He can rename or delete it first. Data change (migration 026).
- B. Every provider can choose it at once, without review.
- C. Not now.
- Answer (2026-11-14): **A**, as recommended.
- Note (2026-11-16): built in Part 4 (PR #48, migration `028_option_suggestions`): Settings → Choice lists → Suggested by providers.

#### Q144 · Several types for one listing
- Phase: 6 · Asked and answered 2026-11-14
- Languages already allow several. The type of a restaurant, place to stay, transport or experience is one choice.
- A. **Several types for restaurants** (recommended), for example "Rooftop Restaurant / Terrace" and "Asian Cuisine"; places to stay, transport and experiences keep one (an experience's type decides its page). Data change (migration 026); the type chosen today is kept.
- B. Several for restaurants, places to stay and transport.
- C. Keep one type.
- Answer (2026-11-14): **B**: several types for restaurants, places to stay and transport.
- Note (2026-11-16): built in Part 5 (PR #49, migration `029_several_types`), up to 3 types per listing (Mohamad approved the plan with 3).

#### Q145 · Mohamad's photos for the time-of-day images and the intro pages
- Phase: 6 · Asked and answered 2026-11-14
- The app has three intro pages on first launch (Welcome, Offline, Care) and three time-of-day images at the top of the Account tab (morning 05:00–15:00, sunset 15:00–19:00, night; Petra time). App visuals has the nine category covers, Trails and My Trip.
- A. **The three time-of-day images in App visuals** (recommended): Mohamad's photos replace the built-in ones at the next content update (no data change). The intro pages show before any content reaches the phone, so they keep the built-in art; his photos for them go into the next app build.
- B. A, plus the intro pages again from Help → "About the app", with his photos once content is on the phone.
- C. Keep as now.
- Answer (2026-11-14): **A**, as recommended.

#### Q146 · How the new price units count in a booking
- Phase: 6 (before booking opens) · Asked and answered 2026-11-14
- A booking's total (Q111): per person, the price times the guests; per hour, times the hours; any other unit, the price once per booking. So "Per Couple (2 Persons)", "Per Family", "Per Room / Per Tent" or "Per Vehicle" would charge once, whatever the number of guests. Booking is off on the live server until payments work.
- A. **Decide before booking opens** (recommended): each unit then says how it counts (once per booking, per guest, or per group of a set number of guests).
- B. Keep: every new unit counts once per booking.
- Answer (2026-11-14): the price × the number: "when the visitor books they add the number; if it is a family, 2 families × the price". How the number is counted: Q147.

### After stage D (asked 2026-11-13)

#### Q133 · What comes next
- Phase: 6 · Asked 2026-11-13
- Stages A–D are merged (main `4311ffd`, PRs #37 and #38). PHASES records no deploy since 2026-11-07, so stages A–D and migrations 016–025 are not live yet. Those ten migrations have only run on SQLite (the local database and the tests), never on the server's MySQL.
- A. **Put stages A–D live** (recommended): back up the live database, deploy main, check `/api/health` and the live dashboard, then a new EAS development build for Mohamad's phone and a try-out against the live API.
- B. **The public web pages the stores need:** Privacy Policy, Terms of Use, Provider Agreement, the refund rule and an account deletion page (Google Play asks for one), on petracity.siqexperiance.com. A short plan and the canvas first.
- C. **Phase 6 polish in the app:** the map credits ("© OpenStreetMap contributors", the Copernicus notice, Q57) and the permission texts.
- D. **Cover images** for Restaurants, Accommodation, Transportation and Offers, made in Gemini for Mohamad's approval.
- Waiting on Mohamad whichever is chosen: Q102 and Q103 part 4 (C3 payments), the Google Cloud and Apple Developer setup (M1.4), the field data (Q15–Q20) and Q22 [safety].
- Answer (2026-11-13): **A**, put stages A–D live.

### The dashboard as on the canvas (asked 2026-11-13)
Plan: PHASES.md → Account pages, provider workspace and dashboard → Stage E. First drawn from the canvas "Petra City · Account pages" (Mohamad's saved copy: `Layout/Dashboard.html`, not in git); then Mohamad asked for a premium redesign with similar pages grouped under one category, each with an icon, and approved it the same day: the canvas [Petra City Dashboard Redesign](https://claude.ai/artifact/1zQ92cWfCpdR7zaETeX9M3#page-dash). The plan (E1 to E4) was approved with Q134 A, Q135 A and Q138 A.

#### Q134 · "Listings in the app" on Home
- Phase: 6 (E1) · Asked 2026-11-13
- Home's "Marketplace this month" shows Providers live, Listings in the app, Bookings and Petra City's 20%. What does "Listings in the app" count?
- A. The providers' listings and offers live in the app (recommended: the figure sits under Marketplace). B. Every published record visitors see (places, trails, services, everything).
- Answer (2026-11-13): **A**, the providers' listings and offers live in the app.

#### Q135 · Search on Home
- Phase: 6 (E1) · Asked 2026-11-13
- The canvas has "Search listings, providers, bookings" at the top of Home.
- A. Now (recommended): records by name, providers by business or applicant name or email, bookings by code or the visitor's name; the results on one screen in three groups, each opening its page. B. Later, not in this part.
- Answer (2026-11-13): **A**, now, with the menu and top bar (E1).

#### Q136 · The menu
- Phase: 6 (E1) · Asked 2026-11-13
- A. As on the canvas (recommended): Home, MARKETPLACE with what waits, then THE GUIDE with App categories (9), Map & navigation (4), Change log and System (5). A group opens in place to show its pages; the group of the open screen stays open. B. The same groups, always open.
- Answer (2026-11-13): settled by the approved redesign: six groups, each with an icon (Home, Marketplace, App content, Map & safety, Change log, Settings); a group opens in place and the group of the open page stays open; the menu folds to icons.

#### Q137 · The money figure on a provider's page
- Phase: 6 (E4) · Asked 2026-11-13
- The canvas shows "Earned (80%)", but nothing is paid until payments exist (C3).
- A. "Booked (80%)" until then (recommended): the provider's 80% of this month's bookings that stand, as on the Bookings screen. B. Leave the figure out until C3.
- Asked again (2026-11-13, Mohamad asked what "Booked (80%)" means: nothing is owed until payments exist; with C4 he marks each weekly payout as paid and it is recorded): A. "Your 20%" this month (what Petra City earns from them), with the total booked under it, marked "not paid yet" until payments start; with C4 also "Owed to them" and their payouts (recommended). B. "Their 80%". C. No money figure until payments start.
- Answer (2026-11-13): **B**, "Their 80%": the provider's 80% of this month's bookings that stand, marked "not paid yet" until payments start (C3, C4).

#### Q138 · Icons in the dashboard
- Phase: 6 (E1) · Asked 2026-11-13
- The redesign gives every menu group and page an icon (Lucide, the set the app uses). A. Add `lucide-react` to the dashboard (recommended). B. No new package: generate our own icon file from the app's Lucide package.
- Answer (2026-11-13): **A**, add `lucide-react`.

### Stage D3: Petra City's decisions on reviews (asked and answered 2026-11-12)
Asked with the D3 plan (the canvas's DR1). Mohamad answered "APPROVED Q129,A Q130,A Q131,A Q123,A"; the last is read as Q132,A (Q123 was answered on 2026-11-11, and A is Q132's recommended choice).

#### Q129 · Telling the provider the decision
- Phase: M4 (D3) · Asked and answered 2026-11-12
- A (recommended): the provider gets a notification and an email either way: "Petra City kept the review" or "Petra City removed the review".
- B: no message; their Reviews screen just changes.
- Answer (2026-11-12): **A**, as recommended.

#### Q130 · After "Keep it"
- Phase: M4 (D3) · Asked and answered 2026-11-12
- A (recommended): the report is closed for good; the provider's card says "Petra City checked this review and kept it", and they cannot report it again unless the visitor changes the review. One new column (`reviews.report_kept_at`).
- B: the report is simply cleared, and the provider can report the same review again.
- Answer (2026-11-12): **A**, as recommended.

#### Q131 · Removing a review nobody reported
- Phase: M4 (D3) · Asked and answered 2026-11-12
- A (recommended): any review can be removed from All reviews, with a reason, the same way (the Terms of Use already allow it).
- B: only reported reviews can be removed.
- Answer (2026-11-12): **A**, as recommended.

#### Q132 · A provider's reply that breaks the rules
- Phase: M4 (D3) · Asked and answered 2026-11-12
- A (recommended): the owner can remove a provider's reply, with a reason the provider reads; the review stays.
- B: not now; only reviews can be removed.
- Answer (2026-11-12): **A** (written "Q123,A" in the reply; read as Q132).

### Stage D2: replies and reports in Provider Mode (asked and answered 2026-11-11)
Asked with the D2 plan (the canvas's P11, P11A and P11B). Mohamad answered "Q126,A Q127,A Q128,A approved".

#### Q126 · Changing and removing a reply
- Phase: M4 (D2) · Asked and answered 2026-11-11
- A (recommended): the provider can change or remove their reply at any time. The visitor is told once, for the first reply.
- B: change only; a reply cannot be removed.
- Answer (2026-11-11): **A**, as recommended.

#### Q127 · How a provider reports a review
- Phase: M4 (D2) · Asked and answered 2026-11-11
- A (recommended): a reason in their own words (required, up to 500 characters, no phone numbers, links or emails), like declining a booking; it fits the reviews table as it is.
- B: a reason from a short list (not a real visit, dishonest, insults, personal data, advertising, something else), with words if they like; one more column in the reviews table.
- Answer (2026-11-11): **A**, as recommended.

#### Q128 · Reviews on Today
- Phase: M4 (D2) · Asked and answered 2026-11-11
- A (recommended): Today shows "N reviews to reply to" when some wait, opening Reviews on Not replied (as "N bookings to confirm").
- B: only Account → Reviews and Notifications.
- Answer (2026-11-11): **A**, as recommended.

### Stage D: reviews, with M4 (asked and answered 2026-11-11)
Plan: PHASES.md → Account pages, provider workspace and dashboard → Stage D, in three parts (D1 writing and reading, D2 replies and reports, D3 the dashboard). Each question has choices; the recommended one is marked.

#### Q122 · Who can review what
- Phase: M4 (D1) · Asked and answered 2026-11-11
- A (recommended): a listing that can be booked (Things To Do and Tour Guides now, the others when they can be booked) is reviewed only after a checked-in booking of it, one review per booking, marked "Booked through Petra City". Restaurants, accommodation and transportation, which cannot be booked yet, can be reviewed by any signed-in visitor, once per listing. Archaeological sites, viewpoints and services are not reviewed.
- B: only after a checked-in booking: restaurants, accommodation and transportation get reviews once they can be booked.
- C: any signed-in visitor, once per listing, on everything in M4's list, the archaeological sites too.
- Answer (2026-11-11): **A**, as recommended.

#### Q123 · When a review shows
- Phase: M4 (D1) · Asked and answered 2026-11-11
- A (recommended, as on the canvas): at once, after the automatic check for phone numbers, links and emails. Providers can report one, and Mohamad keeps or removes reported reviews in the dashboard (Terms of Use §5).
- B: every review waits for Mohamad's approval in the dashboard before it shows.
- Answer (2026-11-11): **A**, as recommended.

#### Q124 · The rating on cards and pins
- Phase: M4 (D1) · Asked and answered 2026-11-11
- Q65 left ratings out "for now"; M4 adds them "once ratings exist". The listing's page lists its reviews from the first one in every choice.
- A: "4.8 · 12" on the listing's page, its card and its pin's preview, from the first review.
- B (recommended): the same, from the third review, so one review alone does not set a listing's stars.
- C: on the listing's page only; no rating on cards or pins.
- Answer (2026-11-11): **B**, as recommended.

#### Q125 · The visitor's name on a review
- Phase: M4 (D1) · Asked and answered 2026-11-11
- A (recommended): the first name only ("Sara"), as the Privacy Policy says now.
- B: the first name and the first letter of the family name ("Sara M."), as on the canvas: the Privacy Policy line changes, and visitors accept the new version.
- Answer (2026-11-11): **A**, as recommended.

### Stage C2.3: the dashboard's Bookings list (asked and answered 2026-11-11)
Asked with the C2.3 plan, each with a recommendation. Mohamad replied "approved" to the plan without naming a choice, so each is taken as recommended; he can change any of them.

#### Q119 · What Mohamad can do with a booking in the dashboard
- Phase: M3 (C2.3) · Asked and answered 2026-11-11
- A: look only.
- B (recommended): also cancel it for Petra City, with a reason: the visitor gets a full refund, and both sides are told in the app and by email.
- Answer (2026-11-11): **B**, as recommended (the plan approved).

#### Q120 · The visitor in a booking's panel
- Phase: M3 (C2.3) · Asked and answered 2026-11-11
- A (recommended): the name and email, for the owner only, to answer "Email Petra City about this booking" (the Privacy Policy: "to deliver your booking").
- B: the name only.
- Answer (2026-11-11): **A**, as recommended (the plan approved).

#### Q121 · The money figures before payments exist
- Phase: M3 (C2.3) · Asked and answered 2026-11-11
- A (recommended): shown, labelled "booked", not "paid", until payments (C3), counting the bookings that stand: waiting, confirmed, checked in, and late cancellations with no refund (Provider Agreement §5).
- B: counts only, no money until C3.
- Answer (2026-11-11): **A**, as recommended (the plan approved).

### Stage C2: bookings without money (asked and answered 2026-11-10)
Plan: PHASES.md → Stage C → C2, in three parts. Already settled: Things To Do and Tour Guides first (Q104); "Confirm instantly" or the provider confirms within 24 hours, and no answer cancels the booking (Q106, Q107); switched off for real visitors until payments (Q109); no messages, "Email Petra City about this booking" (Q97); Notifications and email, no push (Q98); booking records kept as Jordanian accounting law requires, with the visitor's name removed if they delete their account (Privacy Policy).

#### Q111 · The total for each price unit
- Phase: M3 (C2.1) · Asked and answered 2026-11-10
- A (recommended): per person, the price times the guests; per group and per trip, the price once; per hour, the price times the listing's length in hours; a unit Mohamad adds himself, the price once.
- B: as A, but per hour the visitor chooses how many hours when booking.
- C: only listings priced per person or per group can be booked for now; the other units later.
- Per night is not used for Things To Do or Tour Guides (it comes with Accommodation).
- Answer (2026-11-10): **A**, as recommended.

#### Q112 · Places at each time
- Phase: M3 (C2.1) · Asked and answered 2026-11-10
- A: no limit in the app; the provider marks the day Sold out in the calendar when full (as now).
- B (recommended): the listing gets "Places at each time" (for "any time in opening hours": places per day); the app stops taking bookings for a time once its places are taken, so "Confirm instantly" never overbooks.
- C: as B, but only for listings set to "Confirm instantly"; for the others the provider decides when confirming.
- Answer (2026-11-10): **B**, as recommended.

#### Q113 · Choosing a time in the opening hours
- Phase: M3 (C2.1) · Asked and answered 2026-11-10
- For a listing booked "any time in its opening hours", the visitor picks a start time:
- A (recommended): every 30 minutes, from opening until the last start that still ends by closing time (using the listing's length).
- B: every hour.
- C: every 15 minutes.
- D: any time the visitor types, within the opening hours.
- Answer (2026-11-10): **A**, as recommended.

#### Q114 · How far ahead visitors can book
- Phase: M3 (C2.1) · Asked and answered 2026-11-10
- A (recommended): up to a year ahead, the same range as the provider's calendar (B2).
- B: up to 6 months ahead.
- C: up to 3 months ahead.
- Answer (2026-11-10): **A**, as recommended.

#### Q115 · What the provider sees about the visitor
- Phase: M3 (C2.2) · Asked and answered 2026-11-10
- A (recommended): the first name and the first letter of the family name (as on the canvas: "Sara M."), the guests, the day and time, and the booking code. No phone number or email: everything else goes through Petra City (Q97).
- B: as A, with the full name.
- C: as A, with the visitor's phone number for the day of the visit (needs a change to the Privacy Policy, which now says providers see "the booking details they need").
- Answer (2026-11-10): **A**, as recommended.

#### Q116 · A provider cancelling a confirmed booking
- Phase: M3 (C2.2) · Asked and answered 2026-11-10
- A (recommended): in the app, with a reason the visitor reads; the visitor is told and gets a full refund (Q79); the dashboard shows how often each provider cancels.
- B: only by emailing Petra City; Mohamad cancels it in the dashboard.
- C: a confirmed booking cannot be cancelled by the provider.
- Answer (2026-11-10): **A**, as recommended.

#### Q117 · Scanning the visitor's QR code
- Phase: M3 (C2.2) · Asked and answered 2026-11-10
- Typing the code works on every phone. Scanning needs the camera module, so a new development build of the app (EAS, from Mohamad's Expo account).
- A (recommended): add scanning in C2.2, with the new build when Mohamad asks.
- B: typing the code only for now; scanning later.
- Answer (2026-11-10): **A**, as recommended.

#### Q118 · Checking visitors in without signal
- Phase: M3 (C2.2) · Asked and answered 2026-11-10
- Parts of Petra have no signal.
- A (recommended): the provider's phone keeps today's and tomorrow's bookings, checks a code without signal, and sends the check-ins when it is back online.
- B: checking in needs a connection.
- Answer (2026-11-10): **A**, as recommended.


### Stage C: bookings and payments, with M3 (asked 2026-11-09, answered 2026-11-10)
Q102 is still open (under Open); Q103 was answered on 2026-11-15.

#### Q103 · The accountant's view
- Phase: M3 (needed before C3 goes live) · Asked 2026-11-09 · Answered 2026-11-15
- SIQ collects the full price and pays providers 80%. What must SIQ's receipt to the visitor and the provider's statement show (invoices, tax on the 20%), and does SIQ's registration allow collecting on the providers' behalf? Mohamad asks his accountant.
- Status (2026-11-10), Mohamad's answers part by part:
  1. The visitor's receipt: Mohamad asked for Claude's recommendation (below).
  2. The provider's statement: no invoice for the 20% is needed; a statement is enough.
  3. No sales tax for now.
  4. Whether SIQ's registration allows collecting for providers: "maybe". Still to confirm before payments go live (C3).
- Recommended receipt (Claude, 2026-11-10; built with C3 unless the accountant asks for more):
  - The word "Receipt" (not a tax invoice: no sales tax for now, part 3), its number (each one once, in order) and the day it was paid.
  - SIQ (Siq for Creative Technical Solutions), Wadi Musa, Petra District, Ma'an Governorate, Hashemite Kingdom of Jordan, and info@siqexperiance.com, as in the Terms of Use.
  - The booking code, the listing, the provider's business name, the day and start time, and the guests.
  - The price times the guests and the total paid, in JOD, and how it was paid (card, with its last 4 digits when the payment company gives them).
  - "The service is provided by <provider>. SIQ runs Petra City, the booking and payment platform", as the Terms of Use say.
  - The refund rule. A refund gets its own receipt, naming the first.
  - Sent by email and kept with the booking in My bookings.
- The provider's weekly statement (part 2): each booking (code, day, price, Petra City's 20%, their 80%), then the total paid and how (bank transfer or CliQ). No invoice.
- Answer (2026-11-15): part 4 **yes** ("Q103, yes"): SIQ's registration allows collecting for providers. With parts 1–3, answered; the receipt is built as recommended, with C3.

#### Q104 · Which listings can be booked first
- Phase: M3 (C1, C2) · Asked 2026-11-09, answered 2026-11-10
- A: Things To Do and Tour Guides first (a day, a start time, guests, a meeting point); then Transportation (a pickup place the visitor writes), then Accommodation (nights) and Restaurants (tables). B: all five at once.
- Recommended: A, one category group per part, so each is tried properly.
- Answer (2026-11-10): **A, as Claude recommended** (Mohamad asked for the recommendation): Things To Do and Tour Guides first; then Transportation, then Accommodation and Restaurants.

#### Q105 · When the visitor pays
- Phase: M3 (C3) · Asked 2026-11-09, answered 2026-11-10
- A: when booking; a full refund at once if the provider declines or does not answer within 24 hours. B: the card is only held when booking and charged when the provider confirms (possible only if the payment provider offers it).
- Recommended: A (works with every payment provider, and the visitor's booking is certain once confirmed).
- Answer (2026-11-10): **A.** The visitor pays when booking; a full refund at once if the provider declines or does not answer within 24 hours.

#### Q106 · Confirming bookings
- Phase: M3 (C1, C2) · Asked 2026-11-09, answered 2026-11-10
- A: every booking waits for the provider to confirm, within 24 hours (as the Provider Agreement says). B: a provider may also choose "Confirm instantly" for a listing, as on Viator.
- Recommended: A for the first release.
- Answer (2026-11-10): **B.** A provider may choose "Confirm instantly" for a listing; otherwise the booking waits for the provider, within 24 hours.

#### Q107 · No answer within 24 hours
- Phase: M3 (C2) · Asked 2026-11-09, answered 2026-11-10
- A: the booking is cancelled automatically, the visitor is told in Notifications and by email (and refunded in full once payments work). B: it waits for Mohamad to decide in the dashboard.
- Recommended: A.
- Answer (2026-11-10): **A.** Cancelled automatically, the visitor told in Notifications and by email (and refunded in full once payments work).

#### Q108 · Booking rules on a listing
- Phase: M3 (C1) · Asked 2026-11-09, answered 2026-11-10
- The provider sets, on each bookable listing: the timing (fixed start times such as 10:00 and 18:30, or during its opening hours), the latest time to book before the start (in hours), the most guests in one booking, and the meeting point (a pin in Petra District and a line of words). Days marked Sold out or Not operating in the calendar cannot be booked (B2). OK, or anything to add or leave out?
- Answer (2026-11-10): **OK, as written**, with "Confirm instantly" among the rules (Q106).

#### Q109 · Bookings before payments
- Phase: M3 · Asked 2026-11-09, answered 2026-11-10
- A: build the booking rules (C1) and bookings without money (C2) now, tried with local test bookings, while booking stays switched off for real visitors until payments (C3) work. B: wait until the payment provider is chosen.
- Recommended: A.
- Answer (2026-11-10): **A.** C1 and C2 are built now and tried with local test bookings; booking stays switched off for real visitors until payments work.

#### Q110 · Moving the API off the shared plan
- Phase: M3 (before C3 goes live) · Asked 2026-11-09, answered 2026-11-10
- With bookings, visitors call the API for the first time (booking and paying), so the cPanel plan's limits matter (1 GB of memory shared with the SIQ website, the app stopped when idle). PHASES lists the move to a small VPS (HOSTING.md → Migration plan, step 2) before M3. A: Claude compares 2–3 VPS offers with their monthly prices for Mohamad to choose, and the move happens before payments go live. B: stay on cPanel for now and move later.
- Recommended: A.
- Answer (2026-11-10): **B.** Stay on cPanel for now; the move is asked again before payments go live.

### Account pages, provider workspace and dashboard (asked and answered 2026-11-08)
Answered on the canvas [Petra City · Account pages](https://claude.ai/artifact/HArNJua4HJnZ1gP7ENUNFf).

#### Q91 · Provider Mode: its own tabs, or a hub inside Account
- Phase: before 6 (account pages) · Asked and answered 2026-11-08
- A: in Provider Mode the bottom tabs become Today · Bookings · Calendar · Listings · Account (restaurants: Today · Listings · Offers · Account). B: the tabs stay; the Account tab becomes a hub of tiles. Recommended: A.
- Answer (2026-11-08): **A**, its own tabs.

#### Q92 · Which new provider features stay
- Phase: before 6 · Asked and answered 2026-11-08
- Today, Add a listing step by step (with drafts), Calendar, Quality score, Business profile, Updates from Petra City.
- Answer (2026-11-08): **All six, as on the canvas's provider screens.** Duplicate on the Listings screen: Q101.

#### Q101 · Duplicate a listing
- Phase: before 6 (stage B) · Asked 2026-11-08 · Answered 2026-11-09
- Mohamad's note on the Listings screen: a copy could show visitors the same listing twice. Proposed: Duplicate makes a private draft copy that visitors never see; it cannot be sent while its name and description are still the original's, and Mohamad reviews it like any new listing. Keep it like that, or remove Duplicate?
- Answer (2026-11-09): **Not needed.** No Duplicate in the app (the canvas's Listings screen still shows the button as a design record).

#### Q93 · Calendar changes: at once, or after review
- Phase: before 6 · Asked and answered 2026-11-08
- A day marked Sold out or Not operating: applies at once (recommended: it is operational, not content), or waits for Mohamad's review like listing changes (Q86).
- Answer (2026-11-08): **At once.**

#### Q94 · Quality score and photos
- Phase: before 6 · Asked and answered 2026-11-08
- Proposed: Excellent = 5 or more photos, a description of 300 or more characters, price, and hours where needed; Good = a photo, 120 or more characters, price; otherwise Needs work. Photos needed to send a listing: 1 (as now for places) or 3 (as on Viator)?
- Answer (2026-11-08): **3 photos to send a listing, as on Viator.** The score as proposed, so Good now starts at the 3 photos: Excellent = 5 or more photos, 300 or more characters, price, hours where needed; Good = 3 photos, 120 or more characters, price.
- Built 2026-11-09 (B1): Add a listing in 5 steps saves a draft at every step; "Send for review" needs the 3 photos.

#### Q95 · A public "Hosted by" card
- Phase: before 6 · Asked and answered 2026-11-08
- The business profile (display name, logo, languages, a short about, no contact details: Q89) shown on the provider's listings in the app.
- Answer (2026-11-08): **Yes, as recommended.** The app already shows the business name on Things To Do and Tour Guides listings; the card adds a logo, a short about (reviewed by Mohamad like a listing, with no phone numbers, links or emails) and the languages.
- Built 2026-11-09 (B3, plan approved that day, with the cover photo as on the canvas): the business profile in Provider Mode, reviewed on the provider's page in the dashboard; the "Hosted by" card on the provider's listings opens their page (cover, logo, name, languages, about, their listings).

#### Q96 · New listing fields
- Phase: before 6 (stage B) · Asked and answered 2026-11-08
- What's included and not included (from Choice lists, as on Viator), languages offered, accessibility (wheelchair, stroller). A data change: now, or with M3? Now: providers answer them the first time they add a listing (step 3, Details) and visitors see them from the start. With M3: every provider goes back later to fill them in on each listing.
- Answer (2026-11-08): **Now**, in stage B with Add a listing (its data change still comes as a plan for approval).
- Built 2026-11-09 (B1, plan approved that day): what's included and not included, languages, and who can join (wheelchair users, strollers), from two new choice lists Mohamad fills (SYSTEM → Choice lists → What's included, Languages); shown on the listing's page in the app once published.

#### Q97 · Messages inside a booking
- Phase: M3 · Asked and answered 2026-11-08
- A: messages between visitor and provider inside a booking, with phone numbers, links and emails blocked (as listing text, Q89) and readable by Mohamad. B: no messages; everything goes through Petra City.
- Answer (2026-11-08): **B, no messages.** The canvas's two booking screens now offer "Email Petra City about this booking" instead (proposed).

#### Q98 · Push notifications for bookings
- Phase: M3 · Asked and answered 2026-11-08
- A: push notifications for new bookings and replies (needs a free Firebase project for FCM; Phase 5 dropped push for alerts). B: the in-app Notifications and email only.
- Answer (2026-11-08): **B: no push and no Firebase.** Bookings and decisions reach people through Notifications in the app and by email. (The canvas had two answers, "inbox and email only" on page 1 and "yes" on page 2; Mohamad settled it in the chat.)
- Built 2026-11-09 (B4): Account → Notifications in the app (decisions on applications, listings, offers and business profiles, and Provider updates), read when Account, Today or Notifications opens; bookings will use the same inbox (M3).

#### Q99 · Traveller features and the Account header
- Phase: before 6 · Asked and answered 2026-11-08
- Which stay: My bookings and reviews (M3, M4), Notifications, Walking preferences, Help & contact, "Go to the meeting point" from a booking. Header: the approved time-of-day photo, or plain black.
- Answer (2026-11-08): **All five stay, as recommended. The header is the photo of the moment, as on the old Home** (morning, sunset or night by the hour in Petra). (The canvas had two header answers; Mohamad settled it in the chat.)

#### Q100 · Provider updates by email too
- Phase: before 6 · Asked and answered 2026-11-08
- An update written in the dashboard reaches providers on Today and in Notifications. Also by email?
- Answer (2026-11-08): **Both**: on Today, in Notifications and by email.
- Built 2026-11-09 (B4): dashboard MARKETPLACE → Provider updates (all providers or chosen categories, a preview, how many have seen each).

### Provider listings (asked and answered 2026-11-07)

#### Q88 · Experiences that fit none of the kinds
- Phase: M2 · Asked and answered 2026-11-07
- An experience provider chooses the kind of each listing from a fixed list. A: add a kind "Other experience". B: keep the list; ask Mohamad for a new kind when one is needed.
- Answer (2026-11-07): **Neither: every dropdown's options are edited in the dashboard**, with unlimited options of Mohamad's own (for example a new experience type, accommodation types, transport types, price units), shown at once in the dashboard's forms and the app's Provider Mode forms. Built 2026-11-07: SYSTEM → Choice lists (migration `014_options`). Lists whose values the app relies on (place categories, service types, alerts, trail points, difficulty, shade, provider categories) are renamed and reordered only.

#### Q89 · Listings in the Privacy Policy and the Provider Agreement
- Phase: M2, before accounts go public · Asked and answered 2026-11-07
- A provider's listings are public once approved; the legal texts did not say so.
- Answer (2026-11-07): **Hide the provider's direct contact from visitors** (to protect the 20% commission): no phone, WhatsApp or website in the app; they stay visible to Mohamad in the dashboard. The legal texts say that names, descriptions, prices, photos, hours and locations are public, and the contact is kept for Petra City's listing and booking work; LEGAL_VERSION raised. Built 2026-11-07 (legal version `2026-11-07.2`).

#### Q90 · Listings when an approval is withdrawn
- Phase: M2 · Asked and answered 2026-11-07
- A: take them off the app automatically. B: keep them until Mohamad archives them.
- Answer (2026-11-07): **No archive anywhere**: every delete is permanent (database and files), in the dashboard and when a provider deletes their account or Mohamad withdraws an approval (their listings and offers are deleted). Built 2026-11-07 (migration `013_no_archive`: records archived until then are deleted permanently).

### Provider listings and offers (asked and answered 2026-11-07)

#### Q81 · Providers' own photos on their listings
- Phase: M2 · Asked and answered 2026-11-07
- CLAUDE.md says a place's first photo is always Mohamad's real photo. Providers will send real photos of their own business. A: allow a provider's own real photos (the first included) on their own listings only, credited to the provider, and seen by Mohamad before publishing. B: keep the rule: Mohamad takes or chooses the first photo.
- Answer (2026-11-07): **A.** A provider's own real photos, the first one included, on their own listings only; Mohamad sees them before the listing is published. Generated images are still never a place's photo.

#### Q82 · Where tour guides and drivers show in the app
- Phase: M2 · Asked and answered 2026-11-07
- A: a guide's tours under Things To Do; a driver's services under Transportation (services with no fixed point on the map). B: a new Explore category "Tour Guides" (nine cards).
- Answer (2026-11-07): **B.** A ninth category **Tour Guides**: an Explore card, a page under APP CATEGORIES in the dashboard, and a map pill. Drivers stay under Transportation. Built 2026-11-07: a guide's tours are experiences of the new kind "guided tour" (migration `011_guided_tours`), with their own flag pin.

#### Q83 · Prices on listings
- Phase: M2 (bookings use them in M3) · Asked and answered 2026-11-07
- A: one price in JOD with a unit (per person, per night, per trip, per hour, per group), needed on Accommodation, Things To Do, tours and transport; restaurants give a price range in words (they are not booked). B: something else (for example several prices per listing: room types, group sizes).
- Answer (2026-11-07): **A.** One price in JOD with a unit; restaurants give a price range in words.

#### Q84 · The source of a provider's listing
- Phase: M2 · Asked and answered 2026-11-07
- Every record needs a source. A: a new source type "Service provider" (the business itself), ranked after the official sources and before licensed guides; Mohamad is the one who verifies it when he publishes, and it stays "needs check" until he confirms the facts. B: other.
- Answer (2026-11-07): **Neither: no source tracking at all.** Sources are removed from the dashboard (the RECORDS → Sources page, the "Source and verification" box on every record and trail part, the stale-record checks) and from the app (no "Verified" line); no record or provider listing needs a source to be published. The old columns stay in the database, optional and hidden, so no data is deleted. Facts still come from Mohamad or a real source (CLAUDE.md, "Invent nothing").

#### Q85 · Opening hours in the provider's form
- Phase: M2 · Asked and answered 2026-11-07
- A: a simple week (each day open or closed, with one time range) plus a short note; seasons and exceptions stay in the dashboard. B: the hours in words only.
- Answer (2026-11-07): **A.** A simple week plus a short note.

#### Q86 · Changes to a live listing
- Phase: M2 · Asked and answered 2026-11-07
- A: every change waits for Mohamad's review, while the app keeps showing the live version (as for the dashboard's editors). B: small changes (price, hours) go live at once.
- Answer (2026-11-07): **A.** Every change waits for review; the app keeps the approved version meanwhile.

#### Q87 · A new development build for photos (M2.4)
- Phase: M2 · Asked and answered 2026-11-07
- Picking photos and turning them into WebP on the phone needs two native modules (image picker, image tools). A: run the EAS development build when M2.4 is ready. B: ask again then.
- Answer (2026-11-07): **A.** Run the EAS development build when M2.4 is ready (from an up-to-date `main`).

### Accounts and marketplace (asked and answered 2026-11-07)

#### Q76 · First release: before or after the marketplace?
- Phase: accounts and marketplace (M1–M5) · Asked and answered 2026-11-07
- A: release the offline guide first, the marketplace in a later update. B: the first release waits until the marketplace is ready.
- Answer (2026-11-07): **B.** The first public release waits until the marketplace is ready.

#### Q77 · Sender address for the account emails (codes)
- Phase: M1 · Asked and answered 2026-11-07
- A: a new mailbox `no-reply@siqexperiance.com`. B: `info@siqexperiance.com`.
- Answer (2026-11-07): **B.** `MAIL_FROM=Petra City <info@siqexperiance.com>` on the server (set at the next deploy). A delivery test to Gmail follows.

#### Q78 · When to collect providers' payout details (bank or CliQ)
- Phase: M1 or M3 · Asked and answered 2026-11-07
- Answer (2026-11-07): **A.** In M3, when bookings and payouts start, stored encrypted. The application has none.

#### Q79 · Terms of Use, Privacy Policy, Provider Agreement
- Phase: before accounts go live · Asked and answered 2026-11-07
- Answer (2026-11-07): **B.** Claude drafts them for Mohamad and his lawyer. First drafts, 2026-11-07: [Petra City legal drafts](https://claude.ai/artifact/GsFkghb9trB89eW29oxT7X) (placeholders in [brackets]; open: the minimum age, the operator's legal details, cancellation rules, payment provider).
- **Finalised 2026-11-07** (Mohamad's values, no placeholders left): operator SIQ (Siq for Creative Technical Solutions), Wadi Musa, Petra District, Ma'an Governorate, Hashemite Kingdom of Jordan (no personal name anywhere); Jordanian law, the courts of Ma'an Governorate (Wadi Musa), Personal Data Protection Law No. 24 of 2023; each service contract is between the visitor and the provider, SIQ is only the booking and payment platform; visitors of any age (a parent's consent where the law requires it), providers 18 or over; providers confirm within 24 hours; 20% commission of the listed price, 80% to the provider; weekly payouts for services completed at least 3 days before, from a balance of 20 JOD, by bank transfer or CliQ; full refund when the visitor cancels at least 24 hours before or the provider cancels (later cancellations and no-shows: no refund, paid out as completed, unless the listing says otherwise); rejected applications kept 90 days; backups overwritten within 30 days; reviews show the first name or display name.

#### Q80 · A new development build for the account screens
- Phase: M1.3 · Asked and answered 2026-11-07
- Answer (2026-11-07): **A.** Run the EAS development build when M1.3 is ready, if still needed. Still needed: the sign-in token lives in the phone's secure storage (a native module). Builds run from an up-to-date `main` (CLAUDE.md), so after the merge.

### Explore first, Account tab, dashboard menu, Offers (asked and answered 2026-11-06)

#### Q72 · Home's photo of the moment and today's events
- Phase: before 6 (Mohamad's edits) · Asked and answered 2026-11-06
- Home is replaced by Account, and Explore takes Home's parts in Mohamad's order. A: follow that order exactly (the photo leaves; today's events stay in Things To Do). B: keep the photo as a header above the search.
- Answer (2026-11-06): **A.** Explore is search, alerts, Recommended for You, the Offers banner, then the eight categories. The time-of-day images stay approved in the library.

#### Q73 · Sign in and Become a Service Provider before accounts exist
- Phase: before 6 · Asked and answered 2026-11-06
- A: both show "Coming soon". B: the service-provider banner opens an email or WhatsApp. Either way, before the store release they work or are hidden (store review rejects buttons that do nothing).
- Answer (2026-11-06): **A.** Both say "Coming soon", with nothing to tap.

#### Q74 · Villages and other places in the dashboard menu
- Phase: before 6 · Asked and answered 2026-11-06
- In the app they are on the map and in search only. A: a "Villages & other places" page under Map & navigation, and visitor centres (stored as places) as a tab of Services. B: villages inside Services.
- Answer (2026-11-06): **A.**

#### Q75 · Offers data model
- Phase: before 6 · Asked and answered 2026-11-06
- A new `offers` table: title, details, one restaurant or place to stay or one experience, first day (optional), last day (required); status and provenance as every record; no picture, price or location field.
- Answer (2026-11-06): **A.** Approved as proposed (migration 007; DATA_MODEL.md → Offers).

### Map, Explore and Home redesign (asked and answered 2026-11-06)

#### Q65 · Ratings on map pins and cards
- Phase: before 6 (Mohamad's edits) · Asked and answered 2026-11-06
- The app has no ratings: live Tripadvisor ratings went with Phase 4, and copying ratings from other sites is not allowed. A: no ratings for now. B: bring back the Tripadvisor API.
- Answer (2026-11-06): **A.** No ratings on pins or cards for now. Later, Mohamad wants the app's own visitor accounts with ratings and reviews written in the app (noted in Phase 7; it changes the "no visitor accounts" rule when that phase comes).
- Later (2026-11-11): with the app's own reviews (Stage D), Q124 B: the rating shows on cards and pins from a listing's third review.

#### Q66 · Offers
- Phase: before 6 · Asked and answered 2026-11-06
- Answer (2026-11-06): **A.** The Offers card on Home and the Offers page in Explore now, saying "No offers right now". An offer will be a discount or special deal posted by restaurants, hotels or activity providers; its data model and dashboard fields come in a separate task.

#### Q67 · How an item becomes "recommended"
- Phase: before 6 · Asked and answered 2026-11-06
- Answer (2026-11-06): **A.** A "Recommended" tick box in the dashboard (migration `006_recommended`), so Mohamad chooses what shows in "Recommended for You" on Home. Built: one card per category; several ticked in one category take turns day by day.

#### Q68 · Viewpoints
- Phase: before 6 · Asked and answered 2026-11-06
- Answer (2026-11-06): the category reads **"Viewpoints"** in the app (not "Nature and viewpoints"): the places marked "Nature and viewpoints", plus the trail points marked viewpoint on the map. No data change.

#### Q69 · Services, villages and the visitor centre
- Phase: before 6 · Asked and answered 2026-11-06
- Answer (2026-11-06): **Services** is a sixth pill on the map and an eighth card in Explore (toilets, water, first aid, ATMs, pharmacies, visitor centre…). Villages stay reachable through search and the map.

#### Q70 · Search
- Phase: before 6 · Asked and answered 2026-11-06
- Answer (2026-11-06): **yes**, the search field stays at the top of Explore (Home has none).

#### Q71 · 3D button on the map
- Phase: before 6 · Asked and answered 2026-11-06
- Our map file has no terrain heights, so a 3D tilt would only show the flat map at an angle.
- Answer (2026-11-06): **A.** A Layers button instead of 3D (trails and safe points).

#### Q21 · Approved emergency numbers [safety]
- Phase: 5 · Not needed
- Answer (2026-11-05): **not needed**: Phase 5 (with SOS) is dropped (Mohamad, "i dont want it at all"). The app has no SOS button and shows no emergency numbers.

#### Q23 · Link with the Petra Development and Tourism Region Authority's early warning system, and who sends alerts [safety]
- Phase: 5 · Not needed
- Answer (2026-11-05): **not needed**: Phase 5 (with push alerts) is dropped (Mohamad). Alerts stay as they are now: published in the dashboard by Mohamad and shown in the app after its next content update.

#### Q59 · Email address for "Report an error"
- Phase: 2 · Asked and answered 2026-11-05
- The app opens an email to this address (Q33). Everyone who uses the app can see it, so a dedicated address on the domain (for example one at siqexperiance.com) is safer than a personal one.
- Answer (2026-11-05): **info@siqexperiance.com** (Mohamad wrote "info@siqexpeiance.com"; read as a typo for his domain, to be confirmed). Set in `apps/mobile/app.json` → `extra.reportEmail`.

#### Q38 · Scope of the "Artistic image" label
- Phase: 2 · Asked and answered 2026-11-05
- On every generated image, or only on generated images of real landmarks, with a general note in the About page? (The approved home image already needs it.)
- Answer (2026-11-05): Mohamad did not know; the rule in CLAUDE.md applies: the label goes on every generated image that shows a real place in Petra (landmarks, the Siq, recognisable views), never on plain illustrations (empty, offline and download states). He can change this at any time.
- **Changed (2026-11-05): no label on any image.** Mohamad: "dont put label artistic image at all; if an image has this label remove it". Removed everywhere it was shown. Claude suggested one line in the app's credits saying the illustrations are AI-generated; Mohamad declined it (2026-11-05).

#### Q33 · How "Report an error" works
- Phase: 2 · Asked and answered 2026-11-05
- A rate-limited API endpoint + `reports` table shown in the dashboard, or a link that opens email or WhatsApp?
- Answer (2026-11-05): **(B) email.** "Report an error" opens the phone's email app with the record's name filled in. No reports table. The address is Q59.

#### Q25 · Photo permissions
- Phase: 2 · Asked and answered 2026-11-05
- Permission to photograph inside the archaeological park for commercial use, and any other permissions needed for real photos.
- Answer (2026-11-05): Mohamad: "not important" for now. Claude's note: whether commercial photography inside the archaeological park needs a permit is unknown; check with the park before the store release (Phase 6). Photos with recognisable people are best avoided.

#### Q24 · Who reviews the historical descriptions?
- Phase: 2 · Asked and answered 2026-11-05
- Answer (2026-11-05): Mohamad or a licensed guide; either is fine.

#### Q13 · Expo, Apple, and Google Play accounts
- Phase: 2 · Asked and answered 2026-11-05
- An Expo account to build the development build with EAS (the MapLibre map does not run in Expo Go). Apple Developer and Google Play Console accounts are needed in Phase 6.
- Answer (2026-11-05): Mohamad uses an **Android** phone. A free Expo account is enough for the development build; Mohamad creates it himself when the map task (2.8) starts. Apple Developer and Google Play Console accounts stay for Phase 6.

#### Q56 · Approve the map's look
- Phase: 1 (task 1.4) · Asked 2026-11-04 · Answered 2026-11-05
- The district map in dark (default) and light, built only from our tokens: dark surface land, black outside, see-through sand for parks and open ground, greys for roads and water, white and grey labels. The district line is sand on the dark map and red on the light map; outside the district is dimmed. A record's pin is red, and ember when it is outside the district.
- Labels use Noto Sans (the map's standard open font). Using our Arimo font for map labels instead is possible later.
- Options: approve as shown, or say what to change.
- Note (2026-11-04): Mohamad's earlier "Q56: 1" meant the way to see the app (Expo Go, recorded in `PHASES.md` → Phase 1), not this question.
- Answer: approved as shown (Mohamad, 2026-11-05).

---

### Navigation (Phase 3, asked 2026-11-05)

#### Q60 · Stroller-friendly routes
- Phase: 3 · Asked and answered 2026-11-05
- Use only segments marked "stroller OK" in the dashboard, and leave out segments where it is not recorded? (Recommended: yes, never guess.)
- Answer (2026-11-05): **yes.** Only segments marked "stroller OK"; unmarked segments are left out.

#### Q61 · "Fewer steps" when a segment's step count is not recorded
- Phase: 3 · Asked and answered 2026-11-05
- Treat an unrecorded count as "may have steps" and prefer segments with a recorded count, saying so in the directions? (Recommended: yes.)
- Answer (2026-11-05): **yes.** An unrecorded count is treated as "may have steps"; the directions say where counts are missing.

#### Q62 · Exits on the path network
- Phase: 3 · Asked and answered 2026-11-05
- "Take me to the exit" needs to know where the exits are. Add a point type "Exit" that Mohamad marks on the path network in the dashboard? (A small data model change: one more point type.)
- Answer (2026-11-05): **yes.** New point type "Exit", marked by Mohamad on the path network in the dashboard (data model change approved).

#### Q63 · Closing-time reminder
- Phase: 3 · Asked and answered 2026-11-05
- The closing time comes from the opening hours Mohamad enters for the archaeological site (a place record). How many minutes before closing should the app remind the visitor? The app shows the distance to the exit, never a walking time (that would be invented).
- Answer (2026-11-05): **90 minutes** before closing.
- **Changed (2026-11-05): no closing-time reminder.** Mohamad does not need it ("i dont need this feature"), so no archaeological park record (area and hours) is added.

#### Q64 · The "my home" trail is in the public content
- Phase: 3 · Asked and answered 2026-11-05
- The test trail recorded at Mohamad's home is published, so anyone can download it from the content pack. Archive it (it then leaves the next pack), and Claude removes the old pack versions v1–v3 with Mohamad's yes?
- Answer (2026-11-05): **keep it for now**: Mohamad is testing with it. Ask again before release.
- Note (2026-11-07): there is no archive any more (Q90). Taking the trail out means deleting it permanently from the dashboard; it then leaves the next content pack.

### Scope, services and content (answered 2026-11-05; moved from Open on 2026-11-15)

#### Q44 · Source for the Petra Archaeological Park boundary
- Phase: 3 (needed for "open Google/Apple Maps outside the archaeological site") · Asked and answered 2026-11-05
- It has no boundary in OpenStreetMap. Is there an official map (PDTRA), or should it be drawn in the dashboard from the field?
- Answer (2026-11-05): **Mohamad draws it** in the dashboard.
- **Changed (2026-11-05): not needed.** The "open Google/Apple Maps outside the archaeological site" feature is dropped (Mohamad), so no park boundary is drawn.

#### Q20 · Approved horse and carriage prices
- Phase: 4 · Not needed
- Answer (2026-11-05): **not needed**: Phase 4 is dropped (Mohamad).

#### Q26 · Viator and Tripadvisor accounts
- Phase: 4 · Not needed
- Answer (2026-11-05): **not needed**: Phase 4 is dropped (Mohamad).

#### Q27 · Local businesses to feature
- Phase: 4 · Not needed
- Answer (2026-11-05): **not needed**: Phase 4 is dropped (Mohamad).

## Deferred to later phases (not asked yet)

### Field data (moved from Open on 2026-11-15)
Mohamad (2026-11-15): "not needed, we will check them later".

#### Q37 · Real photos: which places have them, which need shooting
- Phase: 2 · Not asked yet
- Real photos are required for the first gallery image of every place, node photos, and service photos.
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

#### Q19 · Locations of toilets, water, and first aid
- Phase: 1 · Not asked yet
- Answer: —

### Images

#### Q58 · Place and trail page layout (preview in the dashboard)
- Phase: 2 (shown in task 1.8) · Asked 2026-11-04 · Answered 2026-11-04
- The dashboard's "Preview in app" shows a proposed layout for the app's place and trail pages, from our tokens only:
  - Place: large first photo (with "Artistic image" on generated art), category, name, today's opening hours, summary, audio guide, "Good to know" (week's hours, tickets, official website), description, "Last verified", "Report an error", and the red Go button fixed at the bottom.
  - Trail: map with the route (closed parts dashed in ember), difficulty, name, length, ascent, descent and steps, closures, points along the way with their distance from the start, linked places, and Go.
  - Go test: next point and its distance, the current segment's facts, closures here or ahead, distance walked, arrival. Distances only, no walking times.
- Options: approve as the starting point for Phase 2, or say what to change. Nothing in the app is built from it before Phase 2.
- Answer: approved as the starting point for Phase 2 (Mohamad, 2026-11-04).

#### Q57 · Elevation model for ascent and descent (task 1.5a)
- Asked 2026-11-04. Answered 2026-11-04: **Copernicus DEM GLO-30** (30 m), cut to the district once and kept with our files (like the map), values marked `needs_check` (Q12).
- Terms checked 2026-11-04 (ESA licence "COP-DEM-GLO-30-F Global 30m Full, Free & Open"):
  - Free, worldwide, no time limit; reproduction, distribution, publication and modification allowed, commercial use included.
  - Article 1: the user must accept the licence. **Accepted by Mohamad on 2026-11-04** ("I accept the Copernicus licence"); recorded in `data/elevation/elevation.json`.
  - Modified data must carry: "produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved".
  - The app's legal notice must add: "The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30". No suggestion of official endorsement.
- Data: AWS Open Data, tile `Copernicus_DSM_COG_10_N30_00_E035_00_DEM` (42.9 MB, Cloud Optimized GeoTIFF; only the district's part is read). It is a surface model (buildings and trees included) with 30 m cells: heights in narrow canyons such as the Siq are rough, so every figure stays `needs_check` until Mohamad confirms.

#### Q55 · Editing a record that is already published
- Asked 2026-11-04 (task 1.3). The content pack takes only published records: when someone edits a published place, what does the app show until the change is approved?
- Options:
  - **A (recommended):** the app keeps the last published version until the owner publishes the change. One new column on each content table, `published_data`, in migration `004`.
  - **B:** the edit turns the record back into a draft, and it leaves the app at the next publish until approved again.
- Answered: 2026-11-04
- **A** (Mohamad, 2026-11-04). Built in task 1.3: migration `004_published_copy`; see `DATA_MODEL.md` → Conventions.

#### Q54 · Satellite imagery: MapTiler's terms do not fit as they stand
- Checked on maptiler.com (pricing page and terms) on 2026-11-03:
  - The pricing page describes the free plan as for "testing, PoC, prototyping, personal, or non-commercial use". Commercial use starts with the Flex plan ($30 a month).
  - Terms §4.3, "No Commercial Derivative Work": derived vector data is allowed only for non-commercial purposes or for OpenStreetMap. On any plan, drawing or correcting our trail lines over MapTiler's imagery would make commercial derived data, unless MapTiler agrees in writing.
- Options:
  - **A (recommended):** Phase 1 without satellite. Trails come only from field GPX (Q11), shown on the OpenStreetMap base map, with no tracing. Meanwhile Claude drafts a written question to MapTiler, which Mohamad sends.
  - **B:** Flex, $30 a month, as a view-only background, once MapTiler confirms in writing.
  - **C:** Claude checks other providers' terms (for example Esri, Mapbox) next round.
- Answered: 2026-11-03
- **OpenStreetMap, no satellite imagery** (Mohamad, 2026-11-03).
  - Trails come only from field GPX recordings (Q11), shown on an OpenStreetMap base map; nothing is traced from imagery.
  - Tiles, decided in task 1.4: either OpenStreetMap's own tile server, or our own map file of the district (the same one the app bundles).
  - **Tiles: our own map file of the district** (Mohamad, 2026-11-04), served from our hosting and reused by the app. Source checked 2026-11-04: Protomaps' OpenStreetMap builds (`maps.protomaps.com/builds`), an ODbL Produced Work with OpenStreetMap credit required; Protomaps asks users to copy the file to their own storage rather than link to theirs.
  - OpenStreetMap's tile policy was checked 2026-11-03. It allows light, interactive use with "© OpenStreetMap contributors" always visible. It forbids pre-downloading and offline use, and access is best-effort and can be blocked without notice.

#### Q51 · Approve the data model
- Answered: 2026-11-03
- Approved (2026-11-03).

#### Q52 · Who may publish?
- Answered: 2026-11-03
- Approved (2026-11-03): editors draft and submit for review; only Mohamad publishes, closes segments and sends alerts.

#### Q53 · How are editors invited?
- Answered: 2026-11-03
- One-time invite link generated in the dashboard; Mohamad sends it himself by WhatsApp. No server email for now (2026-11-03).

#### Q10 · Satellite imagery provider for the dashboard
- Answered: 2026-11-03
- MapTiler (2026-11-03). Check the current free-plan terms first, then guide Mohamad through signing up.
- Terms checked 2026-11-03: they do not fit as they stand. Follow-up question Q54.
- **Replaced by Q54 (2026-11-03): OpenStreetMap, no satellite imagery.**

#### Q34 · Images in content packs
- Answered: 2026-11-03
- Yes (2026-11-03): store each image once by its fingerprint (SHA-256) and reuse it across versions.

#### Q11 · When to build "Record a trail" inside the app
- Answered: 2026-11-03
- Option 1 (2026-11-03): Mohamad records with a free GPX app on his phone and imports the files. Claude recommends one app.
- Recommended app: **OsmAnd**, free on Android and iOS (2026-11-03). See `DASHBOARD_GUIDE.md` → Field recording.

#### Q12 · Source of ascent and descent per segment
- Answered: 2026-11-03
- Yes (2026-11-03): calculate from a free elevation model and mark `needs_check` until Mohamad confirms.

#### Q14 · GPX files for the trails
- Answered: 2026-11-03
- No GPX recordings yet (2026-11-03). They will be recorded in the field with the GPX app (Q11).

#### Q50 · Free external uptime monitoring?
- Answered: 2026-11-03
- Yes, UptimeRobot (2026-11-03). Claude guides Mohamad through creating the account (after checking the current free-plan terms).
- Terms checked 2026-11-03: commercial use is allowed (section 3); the free plan has 50 monitors and checks every 5 minutes. See `HOSTING.md` → Uptime monitoring.
- Done 2026-11-04: monitor "Petra City API" created in Mohamad's account; first check Up.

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
