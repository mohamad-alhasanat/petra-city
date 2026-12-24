// Provider Mode → Bookings (C2.2, Mohamad 2026-11-10; Q115–Q118; the canvas's P7–P9):
//
//   GET  /account/provider/bookings              the provider's bookings: today's and the coming ones (soonest first),
//                                                then the past ones (newest first)
//   GET  /account/provider/bookings/:id          one of them
//   POST /account/provider/bookings/:id/confirm  confirm a waiting booking (within 24 hours, or it expires: Q107)
//   POST /account/provider/bookings/:id/decline  decline a waiting booking, with a reason the visitor reads
//   POST /account/provider/bookings/:id/cancel   cancel a confirmed booking before it starts, with a reason the visitor
//                                                reads; the visitor gets a full refund (Q116, Provider Agreement §5)
//                                                (declining pays the visitor back in full too: Part 6)
//   POST /account/provider/check-ins             check visitors in by their code, on the booking's day; the ones made
//                                                without signal come later together, each at its own time (Q118)
//
// The provider sees the visitor as "Sara M.", never their email (Q115); another provider's booking is never revealed
// (404), nor one that was not paid (Part 6: being paid, or never paid; its code checks nobody in). The visitor is told
// in Notifications and by email (Q98), with the refund's receipt (Q103).
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import {
  BookingReasonRequestSchema,
  CheckInRequestSchema,
  NOT_PAID,
  checkInOutcome,
  contactsShown,
  contactsOpenOnConfirm,
  petraDate,
  shortName,
} from '@petra-city/shared';
import type {
  Booking,
  CheckInsView,
  DepartureView,
  MoneyLineView,
  ProviderBookingView,
  ProviderBookingsView,
} from '@petra-city/shared';
import { requireAccount } from '../accounts/sessions.ts';
import { readBody, sendError } from '../http.ts';
import type { PackBuilder } from '../content/pack.ts';
import type { Mailer } from '../mail.ts';
import { providerMoney } from '../payouts/money.ts';
import { ownership } from '../providers/own.ts';
import type { ProviderRow } from '../providers/rows.ts';
import { toDbTime } from '../time.ts';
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

export interface ProviderBookingDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  readonly mailer?: Mailer | null;
  /** The provider's answers count for the Petra City order (Stage F1): the ranking file is written again. */
  readonly pack?: PackBuilder | null;
}

/** How many past bookings the list carries, the newest. */
const PAST_SHOWN = 200;

type Row = Record<string, unknown>;

/**
 * A booking as its provider sees it: the visitor's first name and initial, no contact (Q115); seats on a shared
 * departure with the departure as it stands (Stage H3).
 */
const providerView = (
  b: Booking,
  visitorName: string | null,
  at: Date,
  money: MoneyLineView | null = null,
  departure: DepartureView | null = null,
): ProviderBookingView => ({
  ...partyView(b, departure),
  id: b.id,
  code: b.code,
  status: b.status,
  listing_id: b.listing_id,
  listing_name: b.listing_name,
  visitor: b.account_id ? shortName(visitorName) : null,
  day: b.day,
  start_time: b.start_time,
  starts_at: b.starts_at,
  guests: b.guests,
  price_fils: b.price_fils,
  price_unit: b.price_unit,
  total_fils: b.total_fils,
  commission_fils: b.commission_fils,
  provider_fils: b.provider_fils,
  meeting_point: b.meeting_point,
  instant: b.instant,
  reply_by: b.reply_by,
  cancelled_by: b.cancelled_by,
  cancel_reason: b.cancel_reason,
  refund: b.refund,
  confirmed_at: b.confirmed_at,
  checked_in_at: b.checked_in_at,
  created_at: b.created_at,
  // The visitor's full name and phone once the contact details open (C4, Q262–Q264).
  contacts: {
    contact: contactsShown(b, at) && b.visitor_phone ? { name: visitorName ?? '', phone: b.visitor_phone } : null,
    opens_at: b.contacts_open_at,
    closes_at: b.contacts_close_at,
  },
  money: money
    ? {
        state: money.state,
        payout_day: money.payout_day,
        late_cancel: money.late_cancel,
        no_show: money.no_show,
        payout_number: money.payout_number,
      }
    : null,
});

const visitorNameOf = (row: Row): string | null => (typeof row.visitor_name === 'string' ? row.visitor_name : null);
const viewOf = (
  row: Row,
  at: Date,
  money: MoneyLineView | null = null,
  departures: ReadonlyMap<string, DepartureView> = new Map(),
): ProviderBookingView => {
  const b = readBooking(row);
  return providerView(
    b,
    visitorNameOf(row),
    at,
    money,
    b.departure_id ? (departures.get(b.departure_id) ?? null) : null,
  );
};

