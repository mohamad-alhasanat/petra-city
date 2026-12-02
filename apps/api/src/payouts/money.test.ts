import { afterEach, describe, expect, it } from 'vitest';
import type {
  AdminBookingView,
  AdminBookingsView,
  EarningsView,
  MoneyBookingView,
  MoneyListView,
  MoneySummaryView,
  MoneyTodoView,
  MonthExportView,
  PayoutExportView,
  PayoutStatementView,
  PayoutToPayView,
  ProviderBookingView,
  SharedCancelsView,
} from '@petra-city/shared';
import type { MailMessage } from '../mail.ts';
import { OWNER, addEditor, setUpOwner, startApi, stopApis } from '../testing/api.ts';
import type { TestApi } from '../testing/api.ts';
import type { Person } from '../testing/bookings.ts';
import { HOUR, approvedProvider, book, inbox, liveListing, send, visitor } from '../testing/bookings.ts';
import { runMoneyCheck } from './check.ts';

afterEach(stopApis);

// Test values only: no real business, person, place, price, reference or account. The test clock starts on Tuesday
// 3 November 2026 at 10:00 UTC, 13:00 in Petra. A booking for 2 at 18:30 on 5 November costs 25 JOD: the provider's
// 80% is 20 JOD, Petra City's 20% is 5 JOD. The November payout is on Sunday 22 November, for services up to the 20th.
const DAY = 24 * HOUR;
const ALIAS = { method: 'cliq_alias', holder_name: 'Test Holder', alias: 'TESTALIAS', password: 'provider-pass-1' };

async function setUp() {
  const api = await startApi();
  const owner = await setUpOwner(api);
  const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
  const listing = await liveListing(host, owner);
  const guest = await visitor(api);
  const providerId = ((await api.db('providers').first('id')) as { id: string }).id;
  return { api, owner, host, listing, guest, providerId };
}

/** The owner signs in again: a dashboard session ends after 7 days without use. */
async function signIn(api: TestApi) {
  const owner = api.browser();
  expect((await owner.post('/auth/login', { email: OWNER.email, password: OWNER.password })).status).toBe(200);
  return owner;
}

const confirm = (p: Person, id: string) => send(p, 'POST', `/account/provider/bookings/${id}/confirm`, {});
const as = <T>(reply: { body: Record<string, unknown> | null }) => reply.body as unknown as T;
const mailsTo = (mails: readonly MailMessage[], to: string) => mails.filter((m) => m.to === to);

