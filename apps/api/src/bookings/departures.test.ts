import { afterEach, describe, expect, it } from 'vitest';
import type {
  BookingView,
  DepartureView,
  ListingDeparturesView,
  PackDepartures,
  PackManifest,
  ProviderListing,
  ProviderListings,
  RideDeparturesView,
} from '@petra-city/shared';
import { setUpOwner, startApi, stopApis } from '../testing/api.ts';
import type { TestApi } from '../testing/api.ts';
import { approvedProvider, inbox, liveListing, payPage, pressOnPage, send, visitor } from '../testing/bookings.ts';
import type { Person } from '../testing/bookings.ts';

afterEach(stopApis);

// The new Driver's shared departures (Stage H3; Mohamad, 2026-12-21 to 2026-12-24, Q306, Q312, Q314, Q323–Q325, Q332,
// Q334, Q338; design approved 2026-12-24). Test values only: no real business, vehicle, price, route or phone number;
// the points are invented spots inside Jordan. The test clock starts on Tuesday 3 November 2026 at 10:00 UTC, 13:00 in
// Petra; Friday is the driver's day off. A departure on Thursday 5 November at 09:00 in Petra (06:00 UTC) with a
// deadline of 24 hours is decided on Wednesday at 06:00 UTC.
const DAY = '2026-11-05';
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const OPEN = { open: '07:00', close: '21:00' };
const WEEK = { sun: OPEN, mon: OPEN, tue: OPEN, wed: OPEN, thu: OPEN, fri: 'closed', sat: OPEN };
const MEETING = { words: 'Test arrivals exit', lng: 35.99, lat: 31.72 };
const DROPOFF = { words: 'Test car park', lng: 35.47, lat: 30.32 };
const ROUTE = {
  id: 'rtest01',
  from: 'Test airport',
  to: 'Test town',
  car_fils: 80000,
  seat_fils: 15000,
  minutes: 180,
  meeting: MEETING,
  dropoff: DROPOFF,
};
// A second route of the same car: an hour each way.
const SHORT = {
  ...ROUTE,
  id: 'rtest02',
  from: 'Test town',
  to: 'Test camp',
  car_fils: 30000,
  seat_fils: 5000,
  minutes: 60,
  meeting: { words: 'Test square', lng: 35.48, lat: 30.33 },
  dropoff: { words: 'Test camp gate', lng: 35.42, lat: 29.6 },
};
// 7 seats, 4 large suitcases and 2 small bags: each seat may bring 1 large + 1 small while the departure has them.
const TRANSPORT = {
  service: 'routes',
  private_rides: true,
  shared_rides: true,
  routes: [ROUTE, SHORT],
  passengers: 7,
  large_bags: 4,
  small_bags: 2,
  features: ['wifi'],
};
const RIDES = {
  name: 'Test Van 2020',
  description: 'Test rides between test places.',
  phone: '+000 00 000 0000',
  kind: null,
  kinds: [],
  price_fils: null,
  price_unit: null,
  booking_timing: null,
  start_times: [],
  book_until_hours: null,
  max_guests: null,
  instant_confirm: false,
  meeting_point: null,
  places: null,
  lng: null,
  lat: null,
  duration_min: null,
  cancellation: 'free_24h',
  hours: { note: null, periods: [{ label: null, from: null, to: null, days: WEEK }] },
  transport: TRANSPORT,
};

const fields = (reply: { body: Record<string, unknown> | null }) =>
  ((reply.body?.fields ?? []) as { field: string; message: string }[]).map((f) => `${f.field} ${f.message}`);

/** The owner, an approved driver with a live listing offering both kinds of ride, and a visitor "Sara Test". */
async function setUp() {
  const api = await startApi();
  const owner = await setUpOwner(api);
  const driver = await approvedProvider(api, owner, 'transport', 'driver@example.test');
  // A language in Choice lists (it starts empty, Q88).
  expect((await owner.post('/options', { list: 'language', label: 'Test English' })).status).toBe(201);
  const listing = await liveListing(driver, owner, { ...RIDES, languages: ['test_english'] });
  const sara = await visitor(api);
  return { api, owner, driver, listing, sara };
}

