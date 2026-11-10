import { afterEach, describe, expect, it } from 'vitest';
import { BOOKING_CODE_PATTERN } from '@petra-city/shared';
import type {
  BookingTimesView,
  BookingView,
  MyBookingsView,
  NotificationsView,
  ProviderCategory,
  ProviderListing,
} from '@petra-city/shared';
import type { Browser, TestApi } from '../testing/api.ts';
import { TEST_BOOKING, setUpOwner, startApi, stopApis, testWebp, verifiedVisitor } from '../testing/api.ts';

afterEach(stopApis);

// Test values only: no real business, person, place, price or phone number. The test clock starts on Tuesday
// 3 November 2026 at 10:00 UTC, 13:00 in Petra.
const HOUR = 60 * 60 * 1000;

interface Person {
  auth: Record<string, string>;
  app: Browser;
  email: string;
}

async function approvedProvider(api: TestApi, owner: Browser, category: ProviderCategory, email: string) {
  const app = api.browser();
  const { auth } = await verifiedVisitor(api, { name: 'Provider Test', email, password: 'provider-pass-1' });
  await app.send(
    'POST',
    '/account/provider',
    {
      category,
      business_name: 'Test Experiences',
      phone: '+000 00 000 0000',
      whatsapp: '',
      description: 'Test description of the service.',
      location: 'Test village, Petra District',
      accept_agreement: true,
    },
    auth,
  );
  const items = (await owner.get('/providers')).body?.items as {
    id: string;
    submitted_at: string;
    account_email: string;
  }[];
  const item = items.find((i) => i.account_email === email)!;
  await owner.post(`/providers/${item.id}/approve`, { submitted_at: item.submitted_at });
  return { app, auth, email };
}

async function visitor(api: TestApi, email = 'guest@example.test'): Promise<Person> {
  const app = api.browser();
  const { auth } = await verifiedVisitor(api, { name: 'Sara Test', email, password: 'visitor-pass-1' });
  return { app, auth, email };
}

const send = (p: Person, method: 'GET' | 'POST', path: string, body?: unknown) =>
  p.app.send(method, path, body, p.auth);
const inbox = async (p: Person) =>
  ((await send(p, 'GET', '/account/notifications')).body as unknown as NotificationsView).items;

const LISTING = {
  name: 'Test Listing',
  description: 'Test description.',
  phone: '+000 00 000 0000',
  price_fils: 12500,
  price_unit: 'person',
  kind: 'cooking',
  duration_min: 90,
  ...TEST_BOOKING,
};

/** A listing written, given its 3 photos, sent for review and published by the owner. */
async function liveListing(p: Person, owner: Browser, data: Record<string, unknown> = {}): Promise<ProviderListing> {
  const listing = { ...LISTING, ...data };
  let made = (await send(p, 'POST', '/account/listings', { data: listing })).body as unknown as ProviderListing;
  for (const seed of [1, 2, 3]) {
    const res = await fetch(`${p.app.base}/api/account/listings/${made.type}/${made.id}/photos?width=800&height=600`, {
      method: 'POST',
      headers: { 'content-type': 'image/webp', ...p.auth },
      body: testWebp(seed),
    });
    made = (await res.json()) as ProviderListing;
  }
  const sent = (
    await send(p, 'POST', `/account/listings/${made.type}/${made.id}`, {
      revision: made.revision,
      data: listing,
      send: true,
    })
  ).body as unknown as ProviderListing;
  const published = await owner.post(`/content/activities/${sent.id}/publish`, { revision: sent.revision });
  expect(published.status).toBe(200);
  return sent;
}

const book = (v: Person, listing: ProviderListing, day: string, start_time: string, guests: number) =>
  send(v, 'POST', '/account/bookings', { listing_id: listing.id, day, start_time, guests });
const times = async (v: Person, listing: ProviderListing, day: string) =>
  (await send(v, 'GET', `/bookings/times?listing=${listing.id}&day=${day}`)).body as unknown as BookingTimesView;

