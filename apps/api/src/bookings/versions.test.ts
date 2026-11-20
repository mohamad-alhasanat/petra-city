// Booking a listing's versions with who's coming, and its cancellation rule (Stage F5; Mohamad, 2026-11-19, Q156,
// Q157, Q160, Q163, Q194–Q201). Test values only: no real business, person, price or time. The test clock starts on
// Tuesday 3 November 2026 at 10:00 UTC, 13:00 in Petra.
import { afterEach, describe, expect, it } from 'vitest';
import type { BookingTimesView, BookingView, ProviderBookingsView, ProviderListing } from '@petra-city/shared';
import { setUpOwner, startApi, stopApis } from '../testing/api.ts';
import type { Person } from '../testing/bookings.ts';
import { approvedProvider, liveListing, payPage, pressOnPage, send, visitor } from '../testing/bookings.ts';

afterEach(stopApis);

/** A morning version per person with a child price (version 1), and a private version for up to 6 (version 2). */
const VERSIONS = {
  version_name: 'Test morning',
  price_fils: 25000,
  price_unit: 'person',
  child_price_fils: 15000,
  child_age_from: 3,
  child_age_to: 11,
  max_guests: 8,
  places: 12,
  start_times: ['09:00'],
  versions: [
    {
      id: 'vtestprivate',
      name: 'Test private',
      duration_min: 180,
      price_fils: 120000,
      price_unit: 'group',
      group_size: 6,
      start_times: ['09:00', '17:00'],
      places: 2,
    },
  ],
};

async function setUp(data: Record<string, unknown> = VERSIONS) {
  const api = await startApi();
  const owner = await setUpOwner(api);
  const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
  const live = await liveListing(host, owner, data);
  const guest = await visitor(api);
  return { api, owner, host, live, guest };
}

/** Books and pays in the sandbox; the booking as its visitor sees it, or the refusal. */
async function bookAndPay(v: Person, listing: ProviderListing, body: Record<string, unknown>) {
  const made = await send(v, 'POST', '/account/bookings', { listing_id: listing.id, day: '2026-11-05', ...body });
  if (made.status !== 201) return made;
  const id = String(made.body?.id);
  expect((await pressOnPage(await payPage(v, id), 'paid')).status).toBe(303);
  return { ...made, body: (await send(v, 'GET', `/account/bookings/${id}`)).body };
}

