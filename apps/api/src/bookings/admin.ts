// MARKETPLACE → Bookings in the dashboard (C2.3, Mohamad 2026-11-11; Q119–Q121; the canvas's D5, without payouts, which
// come with C4). The owner only (`bookings.manage`):
//
//   GET  /marketplace/bookings/summary     how many bookings a provider has not answered after 20 hours, and this month
//   GET  /marketplace/bookings             the bookings of some days (by their day in Petra), a status, a provider, a
//                                          search (code, visitor, listing, provider); how many in each status; the month
//   GET  /marketplace/bookings/:id         one booking, with the visitor's email (Q120) and its history
//   POST /marketplace/bookings/:id/cancel  Petra City cancels it, with a reason the visitor and the provider read: a full
//                                          refund (Q119); both are told in Notifications and by email
//   GET  /marketplace/bookings/shared-cancels  each provider's bookings cancelled after contact details were shared,
//                                          and their "Provider didn't show", counted apart (C4.2, Q265)
//
// The list's flag (C4.2, Q265, `flag=shared_cancel`): the bookings the provider cancelled after their contact details
// were shared. The money of each booking is on the Money page (payouts/admin.ts); "Providers 80%" moved there (Q260).
//
// The month's money counts the bookings that stand (Q121): waiting, confirmed, checked in, and late cancellations with
// no refund. From Part 6 each booking carries its payments (paid, paid back, with their receipts); one being paid or
// never paid does not stand.
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import {
  BOOKING_DAYS,
  BOOKING_STATUSES,
  PetraCityReasonRequestSchema,
  SLOW_REPLY_HOURS,
  addDays,
  bookingStands,
  cancelledAfterSharing,
  isUlid,
  monthOf,
  paidState,
  payByOf,
  petraDate,
} from '@petra-city/shared';
import type {
  AdminBookingRow,
  AdminBookingView,
  DepartureView,
  AdminBookingsView,
  Booking,
  BookingDays,
  BookingMonth,
  BookingStatus,
  BookingsSummary,
  Payment,
  SharedCancelsView,
} from '@petra-city/shared';
import { writeAudit } from '../audit.ts';
import { me, requirePermission } from '../auth/guard.ts';
import { readBody, sendError } from '../http.ts';
import type { Mailer } from '../mail.ts';
import { paymentViews, paymentsOf } from '../payments/payments.ts';
import { fromDbTime, toDbTime } from '../time.ts';
import * as emails from './emails.ts';
import {
  departuresOf,
  emailOf,
  expireBookings,
  mailBooking,
  partyView,
  readBooking,
  refundAndTell,
  send,
  tell,
} from './routes.ts';

export interface AdminBookingDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  readonly mailer?: Mailer | null;
}

/** The most bookings the list carries at once. */
const LIST_LIMIT = 500;

type Row = Record<string, unknown>;

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);

const rowView = (b: Booking, row: Row, payments: readonly Payment[]): AdminBookingRow => ({
  id: b.id,
  code: b.code,
  status: b.status,
  listing_id: b.listing_id,
  listing_name: b.listing_name,
  provider_id: b.provider_id,
  provider_name: b.provider_name,
  visitor: b.account_id ? text(row.visitor_name) : null,
  day: b.day,
  start_time: b.start_time,
  starts_at: b.starts_at,
  guests: b.guests,
  price_unit: b.price_unit,
  adults: b.adults,
  total_fils: b.total_fils,
  commission_fils: b.commission_fils,
  provider_fils: b.provider_fils,
  reply_by: b.reply_by,
  cancelled_by: b.cancelled_by,
  refund: b.refund,
  paid: paidState(b.status, payments),
  created_at: b.created_at,
  version_name: b.version_name,
  trip_ends: b.trip ? { from: b.trip.from, to: b.trip.to } : null,
  stay_dates: b.stay
    ? { check_out: b.stay.check_out, nights: b.stay.nights, rooms: b.stay.rooms.reduce((n, r) => n + r.count, 0) }
    : null,
  shared_cancel:
    cancelledAfterSharing(b) && b.contacts_open_at && b.ended_at
      ? { shared_at: b.contacts_open_at, cancelled_at: b.ended_at, reason: b.cancel_reason }
      : null,
  no_show: b.no_show_at ? { at: b.no_show_at, by: text(row.no_show_name) } : null,
});

