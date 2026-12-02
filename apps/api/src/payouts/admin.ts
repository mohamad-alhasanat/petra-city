// MARKETPLACE → Money in the dashboard (C4.2; Mohamad 2026-11-29, Q246–Q268; canvas "Petra City · C4 Money and
// payouts", boards 1, 2 and 3). The owner only (`bookings.manage`):
//
//   GET  /marketplace/money/summary                         the tiles, and how many things wait (the menu's count)
//   GET  /marketplace/money/todo                            refunds to send, chargebacks to answer, payouts due
//   GET  /marketplace/money/bookings                        every paid booking's money, by state, provider, month,
//                                                           code or visitor
//   GET  /marketplace/money/bookings/:id                    one booking's money, with its timeline
//   POST /marketplace/money/bookings/:id/no-show            "Provider didn't show" (Q255, Q258): a full refund
//   POST /marketplace/money/bookings/:id/refund             a refund that did not go through: try again
//   POST /marketplace/money/bookings/:id/refunded-by-hand   Petra City sent it itself, with the transfer's reference
//   GET  /marketplace/money/payouts/:providerId             what Mark paid pays a provider, and where (last 4 only)
//   POST /marketplace/money/payouts/:providerId/details     the full payout details for the transfer (change log)
//   POST /marketplace/money/payouts/:providerId             Mark paid: a numbered payout, its statement emailed
//   POST /marketplace/money/providers/:id/remind            ask a provider for payout details (suggestion d)
//   GET  /marketplace/money/export/payout                   the payout list for the bank (suggestion a; change log)
//   GET  /marketplace/money/export/month?month=YYYY-MM      the month for the accountant (suggestion b)
//
// A provider is paid only after the service has started: the payout being made pays the services that started by its
// last service day (the 20th), together, from 20 JOD (Q246, Q250, Q251, Q79), and stays due until it is marked paid.
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import {
  MONEY_PAGE,
  MONEY_ROW_STATES,
  ManualRefundRequestSchema,
  MarkPaidRequestSchema,
  PAYOUT_LAST_SERVICE_DAY,
  PetraCityReasonRequestSchema,
  canMarkNoShow,
  formatJod,
  freeUntilOf,
  isUlid,
  moneyReasonOf,
  newId,
  nextMonth,
  openPayout,
  payoutAfter,
  payoutNumber,
  receiptNumber,
} from '@petra-city/shared';
import type {
  Booking,
  ChargebackView,
  MoneyBookingView,
  MoneyListView,
  MoneyRowState,
  MoneyRowView,
  MoneySummaryView,
  MoneyTodoView,
  MonthExportView,
  MonthMoneyLine,
  NextPayoutView,
  PayoutDetails,
  PayoutDetailsView,
  PayoutExportView,
  PayoutMethod,
  PayoutToPayView,
  RefundToSendView,
  TimelineKind,
  TimelineStepView,
} from '@petra-city/shared';
import { notifyProvider } from '../accounts/notifications.ts';
import { writeAudit } from '../audit.ts';
import { me, requirePermission } from '../auth/guard.ts';
import * as bookingEmails from '../bookings/emails.ts';
import {
  emailOf,
  emailRefunds,
  expireBookings,
  mailBooking,
  readBooking,
  refundAndTell,
  send,
  tell,
} from '../bookings/routes.ts';
import type { PackBuilder } from '../content/pack.ts';
import { readBody, sendError } from '../http.ts';
import type { Mailer } from '../mail.ts';
import { CHARGE_COMPANY, paymentsOfBooking, refundBooking } from '../payments/payments.ts';
import { fromDbTime, toDbTime } from '../time.ts';
import { payoutDetailsNeeded, payoutSent } from './emails.ts';
import { moneyBook } from './money.ts';
import type { BookingMoney, MoneyBook } from './money.ts';
import { payoutsOf, statementOf } from './routes.ts';
import { openPayoutDetails } from './seal.ts';

export interface AdminMoneyDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  readonly mailer?: Mailer | null;
  /** "Provider didn't show" counts against the provider in the Petra City order: the ranking file is written again. */
  readonly pack?: PackBuilder | null;
  /** Opens the payout details for Mark paid and the payout list (PAYOUT_KEY). */
  readonly payoutKey?: Buffer | null;
}

type Row = Record<string, unknown>;

const isMysql = (db: Knex): boolean => (db.client as { dialect?: string }).dialect === 'mysql';

/** The end of a day in Petra (UTC+3 all year since 2022), as a moment. */
const endOfDay = (day: string): string => new Date(`${day}T23:59:59+03:00`).toISOString();

/** A payout's last service day: the 20th of its month (Q250). */
const lastServiceDayOf = (payoutDay: string): string =>
  `${payoutDay.slice(0, 7)}-${String(PAYOUT_LAST_SERVICE_DAY).padStart(2, '0')}`;

/** What a booking's visitor paid that is not refunded or taken back yet. */
const heldOf = (b: BookingMoney): number =>
  Math.max(0, b.paid_fils - b.refunded_fils - (b.chargeback?.amount_fils ?? 0));

const providerNameOf = (book: MoneyBook, b: BookingMoney): string | null =>
  (b.provider_id ? book.providers.get(b.provider_id)?.name : undefined) ?? b.provider_name;