const departuresPath = (listing: ProviderListing) => `/account/listings/amenities/${listing.id}/departures`;

const addDeparture = (driver: Person, listing: ProviderListing, extra: Record<string, unknown> = {}) =>
  send(driver, 'POST', departuresPath(listing), {
    route_id: ROUTE.id,
    day: DAY,
    start_time: '09:00',
    min_passengers: 3,
    decide_hours: 24,
    ...extra,
  });

/** A new departure, as the driver's view answers it. */
async function added(driver: Person, listing: ProviderListing, extra: Record<string, unknown> = {}) {
  const res = await addDeparture(driver, listing, extra);
  expect(res.status).toBe(201);
  const view = res.body as unknown as ListingDeparturesView;
  const made = view.departures.find(
    (d) => d.day === (extra.day ?? DAY) && d.start_time === (extra.start_time ?? '09:00'),
  );
  if (!made) throw new Error('no departure');
  return made;
}

const driverView = async (driver: Person, listing: ProviderListing) =>
  (await send(driver, 'GET', departuresPath(listing))).body as unknown as ListingDeparturesView;

const cancelDeparture = (driver: Person, listing: ProviderListing, d: DepartureView, body: Record<string, unknown>) =>
  send(driver, 'POST', `${departuresPath(listing)}/${d.id}/cancel`, body);

/** Seats on a departure, as the app sends them: its route, day and time, and the party with its luggage. */
const bookSeats = (v: Person, listing: ProviderListing, d: DepartureView, ride: Record<string, unknown>) =>
  send(v, 'POST', '/account/bookings', {
    listing_id: listing.id,
    version_id: d.route_id,
    day: d.day,
    start_time: d.start_time,
    departure_id: d.id,
    ride,
  });

async function booked(v: Person, listing: ProviderListing, d: DepartureView, ride: Record<string, unknown>) {
  const res = await bookSeats(v, listing, d, ride);
  expect(res.status).toBe(201);
  return res.body as unknown as BookingView;
}

async function paid(v: Person, id: string): Promise<BookingView> {
  expect((await pressOnPage(await payPage(v, id), 'paid')).status).toBe(303);
  return bookingOf(v, id);
}

const bookingOf = async (v: Person, id: string) =>
  (await send(v, 'GET', `/account/bookings/${id}`)).body as unknown as BookingView;

const json = (bytes: Uint8Array | undefined) =>
  bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>) : null;

/** The content pack's departures file, as phones read it. */
function departuresFile(api: TestApi): PackDepartures[] {
  const manifest = json(api.content.files.get('content/manifest.json')) as unknown as PackManifest;
  const entry = manifest.files.find((f) => f.name === 'departures');
  if (!entry) return [];
  const key = entry.url.replace(/^.*?\/(content\/v\d+\/departures-[0-9a-f]{16}\.json)$/, '$1');
  return (json(api.content.files.get(key)) as { records: PackDepartures[] }).records;
}

