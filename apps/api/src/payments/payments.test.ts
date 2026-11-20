import { afterEach, describe, expect, it } from 'vitest';
import type {
  AdminBookingView,
  AdminBookingsView,
  BookingTimesView,
  BookingView,
  CheckInsView,
  MyBookingsView,
  ProviderBookingsView,
} from '@petra-city/shared';
import { setUpOwner, startApi, stopApis } from '../testing/api.ts';
import {
  HOUR,
  approvedProvider,
  book,
  bookOnly,
  inbox,
  liveListing,
  payPage,
  pressOnPage,
  send,
  visitor,
} from '../testing/bookings.ts';
import type { Person } from '../testing/bookings.ts';

afterEach(stopApis);

// Test values only: no real business, person, place, price or card. The test clock starts on Tuesday 3 November 2026 at
// 10:00 UTC, 13:00 in Petra; the test listing costs 12.5 JOD per person, starts at 18:30, books until 2 hours before,
// takes up to 10, and has 4 places at each time.

const MINUTE = 60 * 1000;

const times = async (v: Person, listingId: string, day: string) =>
  ((await send(v, 'GET', `/bookings/times?listing=${listingId}&day=${day}`)).body as unknown as BookingTimesView).times;
const visitorsCopy = async (v: Person, id: string) =>
  (await send(v, 'GET', `/account/bookings/${id}`)).body as unknown as BookingView;
const pageText = async (page: string) => (await fetch(page)).text();

async function setUp(listing: Record<string, unknown> = {}, options: Parameters<typeof startApi>[0] = {}) {
  const api = await startApi(options);
  const owner = await setUpOwner(api);
  const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
  const live = await liveListing(host, owner, listing);
  const guest = await visitor(api);
  return { api, owner, host, live, guest };
}