/** Paid bookings with their visitor's name (the name only): one being paid, or never paid, is not the provider's yet. */
const withVisitor = (db: Knex) =>
  db('bookings')
    .leftJoin('accounts', 'accounts.id', 'bookings.account_id')
    .whereNotIn('bookings.status', NOT_PAID)
    .select('bookings.*', 'accounts.name as visitor_name');

export function providerBookingRoutes({ db, now, mailer = null, pack = null }: ProviderBookingDependencies): Router {
  const router = express.Router();
  const { approvedProvider } = ownership(db);

  /** One of the provider's own bookings, or undefined (another provider's is never revealed). */
  const ownBooking = async (provider: ProviderRow, id: unknown): Promise<Row | undefined> =>
    (await withVisitor(db)
      .where({ 'bookings.id': String(id), 'bookings.provider_id': provider.id })
      .first()) as Row | undefined;

  /** The visitor's email, for the booking's emails to them. */
  const visitorEmail = (b: Booking) => emailOf(db, b.account_id);

  router.get('/account/provider/bookings', requireAccount, async (_req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const at = now();
    await expireBookings(db, at, mailer, pack);
    const today = petraDate(at);
    const coming = (await withVisitor(db)
      .where('bookings.provider_id', provider.id)
      .andWhere('bookings.day', '>=', today)
      .orderBy([
        { column: 'bookings.starts_at', order: 'asc' },
        { column: 'bookings.id', order: 'asc' },
      ])) as Row[];
    const past = (await withVisitor(db)
      .where('bookings.provider_id', provider.id)
      .andWhere('bookings.day', '<', today)
      .orderBy([
        { column: 'bookings.starts_at', order: 'desc' },
        { column: 'bookings.id', order: 'desc' },
      ])
      .limit(PAST_SHOWN)) as Row[];
    const money = await providerMoney(db, provider, at);
    const departures = await departuresOf(db, [...coming].map(readBooking));
    const result: ProviderBookingsView = {
      bookings: [...coming, ...past].map((row) =>
        viewOf(row, at, money.byBooking.get(String(row.id)) ?? null, departures),
      ),
    };
    res.json(result);
  });

  router.get('/account/provider/bookings/:id', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const at = now();
    await expireBookings(db, at, mailer, pack);
    const row = await ownBooking(provider, req.params.id);
    if (!row) return sendError(res, 404, 'not_found');
    res.json(
      viewOf(
        row,
        at,
        (await providerMoney(db, provider, at)).byBooking.get(String(row.id)) ?? null,
        await departuresOf(db, [readBooking(row)]),
      ),
    );
  });

  router.post('/account/provider/bookings/:id/confirm', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const at = now();
    await expireBookings(db, at, mailer, pack);
    const row = await ownBooking(provider, req.params.id);
    if (!row) return sendError(res, 404, 'not_found');
    const before = readBooking(row);
    const opensAt = contactsOpenOnConfirm(before, at);
    const changed =
      before.status === 'waiting'
        ? await db('bookings')
            .where({ id: before.id, status: 'waiting' })
            .update({
              status: 'confirmed',
              confirmed_at: toDbTime(at),
              // Its contact details open when its free cancellation ends, or now (C4, Q262–Q264).
              contacts_open_at: opensAt ? toDbTime(new Date(opensAt)) : null,
              updated_at: toDbTime(at),
            })
        : 0;
    if (changed !== 1) return sendError(res, 409, 'not_allowed_now');
    const b: Booking = {
      ...before,
      status: 'confirmed',
      confirmed_at: at.toISOString(),
      contacts_open_at: opensAt,
      updated_at: at.toISOString(),
    };
    await tell(db, b.account_id, 'booking_confirmed', b, at);
    const email = await visitorEmail(b);
    await send(mailer, email ? emails.visitorConfirmed(email, await mailBooking(db, b)) : null);
    if (pack) await pack.refreshRanking();
    res.json(
      providerView(b, visitorNameOf(row), at, (await providerMoney(db, provider, at)).byBooking.get(b.id) ?? null),
    );
  });

  router.post('/account/provider/bookings/:id/decline', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const body = readBody(BookingReasonRequestSchema, req, res);
    if (!body) return;
    const at = now();
    await expireBookings(db, at, mailer, pack);
    const row = await ownBooking(provider, req.params.id);
    if (!row) return sendError(res, 404, 'not_found');
    const before = readBooking(row);
    // The visitor is paid back in full (Q105 A).
    const changed =
      before.status === 'waiting'
        ? await db('bookings')
            .where({ id: before.id, status: 'waiting' })
            .update({
              status: 'declined',
              cancel_reason: body.reason,
              refund: 'full',
              ended_at: toDbTime(at),
              updated_at: toDbTime(at),
            })
        : 0;
    if (changed !== 1) return sendError(res, 409, 'not_allowed_now');
    const b: Booking = {
      ...before,
      status: 'declined',
      cancel_reason: body.reason,
      refund: 'full',
      ended_at: at.toISOString(),
      updated_at: at.toISOString(),
    };
    await tell(db, b.account_id, 'booking_declined', b, at, body.reason);
    const email = await visitorEmail(b);
    await send(mailer, email ? emails.visitorDeclined(email, await mailBooking(db, b)) : null);
    await refundAndTell(db, b, at, mailer);
    if (pack) await pack.refreshRanking();
    res.json(
      providerView(b, visitorNameOf(row), at, (await providerMoney(db, provider, at)).byBooking.get(b.id) ?? null),
    );
  });

  router.post('/account/provider/bookings/:id/cancel', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const body = readBody(BookingReasonRequestSchema, req, res);
    if (!body) return;
    const at = now();
    await expireBookings(db, at, mailer, pack);
    const row = await ownBooking(provider, req.params.id);
    if (!row) return sendError(res, 404, 'not_found');
    const before = readBooking(row);
    // A confirmed booking, before it starts; a waiting one is declined instead. The visitor gets everything back.
    const changed =
      before.status === 'confirmed' && Date.parse(before.starts_at) > at.getTime()
        ? await db('bookings')
            .where({ id: before.id, status: 'confirmed' })
            .update({
              status: 'cancelled',
              cancelled_by: 'provider',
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
      cancelled_by: 'provider',
      cancel_reason: body.reason,
      refund: 'full',
      ended_at: at.toISOString(),
      updated_at: at.toISOString(),
    };
    await tell(db, b.account_id, 'booking_cancelled', b, at, body.reason);
    const email = await visitorEmail(b);
    await send(mailer, email ? emails.visitorCancelledByProvider(email, await mailBooking(db, b)) : null);
    await refundAndTell(db, b, at, mailer);
    if (pack) await pack.refreshRanking();
    res.json(
      providerView(b, visitorNameOf(row), at, (await providerMoney(db, provider, at)).byBooking.get(b.id) ?? null),
    );
  });

  router.post('/account/provider/check-ins', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const body = readBody(CheckInRequestSchema, req, res);
    if (!body) return;
    const at = now();
    await expireBookings(db, at, mailer, pack);
    const results: CheckInsView['results'][number][] = [];
    for (const item of body.check_ins) {
      // Made on the phone at that moment (without signal, it comes later); a phone clock running ahead counts as now.
      const when = new Date(Math.min(Date.parse(item.at), at.getTime()));
      const row = (await withVisitor(db)
        .where({ 'bookings.provider_id': provider.id, 'bookings.code': item.code })
        .first()) as Row | undefined;
      if (!row) {
        results.push({ code: item.code, at: when.toISOString(), outcome: 'not_found', booking: null });
        continue;
      }
      const before = readBooking(row);
      const outcome = checkInOutcome(before, when);
      const changed =
        outcome === 'checked_in'
          ? await db('bookings')
              .where({ id: before.id, status: 'confirmed' })
              .update({ status: 'checked_in', checked_in_at: toDbTime(when), updated_at: toDbTime(at) })
          : 0;
      if (changed === 1) {
        const b: Booking = {
          ...before,
          status: 'checked_in',
          checked_in_at: when.toISOString(),
          updated_at: at.toISOString(),
        };
        results.push({
          code: item.code,
          at: when.toISOString(),
          outcome,
          booking: providerView(b, visitorNameOf(row), at),
        });
        continue;
      }
      // Not checked in now: as it stands (another phone may have checked it in meanwhile).
      const latest = outcome === 'checked_in' ? ((await ownBooking(provider, before.id)) ?? row) : row;
      results.push({
        code: item.code,
        at: when.toISOString(),
        outcome: outcome === 'checked_in' ? checkInOutcome(readBooking(latest), when) : outcome,
        booking: viewOf(latest, at),
      });
    }
    const result: CheckInsView = { results };
    res.json(result);
  });

  return router;
}
