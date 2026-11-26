import { afterEach, describe, expect, it } from 'vitest';
import type {
  BookingView,
  CheckInsView,
  PackManifest,
  ProviderBookingsView,
  ProviderListing,
  RoomNightsView,
  StayAvailabilityView,
} from '@petra-city/shared';
import { setUpOwner, startApi, stopApis } from '../testing/api.ts';
import type { Browser, TestApi } from '../testing/api.ts';
import { HOUR, approvedProvider, liveListing, payPage, pressOnPage, send, visitor } from '../testing/bookings.ts';
import type { Person } from '../testing/bookings.ts';

afterEach(stopApis);

// Places to stay booked in the app (Stage F9; Mohamad, 2026-11-26, Q230–Q237). Test values only: no real place, room,
// price or person. The test clock starts on Tuesday 3 November 2026 at 10:00 UTC, 13:00 in Petra; the stay is from
// Thursday 12 November to Saturday 14 November: 2 nights.
const IN = '2026-11-12';
const OUT = '2026-11-14';

const double = {
  id: 'doubleroom',
  name: 'Test double room',
  count: 2,
  sleeps: 2,
  max_adults: 2,
  price_fils: 48000,
  extra_beds: 1,
  extra_bed_fils: 10000,
  seasons: [{ from: '2026-11-13', to: '2026-11-20', price_fils: 60000 }],
};
const family = {
  id: 'familyroom',
  name: 'Test family room',
  count: 1,
  whole_place: true,
  bedrooms: 2,
  sleeps: 5,
  max_adults: 4,
  price_fils: 95000,
  min_nights: 2,
};

const STAY = {
  name: 'Test stay',
  description: 'A test place to stay.',
  kind: null,
  kinds: [],
  price_fils: 48000,
  price_unit: 'night',
  duration_min: null,
  booking_timing: null,
  start_times: [],
  max_guests: null,
  places: null,
  meeting_point: null,
  instant_confirm: false,
  book_until_hours: 0,
  cancellation: 'free_3d',
  stay: {
    check_in_from: '14:00',
    check_in_until: '22:00',
    check_out_until: '11:00',
    children: 'any_age',
    rooms: [double, family],
  },
};

async function stayListing(
  api: TestApi,
  owner: Browser,
  data: Record<string, unknown> = {},
): Promise<{ host: Person; listing: ProviderListing }> {
  const host = await approvedProvider(api, owner, 'accommodation', 'host@example.test');
  const listing = await liveListing(host, owner, { ...STAY, ...data });
  return { host, listing };
}

const search = async (v: Person, query: string) => {
  const reply = await send(v, 'GET', `/stays/availability?${query}`);
  expect(reply.status).toBe(200);
  return reply.body as unknown as StayAvailabilityView;
};

const bookStay = (v: Person, listing: ProviderListing, adults: number, stay: Record<string, unknown>, day = IN) =>
  send(v, 'POST', '/account/bookings', { listing_id: listing.id, day, start_time: '14:00', adults, stay });

async function paid(v: Person, id: string): Promise<BookingView> {
  expect((await pressOnPage(await payPage(v, id), 'paid')).status).toBe(303);
  return (await send(v, 'GET', `/account/bookings/${id}`)).body as unknown as BookingView;
}

const fields = (reply: { body: Record<string, unknown> | null }) =>
  ((reply.body?.fields ?? []) as { field: string; message: string }[]).map((f) => `${f.field} ${f.message}`);

