import { afterEach, describe, expect, it } from 'vitest';
import type {
  AdminBookingView,
  AdminBookingsView,
  BookingView,
  BookingsSummary,
  ProviderBookingView,
  ProviderDetail,
} from '@petra-city/shared';
import { addEditor, setUpOwner, startApi, stopApis } from '../testing/api.ts';
import type { Browser } from '../testing/api.ts';
import { HOUR, approvedProvider, book, inbox, liveListing, send, visitor } from '../testing/bookings.ts';

afterEach(stopApis);

// Test values only. The test clock starts on Tuesday 3 November 2026 at 10:00 UTC, 13:00 in Petra; the test listing
// starts at 18:30 and has 4 places at each time.

const list = async (owner: Browser, query = '') =>
  (await owner.get(`/marketplace/bookings${query}`)).body as unknown as AdminBookingsView;
/** A booking's 80% as stored (the provider's share). */
const providerFilsOf = async (
  api: { db: (table: string) => { where: (w: object) => { first: (c: string) => Promise<unknown> } } },
  id: string,
) =>
  Number(
    ((await api.db('bookings').where({ id }).first('provider_fils')) as { provider_fils: number | string })
      .provider_fils,
  );

const providerIdOf = async (owner: Browser, email: string) =>
  (((await owner.get('/providers?status=approved')).body?.items ?? []) as { id: string; account_email: string }[]).find(
    (p) => p.account_email === email,
  )!.id;