/** A booking's line on the Money page. */
export function rowView(book: MoneyBook, b: BookingMoney, at: Date): MoneyRowView {
  const refunded = b.state === 'refunded' || b.state === 'refund_due';
  const free = freeUntilOf(b.cancellation, new Date(b.starts_at));
  return {
    id: b.id,
    code: b.code,
    visitor: b.visitor,
    provider_id: b.provider_id,
    provider_name: providerNameOf(book, b),
    listing_name: b.listing_name,
    paid_fils: b.paid_fils,
    refunded_fils: b.refunded_fils,
    cancellation: b.cancellation,
    free_until: free ? free.toISOString() : null,
    day: b.day,
    starts_at: b.starts_at,
    state: b.chargeback ? 'chargeback' : b.state,
    provider_fils: refunded ? 0 : b.provider_fils,
    commission_fils: refunded ? 0 : b.commission_fils,
    payout_day: b.payout_day,
    payout: b.payout
      ? { id: b.payout.id, number: b.payout.number, paid_on: b.payout.paid_on, reference: b.payout.reference }
      : null,
    reason: moneyReasonOf(b, at),
    chargeback: b.chargeback ? { amount_fils: b.chargeback.amount_fils, at: b.chargeback.at } : null,
    act_by: b.state === 'held' || b.state === 'due' || b.state === 'waiting' ? b.payout_day : null,
    sandbox: b.sandbox,
  };
}

/** A provider the payout being made pays, not paid yet. */
export interface DuePayout {
  readonly provider_id: string;
  readonly name: string;
  readonly account_id: string;
  readonly leaving: boolean;
  readonly amount_fils: number;
  readonly bookings: number;
}

/** The providers the payout being made pays, not paid yet: 20 JOD or more of services up to its 20th, or leaving. */
export function duePayouts(book: MoneyBook): DuePayout[] {
  const due: DuePayout[] = [];
  for (const [id, plan] of book.plans) {
    if (!plan.open_due) continue;
    const p = book.providers.get(id);
    due.push({
      provider_id: id,
      name: p?.name ?? '',
      account_id: p?.account_id ?? '',
      leaving: p?.leaving ?? false,
      amount_fils: plan.in_open.amount_fils,
      bookings: plan.in_open.bookings,
    });
  }
  return due.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The next payout on the Money page: the one being made while it is still to come or still owes someone; otherwise
 * the one after it, with what it pays so far (providers under 20 JOD left out).
 */
export function nextPayoutOf(book: MoneyBook): { readonly view: NextPayoutView; readonly due: readonly DuePayout[] } {
  const open = openPayout(book.today);
  const due = duePayouts(book);
  if (book.today <= open.payout_day || due.length > 0) {
    return {
      view: { ...open, amount_fils: due.reduce((n, d) => n + d.amount_fils, 0), providers: due.length },
      due,
    };
  }
  const after = payoutAfter(open);
  let amount = 0;
  let providers = 0;
  for (const plan of book.plans.values()) {
    if (plan.next.payout_day !== after.payout_day || plan.below_minimum || plan.in_next.amount_fils === 0) continue;
    amount += plan.in_next.amount_fils;
    providers += 1;
  }
  return { view: { ...after, amount_fils: amount, providers }, due: [] };
}

/** The tiles (board 1). */
export function summaryOf(book: MoneyBook, at: Date): MoneySummaryView {
  const held = { amount_fils: 0, bookings: 0 };
  const refundable = { amount_fils: 0, bookings: 0 };
  const refundsDue = { amount_fils: 0, bookings: 0 };
  const month = book.today.slice(0, 7);
  let chargebacks = 0;
  let commission = 0;
  for (const b of book.rows) {
    const amount = heldOf(b);
    if ((b.state === 'held' || b.state === 'due' || b.state === 'waiting' || b.state === 'refund_due') && amount > 0) {
      held.amount_fils += amount;
      held.bookings += 1;
    }
    if (b.state === 'held') {
      const free = freeUntilOf(b.cancellation, new Date(b.starts_at));
      if (free && free.getTime() > at.getTime() && amount > 0) {
        refundable.amount_fils += amount;
        refundable.bookings += 1;
      }
    }
    if (b.state === 'refund_due') {
      refundsDue.amount_fils += amount;
      refundsDue.bookings += 1;
    }
    if (b.chargeback?.open) chargebacks += 1;
    if (b.day.slice(0, 7) === month && b.state !== 'refunded' && b.state !== 'refund_due') {
      commission += b.commission_fils;
    }
  }
  const next = nextPayoutOf(book);
  return {
    today: book.today,
    held,
    refundable,
    next_payout: next.view,
    refunds_due: refundsDue,
    chargebacks,
    commission_month: { month, amount_fils: commission },
    todo: refundsDue.bookings + chargebacks + next.due.length,
    sandbox: CHARGE_COMPANY === 'sandbox',
  };
}

/** Refunds to send, oldest first. */
export function refundsToSend(book: MoneyBook, at: Date): RefundToSendView[] {
  return book.rows
    .filter((b) => b.state === 'refund_due')
    .map((b) => ({
      booking_id: b.id,
      code: b.code,
      visitor: b.visitor,
      listing_name: b.listing_name,
      provider_name: providerNameOf(book, b),
      amount_fils: heldOf(b),
      reason: moneyReasonOf(b, at),
      since: b.refund_failed_at ?? b.ended_at ?? b.starts_at,
    }))
    .sort((a, b) => a.since.localeCompare(b.since));
}

/** How each provider is paid (the last 4 characters only), by provider. */
async function detailsOf(db: Knex, providerIds: readonly string[]): Promise<Map<string, PayoutDetailsView>> {
  const found = new Map<string, PayoutDetailsView>();
  if (providerIds.length === 0) return found;
  const rows = (await db('payout_details')
    .whereIn('provider_id', providerIds)
    .select('provider_id', 'method', 'ending', 'updated_at')) as Row[];
  for (const r of rows) {
    found.set(String(r.provider_id), {
      method: r.method as PayoutMethod,
      ending: String(r.ending),
      updated_at: fromDbTime(String(r.updated_at)),
    });
  }
  return found;
}

/** When each account was last asked to add payout details (suggestion d). */
async function askedAt(db: Knex, accountIds: readonly string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  const ids = accountIds.filter((id) => id !== '');
  if (ids.length === 0) return found;
  const rows = (await db('account_notifications')
    .whereIn('account_id', ids)
    .where({ kind: 'payout_details_needed' })
    .groupBy('account_id')
    .select('account_id')
    .max({ at: 'created_at' })) as { account_id: string; at: unknown }[];
  for (const r of rows) if (r.at) found.set(r.account_id, fromDbTime(String(r.at)));
  return found;
}

/**
 * Asks a provider for payout details (suggestion d): in the app's Notifications (it opens Payout details) and by
 * email, with what they are owed and its payout.
 */
export async function askForDetails(
  db: Knex,
  mailer: Mailer | null | undefined,
  provider: { readonly id: string; readonly account_id: string },
  amountFils: number,
  payoutDay: string,
  at: Date,
): Promise<void> {
  await notifyProvider(
    db,
    provider.id,
    { kind: 'payout_details_needed', subject: `${formatJod(amountFils)} JOD`, target_type: 'payout', target_id: null },
    at,
  );
  const email = await emailOf(db, provider.account_id);
  await send(mailer, email ? payoutDetailsNeeded(email, amountFils, payoutDay) : null);
}

/** Where a payout goes, written out: the IBAN, the CliQ alias or the CliQ mobile number. */
const whereOf = (d: PayoutDetails): string =>
  d.method === 'iban' ? d.iban : d.method === 'cliq_alias' ? d.alias : d.mobile;

/** The names of dashboard users, by id. */
async function userNames(db: Knex, ids: readonly (string | null | undefined)[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter((id): id is string => !!id))];
  if (wanted.length === 0) return new Map();
  const rows = (await db('users').whereIn('id', wanted).select('id', 'name')) as { id: string; name: string }[];
  return new Map(rows.map((u) => [u.id, u.name]));
}