describe('the Money page (C4.2, canvas boards 1–3)', () => {
  it('holds the money, then pays the services up to the 20th with Mark paid and a statement', async () => {
    const { api, host, listing, guest, providerId, ...first } = await setUp();
    let owner = first.owner;
    const booked = await book(guest, listing, '2026-11-05', '18:30', 2);
    const id = String(booked.body?.id);
    const code = String(booked.body?.code);
    expect((await confirm(host, id)).status).toBe(200);

    expect(as<MoneySummaryView>(await owner.get('/marketplace/money/summary'))).toEqual({
      today: '2026-11-03',
      held: { amount_fils: 25_000, bookings: 1 },
      refundable: { amount_fils: 25_000, bookings: 1 },
      next_payout: { payout_day: '2026-11-22', last_service_day: '2026-11-20', amount_fils: 0, providers: 0 },
      refunds_due: { amount_fils: 0, bookings: 0 },
      chargebacks: 0,
      commission_month: { month: '2026-11', amount_fils: 5_000 },
      todo: 0,
      sandbox: true,
    });

    api.advance(18 * DAY); // Saturday 21 November: the services up to the 20th have all started.
    owner = await signIn(api);
    const summary = as<MoneySummaryView>(await owner.get('/marketplace/money/summary'));
    expect(summary).toMatchObject({
      held: { amount_fils: 25_000, bookings: 1 },
      refundable: { amount_fils: 0, bookings: 0 },
      next_payout: { payout_day: '2026-11-22', amount_fils: 20_000, providers: 1 },
      todo: 1,
    });
    expect(as<MoneyTodoView>(await owner.get('/marketplace/money/todo'))).toEqual({
      today: '2026-11-21',
      refunds: [],
      chargebacks: [],
      payout: { payout_day: '2026-11-22', last_service_day: '2026-11-20' },
      payouts: [
        {
          provider_id: providerId,
          provider_name: 'Test Experiences',
          amount_fils: 20_000,
          bookings: 1,
          details: null,
          leaving: false,
          asked_at: null,
        },
      ],
    });

    const markPaid = (body: Record<string, unknown>) =>
      owner.post(`/marketplace/money/payouts/${providerId}`, {
        amount_fils: 20_000,
        reference: 'TEST-REF',
        fee_fils: 250,
        paid_on: '2026-11-21',
        ...body,
      });
    // No payout details yet: nothing to send it to.
    expect((await markPaid({})).body).toEqual({ error: 'payout_details_missing' });
    expect((await send(host, 'POST', '/account/provider/payout-details', ALIAS)).status).toBe(200);

    const toPay = as<PayoutToPayView>(await owner.get(`/marketplace/money/payouts/${providerId}`));
    expect(toPay).toMatchObject({
      amount_fils: 20_000,
      bookings: 1,
      number: 'PO-000001',
      sandbox: true,
      details: { method: 'cliq_alias', ending: 'LIAS' },
      payout: { payout_day: '2026-11-22', last_service_day: '2026-11-20' },
      lines: [{ booking_id: id, code, day: '2026-11-05', total_fils: 25_000, provider_fils: 20_000 }],
    });
    // The full details, only here, each look in the change log.
    expect((await owner.post(`/marketplace/money/payouts/${providerId}/details`)).body).toEqual({
      method: 'cliq_alias',
      holder_name: 'Test Holder',
      alias: 'TESTALIAS',
    });
    expect(
      await api.db('audit_log').where({ action: 'payout_details.view', entity_id: providerId }).count({ n: '*' }),
    ).toEqual([{ n: 1 }]);

    // The amount seen, a day after its services and not in the future.
    expect((await markPaid({ amount_fils: 19_000 })).body).toEqual({ error: 'payout_changed' });
    expect((await markPaid({ paid_on: '2026-11-22' })).body).toMatchObject({
      fields: [{ field: 'paid_on', message: 'date_invalid' }],
    });
    expect((await markPaid({ paid_on: '2026-11-04' })).status).toBe(400);

    const paid = await markPaid({});
    expect(paid.status).toBe(200);
    const statement = as<PayoutStatementView>(paid);
    expect(statement).toMatchObject({
      number: 'PO-000001',
      payout_day: '2026-11-22',
      last_service_day: '2026-11-20',
      paid_on: '2026-11-21',
      amount_fils: 20_000,
      bookings: 1,
      method: 'cliq_alias',
      ending: 'LIAS',
      sandbox: true,
      reference: 'TEST-REF',
      lines: [
        {
          code,
          listing_name: 'Test Listing',
          day: '2026-11-05',
          total_fils: 25_000,
          commission_fils: 5_000,
          provider_fils: 20_000,
        },
      ],
    });
    // Paid once only.
    expect((await markPaid({})).body).toEqual({ error: 'payout_changed' });
    expect(as<MoneyTodoView>(await owner.get('/marketplace/money/todo')).payouts).toEqual([]);

    // The provider: Earnings lists it, its statement opens, a notification and an email with the statement.
    const earnings = as<EarningsView>(await send(host, 'GET', '/account/provider/earnings'));
    expect(earnings.paid).toEqual({ amount_fils: 20_000, bookings: 1 });
    expect(earnings.payouts).toMatchObject([{ id: statement.id, number: 'PO-000001', amount_fils: 20_000 }]);
    // A paid booking says the day it was sent (21 November), not its payout's day.
    expect(earnings.lines[0]).toMatchObject({ state: 'paid', payout_number: 'PO-000001', payout_day: '2026-11-21' });
    expect(as<PayoutStatementView>(await send(host, 'GET', `/account/provider/payouts/${statement.id}`))).toEqual(
      statement,
    );
    expect((await send(guest, 'GET', `/account/provider/payouts/${statement.id}`)).status).toBe(403);
    expect((await inbox(host)).map((n) => `${n.kind}:${n.target_type}:${n.target_id}`)).toContain(
      `payout_sent:payout:${statement.id}`,
    );
    const mail = mailsTo(api.mails, host.email).at(-1);
    expect(mail?.subject).toBe('Petra City paid you 20 JOD: statement PO-000001');
    expect(mail?.text).toContain(`${code} · Test Listing`);
    expect(mail?.text).toContain('Sandbox: a test payout. No real money moved.');
    expect(mail?.text).not.toContain('TESTALIAS');
    expect(
      (as<ProviderBookingView>(await send(host, 'GET', `/account/provider/bookings/${id}`)).money ?? {}) as object,
    ).toMatchObject({ state: 'paid', payout_number: 'PO-000001' });

    // Every booking, and the booking's money with its timeline.
    const list = as<MoneyListView>(await owner.get('/marketplace/money/bookings'));
    expect(list.counts).toMatchObject({ all: 1, paid: 1, held: 0 });
    expect(list.rows).toMatchObject([
      {
        id,
        state: 'paid',
        provider_fils: 20_000,
        commission_fils: 5_000,
        payout: { number: 'PO-000001', paid_on: '2026-11-21', reference: 'TEST-REF' },
        reason: { kind: 'kept', code: 'not_checked_in' },
        act_by: null,
        sandbox: true,
      },
    ]);
    expect(list.providers).toEqual([{ id: providerId, name: 'Test Experiences' }]);
    expect(list.months).toEqual(['2026-11']);
    expect(as<MoneyListView>(await owner.get(`/marketplace/money/bookings?q=${code.slice(3)}`)).total).toBe(1);
    expect(as<MoneyListView>(await owner.get('/marketplace/money/bookings?q=sara')).total).toBe(1);
    expect(as<MoneyListView>(await owner.get('/marketplace/money/bookings?state=held')).rows).toEqual([]);
    expect(as<MoneyListView>(await owner.get('/marketplace/money/bookings?month=2026-12')).total).toBe(0);

    const one = as<MoneyBookingView>(await owner.get(`/marketplace/money/bookings/${id}`));
    expect(one.timeline.map((s) => s.kind)).toEqual([
      'booked',
      'paid',
      'confirmed',
      'free_cancel_ended',
      'service',
      'in_payout',
      'paid_out',
    ]);
    expect(one.timeline.find((s) => s.kind === 'service')?.tag).toBe('not_checked_in');
    expect(one.timeline.find((s) => s.kind === 'paid_out')).toMatchObject({
      by: 'Owner Test',
      number: 'PO-000001',
      note: 'TEST-REF',
      ahead: false,
    });
    expect(one.can_no_show).toBe(false);

    // The change log has both, and the provider's money stays out of an editor's reach.
    const actions = ((await owner.get('/audit')).body?.entries as { action: string }[]).map((e) => e.action);
    expect(actions).toEqual(expect.arrayContaining(['payout.mark_paid', 'payout_details.view']));
    const { editor } = await addEditor(api, owner);
    expect((await editor.get('/marketplace/money/summary')).status).toBe(403);
  });

  it('keeps a payout not sent on its day due until it is, and asks for missing payout details once', async () => {
    const { api, host, listing, guest, providerId } = await setUp();
    const id = String((await book(guest, listing, '2026-11-05', '18:30', 2)).body?.id);
    expect((await confirm(host, id)).status).toBe(200);
    const sent: MailMessage[] = [];
    const mailer = async (m: MailMessage) => {
      sent.push(m);
    };

    // Friday 20 November: payout day is in 2 days.
    api.advance(17 * DAY);
    expect(await runMoneyCheck({ db: api.db, mailer }, api.now())).toEqual({ owner_emails: 1, asked: 0 });
    expect(sent.at(-1)).toMatchObject({
      to: 'owner@example.test',
      subject: 'Payout day is Sunday, 22 November 2026: 1 provider, 20 JOD so far',
    });
    expect(sent.at(-1)?.text).toContain('Test Experiences: 20 JOD, no payout details yet');

    // Saturday 21 November: they are asked for payout details, once.
    api.advance(DAY);
    expect(await runMoneyCheck({ db: api.db, mailer }, api.now())).toEqual({ owner_emails: 0, asked: 1 });
    expect(await runMoneyCheck({ db: api.db, mailer }, api.now())).toEqual({ owner_emails: 0, asked: 0 });
    expect(sent.at(-1)).toMatchObject({ to: host.email, subject: 'Add your payout details so Petra City can pay you' });
    const owner = await signIn(api);
    expect((await inbox(host)).map((n) => `${n.kind}:${n.target_type}`)).toContain('payout_details_needed:payout');
    const todo = as<MoneyTodoView>(await owner.get('/marketplace/money/todo'));
    expect(todo.payouts[0]?.asked_at).toBe(api.now().toISOString());

    // Asked again from the dashboard; refused once they have payout details.
    api.advance(HOUR);
    expect((await owner.post(`/marketplace/money/providers/${providerId}/remind`)).body).toEqual({
      asked_at: api.now().toISOString(),
    });

    // Monday 23 November, not sent yet: still due in the November payout, for Mohamad and for the provider.
    api.advance(2 * DAY);
    expect(as<MoneySummaryView>(await owner.get('/marketplace/money/summary')).next_payout).toEqual({
      payout_day: '2026-11-22',
      last_service_day: '2026-11-20',
      amount_fils: 20_000,
      providers: 1,
    });
    expect(as<EarningsView>(await send(host, 'GET', '/account/provider/earnings'))).toMatchObject({
      today: '2026-11-23',
      next_payout: { payout_day: '2026-11-22', amount_fils: 20_000, bookings: 1 },
      below_minimum: false,
    });
    expect((await send(host, 'POST', '/account/provider/payout-details', ALIAS)).status).toBe(200);
    expect((await owner.post(`/marketplace/money/providers/${providerId}/remind`)).body).toEqual({
      error: 'not_allowed_now',
    });

    // The payout list for the bank, with the full details (in the change log).
    const list = as<PayoutExportView>(await owner.get('/marketplace/money/export/payout'));
    expect(list).toEqual({
      payout: { payout_day: '2026-11-22', last_service_day: '2026-11-20' },
      rows: [
        {
          provider_name: 'Test Experiences',
          holder_name: 'Test Holder',
          method: 'cliq_alias',
          bank_name: null,
          where: 'TESTALIAS',
          amount_fils: 20_000,
          bookings: 1,
        },
      ],
      sandbox: true,
    });
    expect(await api.db('audit_log').where({ action: 'payout_details.export' }).count({ n: '*' })).toEqual([{ n: 1 }]);

    const paid = await owner.post(`/marketplace/money/payouts/${providerId}`, {
      amount_fils: 20_000,
      reference: '',
      fee_fils: null,
      paid_on: '2026-11-23',
    });
    expect(paid.body).toMatchObject({ number: 'PO-000001', payout_day: '2026-11-22', reference: null });
    expect(as<EarningsView>(await send(host, 'GET', '/account/provider/earnings')).next_payout).toMatchObject({
      payout_day: '2026-12-22',
      amount_fils: 0,
    });

    // The month for the accountant.
    const month = as<MonthExportView>(await owner.get('/marketplace/money/export/month?month=2026-11'));
    expect(month).toMatchObject({
      month: '2026-11',
      payments: [{ amount_fils: 25_000, by_hand: false, sandbox: true }],
      refunds: [],
      payouts: [{ number: 'PO-000001', amount_fils: 20_000, fee_fils: null, paid_on: '2026-11-23' }],
      commission: { amount_fils: 5_000, bookings: 1 },
      fees_fils: 0,
    });
    expect((await owner.get('/marketplace/money/export/month?month=11-2026')).status).toBe(400);
  });
});

