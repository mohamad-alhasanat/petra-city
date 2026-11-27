// Places to stay booked in the app (Stage F9; Mohamad approved 2026-11-26; Q230–Q237): the rooms left each night (a
// room type's rooms, less Petra City's bookings holding them, less what the place keeps back, Q230), a stay's offer on
// the asked dates for the search bar and its page (Q169, Q231), and the room types that still have bookings.
import type { Knex } from 'knex';
import {
  HOLDS_PLACES,
  addDays,
  agesWelcome,
  bookableDay,
  freeUntilOf,
  nightGroups,
  petraDate,
  readyRooms,
  stayBookableUntil,
  stayNights,
  stayOf,
  stayStartsAt,
  suggestMix,
} from '@petra-city/shared';
import type {
  BookingCancellation,
  FieldProblem,
  Room,
  RoomNightsView,
  StayAnswers,
  StayOffer,
  StayRoomOffer,
  StaySearchQuery,
  StayUnfit,
} from '@petra-city/shared';

import { parseJson } from '../content/rows.ts';

/** One room type's night of one place. */
const key = (listingId: string, roomId: string, night: string) => `${listingId}:${roomId}:${night}`;
/** A date column as YYYY-MM-DD (SQLite and MySQL both give it as text). */
const dayText = (value: unknown): string => String(value).slice(0, 10);

export type NightCounts = ReadonlyMap<string, number>;

/** The rooms Petra City's bookings take each night: being paid (15 minutes), waiting, confirmed or checked in. */
export async function roomsTaken(
  db: Knex,
  listingIds: readonly string[],
  nights: readonly string[],
): Promise<Map<string, number>> {
  const taken = new Map<string, number>();
  if (listingIds.length === 0 || nights.length === 0) return taken;
  const rows = (await db('stay_nights')
    .join('bookings', 'bookings.id', 'stay_nights.booking_id')
    .whereIn('stay_nights.listing_id', [...listingIds])
    .whereIn('stay_nights.night', [...nights])
    .whereIn('bookings.status', [...HOLDS_PLACES])
    .groupBy('stay_nights.listing_id', 'stay_nights.room_id', 'stay_nights.night')
    .select('stay_nights.listing_id as listing_id', 'stay_nights.room_id as room_id', 'stay_nights.night as night')
    .sum({ rooms: 'stay_nights.rooms' })) as {
    listing_id: string;
    room_id: string;
    night: unknown;
    rooms: number | string;
  }[];
  for (const r of rows) taken.set(key(r.listing_id, r.room_id, dayText(r.night)), Number(r.rooms));
  return taken;
}

/** The rooms each place keeps back each night (other sites, walk-in guests, repairs; Q230). */
export async function roomsKept(
  db: Knex,
  listingIds: readonly string[],
  nights: readonly string[],
): Promise<Map<string, number>> {
  const kept = new Map<string, number>();
  if (listingIds.length === 0 || nights.length === 0) return kept;
  const rows = (await db('room_nights')
    .whereIn('listing_id', [...listingIds])
    .whereIn('night', [...nights])
    .select('listing_id', 'room_id', 'night', 'kept_back')) as {
    listing_id: string;
    room_id: string;
    night: unknown;
    kept_back: number | string;
  }[];
  for (const r of rows) kept.set(key(r.listing_id, r.room_id, dayText(r.night)), Number(r.kept_back));
  return kept;
}

/** The places with one of the nights marked sold out or not operating in their calendar (B2): closed on those dates. */
export async function closedPlaces(
  db: Knex,
  listingIds: readonly string[],
  nights: readonly string[],
): Promise<Set<string>> {
  if (listingIds.length === 0 || nights.length === 0) return new Set();
  const rows = (await db('listing_availability')
    .where({ listing_type: 'places' })
    .whereIn('listing_id', [...listingIds])
    .whereIn('day', [...nights])
    .distinct('listing_id')) as { listing_id: string }[];
  return new Set(rows.map((r) => r.listing_id));
}

/** A room type's rooms left on every one of the nights: the fewest of any night, never below 0. */
export function roomLeft(
  listingId: string,
  room: Room,
  nights: readonly string[],
  taken: NightCounts,
  kept: NightCounts,
): number {
  const count = room.count ?? 0;
  let left = count;
  for (const night of nights) {
    const k = key(listingId, room.id, night);
    left = Math.min(left, count - (taken.get(k) ?? 0) - (kept.get(k) ?? 0));
  }
  return Math.max(0, left);
}

/** A place to stay that takes bookings, as the search and a booking need it. */
export interface StayListing {
  readonly id: string;
  readonly stay: StayAnswers;
  /** The place's "Last booking for a night": 0, 6, 24 or 48. */
  readonly bookUntilHours: number;
  readonly cancellation: BookingCancellation;
}

/**
 * A place to stay on the asked dates (canvas boards 1 and 3; Q169, Q230–Q237): each room type with its rooms left, its
 * price for the stay (each night at its own, Q233) and whether the stay is too short for it (Q235); the rooms suggested
 * for the party (exactly as many as asked, Q231) and their total; or why it can't take the party.
 */