describe('bookings in the dashboard (C2.3)', () => {
  it('list them for the owner by days, status, provider and search, with the month as booked (Q121)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const live = await liveListing(host, owner, { instant_confirm: true });
    const guest = await visitor(api);
    const other = await visitor(api, 'other@example.test', 'Omar Visitor');
    const today = (await book(guest, live, '2026-11-03', '18:30', 2)).body as unknown as BookingView;
    const tomorrow = (await book(other, live, '2026-11-04', '18:30', 1)).body as unknown as BookingView;
    const later = (await book(guest, live, '2026-11-20', '18:30', 3)).body as unknown as BookingView;
    const december = (await book(guest, live, '2026-12-02', '18:30', 1)).body as unknown as BookingView;
    // Cancelled 24 hours or more before: a full refund, so it does not count in the month's money.
    await send(guest, 'POST', `/account/bookings/${later.id}/cancel`, {});

    const all = await list(owner);
    expect(all.bookings.map((b) => b.code)).toEqual([today.code, tomorrow.code, later.code, december.code]);
    expect(all.bookings[0]).toMatchObject({
      listing_name: 'Test Listing',
      provider_name: 'Test Experiences',
      visitor: 'Sara Test',
      total_fils: 25000,
      commission_fils: 5000,
      provider_fils: 20000,
    });
    expect(all.counts).toMatchObject({ confirmed: 3, cancelled: 1, waiting: 0 });
    // November: the 3 November and 4 November bookings stand; the cancelled one is refunded in full.
    expect(all.month).toEqual({
      month: '2026-11',
      count: 2,
      total_fils: 37500,
      commission_fils: 7500,
      provider_fils: 30000,
    });

    expect((await list(owner, '?days=today')).bookings.map((b) => b.code)).toEqual([today.code]);
    expect((await list(owner, '?days=tomorrow')).bookings.map((b) => b.code)).toEqual([tomorrow.code]);
    expect((await list(owner, '?days=week')).bookings).toHaveLength(2);
    expect((await list(owner, '?days=month')).bookings).toHaveLength(3);
    expect((await list(owner, '?status=cancelled')).bookings.map((b) => b.code)).toEqual([later.code]);
    // Search: the code with or without "PC-", the visitor's name or email, the listing, the provider.
    expect((await list(owner, `?q=${today.code.toLowerCase()}`)).bookings.map((b) => b.code)).toEqual([today.code]);
    expect((await list(owner, `?q=${tomorrow.code.slice(3)}`)).bookings.map((b) => b.code)).toEqual([tomorrow.code]);
    expect((await list(owner, '?q=omar')).bookings.map((b) => b.code)).toEqual([tomorrow.code]);
    expect((await list(owner, '?q=other%40example')).bookings).toHaveLength(1);
    expect((await list(owner, '?q=test%20listing')).bookings).toHaveLength(4);
    const providerId = await providerIdOf(owner, 'host@example.test');
    expect((await list(owner, `?provider=${providerId}`)).bookings).toHaveLength(4);
    const second = await approvedProvider(api, owner, 'experience', 'second@example.test');
    expect((await list(owner, `?provider=${await providerIdOf(owner, second.email)}`)).bookings).toEqual([]);

    // Today's booking is past by the next day: it comes after the coming ones.
    api.advance(24 * HOUR);
    expect((await list(owner)).bookings.map((b) => b.code)).toEqual([
      tomorrow.code,
      later.code,
      december.code,
      today.code,
    ]);

    // The owner only: an editor never sees bookings.
    const { editor } = await addEditor(api, owner);
    expect((await editor.get('/marketplace/bookings')).status).toBe(403);
    expect((await editor.get(`/marketplace/bookings/${today.id}`)).status).toBe(403);
  });

  it("show one booking with the visitor's email (Q120), and count the ones not answered after 20 hours", async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const live = await liveListing(host, owner);
    const guest = await visitor(api);
    const waiting = (await book(guest, live, '2026-11-06', '18:30', 2)).body as unknown as BookingView;
    const one = (await owner.get(`/marketplace/bookings/${waiting.id}`)).body as unknown as AdminBookingView;
    expect(one).toMatchObject({
      code: waiting.code,
      status: 'waiting',
      visitor: 'Sara Test',
      visitor_email: guest.email,
      meeting_point: 'Test meeting point.',
      reply_by: '2026-11-04T10:00:00.000Z',
      instant: false,
    });
    expect((await owner.get('/marketplace/bookings/01KTEST0000000000000000000')).status).toBe(404);
    const summary = async () => (await owner.get('/marketplace/bookings/summary')).body as unknown as BookingsSummary;
    expect((await summary()).slow).toBe(0);
    api.advance(21 * HOUR);
    expect((await summary()).slow).toBe(1);
    // Answered: no longer counted.
    await send(host, 'POST', `/account/provider/bookings/${waiting.id}/confirm`, {});
    expect((await summary()).slow).toBe(0);
  });

  it('can be cancelled for Petra City with a reason: a full refund, both told (Q119)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const live = await liveListing(host, owner, { instant_confirm: true });
    const guest = await visitor(api);
    const booking = (await book(guest, live, '2026-11-05', '18:30', 2)).body as unknown as BookingView;
    const soon = (await book(guest, live, '2026-11-03', '18:30', 1)).body as unknown as BookingView;
    const cancel = (id: string, reason?: string) =>
      owner.post(`/marketplace/bookings/${id}/cancel`, reason === undefined ? {} : { reason });
    expect((await cancel(booking.id)).body?.fields).toEqual([{ field: 'reason', message: 'value_required' }]);
    // Petra City may name its own email.
    const reason = 'Test reason: the site is closed that day. Write to test@example.test.';
    const done = (await cancel(booking.id, reason)).body as unknown as AdminBookingView;
    expect(done).toMatchObject({
      status: 'cancelled',
      cancelled_by: 'petra_city',
      refund: 'full',
      cancel_reason: reason,
    });
    expect((await send(guest, 'GET', `/account/bookings/${booking.id}`)).body).toMatchObject({
      status: 'cancelled',
      cancelled_by: 'petra_city',
      cancel_reason: reason,
    });
    expect(
      (await send(host, 'GET', `/account/provider/bookings/${booking.id}`)).body as unknown as ProviderBookingView,
    ).toMatchObject({ status: 'cancelled', cancelled_by: 'petra_city' });
    expect((await inbox(guest))[0]).toMatchObject({ kind: 'booking_cancelled', note: reason, target_id: booking.id });
    expect((await inbox(host))[0]).toMatchObject({
      kind: 'booking_petra_city_cancelled',
      note: reason,
      target_id: booking.id,
    });
    // Paid back in full, with the refund's receipt (Part 6).
    expect(api.mails.slice(-3)).toEqual([
      expect.objectContaining({
        to: guest.email,
        subject: `Your Petra City booking is cancelled: ${booking.code}`,
        text: expect.stringContaining(`Petra City's reason: ${reason}`),
      }),
      expect.objectContaining({
        to: host.email,
        subject: `Petra City cancelled a booking: ${booking.code}`,
      }),
      expect.objectContaining({
        to: guest.email,
        subject: expect.stringContaining('refund receipt'),
        text: expect.stringContaining('Petra City cancelled the booking.'),
      }),
    ]);
    // In the change log, by the owner.
    expect(await api.db('audit_log').where({ action: 'booking.cancel', entity_id: booking.id }).first('note')).toEqual({
      note: reason,
    });
    expect((await cancel(booking.id, 'Test reason.')).status).toBe(409);
    // Once it has started, no longer.
    api.advance(6 * HOUR);
    expect((await cancel(soon.id, 'Test reason.')).status).toBe(409);
  });

  it("show a provider's bookings in numbers on their page, with how often they cancel (Q116)", async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const live = await liveListing(host, owner);
    const guest = await visitor(api);
    const a = (await book(guest, live, '2026-11-05', '18:30', 1)).body as unknown as BookingView;
    const b = (await book(guest, live, '2026-11-06', '18:30', 1)).body as unknown as BookingView;
    const c = (await book(guest, live, '2026-11-07', '18:30', 1)).body as unknown as BookingView;
    await book(guest, live, '2026-11-08', '18:30', 1);
    await send(host, 'POST', `/account/provider/bookings/${a.id}/confirm`, {});
    await send(host, 'POST', `/account/provider/bookings/${b.id}/confirm`, {});
    await send(host, 'POST', `/account/provider/bookings/${b.id}/cancel`, { reason: 'Test reason.' });
    await send(host, 'POST', `/account/provider/bookings/${c.id}/decline`, { reason: 'Test reason.' });
    api.advance(25 * HOUR); // The fourth was not answered in time.
    const id = await providerIdOf(owner, 'host@example.test');
    const detail = (await owner.get(`/providers/${id}`)).body?.provider as unknown as ProviderDetail;
    expect(detail.bookings).toEqual({
      total: 4,
      confirmed: 2,
      checked_in: 0,
      declined: 1,
      missed: 1,
      cancelled_by_provider: 1,
      cancelled_by_visitor: 0,
      cancelled_by_petra_city: 0,
      // C4.2 (Q265): it was cancelled before its contact details were shared.
      cancelled_after_sharing: 0,
      no_shows: 0,
      // This month (E4, Q137 B): only the confirmed one stands; their 80% of it.
      month: { month: '2026-11', count: 1, provider_fils: await providerFilsOf(api, a.id) },
    });
    expect(detail.bookings.month.provider_fils).toBeGreaterThan(0);

    // Their page's Activity (E4): the change log of their application, their listing and their bookings; another
    // provider's lines are left out.
    const other = await approvedProvider(api, owner, 'experience', 'other@example.test');
    await liveListing(other, owner);
    const otherId = await providerIdOf(owner, 'other@example.test');
    const theirs = new Set([`providers:${id}`, `activities:${live.id}`]);
    const activity = (await owner.get(`/audit?provider=${id}`)).body?.entries as {
      entity_type: string;
      entity_id: string;
    }[];
    const keys = activity.map((e) => `${e.entity_type}:${e.entity_id}`);
    expect(keys).toContain(`providers:${id}`);
    expect(keys).toContain(`activities:${live.id}`);
    expect(keys.every((key) => theirs.has(key) || key.startsWith('bookings:'))).toBe(true);
    expect(keys).not.toContain(`providers:${otherId}`);
    // Without the filter, the change log has both.
    const everything = (await owner.get('/audit')).body?.entries as { entity_type: string; entity_id: string }[];
    expect(everything.map((e) => `${e.entity_type}:${e.entity_id}`)).toContain(`providers:${otherId}`);
  });
});
