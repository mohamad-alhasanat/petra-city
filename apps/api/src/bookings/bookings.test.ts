import { afterEach, describe, expect, it } from 'vitest';
import { BOOKING_CODE_PATTERN } from '@petra-city/shared';
import type { BookingTimesView, BookingView, MyBookingsView, ProviderListing } from '@petra-city/shared';
import { TEST_BOOKING, setUpOwner, startApi, stopApis } from '../testing/api.ts';
import type { Person } from '../testing/bookings.ts';
import { HOUR, approvedProvider, book, inbox, liveListing, send, visitor } from '../testing/bookings.ts';

afterEach(stopApis);

// Test values only: no real business, person, place, price or phone number. The test clock starts on Tuesday
// 3 November 2026 at 10:00 UTC, 13:00 in Petra.
const times = async (v: Person, listing: ProviderListing, day: string) =>
  (await send(v, 'GET', `/bookings/times?listing=${listing.id}&day=${day}`)).body as unknown as BookingTimesView;

describe('bookings (C2.1)', () => {
  it('are switched off for real visitors until the real payment company (Q109)', async () => {
    const api = await startApi({ bookings: false });
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const listing = await liveListing(host, owner);
    const guest = await visitor(api);
    expect((await guest.app.get('/bookings/open')).body).toEqual({ open: false, sandbox: true });
    expect((await book(guest, listing, '2026-11-04', '18:30', 2)).body).toMatchObject({ error: 'bookings_closed' });
    expect((await send(guest, 'GET', `/bookings/times?listing=${listing.id}&day=2026-11-04`)).status).toBe(403);
  });

  it('take a day, a start time and guests, keep the price as booked, and never oversell the places (Q111, Q112)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const listing = await liveListing(host, owner);
    const guest = await visitor(api);
    expect((await guest.app.get('/bookings/open')).body).toEqual({ open: true, sandbox: true });
    expect(await times(guest, listing, '2026-11-04')).toEqual({
      day: '2026-11-04',
      day_closed: false,
      times: [{ time: '18:30', left: 4, closed: null }],
      max_guests: 10,
      // Each version's (Stage F5): this listing has one.
      versions: [{ id: null, times: [{ time: '18:30', left: 4, closed: null }] }],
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
    const listing = await liveListing(host, owner, { instant_confirm: true, price_unit: 'group', group_size: 4 });
    const guest = await visitor(api);
    const later = (await book(guest, listing, '2026-11-10', '18:30', 3)).body as unknown as BookingView;
    const sooner = (await book(guest, listing, '2026-11-04', '18:30', 3)).body as unknown as BookingView;
    // Per group: one price for the party, up to its size (Stage F5, Q160, Q195), and one place (Q196).
    expect(sooner).toMatchObject({
      status: 'confirmed',
      instant: true,
      reply_by: null,
      total_fils: 12500,
      guests: 3,
      lines: [{ kind: 'group', count: 1, price_fils: 12500, amount_fils: 12500 }],
    });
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
    // Paid back in full, with the refund's receipt (Part 6).
    expect(api.mails.slice(-2)).toEqual([
      expect.objectContaining({
        to: guest.email,
        subject: `Your Petra City booking is cancelled: ${booking.code}`,
        text: expect.stringContaining('no longer on Petra City'),
      }),
      expect.objectContaining({
        to: guest.email,
        subject: `Your Petra City refund receipt R-000002: booking ${booking.code}`,
        text: expect.stringContaining('Petra City cancelled the booking.'),
      }),
    ]);
    expect((await send(guest, 'GET', `/account/bookings/${booking.id}`)).body?.payments).toEqual([
      expect.objectContaining({ kind: 'charge', status: 'done', amount_fils: 25000, receipt: 'R-000001' }),
      expect.objectContaining({ kind: 'refund', status: 'done', amount_fils: 25000, receipt: 'R-000002' }),
    ]);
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