const detailView = (
  b: Booking,
  row: Row,
  payments: readonly Payment[],
  providerSharedCancels: number,
  departure: DepartureView | null = null,
): AdminBookingView => ({
  ...rowView(b, row, payments),
  // Seats on a shared departure (Stage H3): the departure as it stands.
  ...partyView(b, departure),
  visitor_email: b.account_id ? text(row.visitor_email) : null,
  listing_type: b.listing_type,
  meeting_point: b.meeting_point,
  instant: b.instant,
  price_fils: b.price_fils,
  pay_by: b.status === 'paying' ? payByOf(new Date(b.created_at)).toISOString() : null,
  payments: paymentViews(payments),
  cancel_reason: b.cancel_reason,
  confirmed_at: b.confirmed_at,
  checked_in_at: b.checked_in_at,
  ended_at: b.ended_at,
  updated_at: b.updated_at,
  provider_shared_cancels: providerSharedCancels,
});

/**
 * Bookings with their visitor's name and email (the dashboard's owner only), and who marked "Provider didn't show"
 * (C4.2).
 */
const withVisitor = (db: Knex) =>
  db('bookings')
    .leftJoin('accounts', 'accounts.id', 'bookings.account_id')
    .leftJoin('users as no_show_users', 'no_show_users.id', 'bookings.no_show_by')
    .select(
      'bookings.*',
      'accounts.name as visitor_name',
      'accounts.email as visitor_email',
      'no_show_users.name as no_show_name',
    );

/** Only the bookings the provider cancelled after their contact details were shared (C4.2, Q265). */
const sharedCancels = (q: Knex.QueryBuilder) =>
  q
    .andWhere('bookings.status', 'cancelled')
    .andWhere('bookings.cancelled_by', 'provider')
    .whereNull('bookings.no_show_at')
    .whereNotNull('bookings.contacts_open_at')
    .whereNotNull('bookings.ended_at')
    .whereRaw('bookings.contacts_open_at <= bookings.ended_at');

/** The days a list shows, by the booking's day in Petra; null for all. */
function dayRange(days: BookingDays, today: string): { from: string; before: string } | null {
  switch (days) {
    case 'today':
      return { from: today, before: addDays(today, 1) };
    case 'tomorrow':
      return { from: addDays(today, 1), before: addDays(today, 2) };
    case 'week':
      return { from: today, before: addDays(today, 7) };
    case 'month': {
      const { first, next } = monthOf(today);
      return { from: first, before: next };
    }
    case 'all':
      return null;
  }
}