/** The order of steps that happened at the same moment. */
const STEP_ORDER: Readonly<Record<TimelineKind, number>> = {
  booked: 0,
  paid: 1,
  confirmed: 2,
  free_cancel_ended: 3,
  service: 4,
  checked_in: 5,
  no_show: 6,
  cancelled: 6,
  declined: 6,
  expired: 6,
  refund_failed: 7,
  refunded: 8,
  in_payout: 9,
  paid_out: 10,
  chargeback: 11,
};

/** A booking's money, step by step (board 2), with when and who; the payout's steps still to come at the end. */
async function timelineOf(
  db: Knex,
  booking: Booking,
  b: BookingMoney,
  providerName: string | null,
  at: Date,
): Promise<TimelineStepView[]> {
  const payments = await paymentsOfBooking(db, booking.id);
  // Who cancelled it for Petra City: the change log says.
  const cancelLine =
    booking.cancelled_by === 'petra_city'
      ? ((await db('audit_log')
          .where({ action: 'booking.cancel', entity_type: 'bookings', entity_id: booking.id })
          .orderBy('id', 'desc')
          .first('user_id')) as { user_id: string | null } | undefined)
      : undefined;
  const names = await userNames(db, [booking.no_show_by, b.payout?.paid_by, cancelLine?.user_id]);
  const now = at.getTime();
  const steps: TimelineStepView[] = [];
  const add = (kind: TimelineKind, when: string | null, more: Partial<TimelineStepView> = {}) =>
    steps.push({
      kind,
      at: when,
      by: null,
      amount_fils: null,
      number: null,
      note: null,
      tag: null,
      payout_day: null,
      sandbox: false,
      ahead: when === null || Date.parse(when) > now,
      ...more,
    });

  add('booked', booking.created_at, { by: b.visitor });
  for (const p of payments) {
    const receipt = p.receipt_no ? receiptNumber(p.receipt_no) : null;
    const sandbox = p.company === 'sandbox';
    if (p.kind === 'charge' && p.status === 'done') {
      add('paid', p.done_at ?? p.created_at, { by: b.visitor, amount_fils: p.amount_fils, number: receipt, sandbox });
    } else if (p.kind === 'refund' && p.status === 'failed') {
      add('refund_failed', p.updated_at, { amount_fils: p.amount_fils, sandbox });
    } else if (p.kind === 'refund' && p.status === 'done') {
      const byHand = p.company === 'manual';
      add('refunded', p.done_at ?? p.created_at, {
        amount_fils: p.amount_fils,
        number: receipt,
        tag: byHand ? 'by_hand' : null,
        note: byHand ? p.company_ref : null,
        sandbox,
      });
    } else if (p.kind === 'chargeback' && (p.status === 'pending' || p.status === 'done')) {
      add('chargeback', p.created_at, { amount_fils: p.amount_fils });
    }
  }
  if (booking.confirmed_at) {
    add('confirmed', booking.confirmed_at, { by: providerName, tag: booking.instant ? 'instant' : null });
  }
  const free = freeUntilOf(booking.cancellation, new Date(booking.starts_at));
  const endedAt = booking.ended_at ? Date.parse(booking.ended_at) : null;
  const on = booking.status === 'waiting' || booking.status === 'confirmed' || booking.status === 'checked_in';
  if (free && (on || (endedAt !== null && endedAt > free.getTime()))) add('free_cancel_ended', free.toISOString());
  // The service date, unless it was called off with everything paid back before it (the provider is paid for late
  // cancellations, Q267); a no-show's is shown with it.
  const calledOff =
    booking.status === 'declined' ||
    booking.status === 'expired' ||
    (booking.status === 'cancelled' && booking.refund === 'full' && !booking.no_show_at);
  if (!calledOff) {
    const started = Date.parse(booking.starts_at) <= now;
    add('service', booking.starts_at, {
      tag: (booking.status === 'confirmed' && started) || booking.no_show_at ? 'not_checked_in' : null,
    });
  }
  if (booking.checked_in_at) add('checked_in', booking.checked_in_at, { by: providerName });
  if (booking.no_show_at) {
    add('no_show', booking.no_show_at, {
      by: booking.no_show_by ? (names.get(booking.no_show_by) ?? null) : null,
      note: booking.cancel_reason,
    });
  } else if (booking.status === 'cancelled' && booking.ended_at) {
    const by =
      booking.cancelled_by === 'visitor'
        ? b.visitor
        : booking.cancelled_by === 'provider'
          ? providerName
          : cancelLine?.user_id
            ? (names.get(cancelLine.user_id) ?? null)
            : null;
    add('cancelled', booking.ended_at, { by, note: booking.cancel_reason });
  } else if (booking.status === 'declined' && booking.ended_at) {
    add('declined', booking.ended_at, { by: providerName, note: booking.cancel_reason });
  } else if (booking.status === 'expired' && booking.ended_at) {
    add('expired', booking.ended_at);
  }
  if (b.state === 'paid' && b.payout) {
    add('in_payout', endOfDay(lastServiceDayOf(b.payout.payout_day)), {
      tag: 'automatic',
      payout_day: b.payout.payout_day,
    });
    add('paid_out', new Date(`${b.payout.paid_on}T12:00:00+03:00`).toISOString(), {
      by: b.payout.paid_by ? (names.get(b.payout.paid_by) ?? null) : null,
      amount_fils: b.provider_fils,
      number: b.payout.number,
      note: b.payout.reference,
      payout_day: b.payout.payout_day,
      sandbox: b.sandbox,
      ahead: false,
    });
  } else if ((b.state === 'held' || b.state === 'due') && b.payout_day) {
    add('in_payout', endOfDay(lastServiceDayOf(b.payout_day)), { tag: 'automatic', payout_day: b.payout_day });
    add('paid_out', null, { amount_fils: b.provider_fils, payout_day: b.payout_day, ahead: true });
  }
  // In time order; steps still to come keep their order at the end.
  const key = (s: TimelineStepView) => (s.ahead ? '~' : (s.at ?? '~'));
  return steps
    .map((s, i) => ({ s, i }))
    .sort((x, y) => {
      if (x.s.ahead !== y.s.ahead) return x.s.ahead ? 1 : -1;
      if (x.s.ahead) return x.i - y.i;
      return key(x.s).localeCompare(key(y.s)) || STEP_ORDER[x.s.kind] - STEP_ORDER[y.s.kind] || x.i - y.i;
    })
    .map(({ s }) => s);
}

