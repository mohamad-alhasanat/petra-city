import { afterEach, describe, expect, it } from 'vitest';
import type { PackManifest, ProviderListing } from '@petra-city/shared';
import { setUpOwner, startApi, stopApis } from '../testing/api.ts';
import type { TestApi } from '../testing/api.ts';
import { approvedProvider, liveListing, send } from '../testing/bookings.ts';

afterEach(stopApis);

// The new Driver (Stage H1; Mohamad, 2026-12-21 to 2026-12-24, Q303–Q339; design approved 2026-12-24). Test values
// only: no real business, vehicle, price or phone number; the points are invented spots inside Jordan.
const OPEN = { open: '07:00', close: '21:00' };
const WEEK = { sun: OPEN, mon: OPEN, tue: OPEN, wed: OPEN, thu: OPEN, fri: 'closed', sat: OPEN };
const ROUTE = {
  id: 'rtest01',
  from: 'Test airport',
  to: 'Test town',
  car_fils: 80000,
  seat_fils: 15000,
  minutes: 180,
  meeting: { words: 'Test arrivals exit', lng: 35.99, lat: 31.72 },
  dropoff: { words: 'Test car park', lng: 35.47, lat: 30.32 },
};
const RIDES = {
  name: 'Test Van 2020',
  description: 'Test rides between two test places.',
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
  cancellation: 'non_refundable',
  hours: { note: null, periods: [{ label: null, from: null, to: null, days: WEEK }] },
  transport: {
    service: 'routes',
    private_rides: true,
    shared_rides: true,
    routes: [ROUTE],
    passengers: 7,
    large_bags: 4,
    small_bags: 2,
    features: ['wifi'],
  },
};

const fields = (reply: { body: Record<string, unknown> | null }) =>
  ((reply.body?.fields ?? []) as { field: string; message: string }[]).map((f) => `${f.field} ${f.message}`);

/** A language in Choice lists (it starts empty, Q88). */
async function language(owner: Awaited<ReturnType<typeof setUpOwner>>): Promise<string> {
  const res = await owner.post('/options', { list: 'language', label: 'Test English' });
  expect(res.status).toBe(201);
  return 'test_english';
}

async function packRecord(api: TestApi, id: string): Promise<Record<string, unknown> | undefined> {
  const json = (bytes: Uint8Array | undefined) =>
    bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>) : null;
  const manifest = json(api.content.files.get('content/manifest.json')) as unknown as PackManifest;
  const entry = manifest.files.find((f) => f.name === 'amenities')!;
  const key = entry.url.replace(/^.*?\/(content\/v\d+\/[a-z_]+\.json)$/, '$1');
  const records = (json(api.content.files.get(key)) as { records: Record<string, unknown>[] }).records;
  return records.find((r) => r.id === id);
}

