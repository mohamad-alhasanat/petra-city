import { afterEach, describe, expect, it } from 'vitest';
import type {
  AdminBookingView,
  BookingTimesView,
  BookingView,
  ProviderBookingsView,
  ProviderListing,
} from '@petra-city/shared';
import { setUpOwner, startApi, stopApis } from '../testing/api.ts';
import type { Browser } from '../testing/api.ts';
import { approvedProvider, liveListing, payPage, pressOnPage, send, visitor } from '../testing/bookings.ts';
import type { Person } from '../testing/bookings.ts';

afterEach(stopApis);

// The new Driver's whole car (Stage H2; Mohamad, 2026-12-21 to 2026-12-24, Q303–Q339; design approved 2026-12-24).
// Test values only: no real business, vehicle, price, route or phone number; the points are invented spots inside
// Jordan. The test clock starts on Tuesday 3 November 2026 at 10:00 UTC, 13:00 in Petra; Thursday 5 November is the day
// booked, and Friday is the driver's day off.
const DAY = '2026-11-05';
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
  minutes: 60,
  meeting: { words: 'Test square', lng: 35.48, lat: 30.33 },
  dropoff: { words: 'Test camp gate', lng: 35.42, lat: 29.6 },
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
  transport: {
    service: 'routes',
    private_rides: true,
    shared_rides: false,
    routes: [ROUTE, SHORT],
    passengers: 7,
    large_bags: 4,
    small_bags: 2,
    features: ['wifi'],
  },
};
const PARTY = { passengers: 3, large_bags: 2, small_bags: 1 };

const fields = (reply: { body: Record<string, unknown> | null }) =>
  ((reply.body?.fields ?? []) as { field: string; message: string }[]).map((f) => `${f.field} ${f.message}`);

/** A language in Choice lists (it starts empty, Q88). */
async function language(owner: Browser): Promise<string> {
  const res = await owner.post('/options', { list: 'language', label: 'Test English' });
  expect(res.status).toBe(201);
  return 'test_english';
}

async function driverListing(owner: Browser, driver: Person, transport: Record<string, unknown> = {}) {
  const english = await language(owner);
  return liveListing(driver, owner, {
    ...RIDES,
    languages: [english],
    transport: { ...RIDES.transport, ...transport },
  });
}

const timesOf = async (v: Person, listing: ProviderListing, day = DAY) =>
  (await send(v, 'GET', `/bookings/times?listing=${listing.id}&day=${day}`)).body as unknown as BookingTimesView;

/** "07:00 1 null" for each pickup time of a route. */
const timesLine = (view: BookingTimesView, route: string) =>
  view.versions.find((x) => x.id === route)?.times.map((t) => `${t.time} ${t.left} ${t.closed}`) ?? [];

const bookRide = (
  v: Person,
  listing: ProviderListing,
  start_time: string,
  ride: Record<string, unknown> = PARTY,
  extra: Record<string, unknown> = {},
) =>
  send(v, 'POST', '/account/bookings', {
    listing_id: listing.id,
    version_id: ROUTE.id,
    day: DAY,
    start_time,
    ride,
    ...extra,
  });

async function paid(v: Person, id: string): Promise<BookingView> {
  expect((await pressOnPage(await payPage(v, id), 'paid')).status).toBe(303);
  return (await send(v, 'GET', `/account/bookings/${id}`)).body as unknown as BookingView;
}

