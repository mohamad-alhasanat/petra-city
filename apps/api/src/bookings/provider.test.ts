import { afterEach, describe, expect, it } from 'vitest';
import type {
  BookingTimesView,
  BookingView,
  CheckInsView,
  ProviderBookingView,
  ProviderBookingsView,
} from '@petra-city/shared';
import { setUpOwner, startApi, stopApis } from '../testing/api.ts';
import { HOUR, approvedProvider, book, inbox, liveListing, send, visitor } from '../testing/bookings.ts';
import type { Person } from '../testing/bookings.ts';

afterEach(stopApis);

// Test values only. The test clock starts on Tuesday 3 November 2026 at 10:00 UTC, 13:00 in Petra; the test listing
// starts at 18:30, books until 2 hours before, takes up to 10 guests, and has 4 places at each time.

const mine = async (p: Person) =>
  ((await send(p, 'GET', '/account/provider/bookings')).body as unknown as ProviderBookingsView).bookings;
const act = (p: Person, id: string, action: 'confirm' | 'decline' | 'cancel', reason?: string) =>
  send(p, 'POST', `/account/provider/bookings/${id}/${action}`, reason === undefined ? {} : { reason });
const checkIn = async (p: Person, check_ins: { code: string; at: string }[]) =>
  ((await send(p, 'POST', '/account/provider/check-ins', { check_ins })).body as unknown as CheckInsView).results;
const visitorsCopy = async (v: Person, id: string) =>
  (await send(v, 'GET', `/account/bookings/${id}`)).body as unknown as BookingView;

/** The owner, an approved Things To Do provider with a live listing, and a visitor named "Sara Test". */
async function setUp(listing: Record<string, unknown> = {}) {
  const api = await startApi();
  const owner = await setUpOwner(api);
  const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
  const live = await liveListing(host, owner, listing);
  const guest = await visitor(api);
  return { api, owner, host, live, guest };
}

