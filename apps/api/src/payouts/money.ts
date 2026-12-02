// Every paid booking's money (C4.1, C4.2; Mohamad 2026-11-29, Q246–Q268): what Petra City holds (paid, service not
// started yet), what is due in which payout or waits under 20 JOD, what was refunded or is still to refund, what was
// paid out, and what a visitor's bank took back. Earnings, the provider's booking screens and the dashboard's Money page
// read the same numbers from here.
import type { Knex } from 'knex';
import {
  NOT_PAID,
  moneyStateOf,
  payoutAfter,
  payoutNumber,
  payoutOfService,
  payoutPlan,
  petraDate,
} from '@petra-city/shared';
import type {
  BookingCancellation,
  BookingStatus,
  CancelledBy,
  MoneyLineView,
  MoneyState,
  MoneyTotal,
  PayoutDate,
  PayoutPlan,
  Refund,
  UnpaidMoney,
} from '@petra-city/shared';
import type { ProviderRow } from '../providers/rows.ts';
import { fromDbTime } from '../time.ts';

type Row = Record<string, unknown>;

/** A payout as its bookings show it. */
export interface PayoutRef {
  readonly id: string;
  readonly number: string;
  readonly payout_day: string;
  readonly paid_on: string;
  readonly reference: string | null;
  readonly paid_by: string | null;
}

/** A paid booking's money now. */
export interface BookingMoney {
  readonly id: string;
  readonly code: string;
  readonly listing_name: string;
  readonly provider_id: string | null;
  readonly provider_name: string | null;
  readonly account_id: string | null;
  /** The visitor's name (the dashboard's owner only); null once their account is deleted. */
  readonly visitor: string | null;
  readonly day: string;
  readonly starts_at: string;
  readonly guests: number;
  readonly status: BookingStatus;
  readonly refund: Refund | null;
  readonly cancelled_by: CancelledBy | null;
  readonly cancellation: BookingCancellation;
  readonly no_show_at: string | null;
  readonly checked_in_at: string | null;
  readonly ended_at: string | null;
  readonly total_fils: number;
  readonly commission_fils: number;
  readonly provider_fils: number;
  /** What the visitor paid (charges done) and what went back (refunds done). */
  readonly paid_fils: number;
  readonly refunded_fils: number;
  /** The visitor's bank took the payment back (open or done; suggestion e). */
  readonly chargeback: { readonly amount_fils: number; readonly at: string; readonly open: boolean } | null;
  /** The last refund that did not go through. */
  readonly refund_failed_at: string | null;
  readonly sandbox: boolean;
  readonly state: MoneyState;
  /**
   * The payout it is in (held: its own; due: its provider's plan's), or, while it waits under 20 JOD, the one it can
   * join; the one it was paid in; null when refunded.
   */
  readonly payout_day: string | null;
  readonly payout: PayoutRef | null;
}

/** The money of some bookings now, with each provider's payout plan. */
export interface MoneyBook {
  /** Today in Petra. */
  readonly today: string;
  /** The paid bookings, the latest service first. */
  readonly rows: readonly BookingMoney[];
  readonly byId: ReadonlyMap<string, BookingMoney>;
  /** Each provider's plan for the money not paid out. */
  readonly plans: ReadonlyMap<string, PayoutPlan>;
  /** The providers with money: their name today, their account, and whether they are leaving (Q249). */
  readonly providers: ReadonlyMap<
    string,
    { readonly name: string; readonly account_id: string; readonly leaving: boolean }
  >;
}

const dayOf = (v: unknown): string => String(v).slice(0, 10);
const timeOf = (v: unknown): string | null =>
  v === null || v === undefined ? null : (fromDbTime(String(v)) as string);

/** The payments behind each booking's money: charged, paid back, taken back, a refund that did not go through. */
async function paymentsBy(db: Knex, scope: (q: Knex.QueryBuilder) => void) {
  const query = db('payments')
    .whereIn('kind', ['charge', 'refund', 'chargeback'])
    .select('booking_id', 'kind', 'status', 'amount_fils', 'company', 'created_at', 'updated_at');
  scope(query);
  const rows = (await query) as Row[];
  const money = new Map<
    string,
    {
      paid: number;
      refunded: number;
      sandbox: boolean;
      chargeback: { amount_fils: number; at: string; open: boolean } | null;
      failedAt: string | null;
    }
  >();
  for (const r of rows) {
    const id = String(r.booking_id);
    const m = money.get(id) ?? { paid: 0, refunded: 0, sandbox: false, chargeback: null, failedAt: null };
    const amount = Number(r.amount_fils);
    if (r.kind === 'charge' && r.status === 'done') {
      m.paid += amount;
      if (r.company === 'sandbox') m.sandbox = true;
    } else if (r.kind === 'refund' && r.status === 'done') {
      m.refunded += amount;
    } else if (r.kind === 'refund' && r.status === 'failed') {
      const at = timeOf(r.updated_at);
      if (at && (!m.failedAt || at > m.failedAt)) m.failedAt = at;
    } else if (r.kind === 'chargeback' && (r.status === 'pending' || r.status === 'done')) {
      const at = timeOf(r.created_at) ?? '';
      m.chargeback = {
        amount_fils: (m.chargeback?.amount_fils ?? 0) + amount,
        at: m.chargeback && m.chargeback.at > at ? m.chargeback.at : at,
        open: (m.chargeback?.open ?? false) || r.status === 'pending',
      };
    }
    money.set(id, m);
  }
  return money;
}