/** Every half hour from 07:00 to 20:30, the driver's working hours on a Thursday. */
const HALF_HOURS = Array.from({ length: 28 }, (_, i) => {
  const m = 7 * 60 + 30 * i;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 === 0 ? '00' : '30'}`;
});

describe('the new Driver’s whole car (Stage H2)', () => {
  it('is booked on a route at a pickup time in its hours, keeps the car there and back, never twice (Q314)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const driver = await approvedProvider(api, owner, 'transport', 'driver@example.test');
    const listing = await driverListing(owner, driver);
    const sara = await visitor(api);

    // Pickups every 30 minutes in the working hours, on both routes, up to the car's passengers.
    const free = await timesOf(sara, listing);
    expect(free.max_guests).toBe(7);
    expect(free.versions.map((v) => v.id)).toEqual(['rtest01', 'rtest02']);
    expect(timesLine(free, 'rtest01')).toEqual(HALF_HOURS.map((t) => `${t} 1 null`));

    const made = await bookRide(sara, listing, '09:00');
    expect(made.status).toBe(201);
    const booked = made.body as unknown as BookingView;
    expect(booked).toMatchObject({
      status: 'paying',
      total_fils: 80000,
      guests: 3,
      price_unit: 'trip',
      version_name: null,
      meeting_point: null,
    });
    expect(booked.lines).toEqual([{ kind: 'vehicle', count: 1, price_fils: 80000, amount_fils: 80000 }]);
    // 09:00 in Petra is 06:00 UTC; the car is kept for the ride and the way back, 3 hours each.
    expect(booked.trip).toMatchObject({
      service: 'routes',
      from: 'Test airport',
      to: 'Test town',
      pickup: 'Test arrivals exit',
      dropoff: 'Test car park',
      flight: null,
      bags: 3,
      child_seats: 0,
      kept_until: '2026-11-05T12:00:00.000Z',
      ride: { kind: 'car', minutes: 180, meeting: MEETING, dropoff: DROPOFF, large_bags: 2, small_bags: 1 },
    });
    // Booked in its hours and confirmed at once (H1 sets it so).
    expect((await paid(sara, booked.id)).status).toBe('confirmed');

    // The car is out 09:00–15:00: a ride that would still be out at 09:00, or start before 15:00, is greyed.
    const after = await timesOf(sara, listing);
    expect(timesLine(after, 'rtest01')).toEqual(HALF_HOURS.map((t) => `${t} ${t < '15:00' ? '0 full' : '1 null'}`));
    // One car, whatever the route: a 2-hour ride on the short route fits at 07:00, back as this one starts, or from
    // 15:00.
    expect(timesLine(after, 'rtest02').slice(0, 3)).toEqual(['07:00 1 null', '07:30 0 full', '08:00 0 full']);
    expect(timesLine(after, 'rtest02').find((t) => t.startsWith('15:00'))).toBe('15:00 1 null');

    const lina = await visitor(api, 'second@example.test', 'Lina Test');
    expect(fields(await bookRide(lina, listing, '12:00'))).toEqual(['start_time car_taken']);
    expect(fields(await bookRide(lina, listing, '13:00', PARTY, { version_id: SHORT.id }))).toEqual([
      'start_time car_taken',
    ]);
    expect((await bookRide(lina, listing, '15:00')).status).toBe(201);
  });

  it('checks the party, the luggage, the route, the day and the time', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const driver = await approvedProvider(api, owner, 'transport', 'driver@example.test');
    const listing = await driverListing(owner, driver);
    const sara = await visitor(api);

    expect(fields(await bookRide(sara, listing, '09:00', { ...PARTY, passengers: 8 }))).toEqual([
      'ride.passengers too_many_passengers',
    ]);
    expect(fields(await bookRide(sara, listing, '09:00', { ...PARTY, passengers: 0 }))).toEqual([
      'ride.passengers number_too_small',
    ]);
    expect(fields(await bookRide(sara, listing, '09:00', { ...PARTY, large_bags: 5, small_bags: 3 }))).toEqual([
      'ride.large_bags too_many_bags',
      'ride.small_bags too_many_bags',
    ]);
    expect(fields(await bookRide(sara, listing, '09:00', PARTY, { version_id: 'nosuchroute' }))).toEqual([
      'version_id version_unavailable',
    ]);
    expect(fields(await bookRide(sara, listing, '09:15'))).toEqual(['start_time time_unavailable']);
    expect(fields(await bookRide(sara, listing, '21:00'))).toEqual(['start_time time_unavailable']);
    // Friday is the driver's day off: no pickup times.
    expect(fields(await bookRide(sara, listing, '09:00', PARTY, { day: '2026-11-06' }))).toEqual([
      'start_time time_unavailable',
    ]);
    expect(timesLine(await timesOf(sara, listing, '2026-11-06'), 'rtest01')).toEqual([]);
    // Booked up to the pickup (Q338): today at 13:00 in Petra, 12:30 has gone and 13:30 can still be booked.
    expect(fields(await bookRide(sara, listing, '12:30', PARTY, { day: '2026-11-03' }))).toEqual([
      'start_time too_late',
    ]);
    const today = await timesOf(sara, listing, '2026-11-03');
    expect(timesLine(today, 'rtest01').find((t) => t.startsWith('12:30'))).toBe('12:30 1 too_late');
    expect((await bookRide(sara, listing, '13:30', PARTY, { day: '2026-11-03' })).status).toBe(201);
    // An app made before H2 sends who's coming, not a ride; a trip, as the old transfers are booked, is refused too.
    const old = await send(sara, 'POST', '/account/bookings', {
      listing_id: listing.id,
      version_id: ROUTE.id,
      day: DAY,
      start_time: '09:00',
      guests: 3,
    });
    expect(fields(old)).toEqual(['ride value_invalid']);
    const trip = { passengers: 3, bags: 2, child_seats: 0, pickup: 'Test hotel', dropoff: 'Test town', flight: '' };
    expect(fields(await bookRide(sara, listing, '09:00', PARTY, { trip }))).toEqual(['trip value_invalid']);
  });

  it('is not booked on a route without a whole car, nor when the driver offers only seats', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const driver = await approvedProvider(api, owner, 'transport', 'driver@example.test');
    // Seats only: booked with the driver's departures (Stage H3), never as a whole car.
    const seats = await driverListing(owner, driver, { private_rides: false, shared_rides: true });
    const sara = await visitor(api);
    expect((await timesOf(sara, seats)).versions).toEqual([]);
    expect(fields(await bookRide(sara, seats, '09:00'))).toEqual(['version_id version_unavailable']);
  });

  it('keeps its points as booked when the driver moves them; new bookings get the new ones (1A)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const driver = await approvedProvider(api, owner, 'transport', 'driver@example.test');
    const listing = await driverListing(owner, driver);
    const sara = await visitor(api);
    const first = (await bookRide(sara, listing, '09:00')).body as unknown as BookingView;
    await paid(sara, first.id);

    // The driver moves the meeting point, and Petra City publishes it.
    const mine = (await send(driver, 'GET', '/account/listings')).body as unknown as { listings: ProviderListing[] };
    const current = mine.listings.find((l) => l.id === listing.id)!;
    const moved = { words: 'Test new exit', lng: 35.98, lat: 31.71 };
    const sent = (
      await send(driver, 'POST', `/account/listings/${current.type}/${current.id}`, {
        revision: current.revision,
        data: {
          ...RIDES,
          languages: ['test_english'],
          transport: { ...RIDES.transport, routes: [{ ...ROUTE, meeting: moved }, SHORT] },
        },
        send: true,
      })
    ).body as unknown as ProviderListing;
    expect((await owner.post(`/content/${sent.type}/${sent.id}/publish`, { revision: sent.revision })).status).toBe(
      200,
    );

    const kept = (await send(sara, 'GET', `/account/bookings/${first.id}`)).body as unknown as BookingView;
    expect(kept.trip?.ride?.meeting).toEqual(MEETING);
    const next = (await bookRide(sara, listing, '15:00')).body as unknown as BookingView;
    expect(next.trip?.ride?.meeting).toEqual(moved);
    expect(next.trip?.pickup).toBe('Test new exit');
  });

  it('tells the driver the route, both points with their maps, and the party; Petra City sees it too', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const driver = await approvedProvider(api, owner, 'transport', 'driver@example.test');
    const listing = await driverListing(owner, driver);
    const sara = await visitor(api);
    const booked = (await bookRide(sara, listing, '09:00')).body as unknown as BookingView;
    await paid(sara, booked.id);

    // The driver's new booking and the visitor's confirmation carry the ride; the visitor's receipt, its one price.
    const toDriver = api.mails.filter((m) => m.to === driver.email).at(-1);
    const toVisitor = api.mails.filter((m) => m.to === sara.email);
    const confirmed = toVisitor.find((m) => m.subject === `Your Petra City booking is confirmed: ${booked.code}`);
    for (const text of [toDriver?.text, confirmed?.text]) {
      expect(text).toContain('Route: Test airport to Test town');
      expect(text).toContain('Meeting point: Test arrivals exit');
      expect(text).toContain(
        'On the map: https://www.openstreetmap.org/?mlat=31.720000&mlon=35.990000#map=17/31.720000/35.990000',
      );
      expect(text).toContain('Drop-off point: Test car park');
      expect(text).toContain('3 passengers, 2 large suitcases, 1 small bag');
    }
    expect(toVisitor.at(-1)?.text).toContain('One price for the whole car: 80 JOD');
    const mine = (await send(driver, 'GET', '/account/provider/bookings')).body as unknown as ProviderBookingsView;
    expect(mine.bookings[0]?.trip).toMatchObject({
      kept_until: '2026-11-05T12:00:00.000Z',
      ride: { meeting: MEETING, dropoff: DROPOFF, large_bags: 2, small_bags: 1 },
    });
    const seen = (await owner.get(`/marketplace/bookings/${booked.id}`)).body as unknown as AdminBookingView;
    expect(seen.trip?.ride).toMatchObject({ meeting: MEETING, dropoff: DROPOFF });
  });
});