/** The bookings a month report counts: payments and refunds done that month in Petra. */
async function monthPayments(
  db: Knex,
  month: string,
): Promise<{ payments: MonthMoneyLine[]; refunds: MonthMoneyLine[] }> {
  const from = new Date(`${month}-01T00:00:00+03:00`);
  const to = new Date(`${nextMonth(month)}-01T00:00:00+03:00`);
  const rows = (await db('payments')
    .join('bookings', 'bookings.id', 'payments.booking_id')
    .where('payments.status', 'done')
    .whereIn('payments.kind', ['charge', 'refund'])
    .andWhere('payments.done_at', '>=', toDbTime(from))
    .andWhere('payments.done_at', '<', toDbTime(to))
    .orderBy([
      { column: 'payments.done_at', order: 'asc' },
      { column: 'payments.id', order: 'asc' },
    ])
    .select(
      'payments.kind',
      'payments.receipt_no',
      'payments.amount_fils',
      'payments.company',
      'payments.done_at',
      'bookings.code',
    )) as Row[];
  const line = (r: Row): MonthMoneyLine => ({
    receipt: r.receipt_no ? receiptNumber(Number(r.receipt_no)) : null,
    code: String(r.code),
    at: fromDbTime(String(r.done_at)),
    amount_fils: Number(r.amount_fils),
    by_hand: r.company === 'manual',
    sandbox: r.company === 'sandbox',
  });
  return {
    payments: rows.filter((r) => r.kind === 'charge').map(line),
    refunds: rows.filter((r) => r.kind === 'refund').map(line),
  };
}