/**
 * The money of every paid booking now, or of one provider's: each booking's state and payout, and each provider's
 * payout plan (C4.2). Bookings never paid (being paid, not paid, made before payments) are left out.
 */
export async function moneyBook(db: Knex, at: Date, only: { readonly providerId?: string } = {}): Promise<MoneyBook> {
  const today = petraDate(at);
  const query = db('bookings')
    .leftJoin('accounts', 'accounts.id', 'bookings.account_id')
    .whereNotIn('bookings.status', NOT_PAID)
    .orderBy([
      { column: 'bookings.day', order: 'desc' },
      { column: 'bookings.starts_at', order: 'desc' },
      { column: 'bookings.id', order: 'desc' },
    ])
    .select(
      'bookings.id',
      'bookings.code',
      'bookings.listing_name',
      'bookings.provider_id',
      'bookings.provider_name',
      'bookings.account_id',
      'accounts.name as visitor_name',
      'bookings.day',
      'bookings.starts_at',
      'bookings.guests',
      'bookings.status',
      'bookings.refund',
      'bookings.cancelled_by',
      'bookings.cancellation',
      'bookings.no_show_at',
      'bookings.checked_in_at',
      'bookings.ended_at',
      'bookings.payout_id',
      'bookings.total_fils',
      'bookings.commission_fils',
      'bookings.provider_fils',
    );
  if (only.providerId) query.where('bookings.provider_id', only.providerId);
  const bookings = (await query) as Row[];

  const money = await paymentsBy(db, (q) => {
    if (only.providerId) q.whereIn('booking_id', db('bookings').select('id').where({ provider_id: only.providerId }));
  });

  const payoutRows = (await db('payouts')
    .modify((q) => {
      if (only.providerId) q.where({ provider_id: only.providerId });
    })
    .select('id', 'number', 'payout_day', 'paid_on', 'reference', 'paid_by')) as Row[];
  const payouts = new Map<string, PayoutRef>(
    payoutRows.map((p) => [
      String(p.id),
      {
        id: String(p.id),
        number: payoutNumber(Number(p.number)),
        payout_day: dayOf(p.payout_day),
        paid_on: dayOf(p.paid_on),
        reference: (p.reference as string | null) ?? null,
        paid_by: (p.paid_by as string | null) ?? null,
      },
    ]),
  );

  const providerIds = [...new Set(bookings.map((b) => b.provider_id).filter((id): id is string => !!id))];
  const providers = new Map<string, { name: string; account_id: string; leaving: boolean }>();
  for (let i = 0; i < providerIds.length; i += 500) {
    const rows = (await db('providers')
      .whereIn('id', providerIds.slice(i, i + 500))
      .select('id', 'business_name', 'account_id', 'leaving_at')) as Row[];
    for (const p of rows) {
      providers.set(String(p.id), {
        name: String(p.business_name),
        account_id: String(p.account_id),
        leaving: p.leaving_at !== null && p.leaving_at !== undefined,
      });
    }
  }

  // Each booking's state by the rules; then each provider's plan for what is not paid out.
  const found: Omit<BookingMoney, 'payout_day'>[] = [];
  for (const r of bookings) {
    const m = money.get(String(r.id)) ?? { paid: 0, refunded: 0, sandbox: false, chargeback: null, failedAt: null };
    const startsAt = timeOf(r.starts_at) as string;
    const payoutId = (r.payout_id as string | null) ?? null;
    const state = moneyStateOf(
      {
        status: r.status as BookingStatus,
        refund: (r.refund as Refund | null) ?? null,
        starts_at: startsAt,
        payout_id: payoutId,
        paid_fils: m.paid,
        refunded_fils: m.refunded,
      },
      at,
    );
    if (state === null) continue;
    found.push({
      id: String(r.id),
      code: String(r.code),
      listing_name: String(r.listing_name),
      provider_id: (r.provider_id as string | null) ?? null,
      provider_name: (r.provider_name as string | null) ?? null,
      account_id: (r.account_id as string | null) ?? null,
      visitor: r.account_id ? ((r.visitor_name as string | null) ?? null) : null,
      day: dayOf(r.day),
      starts_at: startsAt,
      guests: Number(r.guests),
      status: r.status as BookingStatus,
      refund: (r.refund as Refund | null) ?? null,
      cancelled_by: (r.cancelled_by as CancelledBy | null) ?? null,
      cancellation: r.cancellation as BookingCancellation,
      no_show_at: timeOf(r.no_show_at),
      checked_in_at: timeOf(r.checked_in_at),
      ended_at: timeOf(r.ended_at),
      total_fils: Number(r.total_fils),
      commission_fils: Number(r.commission_fils),
      provider_fils: Number(r.provider_fils),
      paid_fils: m.paid,
      refunded_fils: m.refunded,
      chargeback: m.chargeback,
      refund_failed_at: m.failedAt,
      sandbox: m.sandbox,
      state,
      payout: payoutId ? (payouts.get(payoutId) ?? null) : null,
    });
  }

  const unpaid = new Map<string, UnpaidMoney[]>();
  for (const b of found) {
    if (!b.provider_id || (b.state !== 'held' && b.state !== 'due')) continue;
    const list = unpaid.get(b.provider_id) ?? [];
    list.push({ booking_id: b.id, day: b.day, provider_fils: b.provider_fils, started: b.state === 'due' });
    unpaid.set(b.provider_id, list);
  }
  const plans = new Map<string, PayoutPlan>();
  for (const [id, list] of unpaid) plans.set(id, payoutPlan(list, providers.get(id)?.leaving ?? false, today));

  const rows: BookingMoney[] = found.map((b): BookingMoney => {
    if (b.state === 'held') return { ...b, payout_day: payoutOfService(b.day).payout_day };
    if (b.state === 'paid') return { ...b, payout_day: b.payout?.payout_day ?? null };
    if (b.state !== 'due') return { ...b, payout_day: null };
    const plan = b.provider_id ? plans.get(b.provider_id) : undefined;
    if (!plan) return { ...b, payout_day: null };
    const payoutDay = plan.payout_days.get(b.id);
    // Waiting under 20 JOD: the payout it can join once the balance comes to 20 JOD.
    return payoutDay === null
      ? { ...b, state: 'waiting' satisfies MoneyState, payout_day: payoutAfter(plan.open).payout_day }
      : { ...b, payout_day: payoutDay ?? null };
  });
  return { today, rows, byId: new Map(rows.map((b) => [b.id, b])), plans, providers };
}