export function adminBookingRoutes({ db, now, mailer = null }: AdminBookingDependencies): Router {
  const router = express.Router();
  const manage = requirePermission('bookings.manage');

  /** This month's bookings that stand (Q121), and the ones a provider has not answered after 20 hours. */
  async function summary(at: Date): Promise<BookingsSummary> {
    const { month, first, next } = monthOf(petraDate(at));
    const rows = (await db('bookings')
      .where('day', '>=', first)
      .andWhere('day', '<', next)
      .select('status', 'refund', 'total_fils', 'commission_fils', 'provider_fils')) as Pick<
      Booking,
      'status' | 'refund' | 'total_fils' | 'commission_fils' | 'provider_fils'
    >[];
    const standing = rows.filter(bookingStands);
    const sum = (key: 'total_fils' | 'commission_fils' | 'provider_fils') =>
      standing.reduce((n, b) => n + Number(b[key]), 0);
    const monthView: BookingMonth = {
      month,
      count: standing.length,
      total_fils: sum('total_fils'),
      commission_fils: sum('commission_fils'),
      provider_fils: sum('provider_fils'),
    };
    const slowRow = (await db('bookings')
      .where({ status: 'waiting' })
      .andWhere('created_at', '<=', toDbTime(new Date(at.getTime() - SLOW_REPLY_HOURS * 60 * 60 * 1000)))
      .count({ n: '*' })
      .first()) as { n: number | string } | undefined;
    return { slow: Number(slowRow?.n ?? 0), month: monthView };
  }

  router.get('/marketplace/bookings/summary', manage, async (_req, res) => {
    const at = now();
    await expireBookings(db, at, mailer);
    const result: BookingsSummary = await summary(at);
    res.json(result);
  });

  router.get('/marketplace/bookings', manage, async (req, res) => {
    const at = now();
    await expireBookings(db, at, mailer);
    const today = petraDate(at);
    const daysParam = String(req.query.days ?? 'all');
    const days: BookingDays = (BOOKING_DAYS as readonly string[]).includes(daysParam)
      ? (daysParam as BookingDays)
      : 'all';
    const statusParam = String(req.query.status ?? '');
    const status = (BOOKING_STATUSES as readonly string[]).includes(statusParam)
      ? (statusParam as BookingStatus)
      : null;
    const provider = String(req.query.provider ?? '');
    const flagged = req.query.flag === 'shared_cancel';
    // Searched as written, without the characters SQL would read as patterns.
    const q = String(req.query.q ?? '')
      .trim()
      .toLowerCase()
      .replace(/[%_]/g, '')
      .slice(0, 100);

    const filtered = () => {
      const query = withVisitor(db);
      const range = dayRange(days, today);
      if (range) query.where('bookings.day', '>=', range.from).andWhere('bookings.day', '<', range.before);
      if (isUlid(provider)) query.andWhere('bookings.provider_id', provider);
      if (q) {
        const like = `%${q}%`;
        const bare = `%${q.replace(/^pc-?/, '')}%`;
        query.andWhere((w) => {
          w.whereRaw('lower(bookings.code) like ?', [like])
            .orWhereRaw('lower(bookings.code) like ?', [bare])
            .orWhereRaw('lower(bookings.listing_name) like ?', [like])
            .orWhereRaw('lower(bookings.provider_name) like ?', [like])
            .orWhereRaw('lower(accounts.name) like ?', [like])
            .orWhereRaw('lower(accounts.email) like ?', [like]);
        });
      }
      return query;
    };

    const counted = (await filtered()
      .clearSelect()
      .select('bookings.status')
      .count({ n: '*' })
      .groupBy('bookings.status')) as { status: BookingStatus; n: number | string }[];
    const counts = Object.fromEntries(BOOKING_STATUSES.map((s) => [s, 0])) as Record<BookingStatus, number>;
    for (const row of counted) counts[row.status] = Number(row.n);
    const flaggedRow = (await sharedCancels(filtered().clearSelect().count({ n: '*' })).first()) as
      { n: number | string } | undefined;

    // Today's and the coming ones first (soonest first), then the past ones (newest first).
    // All: every booking but the ones never paid (they have their own filter).
    const chosen = () => {
      const query = filtered();
      if (flagged) sharedCancels(query);
      else if (status) query.andWhere('bookings.status', status);
      else query.andWhereNot('bookings.status', 'unpaid');
      return query;
    };
    const coming = (await chosen()
      .andWhere('bookings.day', '>=', today)
      .orderBy([
        { column: 'bookings.starts_at', order: 'asc' },
        { column: 'bookings.id', order: 'asc' },
      ])
      .limit(LIST_LIMIT)) as Row[];
    const past =
      coming.length < LIST_LIMIT
        ? ((await chosen()
            .andWhere('bookings.day', '<', today)
            .orderBy([
              { column: 'bookings.starts_at', order: 'desc' },
              { column: 'bookings.id', order: 'desc' },
            ])
            .limit(LIST_LIMIT - coming.length)) as Row[])
        : [];
    const listed = [...coming, ...past].map((row) => ({ row, b: readBooking(row) }));
    const payments = await paymentsOf(
      db,
      listed.map(({ b }) => b.id),
    );
    const result: AdminBookingsView = {
      bookings: listed.map(({ row, b }) => rowView(b, row, payments.get(b.id) ?? [])),
      counts,
      shared_cancels: Number(flaggedRow?.n ?? 0),
      ...(await summary(at)),
    };
    res.json(result);
  });

  const one = async (id: unknown): Promise<Row | undefined> =>
    isUlid(String(id))
      ? ((await withVisitor(db).where('bookings.id', String(id)).first()) as Row | undefined)
      : undefined;

  /** How many bookings a provider cancelled after contact details were shared (C4.2, Q265). */
  const providerSharedCancels = async (providerId: string | null): Promise<number> => {
    if (!providerId) return 0;
    const row = (await sharedCancels(
      db('bookings').where('bookings.provider_id', providerId).count({ n: '*' }),
    ).first()) as { n: number | string } | undefined;
    return Number(row?.n ?? 0);
  };

  router.get('/marketplace/bookings/shared-cancels', manage, async (_req, res) => {
    const rows = (await db('bookings')
      .leftJoin('providers', 'providers.id', 'bookings.provider_id')
      .where('bookings.status', 'cancelled')
      .andWhere('bookings.cancelled_by', 'provider')
      .whereNotNull('bookings.provider_id')
      .select(
        'bookings.provider_id',
        'bookings.provider_name',
        'providers.business_name',
        'bookings.status',
        'bookings.cancelled_by',
        'bookings.no_show_at',
        'bookings.contacts_open_at',
        'bookings.ended_at',
      )) as Row[];
    const byProvider = new Map<
      string,
      { provider_id: string; provider_name: string; cancelled_after_sharing: number; no_shows: number; last: string }
    >();
    for (const r of rows) {
      const facts = {
        status: 'cancelled' as const,
        cancelled_by: 'provider' as const,
        no_show_at: fromDbTime(text(r.no_show_at)),
        contacts_open_at: fromDbTime(text(r.contacts_open_at)),
        ended_at: fromDbTime(text(r.ended_at)),
      };
      const shared = cancelledAfterSharing(facts);
      const noShow = facts.no_show_at !== null;
      if (!shared && !noShow) continue;
      const id = String(r.provider_id);
      const p = byProvider.get(id) ?? {
        provider_id: id,
        provider_name: text(r.business_name) ?? text(r.provider_name) ?? '',
        cancelled_after_sharing: 0,
        no_shows: 0,
        last: '',
      };
      if (shared) p.cancelled_after_sharing += 1;
      if (noShow) p.no_shows += 1;
      const when = facts.ended_at ?? '';
      if (when > p.last) p.last = when;
      byProvider.set(id, p);
    }
    const result: SharedCancelsView = {
      providers: [...byProvider.values()].sort(
        (a, b) =>
          b.cancelled_after_sharing + b.no_shows - (a.cancelled_after_sharing + a.no_shows) ||
          b.last.localeCompare(a.last),
      ),
    };
    res.json(result);
  });

  router.get('/marketplace/bookings/:id', manage, async (req, res) => {
    await expireBookings(db, now(), mailer);
    const row = await one(req.params.id);
    if (!row) return sendError(res, 404, 'not_found');
    const b = readBooking(row);
    res.json(
      detailView(
        b,
        row,
        (await paymentsOf(db, [b.id])).get(b.id) ?? [],
        await providerSharedCancels(b.provider_id),
        b.departure_id ? ((await departuresOf(db, [b])).get(b.departure_id) ?? null) : null,
      ),
    );
  });

  router.post('/marketplace/bookings/:id/cancel', manage, async (req, res) => {
    const body = readBody(PetraCityReasonRequestSchema, req, res);
    if (!body) return;
    const at = now();
    await expireBookings(db, at, mailer);
    const row = await one(req.params.id);
    if (!row) return sendError(res, 404, 'not_found');
    const before = readBooking(row);
    // Waiting or confirmed, before it starts: the visitor gets everything back (Q119).
    const changed =
      (before.status === 'waiting' || before.status === 'confirmed') && Date.parse(before.starts_at) > at.getTime()
        ? await db('bookings')
            .where({ id: before.id, status: before.status })
            .update({
              status: 'cancelled',
              cancelled_by: 'petra_city',
              cancel_reason: body.reason,
              refund: 'full',
              ended_at: toDbTime(at),
              updated_at: toDbTime(at),
            })
        : 0;
    if (changed !== 1) return sendError(res, 409, 'not_allowed_now');
    const b: Booking = {
      ...before,
      status: 'cancelled',
      cancelled_by: 'petra_city',
      cancel_reason: body.reason,
      refund: 'full',
      ended_at: at.toISOString(),
      updated_at: at.toISOString(),
    };
    await writeAudit(
      db,
      {
        userId: me(res).user.id,
        action: 'booking.cancel',
        entityType: 'bookings',
        entityId: b.id,
        before: { code: b.code, status: before.status },
        after: { status: 'cancelled', cancelled_by: 'petra_city', refund: 'full' },
        note: body.reason,
      },
      at,
    );
    await tell(db, b.account_id, 'booking_cancelled', b, at, body.reason);
    const providerAccount = b.provider_id
      ? ((await db('providers').where({ id: b.provider_id }).first('account_id')) as { account_id: string } | undefined)
      : undefined;
    await tell(db, providerAccount?.account_id ?? null, 'booking_petra_city_cancelled', b, at, body.reason);
    const mail = await mailBooking(db, b);
    const visitorEmail = await emailOf(db, b.account_id);
    await send(mailer, visitorEmail ? emails.visitorCancelledForPetraCity(visitorEmail, mail) : null);
    const providerEmail = await emailOf(db, providerAccount?.account_id ?? null);
    await send(mailer, providerEmail ? emails.providerCancelledByPetraCity(providerEmail, mail) : null);
    await refundAndTell(db, b, at, mailer);
    res.json(
      detailView(
        b,
        row,
        (await paymentsOf(db, [b.id])).get(b.id) ?? [],
        await providerSharedCancels(b.provider_id),
        b.departure_id ? ((await departuresOf(db, [b])).get(b.departure_id) ?? null) : null,
      ),
    );
  });

  return router;
}