describe("Provider didn't show (C4.2, Q255, Q258)", () => {
  it('refunds the visitor in full once the service started, counts as the provider cancelling, never after check-in', async () => {
    const { api, owner, host, listing, guest, providerId } = await setUp();
    const booked = await book(guest, listing, '2026-11-05', '18:30', 2);
    const id = String(booked.body?.id);
    const code = String(booked.body?.code);
    expect((await confirm(host, id)).status).toBe(200);
    const noShow = (bookingId: string) =>
      owner.post(`/marketplace/money/bookings/${bookingId}/no-show`, { reason: 'Test reason: nobody came.' });

    // Not before it starts.
    expect((await noShow(id)).body).toEqual({ error: 'not_allowed_now' });
    api.advance(54 * HOUR); // 5 November, 16:00 UTC: it started at 15:30.
    expect(as<MoneyBookingView>(await owner.get(`/marketplace/money/bookings/${id}`)).can_no_show).toBe(true);

    const marked = await noShow(id);
    expect(marked.status).toBe(200);
    const view = as<MoneyBookingView>(marked);
    expect(view).toMatchObject({
      state: 'refunded',
      status: 'cancelled',
      refunded_fils: 25_000,
      provider_fils: 0,
      reason: { kind: 'refund', code: 'provider_no_show' },
      can_no_show: false,
    });
    expect(view.timeline.find((s) => s.kind === 'no_show')).toMatchObject({
      by: 'Owner Test',
      note: 'Test reason: nobody came.',
    });
    expect((await noShow(id)).body).toEqual({ error: 'not_allowed_now' });

    // Both told; the visitor gets the refund's receipt; the provider is not paid for it.
    expect(mailsTo(api.mails, guest.email).map((m) => m.subject)).toEqual(
      expect.arrayContaining([`Your Petra City booking ${code}: a full refund`]),
    );
    expect(mailsTo(api.mails, guest.email).at(-1)?.text).toContain('The provider did not come (Petra City marked it).');
    expect(mailsTo(api.mails, host.email).at(-1)?.subject).toBe(`Petra City marked that you did not come: ${code}`);
    expect((await inbox(guest)).map((n) => n.kind)).toContain('booking_cancelled');
    expect(as<ProviderBookingView>(await send(host, 'GET', `/account/provider/bookings/${id}`)).money).toMatchObject({
      state: 'refunded',
      no_show: true,
    });

    // Counted apart from cancellations after contact details were shared (Q265).
    expect(as<SharedCancelsView>(await owner.get('/marketplace/bookings/shared-cancels')).providers).toMatchObject([
      { provider_id: providerId, cancelled_after_sharing: 0, no_shows: 1 },
    ]);
    const page = (await owner.get(`/providers/${providerId}`)).body?.provider as { bookings: Record<string, number> };
    expect(page.bookings).toMatchObject({ cancelled_by_provider: 1, cancelled_after_sharing: 0, no_shows: 1 });
    expect(as<AdminBookingView>(await owner.get(`/marketplace/bookings/${id}`)).no_show).toEqual({
      at: api.now().toISOString(),
      by: 'Owner Test',
    });

    // Checked in: they met, so it can't be marked.
    const other = await book(guest, listing, '2026-11-06', '18:30', 1);
    const otherId = String(other.body?.id);
    expect((await confirm(host, otherId)).status).toBe(200);
    api.advance(DAY);
    await send(host, 'POST', '/account/provider/check-ins', {
      check_ins: [{ code: String(other.body?.code), at: api.now().toISOString() }],
    });
    expect((await noShow(otherId)).body).toEqual({ error: 'not_allowed_now' });
  });
});