/** An amount, and how many bookings make it. */
interface Total {
  amount_fils: number;
  bookings: number;
}

/** A provider's money now. */
export interface ProviderMoney {
  /** Their bookings' money, the latest service first (bookings never paid are left out). */
  readonly lines: readonly MoneyLineView[];
  readonly byBooking: ReadonlyMap<string, MoneyLineView>;
  readonly next: PayoutDate;
  /** What their next payout pays them so far. */
  readonly inNext: Readonly<MoneyTotal>;
  readonly held: Readonly<MoneyTotal>;
  /** Under 20 JOD, the next payout skips them (a provider leaving is paid whatever the amount, Q249). */
  readonly belowMinimum: boolean;
  /** Their 80% of the services that started, by month ('YYYY-MM'). */
  readonly startedByMonth: ReadonlyMap<string, number>;
  /** Their money is the sandbox's (Q248): no real money. */
  readonly sandbox: boolean;
  readonly today: string;
}

/** A booking's line in Earnings and on the provider's booking (canvas boards 4 and 6). */
export const lineOf = (b: BookingMoney): MoneyLineView => ({
  booking_id: b.id,
  code: b.code,
  listing_name: b.listing_name,
  day: b.day,
  guests: b.guests,
  provider_fils: b.state === 'refunded' || b.state === 'refund_due' ? 0 : b.provider_fils,
  state: b.state,
  // Waiting: paid on the first payout day they have 20 JOD (the app says so), not a set day. Paid: the day it was sent.
  payout_day: b.state === 'waiting' ? null : b.state === 'paid' ? (b.payout?.paid_on ?? b.payout_day) : b.payout_day,
  late_cancel: b.status === 'cancelled' && b.refund === 'none',
  no_show: b.no_show_at !== null,
  payout_number: b.payout?.number ?? null,
});

export async function providerMoney(db: Knex, provider: ProviderRow, at: Date): Promise<ProviderMoney> {
  const book = await moneyBook(db, at, { providerId: provider.id });
  const plan = book.plans.get(provider.id) ?? payoutPlan([], provider.leaving_at !== null, book.today);
  const held: Total = { amount_fils: 0, bookings: 0 };
  const startedByMonth = new Map<string, number>();
  for (const b of book.rows) {
    if (b.state === 'held') {
      held.amount_fils += b.provider_fils;
      held.bookings += 1;
    }
    if (b.state === 'due' || b.state === 'waiting' || b.state === 'paid') {
      const month = b.day.slice(0, 7);
      startedByMonth.set(month, (startedByMonth.get(month) ?? 0) + b.provider_fils);
    }
  }
  const lines = book.rows.map(lineOf);
  return {
    lines,
    byBooking: new Map(lines.map((l) => [l.booking_id, l])),
    next: plan.next,
    inNext: plan.in_next,
    held,
    belowMinimum: plan.below_minimum,
    startedByMonth,
    sandbox: book.rows.some((b) => b.sandbox),
    today: book.today,
  };
}