describe('bookings (C2.1)', () => {
  it('are switched off for real visitors until payments (Q109)', async () => {
    const api = await startApi({ bookings: false });
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const listing = await liveListing(host, owner);
    const guest = await visitor(api);
    expect((await guest.app.get('/bookings/open')).body).toEqual({ open: false });
    expect((await book(guest, listing, '2026-11-04', '18:30', 2)).body).toMatchObject({ error: 'bookings_closed' });
    expect((await send(guest, 'GET', `/bookings/times?listing=${listing.id}&day=2026-11-04`)).status).toBe(403);
  });

  it('take a day, a start time and guests, keep the price as booked, and never oversell the places (Q111, Q112)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const listing = await liveListing(host, owner);
    const guest = await visitor(api);
    expect((await guest.app.get('/bookings/open')).body).toEqual({ open: true });
    expect(await times(guest, listing, '2026-11-04')).toEqual({
      day: '2026-11-04',
      day_closed: false,
      times: [{ time: '18:30', left: 4, closed: null }],
      max_guests: 10,
    });

    // The provider confirms within 24 hours, or until the start if sooner (Q106).
    const made = await book(guest, listing, '2026-11-04', '18:30', 2);
    expect(made.status).toBe(201);
    const booking = made.body as unknown as BookingView;
    expect(booking).toMatchObject({
      status: 'waiting',
      listing_name: 'Test Listing',
      provider_name: 'Test Experiences',
      day: '2026-11-04',
      start_time: '18:30',
      starts_at: '2026-11-04T15:30:00.000Z',
      guests: 2,
      price_fils: 12500,
      price_unit: 'person',
      total_fils: 25000,
      meeting_point: 'Test meeting point.',
      lng: TEST_BOOKING.lng,
      lat: TEST_BOOKING.lat,
      instant: false,
      reply_by: '2026-11-04T10:00:00.000Z',
    });
    expect(booking.code).toMatch(BOOKING_CODE_PATTERN);
    // Petra City's 20% and the provider's 80%, in fils.
    expect(await api.db('bookings').where({ id: booking.id }).first('commission_fils', 'provider_fils')).toEqual({
      commission_fils: 5000,
      provider_fils: 20000,
    });
    // Both are told, in the app and by email.
    expect((await inbox(guest))[0]).toMatchObject({
      kind: 'booking_waiting',
      target_type: 'booking',
      target_id: booking.id,
    });
    expect((await inbox(host))[0]).toMatchObject({
      kind: 'booking_request',
      target_type: 'booking',
      target_id: booking.id,
    });
    expect(api.mails.map((m) => m.subject)).toEqual(
      expect.arrayContaining([
        `Your Petra City booking is waiting for the provider: ${booking.code}`,
        `A booking to confirm on Petra City: ${booking.code}`,
      ]),
    );

    // 2 of 4 places left: 3 more guests are refused, 2 more fill the time.
    expect((await times(guest, listing, '2026-11-04')).times).toEqual([{ time: '18:30', left: 2, closed: null }]);
    expect((await book(guest, listing, '2026-11-04', '18:30', 3)).body?.fields).toEqual([
      { field: 'guests', message: 'places_left' },
    ]);
    expect((await book(guest, listing, '2026-11-04', '18:30', 2)).status).toBe(201);
    expect((await times(guest, listing, '2026-11-04')).times).toEqual([{ time: '18:30', left: 0, closed: 'full' }]);
    // Another day has its own places.
    expect((await times(guest, listing, '2026-11-05')).times).toEqual([{ time: '18:30', left: 4, closed: null }]);
  });

  it('follow the listing’s rules and calendar', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const listing = await liveListing(host, owner);
    const guest = await visitor(api);
    // From today to a year ahead (Q114); not a day the provider marked (B2).
    expect((await book(guest, listing, '2026-11-02', '18:30', 2)).body?.fields).toEqual([
      { field: 'day', message: 'day_unavailable' },
    ]);
    expect((await book(guest, listing, '2027-11-04', '18:30', 2)).body?.fields).toEqual([
      { field: 'day', message: 'day_unavailable' },
    ]);
    expect((await book(guest, listing, '2027-11-03', '18:30', 2)).status).toBe(201);
    await send(host, 'POST', `/account/listings/activities/${listing.id}/availability`, {
      day: '2026-11-05',
      status: 'sold_out',
    });
    expect(await times(guest, listing, '2026-11-05')).toMatchObject({ day_closed: true, times: [] });
    expect((await book(guest, listing, '2026-11-05', '18:30', 2)).body?.fields).toEqual([
      { field: 'day', message: 'day_unavailable' },
    ]);
    // One of its start times, not later than "book until" (2 hours before), at most its most guests.
    expect((await book(guest, listing, '2026-11-04', '10:00', 2)).body?.fields).toEqual([
      { field: 'start_time', message: 'time_unavailable' },
    ]);
    expect((await book(guest, listing, '2026-11-04', '18:30', 11)).body?.fields).toEqual([
      { field: 'guests', message: 'too_many_guests' },
    ]);
    expect((await book(guest, listing, '2026-11-04', '18:30', 0)).status).toBe(400);
    api.advance(4 * HOUR); // 17:00 in Petra: 18:30 today is 1.5 hours away.
    expect((await times(guest, listing, '2026-11-03')).times).toEqual([{ time: '18:30', left: 4, closed: 'too_late' }]);
    expect((await book(guest, listing, '2026-11-03', '18:30', 2)).body?.fields).toEqual([
      { field: 'start_time', message: 'too_late' },
    ]);
    // A listing without booking rules, or not in the app, cannot be booked.
    expect((await book(guest, { ...listing, id: '01KTEST0000000000000000000' }, '2026-11-04', '18:30', 2)).status).toBe(
      404,
    );
  });

  it('in the opening hours: a start every 30 minutes, ending by closing, with places per day (Q113)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const week = { open: '09:00', close: '12:00' };
    const hours = {
      periods: [
        {
          label: null,
          from: null,
          to: null,
          days: { mon: week, tue: week, wed: week, thu: week, fri: 'closed', sat: week, sun: week },
        },
      ],
      note: null,
    };
    const listing = await liveListing(host, owner, { booking_timing: 'opening_hours', start_times: [], hours });
    const guest = await visitor(api);
    // Wednesday 4 November: 90 minutes long, so the last start is 10:30.
    expect((await times(guest, listing, '2026-11-04')).times.map((t) => t.time)).toEqual([
      '09:00',
      '09:30',
      '10:00',
      '10:30',
    ]);
    expect(await times(guest, listing, '2026-11-06')).toMatchObject({ day_closed: false, times: [] }); // Friday: closed
    expect((await book(guest, listing, '2026-11-04', '09:00', 3)).status).toBe(201);
    // 4 places for the whole day: 1 left at every start.
    expect((await times(guest, listing, '2026-11-04')).times.every((t) => t.left === 1)).toBe(true);
    expect((await book(guest, listing, '2026-11-04', '10:30', 2)).body?.fields).toEqual([
      { field: 'guests', message: 'places_left' },
    ]);
  });

  it('are confirmed at once when the listing says "Confirm instantly" (Q106), and listed next first', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const listing = await liveListing(host, owner, { instant_confirm: true, price_unit: 'group' });
    const guest = await visitor(api);
    const later = (await book(guest, listing, '2026-11-10', '18:30', 3)).body as unknown as BookingView;
    const sooner = (await book(guest, listing, '2026-11-04', '18:30', 3)).body as unknown as BookingView;
    // Per group: the price once (Q111).
    expect(sooner).toMatchObject({ status: 'confirmed', instant: true, reply_by: null, total_fils: 12500 });
    expect((await inbox(guest))[0]).toMatchObject({ kind: 'booking_confirmed', target_id: sooner.id });
    expect((await inbox(host))[0]).toMatchObject({ kind: 'booking_new', target_id: sooner.id });
    expect(api.mails.map((m) => m.subject)).toEqual(
      expect.arrayContaining([
        `Your Petra City booking is confirmed: ${sooner.code}`,
        `New booking on Petra City: ${sooner.code}`,
      ]),
    );
    api.advance(10 * 24 * HOUR);
    const next = (await book(guest, listing, '2026-11-20', '18:30', 1)).body as unknown as BookingView;
    const mine = ((await send(guest, 'GET', '/account/bookings')).body as unknown as MyBookingsView).bookings;
    expect(mine.map((b) => b.id)).toEqual([next.id, later.id, sooner.id]);
    expect((await send(guest, 'GET', `/account/bookings/${next.id}`)).body).toMatchObject({ id: next.id });
    const other = await visitor(api, 'other@example.test');
    expect((await send(other, 'GET', `/account/bookings/${next.id}`)).status).toBe(404);
  });

  it('can be cancelled by the visitor, with a full refund only 24 hours or more before (Q79)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const listing = await liveListing(host, owner, { instant_confirm: true });
    const guest = await visitor(api);
    const early = (await book(guest, listing, '2026-11-06', '18:30', 2)).body as unknown as BookingView;
    const late = (await book(guest, listing, '2026-11-04', '18:30', 2)).body as unknown as BookingView;
    const cancelled = await send(guest, 'POST', `/account/bookings/${early.id}/cancel`, {});
    expect(cancelled.body).toMatchObject({ status: 'cancelled', cancelled_by: 'visitor', refund: 'full' });
    expect((await inbox(host))[0]).toMatchObject({ kind: 'booking_visitor_cancelled', target_id: early.id });
    expect(api.mails.map((m) => m.subject)).toEqual(
      expect.arrayContaining([
        `Your Petra City booking is cancelled: ${early.code}`,
        `A booking was cancelled on Petra City: ${early.code}`,
      ]),
    );
    expect((await send(guest, 'POST', `/account/bookings/${early.id}/cancel`, {})).status).toBe(409);
    // 15:30 UTC tomorrow, from 08:00 UTC tomorrow: 7.5 hours before, no refund. Its places are free again.
    api.advance(22 * HOUR);
    expect((await send(guest, 'POST', `/account/bookings/${late.id}/cancel`, {})).body).toMatchObject({
      refund: 'none',
    });
    expect((await times(guest, listing, '2026-11-04')).times[0]).toMatchObject({ left: 4 });
    const other = await visitor(api, 'other@example.test');
    expect((await send(other, 'POST', `/account/bookings/${late.id}/cancel`, {})).status).toBe(404);
  });

  it('expire when the provider does not answer in time (Q107)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const listing = await liveListing(host, owner);
    const guest = await visitor(api);
    const waiting = (await book(guest, listing, '2026-11-06', '18:30', 2)).body as unknown as BookingView;
    api.advance(23 * HOUR);
    expect((await send(guest, 'GET', `/account/bookings/${waiting.id}`)).body).toMatchObject({ status: 'waiting' });
    api.advance(2 * HOUR);
    expect((await send(guest, 'GET', `/account/bookings/${waiting.id}`)).body).toMatchObject({
      status: 'expired',
      refund: 'full',
    });
    expect((await inbox(guest))[0]).toMatchObject({ kind: 'booking_expired', target_id: waiting.id });
    expect((await inbox(host))[0]).toMatchObject({ kind: 'booking_missed', target_id: waiting.id });
    expect(api.mails.map((m) => m.subject)).toEqual(
      expect.arrayContaining([
        `Your Petra City booking was not confirmed: ${waiting.code}`,
        `A booking was not confirmed in time: ${waiting.code}`,
      ]),
    );
    expect((await times(guest, listing, '2026-11-06')).times[0]).toMatchObject({ left: 4 });
  });

  it('are cancelled when their listing leaves Petra City, and keep their record', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const listing = await liveListing(host, owner, { instant_confirm: true });
    const guest = await visitor(api);
    const booking = (await book(guest, listing, '2026-11-06', '18:30', 2)).body as unknown as BookingView;
    const record = (await owner.get(`/content/activities/${listing.id}`)).body?.record as { revision: number };
    expect((await owner.post(`/content/activities/${listing.id}/delete`, { revision: record.revision })).status).toBe(
      200,
    );
    expect((await send(guest, 'GET', `/account/bookings/${booking.id}`)).body).toMatchObject({
      status: 'cancelled',
      cancelled_by: 'petra_city',
      refund: 'full',
      listing_id: null,
      listing_name: 'Test Listing',
      code: booking.code,
    });
    expect((await inbox(guest))[0]).toMatchObject({ kind: 'booking_cancelled', target_id: booking.id });
    expect(api.mails.at(-1)).toMatchObject({
      to: guest.email,
      subject: `Your Petra City booking is cancelled: ${booking.code}`,
      text: expect.stringContaining('no longer on Petra City'),
    });
  });

  it('stay without the visitor who deletes their account; the upcoming ones are cancelled', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const listing = await liveListing(host, owner, { instant_confirm: true });
    const guest = await visitor(api);
    const booking = (await book(guest, listing, '2026-11-06', '18:30', 2)).body as unknown as BookingView;
    expect((await send(guest, 'POST', '/account/delete', { password: 'visitor-pass-1' })).status).toBe(204);
    expect(await api.db('bookings').where({ id: booking.id }).first('account_id', 'status', 'cancelled_by')).toEqual({
      account_id: null,
      status: 'cancelled',
      cancelled_by: 'visitor',
    });
    expect((await inbox(host))[0]).toMatchObject({ kind: 'booking_visitor_cancelled', target_id: booking.id });
  });
});
