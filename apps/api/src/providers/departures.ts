// The new Driver's shared departures, from Provider Mode (Stage H3; Mohamad, 2026-12-21 to 2026-12-24, Q306, Q312,
// Q314, Q323, Q324, Q332; design approved 2026-12-24, All designs → Transportation, board 8):
//
//   GET  /account/listings/amenities/:id/departures              the listing's departures from today, soonest first
//   POST /account/listings/amenities/:id/departures              a new one: a route, the day and the time it leaves,
//                                                                its fewest passengers and its deadline
//   POST /account/listings/amenities/:id/departures/:dep/cancel  removes one: gone at once when nobody has booked it;
//                                                                one with paid seats is cancelled, each visitor
//                                                                refunded in full and told, with the driver's reason
//                                                                (Q332 A; Q116)
//
// Only an approved driver, only their own new Driver listing. A change applies at once, without review (Q332 A): the
// content pack's departures file is written again when the listing is in the app. A departure is on a route visitors
// book seats on, on a day the driver works (not marked in the calendar), leaving inside the working hours (Q340 B),
// from today to a year ahead, with its deadline still to come and its fewest passengers no more than the car takes.
// It keeps the one car for twice the route's time, booked or not, so it never overlaps another departure or a
// whole-car ride (Q314, Q324). Each change is in the change log, marked as the driver's.
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import {
  DepartureCancelRequestSchema,
  DepartureRequestSchema,
  bookableDay,
  bookingRulesOf,
  busiestWithin,
  decidesAtOf,
  departureProblems,
  isRoutesService,
  isUlid,
  newId,
  petraDate,
  rideKeptMinutes,
  startTimesOn,
  startsAtOf,
  transportOf,
} from '@petra-city/shared';
import type {
  FieldProblem,
  HoursInput,
  ListingDeparturesView,
  TransportAnswers,
  TransportDeparture,
} from '@petra-city/shared';
import { requireAccount } from '../accounts/sessions.ts';
import { writeAudit } from '../audit.ts';
import { carAnswersOf, departureViews, heldSeats, NO_SEATS_HELD, readDeparture } from '../bookings/departures.ts';
import * as emails from '../bookings/emails.ts';
import {
  cancelDepartureIn,
  dayMarked,
  emailRefunds,
  expireBookings,
  keptWindows,
  mailBooking,
  emailOf,
  send,
  tell,
} from '../bookings/routes.ts';
import type { PackBuilder } from '../content/pack.ts';
import { fromRow, toRow } from '../content/rows.ts';
import { readBody, sendError } from '../http.ts';
import type { Mailer } from '../mail.ts';
import { ownership, providerNote } from './own.ts';
import type { ProviderRow } from './rows.ts';

export interface DepartureDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  readonly mailer?: Mailer | null;
  /** Writes the content pack's departures file again (null: no public store, as in some tests). */
  readonly pack?: PackBuilder | null;
}

type Row = Record<string, unknown>;
const MINUTE_MS = 60_000;

const isMysql = (db: Knex): boolean => (db.client as { dialect?: string }).dialect === 'mysql';

