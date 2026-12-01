// Provider Mode → Earnings and Payout details (C4.1; Mohamad 2026-11-29, Q246–Q271; canvas boards 4, 5, 6 and 9):
//
//   GET  /account/provider/earnings          what Petra City holds for the provider (paid, service not started yet),
//                                            what the next payout pays them, what was paid, and their bookings' money
//   GET  /account/provider/payout-details    how they are paid: the way and the last 4 characters only
//   POST /account/provider/payout-details    an IBAN, a CliQ alias or a CliQ mobile number, with the holder's name
//                                            (Q247) and their password once more; sealed with PAYOUT_KEY; an email
//                                            tells them each time
//   POST /account/provider/visitor-phone     the phone their visitors see once a booking's contact details open
//                                            (Q263; needed before their listings take bookings)
//   GET  /account/provider/payouts/:id       one of their payouts' statement: its bookings with the price, Petra
//                                            City's 20% and their 80% (C4.2; Earnings lists their payouts)
//
// A provider is paid only after the service has started: the next payout (the 22nd, or the next Sunday when it is a
// Friday or Saturday) pays the services that started by the 20th, once they come to 20 JOD (Q246, Q250, Q251, Q79);
// a provider leaving Petra City is paid whatever the amount (Q249).
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import {
  ContactPhoneRequestSchema,
  PayoutDetailsRequestSchema,
  isUlid,
  payoutDetailsOf,
  payoutEnding,
  payoutNumber,
  petraDate,
  previousMonth,
} from '@petra-city/shared';
import type {
  EarningsView,
  MoneyTotal,
  PayoutDetailsView,
  PayoutListItemView,
  PayoutMethod,
  PayoutStatementView,
} from '@petra-city/shared';
import { myAccount, requireAccount } from '../accounts/sessions.ts';
import { verifyPassword } from '../auth/secrets.ts';
import { send } from '../bookings/routes.ts';
import { readBody, sendError } from '../http.ts';
import type { Mailer } from '../mail.ts';
import { ownership } from '../providers/own.ts';
import type { ProviderRow } from '../providers/rows.ts';
import { fromDbTime, toDbTime } from '../time.ts';
import { payoutDetailsChanged } from './emails.ts';
import { providerMoney } from './money.ts';
import { sealPayoutDetails } from './seal.ts';

export interface PayoutDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  readonly mailer?: Mailer | null;
  /** Seals the payout details (PAYOUT_KEY); without it they cannot be saved. */
  readonly payoutKey?: Buffer | null;
}

/** How many of their bookings Earnings lists, the latest service first. */
const LINES_SHOWN = 50;

type DetailsRow = { method: string; ending: string; updated_at: unknown };

const detailsView = (row: DetailsRow): PayoutDetailsView => ({
  method: row.method as PayoutMethod,
  ending: row.ending,
  updated_at: fromDbTime(String(row.updated_at)) as string,
});

const detailsOf = async (db: Knex, providerId: string): Promise<PayoutDetailsView | null> => {
  const row = (await db('payout_details')
    .where({ provider_id: providerId })
    .first('method', 'ending', 'updated_at')) as DetailsRow | undefined;
  return row ? detailsView(row) : null;
};

/** How many of their payouts Earnings lists, the newest first. */
const PAYOUTS_SHOWN = 24;

type PayoutRow = Record<string, unknown>;

/** A payout as its provider's list shows it. */
export const payoutListItem = (p: PayoutRow): PayoutListItemView => ({
  id: String(p.id),
  number: payoutNumber(Number(p.number)),
  payout_day: String(p.payout_day).slice(0, 10),
  last_service_day: String(p.last_service_day).slice(0, 10),
  paid_on: String(p.paid_on).slice(0, 10),
  amount_fils: Number(p.amount_fils),
  bookings: Number(p.bookings),
  method: p.method as PayoutMethod,
  ending: String(p.ending),
  sandbox: p.sandbox === true || p.sandbox === 1 || p.sandbox === '1',
});

/** A provider's payouts, the newest first. */
export async function payoutsOf(db: Knex, providerId: string, limit = PAYOUTS_SHOWN): Promise<PayoutListItemView[]> {
  const rows = (await db('payouts')
    .where({ provider_id: providerId })
    .orderBy('number', 'desc')
    .limit(limit)
    .select('*')) as PayoutRow[];
  return rows.map(payoutListItem);
}