/** Thrown inside Mark paid's transaction when a booking left the payout meanwhile: nothing is saved. */
class PayoutChanged extends Error {}

export function adminMoneyRoutes({
  db,
  now,
  mailer = null,
  pack = null,
  payoutKey = null,
}: AdminMoneyDependencies): Router {
  const router = express.Router();
  const manage = requirePermission('bookings.manage');

  const providerRow = async (id: string) =>
    isUlid(id)
      ? ((await db('providers').where({ id }).first('id', 'business_name', 'account_id', 'leaving_at')) as
          { id: string; business_name: string; account_id: string; leaving_at: unknown } | undefined)
      : undefined;

  /** One booking's money with its timeline (board 2); null when it was never paid. */
  async function bookingMoneyView(id: string, at: Date): Promise<MoneyBookingView | null> {
    const row = isUlid(id) ? ((await db('bookings').where({ id }).first()) as Row | undefined) : undefined;
    if (!row) return null;
    const booking = readBooking(row);
    const book = await moneyBook(db, at, booking.provider_id ? { providerId: booking.provider_id } : {});
    const b = book.byId.get(id);
    if (!b) return null;
    const view = rowView(book, b, at);
    const plan = booking.provider_id ? book.plans.get(booking.provider_id) : undefined;
    let payoutTotal: number | null = null;
    if (plan && b.state === 'due' && b.payout_day) {
      if (plan.open_due && b.payout_day === plan.open.payout_day) payoutTotal = plan.in_open.amount_fils;
      else if (b.payout_day === plan.next.payout_day) payoutTotal = plan.in_next.amount_fils;
    }
    return {
      ...view,
      timeline: await timelineOf(db, booking, b, view.provider_name, at),
      can_no_show: canMarkNoShow(booking, at),
      can_refund: b.state === 'refund_due',
      guests: booking.guests,
      total_fils: booking.total_fils,
      status: booking.status,
      payout_total_fils: payoutTotal,
    };
  }

  router.get('/marketplace/money/summary', manage, async (_req, res) => {
    const at = now();
    await expireBookings(db, at, mailer);
    res.json(summaryOf(await moneyBook(db, at), at));
  });

  router.get('/marketplace/money/todo', manage, async (_req, res) => {
    const at = now();
    await expireBookings(db, at, mailer);
    const book = await moneyBook(db, at);
    const chargebacks: ChargebackView[] = book.rows
      .filter((b) => b.chargeback?.open)
      .map((b) => ({
        booking_id: b.id,
        code: b.code,
        visitor: b.visitor,
        listing_name: b.listing_name,
        provider_name: providerNameOf(book, b),
        amount_fils: b.chargeback?.amount_fils ?? 0,
        paid_out: b.state === 'paid',
        since: b.chargeback?.at ?? b.starts_at,
      }))
      .sort((a, b) => a.since.localeCompare(b.since));
    const due = duePayouts(book);
    const details = await detailsOf(
      db,
      due.map((d) => d.provider_id),
    );
    const asked = await askedAt(
      db,
      due.map((d) => d.account_id),
    );
    const view: MoneyTodoView = {
      today: book.today,
      refunds: refundsToSend(book, at),
      chargebacks,
      payout: openPayout(book.today),
      payouts: due.map((d) => ({
        provider_id: d.provider_id,
        provider_name: d.name,
        amount_fils: d.amount_fils,
        bookings: d.bookings,
        details: details.get(d.provider_id) ?? null,
        leaving: d.leaving,
        asked_at: asked.get(d.account_id) ?? null,
      })),
    };
    res.json(view);
  });

  router.get('/marketplace/money/bookings', manage, async (req, res) => {
    const at = now();
    await expireBookings(db, at, mailer);
    const book = await moneyBook(db, at);
    const stateParam = String(req.query.state ?? '');
    const state = (MONEY_ROW_STATES as readonly string[]).includes(stateParam) ? (stateParam as MoneyRowState) : null;
    const provider = String(req.query.provider ?? '');
    const monthParam = String(req.query.month ?? '');
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam) ? monthParam : null;
    const q = String(req.query.q ?? '')
      .trim()
      .toLowerCase()
      .slice(0, 100);
    const bare = q.replace(/^pc-?/, '');
    const limit = Math.min(1000, Math.max(1, Math.floor(Number(req.query.limit)) || MONEY_PAGE));

    const views = book.rows.map((b) => rowView(book, b, at));
    const matches = views.filter(
      (v) =>
        (!isUlid(provider) || v.provider_id === provider) &&
        (!month || v.day.startsWith(month)) &&
        (!q ||
          v.code.toLowerCase().includes(q) ||
          (bare !== '' && v.code.toLowerCase().includes(bare)) ||
          (v.visitor ?? '').toLowerCase().includes(q)),
    );
    const counts = Object.fromEntries([['all', matches.length], ...MONEY_ROW_STATES.map((s) => [s, 0])]) as Record<
      MoneyRowState | 'all',
      number
    >;
    for (const v of matches) counts[v.state] += 1;
    const chosen = state ? matches.filter((v) => v.state === state) : matches;
    const providers = new Map<string, string>();
    for (const v of views) if (v.provider_id) providers.set(v.provider_id, v.provider_name ?? '');
    const result: MoneyListView = {
      today: book.today,
      rows: chosen.slice(0, limit),
      counts,
      total: chosen.length,
      providers: [...providers].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
      months: [...new Set(views.map((v) => v.day.slice(0, 7)))].sort().reverse(),
    };
    res.json(result);
  });

  router.get('/marketplace/money/bookings/:id', manage, async (req, res) => {
    const at = now();
    await expireBookings(db, at, mailer);
    const view = await bookingMoneyView(String(req.params.id), at);
    if (!view) return sendError(res, 404, 'not_found');
    res.json(view);
  });

  router.post('/marketplace/money/bookings/:id/no-show', manage, async (req, res) => {
    const body = readBody(PetraCityReasonRequestSchema, req, res);
    if (!body) return;
    const at = now();
    const id = String(req.params.id);
    const row = isUlid(id) ? ((await db('bookings').where({ id }).first()) as Row | undefined) : undefined;
    if (!row) return sendError(res, 404, 'not_found');
    const before = readBooking(row);
    const userId = me(res).user.id;
    // Confirmed, started, not checked in, not paid out yet (Q255, Q258): it counts as the provider cancelling.
    const changed = canMarkNoShow(before, at)
      ? await db('bookings')
          .where({ id, status: 'confirmed' })
          .whereNull('payout_id')
          .update({
            status: 'cancelled',
            cancelled_by: 'provider',
            cancel_reason: body.reason,
            refund: 'full',
            ended_at: toDbTime(at),
            no_show_at: toDbTime(at),
            no_show_by: userId,
            updated_at: toDbTime(at),
          })
      : 0;
    if (changed !== 1) return sendError(res, 409, 'not_allowed_now');
    const b: Booking = {
      ...before,
      status: 'cancelled',
      cancelled_by: 'provider',
      cancel_reason: body.reason,
      refund: 'full',
      ended_at: at.toISOString(),
      no_show_at: at.toISOString(),
      no_show_by: userId,
      updated_at: at.toISOString(),
    };
    await writeAudit(
      db,
      {
        userId,
        action: 'booking.no_show',
        entityType: 'bookings',
        entityId: b.id,
        before: { code: b.code, status: before.status },
        after: { status: 'cancelled', cancelled_by: 'provider', refund: 'full', no_show: true },
        note: body.reason,
      },
      at,
    );
    await tell(db, b.account_id, 'booking_cancelled', b, at, body.reason);
    const providerAccount = b.provider_id ? ((await providerRow(b.provider_id))?.account_id ?? null) : null;
    await tell(db, providerAccount, 'booking_petra_city_cancelled', b, at, body.reason);
    const mail = await mailBooking(db, b);
    const visitorEmail = await emailOf(db, b.account_id);
    await send(mailer, visitorEmail ? bookingEmails.visitorNoShow(visitorEmail, mail) : null);
    const providerEmail = await emailOf(db, providerAccount);
    await send(mailer, providerEmail ? bookingEmails.providerNoShow(providerEmail, mail) : null);
    await refundAndTell(db, b, at, mailer);
    // It counts against the provider in the Petra City order (Stage F1).
    if (pack) await pack.refreshRanking();
    res.json(await bookingMoneyView(id, at));
  });

  /** A booking whose refund did not go through, or null (the request is answered). */
  async function refundDue(id: string, res: express.Response, at: Date): Promise<Booking | null> {
    const row = isUlid(id) ? ((await db('bookings').where({ id }).first()) as Row | undefined) : undefined;
    if (!row) {
      sendError(res, 404, 'not_found');
      return null;
    }
    const booking = readBooking(row);
    const book = await moneyBook(db, at, booking.provider_id ? { providerId: booking.provider_id } : {});
    if (book.byId.get(id)?.state !== 'refund_due') {
      sendError(res, 409, 'not_allowed_now');
      return null;
    }
    return booking;
  }

  router.post('/marketplace/money/bookings/:id/refund', manage, async (req, res) => {
    const at = now();
    const id = String(req.params.id);
    const booking = await refundDue(id, res, at);
    if (!booking) return;
    await refundAndTell(db, booking, at, mailer);
    await writeAudit(
      db,
      { userId: me(res).user.id, action: 'payment.refund_again', entityType: 'bookings', entityId: id },
      at,
    );
    res.json(await bookingMoneyView(id, at));
  });

  router.post('/marketplace/money/bookings/:id/refunded-by-hand', manage, async (req, res) => {
    const body = readBody(ManualRefundRequestSchema, req, res);
    if (!body) return;
    const at = now();
    const id = String(req.params.id);
    const booking = await refundDue(id, res, at);
    if (!booking) return;
    const refunds = await refundBooking(db, id, at, body.reference);
    await emailRefunds(db, booking, refunds, mailer);
    await writeAudit(
      db,
      {
        userId: me(res).user.id,
        action: 'payment.refund_by_hand',
        entityType: 'bookings',
        entityId: id,
        after: { amount_fils: refunds.reduce((n, r) => n + r.amount_fils, 0) },
        note: body.reference,
      },
      at,
    );
    res.json(await bookingMoneyView(id, at));
  });

  router.get('/marketplace/money/payouts/:providerId', manage, async (req, res) => {
    const at = now();
    const provider = await providerRow(String(req.params.providerId));
    if (!provider) return sendError(res, 404, 'not_found');
    const book = await moneyBook(db, at, { providerId: provider.id });
    const plan = book.plans.get(provider.id);
    const lines =
      plan && plan.open_due
        ? book.rows.filter((b) => b.state === 'due' && b.payout_day === plan.open.payout_day).reverse()
        : [];
    const last = (await db('payouts').orderBy('number', 'desc').first('number')) as
      { number: number | string } | undefined;
    const view: PayoutToPayView = {
      provider_id: provider.id,
      provider_name: provider.business_name,
      amount_fils: lines.reduce((n, b) => n + b.provider_fils, 0),
      bookings: lines.length,
      details: (await detailsOf(db, [provider.id])).get(provider.id) ?? null,
      leaving: provider.leaving_at !== null && provider.leaving_at !== undefined,
      asked_at: (await askedAt(db, [provider.account_id])).get(provider.account_id) ?? null,
      today: book.today,
      payout: plan?.open ?? openPayout(book.today),
      lines: lines.map((b) => ({
        booking_id: b.id,
        code: b.code,
        listing_name: b.listing_name,
        day: b.day,
        total_fils: b.total_fils,
        provider_fils: b.provider_fils,
      })),
      sandbox: lines.some((b) => b.sandbox),
      number: payoutNumber(Number(last?.number ?? 0) + 1),
      last_payout: (await payoutsOf(db, provider.id, 1))[0] ?? null,
    };
    res.json(view);
  });

  router.post('/marketplace/money/payouts/:providerId/details', manage, async (req, res) => {
    const provider = await providerRow(String(req.params.providerId));
    if (!provider) return sendError(res, 404, 'not_found');
    const row = (await db('payout_details').where({ provider_id: provider.id }).first('sealed')) as
      { sealed: string } | undefined;
    if (!row) return sendError(res, 404, 'not_found');
    const details = payoutKey ? openPayoutDetails(payoutKey, row.sealed) : null;
    if (!details) return sendError(res, 503, 'payouts_unavailable');
    // Only the owner sees them in full, and each look is in the change log.
    await writeAudit(
      db,
      { userId: me(res).user.id, action: 'payout_details.view', entityType: 'providers', entityId: provider.id },
      now(),
    );
    res.json(details);
  });

  router.post('/marketplace/money/payouts/:providerId', manage, async (req, res) => {
    const body = readBody(MarkPaidRequestSchema, req, res);
    if (!body) return;
    const at = now();
    const provider = await providerRow(String(req.params.providerId));
    if (!provider) return sendError(res, 404, 'not_found');
    const details = (await db('payout_details').where({ provider_id: provider.id }).first('method', 'ending')) as
      { method: PayoutMethod; ending: string } | undefined;
    if (!details) return sendError(res, 409, 'payout_details_missing');
    const userId = me(res).user.id;
    let outcome: { readonly id: string } | 'changed' | 'paid_on';
    try {
      outcome = await db.transaction(async (trx) => {
        const book = await moneyBook(trx, at, { providerId: provider.id });
        const plan = book.plans.get(provider.id);
        if (!plan || !plan.open_due) return 'changed' as const;
        const lines = book.rows.filter((b) => b.state === 'due' && b.payout_day === plan.open.payout_day);
        const amount = lines.reduce((n, b) => n + b.provider_fils, 0);
        if (amount !== body.amount_fils || lines.length === 0) return 'changed' as const;
        // Paid on a day after its services started, and not in the future.
        const latest =
          lines
            .map((b) => b.day)
            .sort()
            .at(-1) ?? plan.open.last_service_day;
        if (body.paid_on > book.today || body.paid_on < latest) return 'paid_on' as const;
        const lastQuery = trx('payouts').orderBy('number', 'desc');
        if (isMysql(trx)) lastQuery.forUpdate();
        const last = (await lastQuery.first('number')) as { number: number | string } | undefined;
        const id = newId(at.getTime());
        await trx('payouts').insert({
          id,
          number: Number(last?.number ?? 0) + 1,
          provider_id: provider.id,
          provider_name: provider.business_name,
          payout_day: plan.open.payout_day,
          last_service_day: plan.open.last_service_day,
          amount_fils: amount,
          bookings: lines.length,
          fee_fils: body.fee_fils,
          reference: body.reference,
          method: details.method,
          ending: details.ending,
          sandbox: lines.some((b) => b.sandbox),
          paid_on: body.paid_on,
          paid_by: userId,
          created_at: toDbTime(at),
        });
        const changed = await trx('bookings')
          .whereIn(
            'id',
            lines.map((b) => b.id),
          )
          .whereNull('payout_id')
          .update({ payout_id: id, updated_at: toDbTime(at) });
        if (changed !== lines.length) throw new PayoutChanged();
        return { id };
      });
    } catch (error) {
      if (!(error instanceof PayoutChanged)) throw error;
      outcome = 'changed';
    }
    if (outcome === 'paid_on') {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'paid_on', message: 'date_invalid' }] });
    }
    if (outcome === 'changed') return sendError(res, 409, 'payout_changed');
    const statement = await statementOf(db, outcome.id);
    if (!statement) return sendError(res, 500, 'internal_error');
    await writeAudit(
      db,
      {
        userId,
        action: 'payout.mark_paid',
        entityType: 'payouts',
        entityId: statement.id,
        after: {
          number: statement.number,
          provider_id: provider.id,
          amount_fils: statement.amount_fils,
          bookings: statement.bookings,
          fee_fils: body.fee_fils,
          paid_on: statement.paid_on,
        },
        note: statement.reference,
      },
      at,
    );
    await notifyProvider(
      db,
      provider.id,
      {
        kind: 'payout_sent',
        subject: `${statement.number} · ${formatJod(statement.amount_fils)} JOD`,
        target_type: 'payout',
        target_id: statement.id,
      },
      at,
    );
    const email = await emailOf(db, provider.account_id);
    await send(mailer, email ? payoutSent(email, statement) : null);
    res.json(statement);
  });

  router.post('/marketplace/money/providers/:id/remind', manage, async (req, res) => {
    const at = now();
    const provider = await providerRow(String(req.params.id));
    if (!provider) return sendError(res, 404, 'not_found');
    if (await db('payout_details').where({ provider_id: provider.id }).first('provider_id')) {
      return sendError(res, 409, 'not_allowed_now');
    }
    const book = await moneyBook(db, at, { providerId: provider.id });
    const plan = book.plans.get(provider.id);
    const amount = plan ? (plan.open_due ? plan.in_open.amount_fils : plan.in_next.amount_fils) : 0;
    const payoutDay = plan
      ? plan.open_due
        ? plan.open.payout_day
        : plan.next.payout_day
      : openPayout(book.today).payout_day;
    await askForDetails(db, mailer, provider, amount, payoutDay, at);
    await writeAudit(
      db,
      { userId: me(res).user.id, action: 'payout_details.remind', entityType: 'providers', entityId: provider.id },
      at,
    );
    res.json({ asked_at: at.toISOString() });
  });

  router.get('/marketplace/money/export/payout', manage, async (_req, res) => {
    const at = now();
    const book = await moneyBook(db, at);
    const due = duePayouts(book);
    const sealed = new Map(
      (
        (await db('payout_details')
          .whereIn(
            'provider_id',
            due.map((d) => d.provider_id),
          )
          .select('provider_id', 'method', 'sealed')) as { provider_id: string; method: PayoutMethod; sealed: string }[]
      ).map((r) => [r.provider_id, r]),
    );
    const view: PayoutExportView = {
      payout: openPayout(book.today),
      rows: due.map((d) => {
        const s = sealed.get(d.provider_id);
        const details = s && payoutKey ? openPayoutDetails(payoutKey, s.sealed) : null;
        return {
          provider_name: d.name,
          holder_name: details?.holder_name ?? null,
          method: details?.method ?? s?.method ?? null,
          bank_name: details?.method === 'iban' ? details.bank_name : null,
          where: details ? whereOf(details) : null,
          amount_fils: d.amount_fils,
          bookings: d.bookings,
        };
      }),
      sandbox: CHARGE_COMPANY === 'sandbox',
    };
    // The full details leave the server: the change log records it.
    await writeAudit(
      db,
      {
        userId: me(res).user.id,
        action: 'payout_details.export',
        // No one record: the change log names it by its words alone.
        entityType: 'payout_list',
        note: `${view.rows.length} ${view.rows.length === 1 ? 'provider' : 'providers'}`,
      },
      at,
    );
    res.json(view);
  });

  router.get('/marketplace/money/export/month', manage, async (req, res) => {
    const month = String(req.query.month ?? '');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'month', message: 'date_invalid' }] });
    }
    const at = now();
    const book = await moneyBook(db, at);
    const { payments, refunds } = await monthPayments(db, month);
    const payoutRows = (await db('payouts')
      .where('paid_on', '>=', `${month}-01`)
      .andWhere('paid_on', '<', `${nextMonth(month)}-01`)
      .orderBy('number', 'asc')
      .select('*')) as Row[];
    const commission = { amount_fils: 0, bookings: 0 };
    for (const b of book.rows) {
      if (b.day.slice(0, 7) !== month || b.state === 'refunded' || b.state === 'refund_due') continue;
      commission.amount_fils += b.commission_fils;
      commission.bookings += 1;
    }
    const payouts = payoutRows.map((p) => ({
      number: payoutNumber(Number(p.number)),
      provider_name: String(p.provider_name),
      payout_day: String(p.payout_day).slice(0, 10),
      paid_on: String(p.paid_on).slice(0, 10),
      amount_fils: Number(p.amount_fils),
      bookings: Number(p.bookings),
      fee_fils: p.fee_fils === null || p.fee_fils === undefined ? null : Number(p.fee_fils),
      reference: (p.reference as string | null) ?? null,
      sandbox: p.sandbox === true || p.sandbox === 1 || p.sandbox === '1',
    }));
    const view: MonthExportView = {
      month,
      payments,
      refunds,
      payouts,
      commission,
      fees_fils: payouts.reduce((n, p) => n + (p.fee_fils ?? 0), 0),
    };
    res.json(view);
  });

  return router;
}