describe('refunds that need Mohamad (C4.2)', () => {
  it('are in To do, emailed each day, and sent again or recorded as sent by hand', async () => {
    const { api, owner, guest, listing } = await setUp();
    const failRefund = async (bookingId: string) => {
      // As the real payment company may: the refund did not go through.
      await api.db('payments').where({ booking_id: bookingId, kind: 'refund' }).update({ status: 'failed' });
    };
    const first = await book(guest, listing, '2026-11-05', '18:30', 2);
    const firstId = String(first.body?.id);
    expect((await send(guest, 'POST', `/account/bookings/${firstId}/cancel`, {})).status).toBe(200);
    await failRefund(firstId);
    api.advance(HOUR);
    const second = await book(guest, listing, '2026-11-05', '18:30', 1);
    const secondId = String(second.body?.id);
    expect((await send(guest, 'POST', `/account/bookings/${secondId}/cancel`, {})).status).toBe(200);
    await failRefund(secondId);

    expect(as<MoneySummaryView>(await owner.get('/marketplace/money/summary'))).toMatchObject({
      refunds_due: { amount_fils: 37_500, bookings: 2 },
      todo: 2,
    });
    const todo = as<MoneyTodoView>(await owner.get('/marketplace/money/todo'));
    expect(todo.refunds).toMatchObject([
      { booking_id: firstId, amount_fils: 25_000, reason: { kind: 'refund', code: 'visitor_in_time' } },
      { booking_id: secondId, amount_fils: 12_500 },
    ]);
    const sent: MailMessage[] = [];
    await runMoneyCheck(
      {
        db: api.db,
        mailer: async (m) => {
          sent.push(m);
        },
      },
      api.now(),
    );
    expect(sent.map((m) => m.subject)).toEqual(['2 refunds need you on Petra City']);

    // Sent by hand, with the transfer's reference on the visitor's receipt.
    const byHand = await owner.post(`/marketplace/money/bookings/${firstId}/refunded-by-hand`, {
      reference: 'TEST-TRANSFER-1',
    });
    expect(byHand.status).toBe(200);
    expect(as<MoneyBookingView>(byHand)).toMatchObject({ state: 'refunded', refunded_fils: 25_000 });
    expect(as<MoneyBookingView>(byHand).timeline.find((s) => s.kind === 'refunded')).toMatchObject({
      tag: 'by_hand',
      note: 'TEST-TRANSFER-1',
    });
    expect(mailsTo(api.mails, guest.email).at(-1)?.text).toContain(
      'Sent by: Petra City, directly (reference TEST-TRANSFER-1)',
    );
    expect(
      await api
        .db('payments')
        .where({ booking_id: firstId, kind: 'refund', company: 'manual', status: 'done' })
        .count({ n: '*' }),
    ).toEqual([{ n: 1 }]);

    // Tried again: the sandbox refunds at once.
    const again = await owner.post(`/marketplace/money/bookings/${secondId}/refund`);
    expect(as<MoneyBookingView>(again)).toMatchObject({ state: 'refunded', refunded_fils: 12_500 });
    expect((await owner.post(`/marketplace/money/bookings/${secondId}/refund`)).body).toEqual({
      error: 'not_allowed_now',
    });
    expect(as<MoneySummaryView>(await owner.get('/marketplace/money/summary')).todo).toBe(0);
  });
});

