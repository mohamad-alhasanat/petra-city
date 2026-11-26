// The calendar (B2, Mohamad 2026-11-09; Q93), from the app's Provider Mode:
//
//   GET  /account/listings/:type/:id/availability   the listing's days marked sold out or not operating, from today
//   POST /account/listings/:type/:id/availability   a day's new state (sold out, not operating, or available again), for
//                                                   this listing or all the provider's listings ("Same for all")
//   GET  /account/listings/places/:id/room-nights?from=&to=
//                                                   a place to stay's rooms booked and kept back, night by night (Stage
//                                                   F9, canvas board 8; Q230)
//   POST /account/listings/places/:id/room-nights   rooms of a room type kept back from one night to another
//
// Only an approved provider, only their own listings, and not restaurants (they are not booked by date). Days are in
// Petra, from today to 365 days ahead. A change applies at once, without review (Q93): the content pack's calendar
// file is written again, so phones see it at their next content check. Each change is in the change log, marked as
// the provider's.
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import {
  KeepRoomsRequestSchema,
  ROOM_NIGHTS_MAX_DAYS,
  RoomNightsQuerySchema,
  SetAvailabilityRequestSchema,
  addDays,
  dayInRange,
  hasCalendar,
  petraDate,
} from '@petra-city/shared';
import type { ListingAvailabilityView } from '@petra-city/shared';
import { calendarRooms, keepRooms, roomNightsView } from '../bookings/stays.ts';
import { toDbTime } from '../time.ts';
import { requireAccount } from '../accounts/sessions.ts';
import { writeAudit } from '../audit.ts';
import { markedDays, setDay } from '../content/availability.ts';
import type { PackBuilder } from '../content/pack.ts';
import { readBody, sendError } from '../http.ts';
import { ownership, providerNote } from './own.ts';

export interface AvailabilityDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  /** Writes the content pack's calendar file again (null: no public store, as in some tests). */
  readonly pack?: PackBuilder | null;
}

export function availabilityRoutes({ db, now, pack = null }: AvailabilityDependencies): Router {
  const router = express.Router();
  const { approvedProvider, ownListing } = ownership(db);

  router.get('/account/listings/:type/:id/availability', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const own = await ownListing(provider, req.params.type, req.params.id, res);
    if (!own) return;
    const view: ListingAvailabilityView = { days: await markedDays(db, own.type, own.id, petraDate(now())) };
    res.json(view);
  });

  router.post('/account/listings/:type/:id/availability', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const own = await ownListing(provider, req.params.type, req.params.id, res);
    if (!own) return;
    if (!hasCalendar(provider.category)) return sendError(res, 403, 'forbidden');
    const body = readBody(SetAvailabilityRequestSchema, req, res);
    if (!body) return;
    const t = now();
    const today = petraDate(t);
    if (!dayInRange(body.day, today)) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'day', message: 'day_out_of_range' }] });
    }

    // "Same for all my listings": every listing of the provider (they all live in one table, by category).
    const ids = body.all
      ? ((await db(own.type).where({ provider_id: provider.id }).pluck('id')) as string[])
      : [own.id];
    await setDay(db, own.type, ids, body.day, body.status, t);
    await writeAudit(
      db,
      {
        userId: null,
        action: 'listing.calendar',
        entityType: own.type,
        entityId: own.id,
        after: { day: body.day, status: body.status, listings: ids.length },
        note: providerNote(provider),
      },
      t,
    );
    // In the app at once when one of these listings is in it.
    const live = await db(own.type).whereIn('id', ids).whereNotNull('published_data').first('id');
    if (live && pack) await pack.refreshAvailability();

    const view: ListingAvailabilityView = { days: await markedDays(db, own.type, own.id, today) };
    res.json(view);
  });

  /** A place to stay of the provider's own (Stage F9); otherwise answers 404. */
  async function ownStay(provider: Parameters<typeof ownListing>[0], idParam: unknown, res: express.Response) {
    const own = await ownListing(provider, 'places', idParam, res);
    if (!own) return null;
    if (own.row.category !== 'accommodation') {
      sendError(res, 404, 'not_found');
      return null;
    }
    return own;
  }

  router.get('/account/listings/places/:id/room-nights', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const own = await ownStay(provider, req.params.id, res);
    if (!own) return;
    const query = RoomNightsQuerySchema.safeParse(req.query);
    if (!query.success) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'to', message: 'dates_invalid' }] });
    }
    const view = await roomNightsView(db, own.id, query.data.from, query.data.to);
    if (!view) return sendError(res, 404, 'not_found');
    res.json(view);
  });

  router.post('/account/listings/places/:id/room-nights', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const own = await ownStay(provider, req.params.id, res);
    if (!own) return;
    const body = readBody(KeepRoomsRequestSchema, req, res);
    if (!body) return;
    const t = now();
    const today = petraDate(t);
    if (body.to < body.from || !dayInRange(body.from, today) || !dayInRange(body.to, today)) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'to', message: 'day_out_of_range' }] });
    }
    const room = (await calendarRooms(db, own.id))?.find((r) => r.id === body.room_id);
    if (!room) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'room_id', message: 'version_unavailable' }] });
    }
    if (body.kept_back > (room.count ?? 0)) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'kept_back', message: 'number_too_big' }] });
    }
    const nights: string[] = [];
    for (let night = body.from; night <= body.to; night = addDays(night, 1)) nights.push(night);
    await keepRooms(db, own.id, body.room_id, nights, body.kept_back, toDbTime(t));
    await writeAudit(
      db,
      {
        userId: null,
        action: 'listing.rooms',
        entityType: 'places',
        entityId: own.id,
        after: { room_id: body.room_id, from: body.from, to: body.to, kept_back: body.kept_back },
        note: providerNote(provider),
      },
      t,
    );
    // The calendar from the first night changed, as far as it reads at once.
    const until = addDays(body.from, ROOM_NIGHTS_MAX_DAYS - 1);
    const view = await roomNightsView(db, own.id, body.from, body.to < until ? body.to : until);
    res.json(view);
  });

  return router;
}