describe('the new Driver’s listing (Stage H1)', () => {
  it('is saved from its first step without a vehicle, and checked before it is sent', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const driver = await approvedProvider(api, owner, 'transport', 'driver@example.test');

    // Step 1 saved (design board 1): its rides only, no name yet.
    const first = await send(driver, 'POST', '/account/listings', {
      data: { name: '', transport: { service: 'routes', private_rides: true } },
    });
    expect(first.status).toBe(201);
    const made = first.body as unknown as ProviderListing;
    expect(made.listing.name).toBe('');
    // Any other listing still needs its name.
    expect(
      fields(
        await send(driver, 'POST', '/account/listings', { data: { name: '', transport: { service: 'not_booked' } } }),
      ),
    ).toEqual(['name text_required']);

    // Sent with a point outside Jordan, a feature not in the list and a price not in whole JOD: refused, each named.
    const wrong = {
      ...RIDES,
      languages: [],
      transport: {
        ...RIDES.transport,
        features: ['test_unknown'],
        routes: [{ ...ROUTE, car_fils: 80500, dropoff: { words: 'Test spot', lng: 36.29, lat: 33.51 } }],
      },
    };
    const refused = await send(driver, 'POST', `/account/listings/${made.type}/${made.id}`, {
      revision: made.revision,
      data: wrong,
      send: true,
    });
    expect(refused.status).toBe(400);
    expect(fields(refused)).toEqual(
      expect.arrayContaining([
        'transport.features choice_required',
        'transport.routes.0.car_fils whole_jod',
        'transport.routes.0.dropoff outside_jordan',
        'languages choice_required',
      ]),
    );
  });

  it('reaches the app with its routes and points, booked in its hours and confirmed at once, never its phone', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const english = await language(owner);
    const driver = await approvedProvider(api, owner, 'transport', 'driver@example.test');
    const listing = await liveListing(driver, owner, { ...RIDES, languages: [english] });
    const record = await packRecord(api, listing.id);
    expect(record).toMatchObject({
      name: { en: 'Test Van 2020' },
      price_fils: 80000,
      price_unit: 'trip',
      booking_timing: 'opening_hours',
      book_until_hours: 0,
      instant_confirm: true,
      cancellation: 'non_refundable',
      details: {
        transport: {
          service: 'routes',
          private_rides: true,
          shared_rides: true,
          passengers: 7,
          large_bags: 4,
          small_bags: 2,
          features: ['wifi'],
          routes: [
            {
              id: 'rtest01',
              from: { en: 'Test airport' },
              to: { en: 'Test town' },
              car_fils: 80000,
              seat_fils: 15000,
              minutes: 180,
              meeting: { words: { en: 'Test arrivals exit' }, lng: 35.99, lat: 31.72 },
              dropoff: { words: { en: 'Test car park' }, lng: 35.47, lat: 30.32 },
            },
          ],
        },
      },
    });
    expect(record).not.toHaveProperty('phone');
    expect(record).not.toHaveProperty('whatsapp');
  });

  it('leaves a trip booked the old way out of the app until its driver adds routes (Q317 A)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const english = await language(owner);
    const driver = await approvedProvider(api, owner, 'transport', 'driver@example.test');
    const old = await liveListing(driver, owner, {
      ...RIDES,
      name: 'Test transfer',
      languages: [english],
      booking_timing: 'start_times',
      start_times: ['08:00'],
      book_until_hours: 2,
      instant_confirm: true,
      transport: {
        service: 'one_way',
        from: 'Test airport',
        to: 'Test hotels',
        both_ways: false,
        drive_min: 180,
        vehicles: [
          {
            id: 'vtest01',
            name: 'Minivan',
            seats: 7,
            bags: 6,
            child_seats: 0,
            air_con: true,
            wheelchair: false,
            count: 1,
            price_fils: 60000,
          },
        ],
      },
    });
    expect(await packRecord(api, old.id)).toBeUndefined();
    // Provider Mode doesn't count it as live while it is out of the app.
    const mine = (await send(driver, 'GET', '/account/listings')).body as unknown as { listings: ProviderListing[] };
    const current = mine.listings.find((l) => l.id === old.id)!;
    expect(current).toMatchObject({ live: false, old_trip: true, state: 'live' });
    // Its driver changes it into routes and sends it; once published, it is back.
    const sent = (
      await send(driver, 'POST', `/account/listings/${old.type}/${old.id}`, {
        revision: current.revision,
        data: { ...RIDES, languages: [english] },
        send: true,
      })
    ).body as unknown as ProviderListing;
    expect((await owner.post(`/content/${sent.type}/${sent.id}/publish`, { revision: sent.revision })).status).toBe(
      200,
    );
    expect(await packRecord(api, old.id)).toMatchObject({ details: { transport: { service: 'routes' } } });
    const after = (await send(driver, 'GET', '/account/listings')).body as unknown as { listings: ProviderListing[] };
    expect(after.listings.find((l) => l.id === old.id)).toMatchObject({ live: true, old_trip: false, state: 'live' });
  });
});
