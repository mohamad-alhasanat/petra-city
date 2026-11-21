import { afterEach, describe, expect, it } from 'vitest';
import type {
  BookingTimesView,
  BookingView,
  PackManifest,
  ProviderBookingsView,
  ProviderListing,
} from '@petra-city/shared';
import { setUpOwner, startApi, stopApis } from '../testing/api.ts';
import type { Browser, TestApi } from '../testing/api.ts';
import { approvedProvider, liveListing, payPage, pressOnPage, send, visitor } from '../testing/bookings.ts';
import type { Person } from '../testing/bookings.ts';

afterEach(stopApis);

// Transport booked in the app (Stage F7; Mohamad, 2026-11-21, Q212–Q219). Test values only: no real business,
// vehicle, place, price, flight or phone number. The test clock starts on Tuesday 3 November 2026 at 10:00 UTC, 13:00
// in Petra; Thursday 5 November is the day booked.
const DAY = '2026-11-05';

const minivan = {
  id: 'vminivan01',
  name: 'Minivan',
  seats: 7,
  bags: 6,
  child_seats: 2,
  air_con: true,
  wheelchair: false,
  count: 1,
  price_fils: 60000,
};

const TRIP = {
  name: 'Test transfer',
  description: 'A test transfer between two test places.',
  phone: '+000 00 000 0000',
  kind: null,
  kinds: [],
  price_fils: null,
  price_unit: null,
  booking_timing: 'start_times',
  start_times: ['08:00', '14:00', '20:00'],
  book_until_hours: 2,
  instant_confirm: true,
  cancellation: 'free_24h',
  transport: {
    service: 'one_way',
    from: 'Test airport',
    to: 'Test hotels',
    both_ways: true,
    drive_min: 180,
    vehicles: [minivan],
  },
};

const RIDE = { passengers: 5, bags: 4, child_seats: 1, pickup: 'Terminal 1', dropoff: 'Test hotel', flight: 'rj 183' };

async function driverListing(
  api: TestApi,
  owner: Browser,
  transport: Record<string, unknown> = {},
  data: Record<string, unknown> = {},
): Promise<{ driver: Person; listing: ProviderListing }> {
  const driver = await approvedProvider(api, owner, 'transport', 'driver@example.test');
  const listing = await liveListing(driver, owner, {
    ...TRIP,
    ...data,
    transport: { ...TRIP.transport, ...transport },
  });
  return { driver, listing };
}

const timesOf = async (v: Person, listing: ProviderListing, query = '') =>
  (await send(v, 'GET', `/bookings/times?listing=${listing.id}&day=${DAY}${query}`))
    .body as unknown as BookingTimesView;

const bookTrip = (v: Person, listing: ProviderListing, start_time: string, trip: Record<string, unknown> = RIDE) =>
  send(v, 'POST', '/account/bookings', { listing_id: listing.id, version_id: minivan.id, day: DAY, start_time, trip });

async function paid(v: Person, id: string): Promise<BookingView> {
  expect((await pressOnPage(await payPage(v, id), 'paid')).status).toBe(303);
  return (await send(v, 'GET', `/account/bookings/${id}`)).body as unknown as BookingView;
}

const fields = (reply: { body: Record<string, unknown> | null }) =>
  ((reply.body?.fields ?? []) as { field: string; message: string }[]).map((f) => `${f.field} ${f.message}`);