describe('booking versions with who is coming (Stage F5)', () => {
  it("shows each version's times and places, and prices adults, children and free infants (Q157, Q197, Q199)", async () => {
    const { host, live, guest } = await setUp();
    const times = (await send(guest, 'GET', `/bookings/times?listing=${live.id}&day=2026-11-05`))
      .body as unknown as BookingTimesView;
    expect(times.versions).toEqual([
      { id: null, times: [{ time: '09:00', left: 12, closed: null }] },
      {
        id: 'vtestprivate',
        times: [
          { time: '09:00', left: 2, closed: null },
          { time: '17:00', left: 2, closed: null },
        ],
      },
    ]);

    const made = await bookAndPay(guest, live, { start_time: '09:00', adults: 2, children: 1, infants: 1 });
    expect(made.status).toBe(201);
    expect(made.body).toMatchObject({
      version_name: 'Test morning',
      adults: 2,
      children: 1,
      infants: 1,
      guests: 4,
      total_fils: 65000,
      lines: [
        { kind: 'adult', count: 2, price_fils: 25000, amount_fils: 50000 },
        { kind: 'child', count: 1, price_fils: 15000, amount_fils: 15000 },
        { kind: 'infant', count: 1, price_fils: 0, amount_fils: 0 },
      ],
      cancellation: 'free_24h',
      // 24 hours before 09:00 in Petra on 5 November.
      free_until: '2026-11-04T06:00:00.000Z',
    });
    // Everyone uses a place, infants too.
    const after = (await send(guest, 'GET', `/bookings/times?listing=${live.id}&day=2026-11-05`))
      .body as unknown as BookingTimesView;
    expect(after.versions[0]?.times[0]?.left).toBe(8);

    // The provider sees the version and who's coming.
    const theirs = (await send(host, 'GET', '/account/provider/bookings')).body as unknown as ProviderBookingsView;
    expect(theirs.bookings[0]).toMatchObject({ version_name: 'Test morning', adults: 2, children: 1, infants: 1 });
  });

  it('charges a group once, takes one place, and keeps it to its size (Q160, Q195, Q196)', async () => {
    const { live, guest } = await setUp();
    const group = { start_time: '17:00', version_id: 'vtestprivate' };
    const made = await bookAndPay(guest, live, { ...group, adults: 4, children: 2 });
    expect(made.body).toMatchObject({
      version_name: 'Test private',
      total_fils: 120000,
      lines: [{ kind: 'group', count: 1, price_fils: 120000, amount_fils: 120000 }],
    });
    const times = (await send(guest, 'GET', `/bookings/times?listing=${live.id}&day=2026-11-05`))
      .body as unknown as BookingTimesView;
    expect(times.versions[1]?.times).toEqual([
      { time: '09:00', left: 2, closed: null },
      { time: '17:00', left: 1, closed: null },
    ]);
    expect((await bookAndPay(guest, live, { ...group, adults: 6, children: 1 })).body?.fields).toEqual([
      { field: 'adults', message: 'group_too_big' },
    ]);
    // The other place at 17:00 goes, then none is left.
    expect((await bookAndPay(guest, live, { ...group, adults: 1 })).status).toBe(201);
    expect((await bookAndPay(guest, live, { ...group, adults: 1 })).body?.fields).toEqual([
      { field: 'adults', message: 'places_left' },
    ]);
  });

  it('needs an adult, a version that exists, and keeps a booking to its most', async () => {
    const { live, guest } = await setUp();
    expect((await bookAndPay(guest, live, { start_time: '09:00', adults: 0, children: 2 })).status).toBe(400);
    expect((await bookAndPay(guest, live, { start_time: '09:00', adults: 9 })).body?.fields).toEqual([
      { field: 'adults', message: 'too_many_guests' },
    ]);
    expect(
      (await bookAndPay(guest, live, { start_time: '09:00', version_id: 'vnosuch', adults: 1 })).body?.fields,
    ).toEqual([{ field: 'version_id', message: 'version_unavailable' }]);
    // A version's own start times only.
    expect((await bookAndPay(guest, live, { start_time: '17:00', adults: 1 })).body?.fields).toEqual([
      { field: 'start_time', message: 'time_unavailable' },
    ]);
    // An app made before F5 books the first version with its guests, as adults.
    const old = await bookAndPay(guest, live, { start_time: '09:00', guests: 2 });
    expect(old.body).toMatchObject({ version_name: 'Test morning', adults: 2, children: 0, total_fils: 50000 });
  });

  it("refunds by the listing's rule: nothing for a non-refundable booking, everything when the provider cancels (Q156)", async () => {
    const { host, live, guest } = await setUp({ ...VERSIONS, cancellation: 'non_refundable' });
    const first = (await bookAndPay(guest, live, { start_time: '09:00', adults: 1 })).body as unknown as BookingView;
    expect(first).toMatchObject({ cancellation: 'non_refundable', free_until: null });
    const cancelled = await send(guest, 'POST', `/account/bookings/${first.id}/cancel`, {});
    expect(cancelled.body).toMatchObject({ status: 'cancelled', refund: 'none' });

    const second = (await bookAndPay(guest, live, { start_time: '09:00', adults: 1 })).body as unknown as BookingView;
    await send(host, 'POST', `/account/provider/bookings/${second.id}/confirm`, {});
    const byProvider = await send(host, 'POST', `/account/provider/bookings/${second.id}/cancel`, {
      reason: 'Test reason: closed that day.',
    });
    expect(byProvider.status).toBe(200);
    expect((await send(guest, 'GET', `/account/bookings/${second.id}`)).body).toMatchObject({
      status: 'cancelled',
      refund: 'full',
    });
  });
});