export function stayOffer(
  listing: StayListing,
  query: StaySearchQuery,
  at: Date,
  taken: NightCounts,
  kept: NightCounts,
  closed: ReadonlySet<string>,
): StayOffer {
  const nights = stayNights(query.check_in, query.nights);
  const ready = readyRooms(listing.stay);
  const rooms: StayRoomOffer[] = ready.map((room) => {
    const groups = nightGroups(room, nights) ?? [];
    return {
      room_id: room.id,
      left: roomLeft(listing.id, room, nights, taken, kept),
      stay_fils: groups.reduce((sum, g) => sum + g.price_fils * g.nights, 0),
      nights: groups,
      extra_bed_fils:
        (room.extra_beds ?? 0) > 0 && room.extra_bed_fils !== null ? room.extra_bed_fils * nights.length : null,
      too_short: room.min_nights !== null && query.nights < room.min_nights,
    };
  });
  const freeUntil = freeUntilOf(listing.cancellation, stayStartsAt(query.check_in, listing.stay));
  const base = { listing_id: listing.id, rooms, free_until: freeUntil?.toISOString() ?? null };
  const unfit = (reason: StayUnfit): StayOffer => ({ ...base, fits: false, reason, mix: null, total_fils: null });
  const lastBooking = stayBookableUntil(query.check_in, listing.stay, listing.bookUntilHours);
  if (!bookableDay(query.check_in, petraDate(at)) || at.getTime() > lastBooking.getTime()) return unfit('too_late');
  if (closed.has(listing.id)) return unfit('closed');
  if (!agesWelcome(listing.stay, query.ages)) return unfit('ages');
  const options = ready.flatMap((room, i) => {
    const offer = rooms[i] as StayRoomOffer;
    return offer.too_short || offer.nights.length === 0
      ? []
      : [{ room, left: offer.left, stayFils: offer.stay_fils, extraBedFils: offer.extra_bed_fils }];
  });
  const mix = suggestMix(options, { adults: query.adults, ages: query.ages }, query.rooms);
  return mix ? { ...base, fits: true, reason: null, mix: mix.picks, total_fils: mix.total_fils } : unfit('full');
}

/**
 * The room types of a place with a night still booked from today on (a booking holding it): they are never removed
 * from the stay while guests have them booked (the plan, 2026-11-26).
 */
export async function bookedRoomIds(db: Knex, listingId: string, today: string): Promise<Set<string>> {
  const rows = (await db('stay_nights')
    .join('bookings', 'bookings.id', 'stay_nights.booking_id')
    .where('stay_nights.listing_id', listingId)
    .where('stay_nights.night', '>=', today)
    .whereIn('bookings.status', [...HOLDS_PLACES])
    .distinct('stay_nights.room_id as room_id')) as { room_id: string }[];
  return new Set(rows.map((r) => r.room_id));
}

/**
 * A stay's room types as saved leave out one guests have booked from today on: a problem at the room types, else none
 * (the plan, 2026-11-26). The room type stays until their stays are over; its rooms can be kept back meanwhile.
 */
export async function bookedRoomProblems(
  db: Knex,
  listingId: string,
  rooms: readonly { readonly id: string }[] | null | undefined,
  today: string,
  field: string,
): Promise<FieldProblem[]> {
  const booked = await bookedRoomIds(db, listingId, today);
  if (booked.size === 0) return [];
  const kept = new Set((rooms ?? []).map((r) => r.id));
  return [...booked].some((id) => !kept.has(id)) ? [{ field, message: 'room_booked' }] : [];
}

/** A place to stay's room types as live (its published copy), else as saved: the calendar's room types. */
export async function calendarRooms(db: Knex, listingId: string): Promise<readonly Room[] | null> {
  const row = (await db('places').where({ id: listingId }).first('details', 'published_data')) as
    { details: unknown; published_data: unknown } | undefined;
  if (!row) return null;
  const published = row.published_data ? (parseJson(row.published_data) as Record<string, unknown>) : null;
  const stay = stayOf(published ?? { details: parseJson(row.details) });
  return stay?.rooms ?? [];
}

/**
 * The calendar of a place to stay from one night to another (Stage F9, canvas board 8; Q230): each room type's nights
 * with rooms booked through Petra City or kept back, and the nights the whole place is closed (B2).
 */
export async function roomNightsView(
  db: Knex,
  listingId: string,
  from: string,
  to: string,
): Promise<RoomNightsView | null> {
  const rooms = await calendarRooms(db, listingId);
  if (!rooms) return null;
  const nights: string[] = [];
  for (let night = from; night <= to; night = addDays(night, 1)) nights.push(night);
  const [taken, kept, closedRows] = await Promise.all([
    roomsTaken(db, [listingId], nights),
    roomsKept(db, [listingId], nights),
    db('listing_availability')
      .where({ listing_type: 'places', listing_id: listingId })
      .whereBetween('day', [from, to])
      .orderBy('day')
      .pluck('day') as Promise<unknown[]>,
  ]);
  return {
    from,
    to,
    rooms: rooms.map((room) => ({
      id: room.id,
      name: room.name,
      count: room.count ?? 0,
      nights: nights.flatMap((night) => {
        const booked = taken.get(key(listingId, room.id, night)) ?? 0;
        const keptBack = kept.get(key(listingId, room.id, night)) ?? 0;
        return booked > 0 || keptBack > 0 ? [{ night, booked, kept_back: keptBack }] : [];
      }),
    })),
    closed: closedRows.map(dayText),
  };
}

/**
 * Keeps back rooms of a room type from one night to another (Q230): the nights' rows are written again, and 0 gives
 * the rooms back. Bookings already made stay; new ones never take more than is left.
 */
export async function keepRooms(
  db: Knex,
  listingId: string,
  roomId: string,
  nights: readonly string[],
  keptBack: number,
  at: string,
): Promise<void> {
  await db.transaction(async (trx) => {
    for (let i = 0; i < nights.length; i += 100) {
      const chunk = nights.slice(i, i + 100);
      await trx('room_nights').where({ listing_id: listingId, room_id: roomId }).whereIn('night', chunk).delete();
      if (keptBack > 0) {
        await trx('room_nights').insert(
          chunk.map((night) => ({
            listing_id: listingId,
            room_id: roomId,
            night,
            kept_back: keptBack,
            updated_at: at,
          })),
        );
      }
    }
  });
}