describe('a driver’s shared departures (Stage H3)', () => {
  it('are added on a route with seats, in the working hours, and never keep the car twice (Q314, Q324, Q332 A)', async () => {
    const { api, driver, listing, sara } = await setUp();

    const d = await added(driver, listing);
    expect(d).toMatchObject({
      route_id: ROUTE.id,
      day: DAY,
      start_time: '09:00',
      starts_at: '2026-11-05T06:00:00.000Z',
      // The trip and the way back, 3 hours each.
      ends_at: '2026-11-05T12:00:00.000Z',
      min_passengers: 3,
      decide_hours: 24,
      decides_at: '2026-11-04T06:00:00.000Z',
      status: 'scheduled',
      cancelled_by: null,
      seats: 7,
      booked: 0,
      paid: 0,
      large_left: 4,
      small_left: 2,
      allowance: { large: 1, small: 1 },
    });
    // At once, without review: phones get it with the content pack, and Provider Mode's listings show it.
    expect(departuresFile(api)).toEqual([
      expect.objectContaining({ listing_id: listing.id, departures: [expect.objectContaining({ id: d.id })] }),
    ]);
    const mine = (await send(driver, 'GET', '/account/listings')).body as unknown as ProviderListings;
    expect(mine.listings[0]?.departures?.map((x) => x.id)).toEqual([d.id]);

    // Friday is the day off; 06:00 is before the hours; today's 12:30 has gone; today's 18:00 is decided 24 hours
    // before, already past; the car takes 7; and a route must be one of the listing's.
    expect(fields(await addDeparture(driver, listing, { day: '2026-11-06' }))).toEqual(['day not_working_day']);
    expect(fields(await addDeparture(driver, listing, { start_time: '06:00' }))).toEqual(['start_time outside_hours']);
    expect(fields(await addDeparture(driver, listing, { day: '2026-11-03', start_time: '12:30' }))).toEqual([
      'start_time too_late',
    ]);
    expect(fields(await addDeparture(driver, listing, { day: '2026-11-03', start_time: '18:00' }))).toEqual([
      'decide_hours deadline_passed',
    ]);
    expect(fields(await addDeparture(driver, listing, { min_passengers: 8 }))).toEqual([
      'min_passengers number_too_big',
    ]);
    expect(fields(await addDeparture(driver, listing, { route_id: 'nosuchroute' }))).toEqual([
      'route_id route_no_seats',
    ]);
    // It keeps the car 09:00–15:00: another departure, or the whole car, can't start before it is back.
    expect(fields(await addDeparture(driver, listing, { route_id: SHORT.id, start_time: '14:30' }))).toEqual([
      'start_time car_busy',
    ]);
    const car = await send(sara, 'POST', '/account/bookings', {
      listing_id: listing.id,
      version_id: ROUTE.id,
      day: DAY,
      start_time: '12:00',
      ride: { passengers: 2 },
    });
    expect(fields(car)).toEqual(['start_time car_taken']);
    expect((await addDeparture(driver, listing, { route_id: SHORT.id, start_time: '15:00' })).status).toBe(201);
    // Visitors see a route's departures that take seats, soonest first.
    const live = (await send(sara, 'GET', `/bookings/departures?listing=${listing.id}&route=${ROUTE.id}`))
      .body as unknown as RideDeparturesView;
    expect(live.departures.map((x) => x.id)).toEqual([d.id]);
  });

  it('are booked seat by seat with each seat’s bags, up to what is left, and confirmed at once (Q325 A, Q334 A)', async () => {
    const { api, driver, listing, sara } = await setUp();
    const d = await added(driver, listing);

    const mine = await booked(sara, listing, d, { passengers: 2, large_bags: 2, small_bags: 1 });
    expect(mine).toMatchObject({
      status: 'paying',
      guests: 2,
      day: DAY,
      start_time: '09:00',
      price_unit: 'seat',
      price_fils: 15000,
      total_fils: 30000,
    });
    expect(mine.lines).toEqual([{ kind: 'seat', count: 2, price_fils: 15000, amount_fils: 30000 }]);
    expect(mine.trip).toMatchObject({
      service: 'routes',
      kept_until: '2026-11-05T12:00:00.000Z',
      ride: { kind: 'seat', meeting: MEETING, dropoff: DROPOFF, large_bags: 2, small_bags: 1, luggage_seats: 0 },
      departure: { id: d.id, booked: 2, large_left: 2, small_left: 1 },
    });
    expect((await paid(sara, mine.id)).status).toBe('confirmed');

    // 5 seats and 2 large suitcases left: a seat brings 1 large, so a second one needs a seat for luggage.
    const lina = await visitor(api, 'second@example.test', 'Lina Test');
    expect(fields(await bookSeats(lina, listing, d, { passengers: 6 }))).toEqual(['ride.passengers seats_left']);
    expect(fields(await bookSeats(lina, listing, d, { passengers: 1, large_bags: 2 }))).toEqual([
      'ride.large_bags too_many_bags',
    ]);
    const extra = await booked(lina, listing, d, { passengers: 1, luggage_seats: 1, large_bags: 2 });
    expect(extra).toMatchObject({ guests: 1, total_fils: 30000 });
    expect(extra.lines).toEqual([{ kind: 'seat', count: 2, price_fils: 15000, amount_fils: 30000 }]);

    // Being paid for, its seats and bags are held: no large suitcase is left, and 3 seats.
    const omar = await visitor(api, 'third@example.test', 'Omar Test');
    expect(fields(await bookSeats(omar, listing, d, { passengers: 1, large_bags: 1 }))).toEqual([
      'ride.large_bags too_many_bags',
    ]);
    expect(fields(await bookSeats(omar, listing, d, { passengers: 3, luggage_seats: 1 }))).toEqual([
      'ride.luggage_seats seats_left',
    ]);
    expect((await bookSeats(omar, listing, d, { passengers: 3, small_bags: 1 })).status).toBe(201);
    // A departure that isn't the route's, or isn't there, can't be booked; the whole car takes no seats for luggage.
    expect(fields(await bookSeats(omar, listing, { ...d, route_id: SHORT.id }, { passengers: 1 }))).toEqual([
      'departure_id departure_unavailable',
    ]);
    const car = await send(omar, 'POST', '/account/bookings', {
      listing_id: listing.id,
      version_id: ROUTE.id,
      day: DAY,
      start_time: '16:00',
      ride: { passengers: 2, luggage_seats: 1 },
    });
    expect(fields(car)).toEqual(['ride.luggage_seats value_invalid']);
  });

  it('runs at its deadline with its fewest passengers paid; with too few it is cancelled, everyone refunded in full (Q312 A)', async () => {
    const { api, driver, listing, sara } = await setUp();
    // Thursday needs 3 by Wednesday 06:00 UTC; Saturday by Friday 06:00 UTC.
    const thursday = await added(driver, listing);
    const saturday = await added(driver, listing, { day: '2026-11-07' });
    const few = await booked(sara, listing, thursday, { passengers: 2 });
    await paid(sara, few.id);
    const lina = await visitor(api, 'second@example.test', 'Lina Test');
    const omar = await visitor(api, 'third@example.test', 'Omar Test');
    const enough = await booked(lina, listing, saturday, { passengers: 2 });
    await paid(lina, enough.id);
    await paid(omar, (await booked(omar, listing, saturday, { passengers: 1 })).id);

    api.advance(20 * HOUR + MINUTE);
    expect(await bookingOf(sara, few.id)).toMatchObject({
      status: 'cancelled',
      cancelled_by: 'minimum',
      refund: 'full',
    });
    expect((await inbox(sara))[0]).toMatchObject({ kind: 'shared_ride_cancelled', target_id: few.id });
    // Named by its departure, as the driver's is (H3 try-out, 2026-12-25).
    expect((await inbox(sara))[0]?.note).toMatch(/ to .*, .* at \d\d:\d\d$/);
    expect((await inbox(driver))[0]).toMatchObject({ kind: 'departure_cancelled', target_id: listing.id });
    expect(api.mails.map((m) => m.subject)).toEqual(
      expect.arrayContaining([
        `Your shared ride is cancelled: ${few.code}`,
        'Your shared departure is cancelled: Test Van 2020',
      ]),
    );
    // It leaves the content pack, and takes no more seats; Saturday's is not decided yet.
    expect(departuresFile(api)[0]?.departures.map((x) => x.id)).toEqual([saturday.id]);
    expect(fields(await bookSeats(sara, listing, thursday, { passengers: 1 }))).toEqual([
      'departure_id departure_cancelled',
    ]);
    expect(await bookingOf(lina, enough.id)).toMatchObject({ status: 'confirmed' });

    api.advance(2 * 24 * HOUR);
    expect(await bookingOf(lina, enough.id)).toMatchObject({ status: 'confirmed' });
    expect((await inbox(lina))[0]).toMatchObject({ kind: 'shared_ride_runs', target_id: enough.id });
    expect((await inbox(driver))[0]).toMatchObject({ kind: 'departure_runs', target_id: listing.id });
    expect(api.mails.map((m) => m.subject)).toEqual(
      expect.arrayContaining([`Your shared ride runs: ${enough.code}`, 'Your shared departure runs: Test Van 2020']),
    );
    // It runs: its free seats are booked up to when it leaves (Q338).
    expect((await driverView(driver, listing)).departures.find((x) => x.id === saturday.id)?.status).toBe('runs');
    expect((await bookSeats(sara, listing, saturday, { passengers: 1 })).status).toBe(201);
  });

  it('waits at its deadline for seats still being paid for, and runs once they are paid', async () => {
    const { api, driver, listing, sara } = await setUp();
    const d = await added(driver, listing);
    await paid(sara, (await booked(sara, listing, d, { passengers: 2 })).id);
    // Five minutes before the deadline, a third seat is booked; it is paid five minutes after.
    api.advance(19 * HOUR + 55 * MINUTE);
    const lina = await visitor(api, 'second@example.test', 'Lina Test');
    const last = await booked(lina, listing, d, { passengers: 1 });
    api.advance(10 * MINUTE);
    expect((await driverView(driver, listing)).departures[0]).toMatchObject({
      status: 'scheduled',
      booked: 3,
      paid: 2,
    });
    expect((await paid(lina, last.id)).status).toBe('confirmed');
    expect((await driverView(driver, listing)).departures[0]).toMatchObject({ status: 'runs', paid: 3 });
  });

  it('is removed by its driver while nobody holds a seat; with seats paid it is cancelled with a reason (Q332 A, Q116)', async () => {
    const { api, owner, driver, listing, sara } = await setUp();
    const empty = await added(driver, listing);
    const removed = await cancelDeparture(driver, listing, empty, {});
    expect(removed.status).toBe(200);
    expect((removed.body as unknown as ListingDeparturesView).departures).toEqual([]);
    expect(departuresFile(api)).toEqual([]);

    const d = await added(driver, listing);
    const mine = await booked(sara, listing, d, { passengers: 2 });
    await paid(sara, mine.id);
    expect(fields(await cancelDeparture(driver, listing, d, {}))).toEqual(['reason text_required']);
    const cancelled = await cancelDeparture(driver, listing, d, { reason: 'Test reason: the car needs a repair.' });
    expect(cancelled.status).toBe(200);
    expect((cancelled.body as unknown as ListingDeparturesView).departures[0]).toMatchObject({
      id: d.id,
      status: 'cancelled',
      cancelled_by: 'provider',
    });
    expect(await bookingOf(sara, mine.id)).toMatchObject({
      status: 'cancelled',
      cancelled_by: 'provider',
      refund: 'full',
    });
    expect((await inbox(sara))[0]).toMatchObject({ kind: 'booking_cancelled', target_id: mine.id });
    // Once cancelled, it stays so; another driver's listing is not theirs to touch.
    expect((await cancelDeparture(driver, listing, d, { reason: 'Test reason again.' })).status).toBe(409);
    const other = await approvedProvider(api, owner, 'transport', 'other@example.test');
    expect((await send(other, 'GET', departuresPath(listing))).status).toBe(404);
  });

  it('keep the car’s seats and bags, its shared rides and its routes while they are coming', async () => {
    const { driver, listing, sara } = await setUp();
    const d = await added(driver, listing);
    await paid(sara, (await booked(sara, listing, d, { passengers: 3, large_bags: 2, small_bags: 1 })).id);
    const mine = (await send(driver, 'GET', '/account/listings')).body as unknown as ProviderListings;
    const current = mine.listings.find((l) => l.id === listing.id);
    if (!current) throw new Error('no listing');
    const save = (transport: Record<string, unknown>) =>
      send(driver, 'POST', `/account/listings/amenities/${listing.id}`, {
        revision: current.revision,
        data: { ...RIDES, languages: ['test_english'], transport: { ...TRANSPORT, ...transport } },
      });
    expect(fields(await save({ passengers: 2 }))).toEqual(['transport.passengers seats_booked']);
    expect(fields(await save({ large_bags: 1, small_bags: 0 }))).toEqual([
      'transport.large_bags bags_booked',
      'transport.small_bags bags_booked',
    ]);
    expect(fields(await save({ shared_rides: false }))).toEqual(['transport.shared_rides departures_coming']);
    expect(fields(await save({ routes: [SHORT] }))).toEqual(['transport.routes route_has_departures']);
    expect((await save({ passengers: 3 })).status).toBe(200);
  });
});
