// A provider's money, booking by booking (C4.1; Mohamad 2026-11-29, Q246–Q268): what Petra City holds for them (paid,
// service not started yet), what is due in which payout, what waits (under 20 JOD), what was refunded and what was
// paid. Earnings and the provider's booking screens read the same numbers from here.
import type { Knex } from 'knex';
import { NOT_PAID, PAYOUT_MIN_FILS, duePayoutOf, moneyStateOf, nextPayout, petraDate } from '@petra-city/shared';
import type { MoneyLineView, MoneyState, PayoutDate } from '@petra-city/shared';
import type { ProviderRow } from '../providers/rows.ts';
import { fromDbTime } from '../time.ts';

interface MoneyRow {
  readonly id: string;
  readonly code: string;
  readonly listing_name: string;
  readonly day: unknown;
  readonly guests: number | string;
  readonly status: string;
  readonly refund: string | null;
  readonly starts_at: unknown;
  readonly payout_id: string | null;
  readonly provider_fils: number | string;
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
  /** What the next payout pays them (before the 20 JOD rule). */
  readonly inNext: Readonly<Total>;
  readonly held: Readonly<Total>;
  /** Under 20 JOD, the next payout skips them (a provider leaving is paid whatever the amount, Q249). */
  readonly belowMinimum: boolean;
  /** Their 80% of the services that started, by month ('YYYY-MM'). */
  readonly startedByMonth: ReadonlyMap<string, number>;
  /** Their money is the sandbox's (Q248): no real money. */
  readonly sandbox: boolean;
}

/** What each booking's done payments add up to: charged, and paid back, in fils; and whether any is the sandbox's. */
async function paymentsOf(db: Knex, providerId: string) {
  const rows = (await db('payments')
    .whereIn('booking_id', db('bookings').select('id').where({ provider_id: providerId }))
    .andWhere({ status: 'done' })
    .groupBy('booking_id', 'kind', 'company')
    .select('booking_id', 'kind', 'company')
    .sum({ total: 'amount_fils' })) as { booking_id: string; kind: string; company: string; total: number | string }[];
  const money = new Map<string, { paid: number; refunded: number }>();
  let sandbox = false;
  for (const r of rows) {
    const m = money.get(r.booking_id) ?? { paid: 0, refunded: 0 };
    if (r.kind === 'charge') {
      m.paid += Number(r.total);
      if (r.company === 'sandbox') sandbox = true;
    } else {
      // A refund, or a chargeback (the visitor's bank took it back).
      m.refunded += Number(r.total);
    }
    money.set(r.booking_id, m);
  }
  return { money, sandbox };
}

export async function providerMoney(db: Knex, provider: ProviderRow, at: Date): Promise<ProviderMoney> {
  const today = petraDate(at);
  const next = nextPayout(today);
  const rows = (await db('bookings')
    .where({ provider_id: provider.id })
    .whereNotIn('status', NOT_PAID)
    .orderBy([
      { column: 'day', order: 'desc' },
      { column: 'starts_at', order: 'desc' },
      { column: 'id', order: 'desc' },
    ])
    .select(
      'id',
      'code',
      'listing_name',
      'day',
      'guests',
      'status',
      'refund',
      'starts_at',
      'payout_id',
      'provider_fils',
    )) as MoneyRow[];
  const { money, sandbox } = await paymentsOf(db, provider.id);
  const payoutDays = new Map(
    (
      (await db('payouts').where({ provider_id: provider.id }).select('id', 'payout_day')) as {
        id: string;
        payout_day: unknown;
      }[]
    ).map((p) => [p.id, String(p.payout_day).slice(0, 10)]),
  );

  const held: Total = { amount_fils: 0, bookings: 0 };
  const inNext: Total = { amount_fils: 0, bookings: 0 };
  const startedByMonth = new Map<string, number>();
  const found: MoneyLineView[] = [];
  for (const r of rows) {
    const m = money.get(r.id) ?? { paid: 0, refunded: 0 };
    const state = moneyStateOf(
      {
        status: r.status as never,
        refund: (r.refund ?? null) as never,
        starts_at: fromDbTime(String(r.starts_at)) as string,
        payout_id: r.payout_id ?? null,
        paid_fils: m.paid,
        refunded_fils: m.refunded,
      },
      at,
    );
    if (state === null) continue;
    const day = String(r.day).slice(0, 10);
    const own = Number(r.provider_fils);
    let payoutDay: string | null = null;
    if (state === 'held' || state === 'due') {
      payoutDay = duePayoutOf(day, today).payout_day;
      const total = state === 'held' ? held : payoutDay === next.payout_day ? inNext : null;
      if (total) {
        total.amount_fils += own;
        total.bookings += 1;
      }
    } else if (state === 'paid' && r.payout_id) {
      payoutDay = payoutDays.get(r.payout_id) ?? null;
    }
    if (state === 'due' || state === 'paid') {
      const month = day.slice(0, 7);
      startedByMonth.set(month, (startedByMonth.get(month) ?? 0) + own);
    }
    found.push({
      booking_id: r.id,
      code: r.code,
      listing_name: r.listing_name,
      day,
      guests: Number(r.guests),
      provider_fils: state === 'refunded' || state === 'refund_due' ? 0 : own,
      state,
      payout_day: payoutDay,
      late_cancel: r.status === 'cancelled' && r.refund === 'none',
    });
  }

  const belowMinimum = inNext.amount_fils > 0 && inNext.amount_fils < PAYOUT_MIN_FILS && provider.leaving_at === null;
  const lines = found.map((line): MoneyLineView => {
    if (!belowMinimum || line.state !== 'due' || line.payout_day !== next.payout_day) return line;
    return { ...line, state: 'waiting' satisfies MoneyState, payout_day: null };
  });
  return {
    lines,
    byBooking: new Map(lines.map((l) => [l.booking_id, l])),
    next,
    inNext,
    held,
    belowMinimum,
    startedByMonth,
    sandbox,
  };
}