/** A payout's statement (C4.2): its bookings with the price, Petra City's 20% and the provider's 80%. */
export async function statementOf(db: Knex, payoutId: string): Promise<PayoutStatementView | null> {
  const row = (await db('payouts').where({ id: payoutId }).first()) as PayoutRow | undefined;
  if (!row) return null;
  const lines = (await db('bookings')
    .where({ payout_id: payoutId })
    .orderBy([
      { column: 'day', order: 'asc' },
      { column: 'starts_at', order: 'asc' },
      { column: 'id', order: 'asc' },
    ])
    .select('code', 'listing_name', 'day', 'total_fils', 'commission_fils', 'provider_fils')) as PayoutRow[];
  return {
    ...payoutListItem(row),
    reference: (row.reference as string | null) ?? null,
    lines: lines.map((l) => ({
      code: String(l.code),
      listing_name: String(l.listing_name),
      day: String(l.day).slice(0, 10),
      total_fils: Number(l.total_fils),
      commission_fils: Number(l.commission_fils),
      provider_fils: Number(l.provider_fils),
    })),
  };
}

/** A provider's earnings now (canvas board 4). */
export async function earningsOf(db: Knex, provider: ProviderRow, at: Date): Promise<EarningsView> {
  const money = await providerMoney(db, provider, at);
  const paidRow = (await db('payouts')
    .where({ provider_id: provider.id })
    .sum({ amount: 'amount_fils', bookings: 'bookings' })
    .first()) as { amount: number | string | null; bookings: number | string | null } | undefined;
  const paid: MoneyTotal = { amount_fils: Number(paidRow?.amount ?? 0), bookings: Number(paidRow?.bookings ?? 0) };
  const month = petraDate(at).slice(0, 7);
  const lastMonth = previousMonth(month);
  return {
    next_payout: { ...money.next, ...money.inNext },
    below_minimum: money.belowMinimum,
    held: money.held,
    paid,
    months: [
      { month, amount_fils: money.startedByMonth.get(month) ?? 0 },
      { month: lastMonth, amount_fils: money.startedByMonth.get(lastMonth) ?? 0 },
    ],
    lines: money.lines.slice(0, LINES_SHOWN),
    details: await detailsOf(db, provider.id),
    visitor_phone: provider.visitor_phone,
    sandbox: money.sandbox,
    today: money.today,
    payouts: await payoutsOf(db, provider.id),
  };
}

export function payoutRoutes({ db, now, mailer = null, payoutKey = null }: PayoutDependencies): Router {
  const router = express.Router();
  const { approvedProvider } = ownership(db);

  router.get('/account/provider/earnings', requireAccount, async (_req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    res.json(await earningsOf(db, provider, now()));
  });

  router.get('/account/provider/payouts/:id', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const id = String(req.params.id);
    const owned = isUlid(id) ? await db('payouts').where({ id, provider_id: provider.id }).first('id') : undefined;
    const statement = owned ? await statementOf(db, id) : null;
    if (!statement) return sendError(res, 404, 'not_found');
    res.json(statement);
  });

  router.get('/account/provider/payout-details', requireAccount, async (_req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    res.json({ details: await detailsOf(db, provider.id) });
  });

  router.post('/account/provider/payout-details', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const body = readBody(PayoutDetailsRequestSchema, req, res);
    if (!body) return;
    const { account } = myAccount(res);
    // Their password once more: payouts go where these say.
    if (!account.password_hash || !(await verifyPassword(body.password, account.password_hash))) {
      return sendError(res, 403, 'password_incorrect');
    }
    if (!payoutKey) return sendError(res, 503, 'payouts_unavailable');
    const details = payoutDetailsOf(body);
    const at = now();
    const values = {
      method: details.method,
      sealed: sealPayoutDetails(payoutKey, details),
      ending: payoutEnding(details),
      updated_at: toDbTime(at),
    };
    const existing = await db('payout_details').where({ provider_id: provider.id }).first('provider_id');
    if (existing) await db('payout_details').where({ provider_id: provider.id }).update(values);
    else await db('payout_details').insert({ provider_id: provider.id, ...values, created_at: toDbTime(at) });
    await send(mailer, payoutDetailsChanged(account.email, details.method, values.ending, at));
    const view: PayoutDetailsView = { method: details.method, ending: values.ending, updated_at: at.toISOString() };
    res.json({ details: view });
  });

  router.post('/account/provider/visitor-phone', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const body = readBody(ContactPhoneRequestSchema, req, res);
    if (!body) return;
    await db('providers')
      .where({ id: provider.id })
      .update({ visitor_phone: body.phone, updated_at: toDbTime(now()) });
    res.json({ visitor_phone: body.phone });
  });

  return router;
}