describe('bookings in Provider Mode (C2.2)', () => {
  it('are listed for their provider only, with the visitor as "Sara T." and no contact (Q115)', async () => {
    const { api, owner, host, live, guest } = await setUp();
    const later = (await book(guest, live, '2026-11-06', '18:30', 2)).body as unknown as BookingView;
    const sooner = (await book(guest, live, '2026-11-04', '18:30', 3)).body as unknown as BookingView;
    const list = await mine(host);
    expect(list.map((b) => b.id)).toEqual([sooner.id, later.id]);
    expect(list[0]).toMatchObject({
      code: sooner.code,
      status: 'waiting',
      listing_name: 'Test Listing',
      visitor: 'Sara T.',
      day: '2026-11-04',
      start_time: '18:30',
      guests: 3,
      total_fils: 37500,
      commission_fils: 7500,
      provider_fils: 30000,
      meeting_point: 'Test meeting point.',
      reply_by: '2026-11-04T10:00:00.000Z',
      checked_in_at: null,
    });
    expect(JSON.stringify(list)).not.toContain(guest.email);
    expect((await send(host, 'GET', `/account/provider/bookings/${sooner.id}`)).body).toMatchObject({
      id: sooner.id,
      visitor: 'Sara T.',
    });

    // Another provider never sees them; a visitor is not a provider.
    const other = await approvedProvider(api, owner, 'experience', 'other-host@example.test');
    expect(await mine(other)).toEqual([]);
    expect((await send(other, 'GET', `/account/provider/bookings/${sooner.id}`)).status).toBe(404);
    expect((await act(other, sooner.id, 'confirm')).status).toBe(404);
    expect((await send(guest, 'GET', '/account/provider/bookings')).body).toMatchObject({ error: 'not_a_provider' });

    // A booking not answered in time shows as expired (Q107); past days come after today's and the coming ones.
    api.advance(25 * HOUR);
    expect((await mine(host)).map((b) => [b.id, b.status])).toEqual([
      [sooner.id, 'expired'],
      [later.id, 'expired'],
    ]);
    api.advance(2 * 24 * HOUR);
    expect((await mine(host)).map((b) => b.id)).toEqual([later.id, sooner.id]);
  });

  it('are confirmed by the provider, and the visitor is told', async () => {
    const { api, host, live, guest } = await setUp();
    const waiting = (await book(guest, live, '2026-11-04', '18:30', 2)).body as unknown as BookingView;
    const confirmed = (await act(host, waiting.id, 'confirm')).body as unknown as ProviderBookingView;
    expect(confirmed).toMatchObject({ status: 'confirmed', confirmed_at: '2026-11-03T10:00:00.000Z' });
    expect(await visitorsCopy(guest, waiting.id)).toMatchObject({ status: 'confirmed' });
    expect((await inbox(guest))[0]).toMatchObject({ kind: 'booking_confirmed', target_id: waiting.id });
    expect(api.mails.at(-1)).toMatchObject({
      to: guest.email,
      subject: `Your Petra City booking is confirmed: ${waiting.code}`,
    });
    expect((await act(host, waiting.id, 'confirm')).status).toBe(409);
    expect((await act(host, waiting.id, 'decline', 'Test reason.')).status).toBe(409);
  });

  it('are declined with a reason the visitor reads, and free their places again', async () => {
    const { api, host, live, guest } = await setUp();
    const waiting = (await book(guest, live, '2026-11-04', '18:30', 3)).body as unknown as BookingView;
    expect((await act(host, waiting.id, 'decline', ' ')).body?.fields).toEqual([
      { field: 'reason', message: 'text_required' },
    ]);
    expect((await act(host, waiting.id, 'decline', 'Call +000 00 000 0000')).body?.fields).toEqual([
      { field: 'reason', message: 'contact_in_text' },
    ]);
    const declined = (await act(host, waiting.id, 'decline', 'Test reason: closed that evening.'))
      .body as unknown as ProviderBookingView;
    expect(declined).toMatchObject({
      status: 'declined',
      cancel_reason: 'Test reason: closed that evening.',
      refund: 'full',
    });
    expect(await visitorsCopy(guest, waiting.id)).toMatchObject({
      status: 'declined',
      cancel_reason: 'Test reason: closed that evening.',
    });
    expect((await inbox(guest))[0]).toMatchObject({
      kind: 'booking_declined',
      note: 'Test reason: closed that evening.',
      target_id: waiting.id,
    });
    // Paid back in full, with the refund's receipt (Part 6).
    expect(api.mails.slice(-2)).toEqual([
      expect.objectContaining({
        to: guest.email,
        subject: `Your Petra City booking was declined: ${waiting.code}`,
        text: expect.stringContaining("The provider's reason: Test reason: closed that evening."),
      }),
      expect.objectContaining({
        to: guest.email,
        subject: expect.stringContaining(`refund receipt`),
        text: expect.stringContaining('The provider declined the booking.'),
      }),
    ]);
    const times = (await send(guest, 'GET', `/bookings/times?listing=${live.id}&day=2026-11-04`))
      .body as unknown as BookingTimesView;
    expect(times.times[0]).toMatchObject({ left: 4 });
  });

  it('are cancelled by the provider before they start, with a full refund (Q116)', async () => {
    const { api, host, live, guest } = await setUp({ instant_confirm: true });
    const soon = (await book(guest, live, '2026-11-03', '18:30', 2)).body as unknown as BookingView;
    const later = (await book(guest, live, '2026-11-05', '18:30', 2)).body as unknown as BookingView;
    expect((await act(host, later.id, 'cancel')).body?.fields).toEqual([
      { field: 'reason', message: 'value_required' },
    ]);
    const cancelled = (await act(host, later.id, 'cancel', 'Test reason: the road is closed.'))
      .body as unknown as ProviderBookingView;
    expect(cancelled).toMatchObject({
      status: 'cancelled',
      cancelled_by: 'provider',
      cancel_reason: 'Test reason: the road is closed.',
      refund: 'full',
    });
    expect((await inbox(guest))[0]).toMatchObject({
      kind: 'booking_cancelled',
      note: 'Test reason: the road is closed.',
    });
    expect(api.mails.slice(-2)).toEqual([
      expect.objectContaining({
        to: guest.email,
        subject: `Your Petra City booking is cancelled: ${later.code}`,
        text: expect.stringContaining('The provider cancelled this booking. You get a full refund.'),
      }),
      expect.objectContaining({
        to: guest.email,
        subject: expect.stringContaining('refund receipt'),
        text: expect.stringContaining('The provider cancelled the booking.'),
      }),
    ]);
    expect((await act(host, later.id, 'cancel', 'Test reason.')).status).toBe(409);
    // Once it has started, it can no longer be cancelled.
    api.advance(6 * HOUR);
    expect((await act(host, soon.id, 'cancel', 'Test reason.')).status).toBe(409);
  });

  it('check visitors in by their code on the booking day, also later from a phone without signal (Q118)', async () => {
    const { api, owner, host, live, guest } = await setUp({ instant_confirm: true });
    const today = (await book(guest, live, '2026-11-03', '18:30', 2)).body as unknown as BookingView;
    const offline = (await book(guest, live, '2026-11-03', '18:30', 1)).body as unknown as BookingView;
    const tomorrow = (await book(guest, live, '2026-11-04', '18:30', 2)).body as unknown as BookingView;
    const gone = (await book(guest, live, '2026-11-04', '18:30', 1)).body as unknown as BookingView;
    await send(guest, 'POST', `/account/bookings/${gone.id}/cancel`, {});
    const asking = await liveListing(host, owner, { name: 'Test Listing Two' });
    const waiting = (await book(guest, asking, '2026-11-03', '18:30', 2)).body as unknown as BookingView;
    const other = await approvedProvider(api, owner, 'experience', 'other-host@example.test');
    const elsewhere = (
      await book(guest, await liveListing(other, owner, { instant_confirm: true }), '2026-11-03', '18:30', 1)
    ).body as unknown as BookingView;

    const now = '2026-11-03T10:00:00.000Z';
    const [done] = await checkIn(host, [{ code: today.code, at: now }]);
    expect(done).toMatchObject({
      code: today.code,
      outcome: 'checked_in',
      booking: { id: today.id, status: 'checked_in', checked_in_at: now, visitor: 'Sara T.' },
    });
    expect(await visitorsCopy(guest, today.id)).toMatchObject({ status: 'checked_in', checked_in_at: now });
    const unknown = ['PC-2222', 'PC-3333'].find(
      (code) => ![today, offline, tomorrow, gone, waiting].some((b) => b.code === code),
    )!;
    const results = await checkIn(host, [
      { code: today.code, at: now },
      { code: tomorrow.code, at: now },
      { code: gone.code, at: now },
      { code: waiting.code, at: now },
      { code: elsewhere.code, at: now },
      { code: unknown, at: now },
    ]);
    expect(results.map((r) => r.outcome)).toEqual([
      'already',
      'not_today',
      'not_valid',
      'not_confirmed',
      'not_found',
      'not_found',
    ]);
    expect(results[4]?.booking).toBeNull();

    // Made an hour ago on a phone without signal, sent now: checked in at that time. A clock running ahead counts as now.
    const [late] = await checkIn(host, [{ code: offline.code, at: '2026-11-03T09:00:00.000Z' }]);
    expect(late).toMatchObject({ outcome: 'checked_in', booking: { checked_in_at: '2026-11-03T09:00:00.000Z' } });
    api.advance(24 * HOUR);
    const [ahead] = await checkIn(host, [{ code: tomorrow.code, at: '2026-11-04T13:00:00.000Z' }]);
    expect(ahead).toMatchObject({ outcome: 'checked_in', booking: { checked_in_at: '2026-11-04T10:00:00.000Z' } });

    expect(
      (await send(host, 'POST', '/account/provider/check-ins', { check_ins: [{ code: 'PC-7K2O', at: now }] })).body,
    ).toMatchObject({ fields: [{ field: 'check_ins.0.code', message: 'booking_code_invalid' }] });
  });
});