describe('paying for a booking in the sandbox (Part 6)', () => {
  it('keeps the places for 15 minutes while the visitor pays, and tells nobody before it is paid (Q152 A)', async () => {
    const { api, host, live, guest } = await setUp();
    const mailsBefore = api.mails.length;
    const made = await bookOnly(guest, live, '2026-11-04', '18:30', 3);
    expect(made.status).toBe(201);
    const booking = made.body as unknown as BookingView;
    expect(booking).toMatchObject({
      status: 'paying',
      pay_by: '2026-11-03T10:15:00.000Z',
      total_fils: 37500,
      payments: [],
      reply_by: null,
    });
    // Its 3 places are kept for it.
    expect(await times(guest, live.id, '2026-11-04')).toEqual([{ time: '18:30', left: 1, closed: null }]);
    // Not a booking yet for the provider, nor for anyone's inbox or email.
    expect(api.mails.length).toBe(mailsBefore);
    const aboutBookings = async (p: Person) => (await inbox(p)).filter((n) => n.target_type === 'booking');
    expect(await aboutBookings(guest)).toEqual([]);
    expect(await aboutBookings(host)).toEqual([]);
    expect(
      ((await send(host, 'GET', '/account/provider/bookings')).body as unknown as ProviderBookingsView).bookings,
    ).toEqual([]);
    expect((await send(host, 'GET', `/account/provider/bookings/${booking.id}`)).status).toBe(404);
    const checked = (
      (
        await send(host, 'POST', '/account/provider/check-ins', {
          check_ins: [{ code: booking.code, at: '2026-11-03T10:01:00.000Z' }],
        })
      ).body as unknown as CheckInsView
    ).results;
    expect(checked[0]).toMatchObject({ outcome: 'not_found', booking: null });
    // The visitor sees it waiting for its payment.
    expect(((await send(guest, 'GET', '/account/bookings')).body as unknown as MyBookingsView).bookings).toEqual([
      expect.objectContaining({ id: booking.id, status: 'paying' }),
    ]);

    // Not paid in 15 minutes: not paid, the places go back, and the payment page closes.
    const page = await payPage(guest, booking.id);
    api.advance(15 * MINUTE);
    expect(await times(guest, live.id, '2026-11-04')).toEqual([{ time: '18:30', left: 4, closed: null }]);
    expect(await visitorsCopy(guest, booking.id)).toMatchObject({ status: 'unpaid', pay_by: null });
    expect(((await send(guest, 'GET', '/account/bookings')).body as unknown as MyBookingsView).bookings).toEqual([]);
    expect(await pageText(page)).toContain('This payment page is closed');
    expect((await pressOnPage(page, 'paid')).status).toBe(303);
    expect(await visitorsCopy(guest, booking.id)).toMatchObject({
      status: 'unpaid',
      payments: [expect.objectContaining({ kind: 'charge', status: 'cancelled', receipt: null })],
    });
    expect((await send(guest, 'POST', `/account/bookings/${booking.id}/pay`, {})).status).toBe(409);
    expect(api.mails.length).toBe(mailsBefore);
  });

  it('is paid on the test page: the booking is made, everyone is told, and the visitor gets the receipt (Q103)', async () => {
    const { api, host, live, guest } = await setUp({ price_unit: 'group', group_size: 4 });
    const booking = (await bookOnly(guest, live, '2026-11-04', '18:30', 2)).body as unknown as BookingView;
    const page = await payPage(guest, booking.id);
    expect(page).toMatch(/\/api\/pay\/sandbox\/[A-Za-z0-9_-]{43}$/);
    const shown = await fetch(page);
    expect(shown.headers.get('content-security-policy')).toContain("default-src 'none'");
    const html = await shown.text();
    expect(html).toContain('Sandbox · no real money');
    expect(html).toContain(`booking ${booking.code}`);
    // One price for the party of 2, up to 4 people (Stage F5, Q195).
    expect(html).toContain('12.5 JOD');
    expect(html).toContain('Pay (test)');

    // A failed payment charges nothing, and the places stay kept: the visitor can try again.
    const failed = await pressOnPage(page, 'failed');
    expect(failed.status).toBe(303);
    expect(failed.headers.get('location')).toBe('?done=failed');
    expect(await pageText(`${page}?done=failed`)).toContain('The payment did not go through (test)');
    expect(await visitorsCopy(guest, booking.id)).toMatchObject({
      status: 'paying',
      payments: [expect.objectContaining({ status: 'failed', receipt: null })],
    });
    // A group holds one place (Q196).
    expect(await times(guest, live.id, '2026-11-04')).toEqual([{ time: '18:30', left: 3, closed: null }]);

    // Trying again opens a new page; only the newest one can pay.
    const again = await payPage(guest, booking.id);
    const third = await payPage(guest, booking.id);
    await pressOnPage(again, 'paid');
    expect((await visitorsCopy(guest, booking.id)).status).toBe('paying');
    api.advance(5 * MINUTE);
    await pressOnPage(third, 'paid');
    const paid = await visitorsCopy(guest, booking.id);
    expect(paid).toMatchObject({
      status: 'waiting',
      pay_by: null,
      // The provider's 24 hours count from the payment (Q106, Q107).
      reply_by: '2026-11-04T10:05:00.000Z',
    });
    expect(paid.payments).toEqual([
      expect.objectContaining({ kind: 'charge', status: 'failed' }),
      expect.objectContaining({ kind: 'charge', status: 'cancelled' }),
      expect.objectContaining({
        kind: 'charge',
        status: 'done',
        amount_fils: 12500,
        method: 'Card (test)',
        receipt: 'R-000001',
        sandbox: true,
        done_at: '2026-11-03T10:05:00.000Z',
      }),
    ]);
    expect(await pageText(third)).toContain('Paid (test)');
    expect(await pageText(third)).toContain('petracity://pay/' + booking.id);

    // Now both are told, and the visitor gets the receipt.
    expect((await inbox(guest))[0]).toMatchObject({ kind: 'booking_waiting', target_id: booking.id });
    expect((await inbox(host))[0]).toMatchObject({ kind: 'booking_request', target_id: booking.id });
    const receipt = api.mails.find((m) => m.subject === `Your Petra City receipt R-000001: booking ${booking.code}`);
    expect(receipt?.to).toBe(guest.email);
    expect(receipt?.text).toContain('SIQ (Siq for Creative Technical Solutions)');
    expect(receipt?.text).toContain('One price for the group (Per group): 12.5 JOD');
    expect(receipt?.text).toContain('Total paid: 12.5 JOD');
    expect(receipt?.text).toContain('The service is provided by Test Experiences.');
    expect(receipt?.text).toContain('Sandbox: a test payment. No real money moved.');
    expect(api.mails.map((m) => m.subject)).toEqual(
      expect.arrayContaining([
        `Your Petra City booking is waiting for the provider: ${booking.code}`,
        `A booking to confirm on Petra City: ${booking.code}`,
      ]),
    );
    // Pressing again changes nothing.
    await pressOnPage(third, 'paid');
    expect((await visitorsCopy(guest, booking.id)).payments).toHaveLength(3);
    expect((await send(guest, 'POST', `/account/bookings/${booking.id}/pay`, {})).status).toBe(409);
  });

  it('numbers the receipts in order, payments and refunds alike, and pays back by the rules (Q79, Q103)', async () => {
    const { api, host, live, guest } = await setUp({ instant_confirm: true });
    const early = (await book(guest, live, '2026-11-06', '18:30', 2)).body as unknown as BookingView;
    const late = (await book(guest, live, '2026-11-04', '18:30', 1)).body as unknown as BookingView;
    expect(early.payments.map((p) => p.receipt)).toEqual(['R-000001']);
    expect(late.payments.map((p) => p.receipt)).toEqual(['R-000002']);
    // 24 hours or more before: everything back, with a refund receipt naming the payment's.
    const cancelled = (await send(guest, 'POST', `/account/bookings/${early.id}/cancel`, {}))
      .body as unknown as BookingView;
    expect(cancelled.payments).toEqual([
      expect.objectContaining({ kind: 'charge', receipt: 'R-000001' }),
      expect.objectContaining({
        kind: 'refund',
        status: 'done',
        amount_fils: 25000,
        receipt: 'R-000003',
        refund_of_receipt: 'R-000001',
      }),
    ]);
    const refundMail = api.mails.at(-1);
    expect(refundMail).toMatchObject({
      to: guest.email,
      subject: `Your Petra City refund receipt R-000003: booking ${early.code}`,
    });
    expect(refundMail?.text).toContain('for receipt R-000001');
    expect(refundMail?.text).toContain('You cancelled the booking at least 24 hours before the start.');
    // Later: no refund.
    api.advance(22 * HOUR);
    const kept = (await send(guest, 'POST', `/account/bookings/${late.id}/cancel`, {})).body as unknown as BookingView;
    expect(kept).toMatchObject({ refund: 'none' });
    expect(kept.payments.map((p) => p.kind)).toEqual(['charge']);
    expect((await inbox(host))[0]).toMatchObject({ kind: 'booking_visitor_cancelled', target_id: late.id });
  });

  it('pays the visitor back when the provider does not answer in time (Q107)', async () => {
    const { api, live, guest } = await setUp();
    const waiting = (await book(guest, live, '2026-11-06', '18:30', 2)).body as unknown as BookingView;
    api.advance(25 * HOUR);
    const expired = await visitorsCopy(guest, waiting.id);
    expect(expired).toMatchObject({ status: 'expired', refund: 'full' });
    expect(expired.payments.map((p) => [p.kind, p.receipt])).toEqual([
      ['charge', 'R-000001'],
      ['refund', 'R-000002'],
    ]);
    expect(api.mails.at(-1)?.text).toContain('The provider did not confirm the booking in time.');
  });

  it('lets the visitor leave a booking being paid: its places go back at once, nothing charged', async () => {
    const { api, live, guest } = await setUp();
    const booking = (await bookOnly(guest, live, '2026-11-04', '18:30', 4)).body as unknown as BookingView;
    expect(await times(guest, live.id, '2026-11-04')).toEqual([{ time: '18:30', left: 0, closed: 'full' }]);
    const page = await payPage(guest, booking.id);
    // Cancelled on the page: still kept, until the visitor leaves it in the app.
    await pressOnPage(page, 'cancelled');
    expect(await pageText(`${page}?done=cancelled`)).toContain('Payment cancelled');
    expect((await visitorsCopy(guest, booking.id)).status).toBe('paying');
    const left = (await send(guest, 'POST', `/account/bookings/${booking.id}/cancel`, {}))
      .body as unknown as BookingView;
    expect(left).toMatchObject({ status: 'unpaid', refund: null, cancelled_by: null });
    expect(await times(guest, live.id, '2026-11-04')).toEqual([{ time: '18:30', left: 4, closed: null }]);
    // Booking the same listing again gives back the places of an earlier try that was never paid.
    const first = (await bookOnly(guest, live, '2026-11-04', '18:30', 4)).body as unknown as BookingView;
    const second = (await bookOnly(guest, live, '2026-11-04', '18:30', 4)).body as unknown as BookingView;
    expect(second.status).toBe('paying');
    expect((await visitorsCopy(guest, first.id)).status).toBe('unpaid');
    expect(api.db).toBeDefined();
  });

  it('is open on the live server only for the accounts Mohamad names (Q153 A)', async () => {
    const { api, live, guest } = await setUp({}, { bookings: false, testers: ['Tester@Example.test'] });
    const tester = await visitor(api, 'tester@example.test', 'Test Tester');
    expect((await guest.app.get('/bookings/open')).body).toEqual({ open: false, sandbox: true });
    expect((await send(guest, 'GET', '/bookings/open')).body).toEqual({ open: false, sandbox: true });
    expect((await send(tester, 'GET', '/bookings/open')).body).toEqual({ open: true, sandbox: true });
    expect((await send(guest, 'GET', `/bookings/times?listing=${live.id}&day=2026-11-04`)).status).toBe(403);
    expect(await times(tester, live.id, '2026-11-04')).toEqual([{ time: '18:30', left: 4, closed: null }]);
    expect((await bookOnly(guest, live, '2026-11-04', '18:30', 2)).status).toBe(403);
    const made = await book(tester, live, '2026-11-04', '18:30', 2);
    expect(made.body).toMatchObject({ status: 'waiting' });
  });

  it('takes the page’s buttons only from the page itself', async () => {
    const { live, guest } = await setUp();
    const booking = (await bookOnly(guest, live, '2026-11-04', '18:30', 2)).body as unknown as BookingView;
    const page = await payPage(guest, booking.id);
    expect((await pressOnPage(page, 'paid', 'https://elsewhere.example.test')).status).toBe(403);
    expect((await visitorsCopy(guest, booking.id)).status).toBe('paying');
    expect((await fetch(page.replace(/[^/]{43}$/, 'A'.repeat(43)))).status).toBe(404);
  });

  it('shows the dashboard each booking’s payment, and keeps the ones never paid apart', async () => {
    const { api, owner, live, guest } = await setUp({ instant_confirm: true });
    const paid = (await book(guest, live, '2026-11-04', '18:30', 2)).body as unknown as BookingView;
    const waiting = (await bookOnly(guest, live, '2026-11-05', '18:30', 1)).body as unknown as BookingView;
    const other = await visitor(api, 'other@example.test', 'Other Test');
    const never = (await bookOnly(other, live, '2026-11-06', '18:30', 1)).body as unknown as BookingView;
    await send(other, 'POST', `/account/bookings/${never.id}/cancel`, {});
    const list = (await owner.get('/marketplace/bookings')).body as unknown as AdminBookingsView;
    expect(list.bookings.map((b) => [b.code, b.status, b.paid])).toEqual([
      [paid.code, 'confirmed', 'paid'],
      [waiting.code, 'paying', 'waiting'],
    ]);
    expect(list.counts).toMatchObject({ confirmed: 1, paying: 1, unpaid: 1 });
    const unpaid = (await owner.get('/marketplace/bookings?status=unpaid')).body as unknown as AdminBookingsView;
    expect(unpaid.bookings.map((b) => [b.code, b.paid])).toEqual([[never.code, 'none']]);
    const one = (await owner.get(`/marketplace/bookings/${paid.id}`)).body as unknown as AdminBookingView;
    expect(one.payments).toEqual([expect.objectContaining({ kind: 'charge', receipt: 'R-000001', sandbox: true })]);
    // Cancelled for Petra City: paid back.
    const cancelled = (await owner.post(`/marketplace/bookings/${paid.id}/cancel`, { reason: 'Test reason.' }))
      .body as unknown as AdminBookingView;
    expect(cancelled.paid).toBe('refunded');
    expect(cancelled.payments.map((p) => p.receipt)).toEqual(['R-000001', 'R-000002']);
    // The month counts only the bookings that stand, never the ones being paid.
    expect(list.month).toMatchObject({ count: 1, total_fils: 25000 });
    expect(api.db).toBeDefined();
  });
});