describe('a transport trip booked in the app (Stage F7)', () => {
  it('is booked with a vehicle, kept there and back, and never booked twice (Q212, Q216)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { listing } = await driverListing(api, owner);
    const sara = await visitor(api);

    const free = await timesOf(sara, listing);
    expect(free.max_guests).toBe(7);
    expect(free.versions[0]?.times.map((t) => `${t.time} ${t.left}`)).toEqual(['08:00 1', '14:00 1', '20:00 1']);

    const made = await bookTrip(sara, listing, '08:00');
    expect(made.status).toBe(201);
    const booked = made.body as unknown as BookingView;
    expect(booked).toMatchObject({ status: 'paying', total_fils: 60000, guests: 5, version_name: 'Minivan' });
    expect(booked.lines).toEqual([{ kind: 'vehicle', count: 1, price_fils: 60000, amount_fils: 60000 }]);
    // 08:00 in Petra is 05:00 UTC; 3 hours there and 3 back.
    expect(booked.trip).toMatchObject({
      service: 'one_way',
      direction: 'out',
      from: 'Test airport',
      to: 'Test hotels',
      pickup: 'Terminal 1',
      dropoff: 'Test hotel',
      flight: 'RJ 183',
      bags: 4,
      child_seats: 1,
      kept_until: '2026-11-05T11:00:00.000Z',
    });
    expect((await paid(sara, booked.id)).status).toBe('confirmed');

    // The minivan is out 08:00–14:00: 08:00 is full; back at 14:00, free again.
    const after = await timesOf(sara, listing);
    expect(after.versions[0]?.times.map((t) => `${t.time} ${t.left} ${t.closed}`)).toEqual([
      '08:00 0 full',
      '14:00 1 null',
      '20:00 1 null',
    ]);
    const lina = await visitor(api, 'second@example.test', 'Lina Test');
    expect(fields(await bookTrip(lina, listing, '08:00'))).toEqual(['start_time vehicle_taken']);
    expect((await bookTrip(lina, listing, '14:00')).status).toBe(201);
  });

  it('runs the other way when it runs both ways, and asks only what the vehicle gives (Q214, Q218)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { listing } = await driverListing(api, owner);
    const sara = await visitor(api);

    const back = await bookTrip(sara, listing, '20:00', { ...RIDE, direction: 'back', flight: '' });
    expect(back.status).toBe(201);
    expect((back.body as unknown as BookingView).trip).toMatchObject({
      direction: 'back',
      from: 'Test hotels',
      to: 'Test airport',
      flight: null,
    });
    expect(fields(await bookTrip(sara, listing, '08:00', { ...RIDE, passengers: 8 }))).toEqual([
      'trip.passengers too_many_passengers',
    ]);
    expect(fields(await bookTrip(sara, listing, '08:00', { ...RIDE, child_seats: 3 }))).toEqual([
      'trip.child_seats too_many_child_seats',
    ]);
    expect(fields(await bookTrip(sara, listing, '08:00', { ...RIDE, dropoff: '' }))).toEqual([
      'trip.dropoff text_required',
    ]);
    expect(fields(await bookTrip(sara, listing, '08:00', { ...RIDE, pickup: 'Call me on 0790000000' }))).toEqual([
      'trip.pickup contact_in_text',
    ]);
    expect(fields(await bookTrip(sara, listing, '09:00'))).toEqual(['start_time time_unavailable']);
    // An app made before F7 sends who's coming, not a trip.
    const old = await send(sara, 'POST', '/account/bookings', {
      listing_id: listing.id,
      day: DAY,
      start_time: '08:00',
      guests: 2,
    });
    expect(fields(old)).toEqual(['trip value_invalid']);
  });

  it('by the hour: the visitor picks the hours, from the fewest to 12, and pays them (Q217)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { listing } = await driverListing(api, owner, {
      service: 'by_hour',
      from: null,
      to: null,
      both_ways: null,
      drive_min: null,
      area: 'Test village',
      min_hours: 2,
      vehicles: [{ ...minivan, price_fils: 15000 }],
    });
    const sara = await visitor(api);
    const trip = { passengers: 2, pickup: 'Test hotel', hours: 4 };

    expect(fields(await bookTrip(sara, listing, '08:00', { ...trip, hours: 1 }))).toEqual([
      'trip.hours hours_out_of_range',
    ]);
    const made = await bookTrip(sara, listing, '08:00', trip);
    expect(made.status).toBe(201);
    const booked = made.body as unknown as BookingView;
    expect(booked).toMatchObject({ total_fils: 60000, price_unit: 'hour' });
    expect(booked.trip).toMatchObject({ service: 'by_hour', from: 'Test village', to: null, hours: 4, dropoff: null });
    // Kept for its 4 hours: 08:00–12:00 in Petra.
    expect(booked.trip?.kept_until).toBe('2026-11-05T09:00:00.000Z');
    // A 6-hour trip from 08:00 would meet it; at 14:00 it is back.
    const times = await timesOf(sara, listing, '&hours=6');
    expect(times.versions[0]?.times.map((t) => `${t.time} ${t.left}`)).toEqual(['08:00 0', '14:00 1', '20:00 1']);
  });

  it('a return the same day: the time back once the visitor has arrived (Q212)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { listing } = await driverListing(api, owner, { service: 'return', both_ways: null, drive_min: 120 });
    const sara = await visitor(api);

    expect(fields(await bookTrip(sara, listing, '08:00'))).toEqual(['trip.back_time time_required']);
    // Not before 10:00 (08:00 + 2 hours): its times back are 14:00 and 20:00.
    const back = await timesOf(sara, listing, '&out=08:00');
    expect(back.versions[0]?.times.map((t) => t.time)).toEqual(['14:00', '20:00']);
    const made = await bookTrip(sara, listing, '08:00', { ...RIDE, back_time: '14:00' });
    expect(made.status).toBe(201);
    // Kept from 08:00 until the drive back ends: 14:00 + 2 hours = 16:00 in Petra.
    expect((made.body as unknown as BookingView).trip).toMatchObject({
      service: 'return',
      back_time: '14:00',
      kept_until: '2026-11-05T13:00:00.000Z',
    });
  });

  it('reaches the app with its trip, vehicles and booking rules, never the driver’s phone (Q89)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { listing } = await driverListing(api, owner);
    const json = (bytes: Uint8Array | undefined) =>
      bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>) : null;
    const manifest = json(api.content.files.get('content/manifest.json')) as unknown as PackManifest;
    const entry = manifest.files.find((f) => f.name === 'amenities')!;
    const key = entry.url.replace(/^.*?\/(content\/v\d+\/[a-z_]+\.json)$/, '$1');
    const records = (json(api.content.files.get(key)) as { records: Record<string, unknown>[] }).records;
    const record = records.find((r) => r.id === listing.id);
    expect(record).toMatchObject({
      price_fils: 60000,
      price_unit: 'trip',
      booking_timing: 'start_times',
      start_times: ['08:00', '14:00', '20:00'],
      book_until_hours: 2,
      instant_confirm: true,
      cancellation: 'free_24h',
      details: {
        transport: { service: 'one_way', both_ways: true, drive_min: 180, vehicles: [{ id: minivan.id, seats: 7 }] },
      },
    });
    expect(record).not.toHaveProperty('phone');
    expect(record).not.toHaveProperty('whatsapp');
  });

  it('is not booked when it is not booked in the app, nor by a business out of the app (Q213)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { listing } = await driverListing(
      api,
      owner,
      { service: 'not_booked', from: null, to: null, both_ways: null, drive_min: null, vehicles: [] },
      { price_fils: 10000, price_unit: 'trip' },
    );
    const sara = await visitor(api);
    expect((await send(sara, 'GET', `/bookings/times?listing=${listing.id}&day=${DAY}`)).status).toBe(404);
    expect((await bookTrip(sara, listing, '08:00')).status).toBe(404);
  });

  it('tells the driver the trip, and forgets the visitor’s words when they delete their account', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { driver, listing } = await driverListing(api, owner);
    const sara = await visitor(api);
    const booked = (await bookTrip(sara, listing, '08:00')).body as unknown as BookingView;
    await paid(sara, booked.id);

    const mail = api.mails.filter((m) => m.to === driver.email).at(-1);
    expect(mail?.text).toContain('Pickup: Terminal 1');
    expect(mail?.text).toContain('Flight: RJ 183');
    expect(mail?.text).toContain('5 passengers, 4 bags, 1 child seat');
    const mine = (await send(driver, 'GET', '/account/provider/bookings')).body as unknown as ProviderBookingsView;
    expect(mine.bookings[0]?.trip).toMatchObject({ pickup: 'Terminal 1', kept_until: '2026-11-05T11:00:00.000Z' });

    expect((await send(sara, 'POST', '/account/delete', { password: 'visitor-pass-1' })).status).toBe(204);
    const kept = (await api.db('bookings').where({ id: booked.id }).first('trip', 'account_id')) as {
      trip: string;
      account_id: string | null;
    };
    expect(kept.account_id).toBeNull();
    expect(JSON.parse(kept.trip)).toMatchObject({ pickup: null, dropoff: null, flight: null, bags: 4 });
  });
});