describe('cancelled after contact details were shared (C4.2, Q265)', () => {
  it('is flagged on Bookings and counted for the provider', async () => {
    const { owner, host, listing, guest, providerId } = await setUp();
    // Booked for this evening: the free cancellation had ended, so contact details open at confirmation.
    const late = await book(guest, listing, '2026-11-03', '18:30', 2);
    const lateId = String(late.body?.id);
    expect((await confirm(host, lateId)).status).toBe(200);
    expect(
      (
        await send(host, 'POST', `/account/provider/bookings/${lateId}/cancel`, {
          reason: 'Test reason: the car broke.',
        })
      ).status,
    ).toBe(200);
    // Cancelled before they were shared: not flagged.
    const early = String((await book(guest, listing, '2026-11-12', '18:30', 1)).body?.id);
    expect((await confirm(host, early)).status).toBe(200);
    expect(
      (await send(host, 'POST', `/account/provider/bookings/${early}/cancel`, { reason: 'Test reason.' })).status,
    ).toBe(200);

    const all = as<AdminBookingsView>(await owner.get('/marketplace/bookings'));
    expect(all.shared_cancels).toBe(1);
    const flagged = as<AdminBookingsView>(await owner.get('/marketplace/bookings?flag=shared_cancel'));
    expect(flagged.bookings.map((b) => b.id)).toEqual([lateId]);
    expect(flagged.bookings[0]?.shared_cancel).toMatchObject({ reason: 'Test reason: the car broke.' });
    expect(as<AdminBookingView>(await owner.get(`/marketplace/bookings/${lateId}`)).provider_shared_cancels).toBe(1);
    expect(as<SharedCancelsView>(await owner.get('/marketplace/bookings/shared-cancels')).providers).toMatchObject([
      { provider_id: providerId, provider_name: 'Test Experiences', cancelled_after_sharing: 1, no_shows: 0 },
    ]);
    const page = (await owner.get(`/providers/${providerId}`)).body?.provider as { bookings: Record<string, number> };
    expect(page.bookings).toMatchObject({ cancelled_by_provider: 2, cancelled_after_sharing: 1, no_shows: 0 });
  });
});