export function departureRoutes({ db, now, mailer = null, pack = null }: DepartureDependencies): Router {
  const router = express.Router();
  const { approvedProvider, ownListing } = ownership(db);

  /** One of the driver's own new Driver listings (its answers as saved), or null when it answered already. */
  async function ownRides(
    provider: ProviderRow,
    idParam: unknown,
    res: express.Response,
  ): Promise<{ id: string; row: Row; saved: TransportAnswers } | null> {
    const own = await ownListing(provider, 'amenities', idParam, res);
    if (!own) return null;
    const saved = transportOf(fromRow<Row>('amenities', own.row));
    if (own.row.type !== 'transport' || !saved || !isRoutesService(saved.service)) {
      sendError(res, 404, 'not_found');
      return null;
    }
    return { id: own.id, row: own.row, saved };
  }

  /** The listing's departures from today (in Petra), soonest first, with their seats and bags as booked now. */
  async function listView(listingId: string, row: Row, at: Date): Promise<ListingDeparturesView> {
    const rows = (await db('transport_departures')
      .where({ listing_id: listingId })
      .andWhere('day', '>=', petraDate(at))
      .orderBy([{ column: 'starts_at' }, { column: 'id' }])
      .select('*')) as Row[];
    const answers = carAnswersOf(row);
    if (!answers) return { departures: [] };
    return { departures: await departureViews(db, rows.map(readDeparture), answers) };
  }

  /** The departures file follows at once when the listing is in the app (Q332 A). */
  async function refresh(row: Row) {
    if (pack && row.published_data !== null && row.published_data !== undefined) await pack.refreshDepartures();
  }

  router.get('/account/listings/amenities/:id/departures', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const own = await ownRides(provider, req.params.id, res);
    if (!own) return;
    const at = now();
    // Departures whose deadline came are decided first.
    await expireBookings(db, at, mailer, pack);
    res.json(await listView(own.id, own.row, at));
  });

  router.post('/account/listings/amenities/:id/departures', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const own = await ownRides(provider, req.params.id, res);
    if (!own) return;
    const body = readBody(DepartureRequestSchema, req, res);
    if (!body) return;
    const at = now();
    const today = petraDate(at);
    const answers = own.saved;
    // Its working hours and booking rules as saved: the ones the driver sees at step 8.
    const record = fromRow<Row>('amenities', own.row);
    const rules = bookingRulesOf(record);
    const hours = (record.hours ?? null) as HoursInput | null;
    const startsAt = startsAtOf(body.day, body.start_time);
    const problems: FieldProblem[] = [];
    if (!bookableDay(body.day, today)) {
      problems.push({ field: 'day', message: 'day_out_of_range' });
    } else if (await dayMarked(db, { id: own.id, type: 'amenities' }, body.day)) {
      problems.push({ field: 'day', message: 'day_unavailable' });
    } else {
      const times = rules ? startTimesOn(rules, hours, null, body.day) : [];
      if (times.length === 0) problems.push({ field: 'day', message: 'not_working_day' });
      else if (!times.includes(body.start_time)) problems.push({ field: 'start_time', message: 'outside_hours' });
      else if (startsAt.getTime() <= at.getTime()) problems.push({ field: 'start_time', message: 'too_late' });
    }
    const decidesAt = decidesAtOf(startsAt, body.decide_hours);
    // A day or time that can't be had says so alone: its deadline has gone with it.
    const timeRefused = problems.length > 0;
    problems.push(
      ...departureProblems(answers, body, decidesAt, at).filter((p) => !timeRefused || p.message !== 'deadline_passed'),
    );
    if (problems.length > 0) return sendError(res, 400, 'invalid_request', { fields: problems });
    const route = (answers.routes ?? []).find((r) => r.id === body.route_id);
    if (!route)
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'route_id', message: 'route_no_seats' }] });
    const endsAt = new Date(startsAt.getTime() + rideKeptMinutes(route) * MINUTE_MS);

    const added = await db.transaction(async (trx): Promise<TransportDeparture | null> => {
      // One change to the car at a time: booking it locks the same row (MySQL; SQLite writes one at a time already).
      if (isMysql(trx)) await trx('amenities').where({ id: own.id }).forUpdate().first('id');
      // The one car (Q307): free of every whole-car ride and every other departure for the trip and the way back.
      const windows = await keptWindows(trx, own.id, null, startsAt, endsAt);
      if (busiestWithin(windows, startsAt.getTime(), endsAt.getTime()) > 0) return null;
      const departure: TransportDeparture = {
        id: newId(at.getTime()),
        listing_id: own.id,
        route_id: route.id,
        day: body.day,
        start_time: body.start_time,
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        min_passengers: body.min_passengers,
        decide_hours: body.decide_hours,
        decides_at: decidesAt.toISOString(),
        status: 'scheduled',
        cancelled_by: null,
        decided_at: null,
        created_at: at.toISOString(),
        updated_at: at.toISOString(),
      };
      await trx('transport_departures').insert(toRow('transport_departures', departure));
      return departure;
    });
    if (!added) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'start_time', message: 'car_busy' }] });
    }
    await writeAudit(
      db,
      {
        userId: null,
        action: 'listing.departure',
        entityType: 'amenities',
        entityId: own.id,
        after: {
          route_id: added.route_id,
          day: added.day,
          start_time: added.start_time,
          min_passengers: added.min_passengers,
          decide_hours: added.decide_hours,
        },
        note: providerNote(provider),
      },
      at,
    );
    await refresh(own.row);
    res.status(201).json(await listView(own.id, own.row, at));
  });

  router.post('/account/listings/amenities/:id/departures/:dep/cancel', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const own = await ownRides(provider, req.params.id, res);
    if (!own) return;
    const body = readBody(DepartureCancelRequestSchema, req, res);
    if (!body) return;
    const depId = String(req.params.dep);
    if (!isUlid(depId)) return sendError(res, 404, 'not_found');
    const at = now();
    // Departures whose deadline came are decided first: one already cancelled or running reads as it stands.
    await expireBookings(db, at, mailer, pack);
    const reason = body.reason && body.reason.length > 0 ? body.reason : null;

    type Done =
      | { readonly removed: true }
      | { readonly removed: false; readonly cancelled: Awaited<ReturnType<typeof cancelDepartureIn>> }
      | { readonly error: 404 | 409 }
      | { readonly problems: readonly FieldProblem[] };
    const done = await db.transaction(async (trx): Promise<Done> => {
      if (isMysql(trx)) await trx('amenities').where({ id: own.id }).forUpdate().first('id');
      const row = (await trx('transport_departures').where({ id: depId, listing_id: own.id }).first()) as
        Row | undefined;
      if (!row) return { error: 404 };
      const d = readDeparture(row);
      // A cancelled one is gone for visitors already; one that has left can no longer be cancelled.
      if (d.status === 'cancelled' || Date.parse(d.starts_at) <= at.getTime()) return { error: 409 };
      const held = (await heldSeats(trx, [d.id])).get(d.id) ?? NO_SEATS_HELD;
      if (held.booked === 0) {
        // Nobody holds a seat: it goes. Bookings that were never paid, or were cancelled, keep their own copy.
        await trx('bookings').where({ departure_id: d.id }).update({ departure_id: null });
        await trx('transport_departures').where({ id: d.id }).delete();
        return { removed: true };
      }
      // Paid seats: cancelled with the driver's reason, as any booking they cancel (Q116).
      if (held.paid > 0 && reason === null) return { problems: [{ field: 'reason', message: 'text_required' }] };
      return { removed: false, cancelled: await cancelDepartureIn(trx, d, 'provider', reason, at) };
    });
    if ('error' in done) return sendError(res, done.error, done.error === 404 ? 'not_found' : 'not_allowed_now');
    if ('problems' in done) return sendError(res, 400, 'invalid_request', { fields: [...done.problems] });

    if (!done.removed) {
      for (const b of done.cancelled.bookings) {
        await tell(db, b.account_id, 'booking_cancelled', b, at, b.cancel_reason);
        const email = await emailOf(db, b.account_id);
        await send(mailer, email ? emails.visitorCancelledByProvider(email, await mailBooking(db, b)) : null);
        await emailRefunds(db, b, done.cancelled.refunds.get(b.id) ?? [], mailer);
      }
    }
    await writeAudit(
      db,
      {
        userId: null,
        action: done.removed ? 'listing.departure_remove' : 'listing.departure_cancel',
        entityType: 'amenities',
        entityId: own.id,
        after: {
          departure_id: depId,
          ...(done.removed ? {} : { bookings: done.cancelled.bookings.length }),
        },
        note: providerNote(provider),
      },
      at,
    );
    // A driver's cancellation counts in the Petra City order (Stage F1): the ranking file follows, with the departures.
    if (!done.removed && done.cancelled.bookings.length > 0 && pack) await pack.refreshRanking();
    else await refresh(own.row);
    res.json(await listView(own.id, own.row, at));
  });

  return router;
}