describe('a place to stay booked in the app (Stage F9)', () => {
  it('finds the stays that can take the party on the dates, with the cheapest rooms (Q169, Q231, Q233)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { listing } = await stayListing(api, owner);
    const sara = await visitor(api);

    const found = await search(sara, `check_in=${IN}&nights=2&rooms=1&adults=2&ages=6`);
    expect(found).toMatchObject({ check_in: IN, check_out: OUT, nights: 2 });
    const offer = found.stays.find((s) => s.listing_id === listing.id);
    // The double room with its extra bed: the first night at 48 JOD, the second at its dates' 60 JOD.
    expect(offer).toMatchObject({
      fits: true,
      reason: null,
      mix: [{ room_id: 'doubleroom', count: 1, extra_beds: 1 }],
      total_fils: 128000,
      free_until: '2026-11-09T11:00:00.000Z',
    });
    expect(offer?.rooms).toEqual([
      {
        room_id: 'doubleroom',
        left: 2,
        stay_fils: 108000,
        nights: [
          { price_fils: 48000, nights: 1 },
          { price_fils: 60000, nights: 1 },
        ],
        extra_bed_fils: 20000,
        too_short: false,
      },
      {
        room_id: 'familyroom',
        left: 1,
        stay_fils: 190000,
        nights: [{ price_fils: 95000, nights: 2 }],
        extra_bed_fils: null,
        too_short: false,
      },
    ]);

    // One night is too short for the family room (Q235); five adults fit no room.
    const one = await search(sara, `check_in=${IN}&nights=1&rooms=1&adults=2&listing=${listing.id}`);
    expect(one.stays[0]?.rooms.map((r) => `${r.room_id} ${r.too_short}`)).toEqual([
      'doubleroom false',
      'familyroom true',
    ]);
    const crowd = await search(sara, `check_in=${IN}&nights=2&rooms=1&adults=5&listing=${listing.id}`);
    expect(crowd.stays[0]).toMatchObject({ fits: false, reason: 'full', mix: null });
    expect((await send(sara, 'GET', `/stays/availability?check_in=${IN}&nights=31&rooms=1&adults=2`)).status).toBe(400);
  });

  it('is booked with its rooms, nights and the party, and paid like any booking (Q230, Q232)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { host, listing } = await stayListing(api, owner);
    const sara = await visitor(api);

    const made = await bookStay(sara, listing, 2, {
      check_out: OUT,
      rooms: [{ room_id: 'doubleroom', count: 1, extra_beds: 1 }],
      children_ages: [6],
      arrival: '18:00',
    });
    expect(made.status).toBe(201);
    const booked = made.body as unknown as BookingView;
    expect(booked).toMatchObject({
      status: 'paying',
      day: IN,
      start_time: '14:00',
      starts_at: '2026-11-12T11:00:00.000Z',
      guests: 3,
      adults: 2,
      children: 1,
      total_fils: 128000,
      price_unit: 'night',
      cancellation: 'free_3d',
      free_until: '2026-11-09T11:00:00.000Z',
      stay: {
        check_out: OUT,
        nights: 2,
        rooms: [{ id: 'doubleroom', name: 'Test double room', count: 1, extra_beds: 1 }],
        children_ages: [6],
        cribs: 0,
        arrival: '18:00',
        check_in_until: '22:00',
        check_out_until: '11:00',
      },
    });
    expect(booked.lines).toEqual([
      { kind: 'room', count: 1, price_fils: 48000, amount_fils: 48000, label: 'Test double room', rooms: 1, nights: 1 },
      { kind: 'room', count: 1, price_fils: 60000, amount_fils: 60000, label: 'Test double room', rooms: 1, nights: 1 },
      {
        kind: 'extra_bed',
        count: 2,
        price_fils: 10000,
        amount_fils: 20000,
        label: 'Test double room',
        rooms: 1,
        nights: 2,
      },
    ]);

    // Paid: it waits for the place, at most 24 hours (Q106, Q107).
    const waiting = await paid(sara, booked.id);
    expect(waiting).toMatchObject({ status: 'waiting', reply_by: '2026-11-04T10:00:00.000Z' });
    const mail = api.mails.filter((m) => m.to === host.email).at(-1);
    expect(mail?.text).toContain('1 × Test double room with 1 extra bed, 2 adults, 1 child aged 6');
    expect(mail?.text).toContain('Expected arrival: 18:00');
    const mine = (await send(host, 'GET', '/account/provider/bookings')).body as unknown as ProviderBookingsView;
    expect(mine.bookings[0]?.stay).toMatchObject({ check_out: OUT, arrival: '18:00' });
    const receipt = api.mails.filter((m) => m.to === sara.email && m.subject.includes('receipt')).at(-1);
    expect(receipt?.text).toContain('Test double room, 1 room × 1 night × 48 JOD: 48 JOD');
    expect(receipt?.text).toContain('Full refund if cancelled 3 days or more before check-in');

    // The place's calendar counts it (canvas board 8).
    const calendar = (
      await send(host, 'GET', `/account/listings/places/${listing.id}/room-nights?from=${IN}&to=${OUT}`)
    ).body as unknown as RoomNightsView;
    expect(calendar.rooms[0]).toMatchObject({
      id: 'doubleroom',
      count: 2,
      nights: [
        { night: IN, booked: 1, kept_back: 0 },
        { night: '2026-11-13', booked: 1, kept_back: 0 },
      ],
    });
  });

  it('never gives the last room twice, and gives it back when a payment never comes (Q152 A)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { listing } = await stayListing(api, owner);
    const sara = await visitor(api);
    const lina = await visitor(api, 'second@example.test', 'Lina Test');
    const family2 = { check_out: OUT, rooms: [{ room_id: 'familyroom', count: 1 }], children_ages: [6, 9] };

    expect((await bookStay(sara, listing, 2, family2)).status).toBe(201);
    expect(fields(await bookStay(lina, listing, 2, family2))).toEqual(['stay.rooms rooms_taken']);
    const full = await search(lina, `check_in=${IN}&nights=2&rooms=1&adults=4&listing=${listing.id}`);
    expect(full.stays[0]).toMatchObject({ fits: false, reason: 'full' });
    // A stay from the second night meets it too; from the night it checks out, it is free.
    expect(fields(await bookStay(lina, listing, 2, { ...family2, check_out: '2026-11-15' }, '2026-11-13'))).toEqual([
      'stay.rooms rooms_taken',
    ]);
    expect((await bookStay(lina, listing, 2, { ...family2, check_out: '2026-11-16' }, OUT)).status).toBe(201);

    // Sara never pays: 15 minutes later her room goes back.
    api.advance(16 * 60 * 1000);
    expect((await bookStay(lina, listing, 2, family2)).status).toBe(201);
  });

  it('checks the dates, the minimum nights, the ages and that the party fits (Q221, Q232, Q235, Q237)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { listing } = await stayListing(api, owner, {
      stay: { ...STAY.stay, children: 'from_age', children_from_age: 6 },
    });
    const sara = await visitor(api);
    const room = (r: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
      check_out: OUT,
      rooms: [r],
      ...extra,
    });

    expect(
      fields(await bookStay(sara, listing, 2, room({ room_id: 'familyroom', count: 1 }, { check_out: '2026-11-13' }))),
    ).toEqual(['stay.rooms.0.room_id nights_too_few']);
    expect(
      fields(
        await bookStay(
          sara,
          listing,
          2,
          room({ room_id: 'doubleroom', count: 1, extra_beds: 1 }, { children_ages: [4] }),
        ),
      ),
    ).toEqual(['stay.children_ages children_not_welcome']);
    expect(fields(await bookStay(sara, listing, 3, room({ room_id: 'doubleroom', count: 1 })))).toEqual([
      'stay.rooms adults_too_many',
    ]);
    expect(
      fields(await bookStay(sara, listing, 2, room({ room_id: 'doubleroom', count: 1 }, { children_ages: [7] }))),
    ).toEqual(['stay.rooms beds_too_few']);
    expect(fields(await bookStay(sara, listing, 2, room({ room_id: 'doubleroom', count: 1, extra_beds: 2 })))).toEqual([
      'stay.rooms extra_beds_too_many',
    ]);
    expect(
      fields(await bookStay(sara, listing, 2, room({ room_id: 'doubleroom', count: 1 }, { check_out: IN }))),
    ).toEqual(['stay.check_out nights_invalid']);
    expect(fields(await bookStay(sara, listing, 2, room({ room_id: 'nosuchroom', count: 1 })))).toEqual([
      'stay.rooms.0.room_id version_unavailable',
    ]);
    // An app made before F9 sends who's coming, not a stay.
    const old = await send(sara, 'POST', '/account/bookings', {
      listing_id: listing.id,
      day: IN,
      start_time: '14:00',
      guests: 2,
    });
    expect(fields(old)).toEqual(['stay value_invalid']);
    // A stay has no start times.
    expect((await send(sara, 'GET', `/bookings/times?listing=${listing.id}&day=${IN}`)).status).toBe(404);
  });

  it('keeps back rooms and closed nights from the search and from bookings (Q230, B2)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { host, listing } = await stayListing(api, owner);
    const sara = await visitor(api);
    const path = `/account/listings/places/${listing.id}/room-nights`;

    // Both double rooms sold elsewhere on the second night.
    const kept = await send(host, 'POST', path, {
      room_id: 'doubleroom',
      from: '2026-11-13',
      to: '2026-11-13',
      kept_back: 2,
    });
    expect(kept.status).toBe(200);
    expect((kept.body as unknown as RoomNightsView).rooms[0]?.nights).toEqual([
      { night: '2026-11-13', booked: 0, kept_back: 2 },
    ]);
    const found = await search(sara, `check_in=${IN}&nights=2&rooms=1&adults=2&listing=${listing.id}`);
    expect(found.stays[0]?.rooms.map((r) => `${r.room_id} ${r.left}`)).toEqual(['doubleroom 0', 'familyroom 1']);
    expect(found.stays[0]?.mix).toEqual([{ room_id: 'familyroom', count: 1, extra_beds: 0 }]);
    expect(
      fields(await bookStay(sara, listing, 2, { check_out: OUT, rooms: [{ room_id: 'doubleroom', count: 1 }] })),
    ).toEqual(['stay.rooms rooms_taken']);
    expect(fields(await send(host, 'POST', path, { room_id: 'doubleroom', from: IN, to: IN, kept_back: 3 }))).toEqual([
      'kept_back number_too_big',
    ]);

    // Given back, then the whole place closed on the first night.
    await send(host, 'POST', path, { room_id: 'doubleroom', from: '2026-11-13', to: '2026-11-13', kept_back: 0 });
    await send(host, 'POST', `/account/listings/places/${listing.id}/availability`, { day: IN, status: 'sold_out' });
    const closed = await search(sara, `check_in=${IN}&nights=2&rooms=1&adults=2&listing=${listing.id}`);
    expect(closed.stays[0]).toMatchObject({ fits: false, reason: 'closed' });
    expect(
      fields(await bookStay(sara, listing, 2, { check_out: OUT, rooms: [{ room_id: 'doubleroom', count: 1 }] })),
    ).toEqual(['day day_unavailable']);
    const calendar = (await send(host, 'GET', `${path}?from=${IN}&to=${OUT}`)).body as unknown as RoomNightsView;
    expect(calendar).toMatchObject({ closed: [IN], rooms: [{ id: 'doubleroom', nights: [] }, { id: 'familyroom' }] });
    // Another provider never sees it.
    const other = await approvedProvider(api, owner, 'accommodation', 'other@example.test');
    expect((await send(other, 'GET', `${path}?from=${IN}&to=${OUT}`)).status).toBe(404);
  });

  it('is cancelled free until its own rule, and checked in on any day of the stay (Q156, Q117)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { host, listing } = await stayListing(api, owner, { instant_confirm: true });
    const sara = await visitor(api);
    const one = { check_out: OUT, rooms: [{ room_id: 'familyroom', count: 1 }] };

    // Free until 3 days before check-in: everything back.
    const first = (await bookStay(sara, listing, 2, one)).body as unknown as BookingView;
    expect((await paid(sara, first.id)).status).toBe('confirmed');
    const cancelled = await send(sara, 'POST', `/account/bookings/${first.id}/cancel`, {});
    expect(cancelled.body).toMatchObject({ status: 'cancelled', refund: 'full' });

    // Booked again, then cancelled 2 days before: nothing back.
    const second = (await bookStay(sara, listing, 2, one)).body as unknown as BookingView;
    await paid(sara, second.id);
    api.advance(7 * 24 * HOUR); // Tuesday 10 November, 13:00 in Petra.
    const late = await send(sara, 'POST', `/account/bookings/${second.id}/cancel`, {});
    expect(late.body).toMatchObject({ status: 'cancelled', refund: 'none' });

    // Checked in the second day of a stay, not after check-out.
    const third = (await bookStay(sara, listing, 2, { ...one, check_out: '2026-11-17' }, '2026-11-15'))
      .body as unknown as BookingView;
    expect(third.status).toBe('paying');
    await paid(sara, third.id);
    api.advance(6 * 24 * HOUR); // Monday 16 November, 13:00 in Petra.
    const checkIn = await send(host, 'POST', '/account/provider/check-ins', {
      check_ins: [{ code: third.code, at: '2026-11-16T10:00:00.000Z' }],
    });
    expect((checkIn.body as unknown as CheckInsView).results[0]).toMatchObject({ outcome: 'checked_in' });
  });

  it('keeps a booked room type on the listing until its stays are over', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { host, listing } = await stayListing(api, owner);
    const sara = await visitor(api);
    const booked = (await bookStay(sara, listing, 2, { check_out: OUT, rooms: [{ room_id: 'familyroom', count: 1 }] }))
      .body as unknown as BookingView;
    await paid(sara, booked.id);

    const current = (await send(host, 'GET', '/account/listings')).body as unknown as { listings: ProviderListing[] };
    const mine = current.listings.find((l) => l.id === listing.id)!;
    const without = await send(host, 'POST', `/account/listings/places/${listing.id}`, {
      revision: mine.revision,
      data: { ...STAY, stay: { ...STAY.stay, rooms: [double] } },
    });
    expect(fields(without)).toEqual(['stay.rooms room_booked']);
    // From the dashboard too.
    const record = (await owner.get(`/content/places/${listing.id}`)).body?.record as Record<string, unknown>;
    const saved = await owner.post(`/content/places/${listing.id}`, {
      revision: record.revision,
      data: {
        name: { en: 'Test stay' },
        summary: null,
        description: null,
        category: 'accommodation',
        lng: 35.44,
        lat: 30.32,
        official_url: null,
        ticket_info: null,
        recommended: false,
        source_id: null,
        source_url: null,
        verified_by: null,
        last_verified: null,
        confidence: 'needs_check',
        details: { stay: { ...STAY.stay, rooms: [{ ...double, name: { en: double.name } }] } },
      },
    });
    expect(saved.status).toBe(400);
    expect(saved.body?.fields).toEqual([{ field: 'details.stay.rooms', message: 'room_booked' }]);
  });

  it('reaches the app with its booking rules, room prices for dates and minimum nights', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { listing } = await stayListing(api, owner);
    const json = (bytes: Uint8Array | undefined) =>
      bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>) : null;
    const manifest = json(api.content.files.get('content/manifest.json')) as unknown as PackManifest;
    const entry = manifest.files.find((f) => f.name === 'places')!;
    const key = entry.url.replace(/^.*?\/(content\/v\d+\/[a-z_]+\.json)$/, '$1');
    const records = (json(api.content.files.get(key)) as { records: Record<string, unknown>[] }).records;
    expect(records.find((r) => r.id === listing.id)).toMatchObject({
      instant_confirm: false,
      book_until_hours: 0,
      cancellation: 'free_3d',
      details: {
        stay: {
          rooms: [
            {
              id: 'doubleroom',
              min_nights: null,
              seasons: [{ from: '2026-11-13', to: '2026-11-20', price_fils: 60000 }],
            },
            { id: 'familyroom', min_nights: 2, seasons: null },
          ],
        },
      },
    });
  });
});
