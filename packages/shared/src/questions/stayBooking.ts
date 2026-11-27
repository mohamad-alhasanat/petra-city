// Booking a place to stay (Stage F9; Mohamad, 2026-11-26, Q230–Q237; canvas and plan approved 2026-11-26), like
// Booking.com: dates, rooms and the party (adults and each child's age, Q232) find the stays that can take it; a stay's
// room types are taken together, in one booking and one payment (Q231), each night at its own price (Q233), all-in
// (Q234), for at least each room type's minimum of nights (Q235), up to 30 nights and 5 rooms (Q237). Rooms left each
// night are the room type's rooms, less Petra City's bookings, less what the place keeps back (Q230). The rules live
// here so the API, the dashboard and the app agree.
import { z } from 'zod';
import { addDays } from '../availability.ts';
import {
  FREE_CANCELLATION_HOURS,
  STAY_CANCELLATIONS,
  MAX_CHILD_AGE,
  MAX_GUESTS,
  START_TIME_PATTERN,
  VERSION_ID_PATTERN,
} from '../booking.ts';
import type { BookingCancellation, StayCancellation } from '../booking.ts';
import {
  BABY_AGE_UNDER,
  DateSchema,
  IdSchema,
  MAX_EXTRA_BEDS,
  MAX_ROOMS_OF_TYPE,
  MAX_STAY_NIGHTS,
  MAX_STAY_ROOMS,
} from '../model.ts';
import type { LocalizedText, Room, StayAnswers } from '../model.ts';
import type { PriceLine } from '../versions.ts';
import { readyRooms } from './stay.ts';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** A day and a time in Petra as one moment (Petra keeps UTC+3 all year, hours.ts). */
const petraMoment = (day: string, time: string): Date => new Date(`${day}T${time}:00+03:00`);

// ── Nights ──────────────────────────────────────────────────────────────────────────────────────

/** The nights of a stay: each evening from check-in, `nights` of them (Petra days). */
export const stayNights = (checkIn: string, nights: number): string[] =>
  Array.from({ length: nights }, (_, i) => addDays(checkIn, i));

/** The day a stay of `nights` nights from `checkIn` checks out. */
export const checkOutOf = (checkIn: string, nights: number): string => addDays(checkIn, nights);

/** The nights between check-in and check-out, or null unless it is 1 to 30 (Q237). */
export function nightsBetween(checkIn: string, checkOut: string): number | null {
  const n = Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / DAY_MS);
  return Number.isInteger(n) && n >= 1 && n <= MAX_STAY_NIGHTS ? n : null;
}

// ── Prices (Q233, Q234) ─────────────────────────────────────────────────────────────────────────

/** A room type's price for one night: its date range's that night (Q233), else its usual price. */
export function nightPrice(room: Room, night: string): number | null {
  const season = (room.seasons ?? []).find((s) => s.from <= night && night <= s.to);
  return season ? season.price_fils : room.price_fils;
}

/** A stay's nights for one room, grouped by price in the order they come: one price line each. Null without a price. */
export function nightGroups(room: Room, nights: readonly string[]): { price_fils: number; nights: number }[] | null {
  const groups: { price_fils: number; nights: number }[] = [];
  for (const night of nights) {
    const price = nightPrice(room, night);
    if (price === null) return null;
    const same = groups.find((g) => g.price_fils === price);
    if (same) same.nights += 1;
    else groups.push({ price_fils: price, nights: 1 });
  }
  return groups;
}

/** One room of a type for every night of the stay; null without a price. */
export function roomStayFils(room: Room, nights: readonly string[]): number | null {
  const groups = nightGroups(room, nights);
  return groups === null ? null : groups.reduce((sum, g) => sum + g.price_fils * g.nights, 0);
}

// ── Who comes (Q221, Q222, Q232) ─────────────────────────────────────────────────────────────────

/** The adults and each child's age on arrival (0 to 17). */
export interface StayParty {
  readonly adults: number;
  readonly ages: readonly number[];
}

/** Babies (under 2) may sleep in a free crib (Q222). */
export const babiesOf = (ages: readonly number[]): number => ages.filter((a) => a < BABY_AGE_UNDER).length;

/** A place's age rule lets these children stay: "children from age N", "adults only", or any age (Q232). */
export function agesWelcome(answers: StayAnswers | null | undefined, ages: readonly number[]): boolean {
  if (ages.length === 0) return true;
  if (answers?.children === 'adults_only') return false;
  const from = answers?.children === 'from_age' ? answers.children_from_age : null;
  return from === null || ages.every((a) => a >= from);
}

/** A room type taken: how many rooms of it and how many extra beds in all. */
export interface RoomPick {
  readonly room: Room;
  readonly count: number;
  readonly extraBeds: number;
}

/**
 * Why the rooms taken cannot hold the party, or null when they can (the plan, canvas board 3): extra beds no more than
 * the rooms offer; adults within the rooms' "at most adults" (Q221); everyone else within the rooms' "sleeps" plus the
 * extra beds taken, babies sleeping in a free crib when one of the rooms taken has cribs (Q222).
 */
export function stayFitProblem(
  picks: readonly RoomPick[],
  party: StayParty,
): 'extra_beds_too_many' | 'adults_too_many' | 'beds_too_few' | null {
  if (picks.some((p) => p.extraBeds > (p.room.extra_beds ?? 0) * p.count)) return 'extra_beds_too_many';
  const adultsRoom = picks.reduce((sum, p) => sum + (p.room.max_adults ?? 0) * p.count, 0);
  if (party.adults > adultsRoom) return 'adults_too_many';
  const cribs = picks.some((p) => p.room.cribs) ? babiesOf(party.ages) : 0;
  const people = party.adults + party.ages.length - cribs;
  const beds = picks.reduce((sum, p) => sum + (p.room.sleeps ?? 0) * p.count + p.extraBeds, 0);
  return people > beds ? 'beds_too_few' : null;
}

/** How many babies sleep in a free crib in these rooms (Q222). */
export const cribsFor = (picks: readonly RoomPick[], ages: readonly number[]): number =>
  picks.some((p) => p.room.cribs) ? babiesOf(ages) : 0;

/** A room type on the asked dates: rooms left on every night, one room's price for the stay, one extra bed's. */
export interface RoomOption {
  readonly room: Room;
  readonly left: number;
  readonly stayFils: number;
  readonly extraBedFils: number | null;
}

/**
 * The cheapest rooms that hold the party, exactly as many rooms as asked (Q168, Q231; canvas board 3): extra beds only
 * where the rooms need them, the cheapest first; equal prices keep the place's order. Null when nothing fits.
 */
export function suggestMix(
  options: readonly RoomOption[],
  party: StayParty,
  rooms: number,
): {
  readonly picks: { readonly room_id: string; readonly count: number; readonly extra_beds: number }[];
  readonly total_fils: number;
} | null {
  const usable = options.filter((o) => o.left > 0);
  let best: { picks: { room_id: string; count: number; extra_beds: number }[]; total_fils: number } | null = null;
  const counts = usable.map(() => 0);
  const consider = () => {
    const taken = usable.flatMap((o, i) => ((counts[i] ?? 0) > 0 ? [{ option: o, count: counts[i] as number }] : []));
    const adultsRoom = taken.reduce((sum, t) => sum + (t.option.room.max_adults ?? 0) * t.count, 0);
    if (party.adults > adultsRoom) return;
    const cribs = taken.some((t) => t.option.room.cribs) ? babiesOf(party.ages) : 0;
    let missing = party.adults + party.ages.length - cribs;
    missing -= taken.reduce((sum, t) => sum + (t.option.room.sleeps ?? 0) * t.count, 0);
    let total = taken.reduce((sum, t) => sum + t.option.stayFils * t.count, 0);
    const extras = new Map<string, number>();
    // The cheapest extra beds first, where the rooms have them.
    const beds = taken
      .filter((t) => (t.option.room.extra_beds ?? 0) > 0 && t.option.extraBedFils !== null)
      .sort((a, b) => (a.option.extraBedFils as number) - (b.option.extraBedFils as number));
    for (const t of beds) {
      if (missing <= 0) break;
      const add = Math.min(missing, (t.option.room.extra_beds ?? 0) * t.count);
      extras.set(t.option.room.id, add);
      total += add * (t.option.extraBedFils as number);
      missing -= add;
    }
    if (missing > 0) return;
    if (best === null || total < best.total_fils) {
      best = {
        picks: taken.map((t) => ({
          room_id: t.option.room.id,
          count: t.count,
          extra_beds: extras.get(t.option.room.id) ?? 0,
        })),
        total_fils: total,
      };
    }
  };
  // Every way to take `rooms` rooms from the room types with rooms left (at most 10 types, 5 rooms: a few thousand).
  const walk = (i: number, left: number) => {
    if (left === 0) {
      consider();
      return;
    }
    if (i >= usable.length) return;
    const option = usable[i] as RoomOption;
    for (let n = Math.min(left, option.left); n >= 0; n -= 1) {
      counts[i] = n;
      walk(i + 1, left - n);
    }
    counts[i] = 0;
  };
  if (rooms >= 1 && rooms <= MAX_STAY_ROOMS) walk(0, rooms);
  return best;
}

// ── Times (Q106, Q107, Q156; the plan) ───────────────────────────────────────────────────────────

/** When a stay starts: its check-in day at "check-in from". Cancellation deadlines count from it (Q156). */
export const stayStartsAt = (day: string, answers: StayAnswers): Date =>
  petraMoment(day, answers.check_in_from ?? '00:00');

/** When check-in closes that day: at "check-in until", else at midnight. */
export const checkInClosesAt = (day: string, answers: Pick<StayAnswers, 'check_in_until'>): Date =>
  answers.check_in_until ? petraMoment(day, answers.check_in_until) : petraMoment(addDays(day, 1), '00:00');

/** When a stay ends: its check-out day at "check-out until". */
export const stayEndsAt = (checkOut: string, answers: StayAnswers): Date =>
  petraMoment(checkOut, answers.check_out_until ?? '12:00');

/** The place's "Last booking for a night" (canvas board 6): until check-in closes (0), or 6, 24 or 48 hours before check-in. */
export const STAY_BOOK_UNTIL_HOURS = [0, 6, 24, 48] as const;

/** The last moment a stay from that day can be booked, under the place's "Last booking for a night". */
export function stayBookableUntil(day: string, answers: StayAnswers, bookUntilHours: number): Date {
  return bookUntilHours === 0
    ? checkInClosesAt(day, answers)
    : new Date(stayStartsAt(day, answers).getTime() - bookUntilHours * HOUR_MS);
}

/** A place answers a booking within 24 hours, and before check-in closes (Q106, Q107). */
export const stayReplyBy = (bookedAt: Date, day: string, answers: Pick<StayAnswers, 'check_in_until'>): Date =>
  new Date(Math.min(bookedAt.getTime() + 24 * HOUR_MS, checkInClosesAt(day, answers).getTime()));

/** The last moment a stay can be cancelled for everything back (Q156): N days before check-in; null when non-refundable. */
export function stayFreeUntil(cancellation: BookingCancellation, day: string, answers: StayAnswers): Date | null {
  const hours = FREE_CANCELLATION_HOURS[cancellation];
  return hours === null ? null : new Date(stayStartsAt(day, answers).getTime() - hours * HOUR_MS);
}

/** A place to stay's cancellation rule as kept (Q156): one of its five, else free until 1 day before (as before F9). */
export const stayCancellationOf = (record: Readonly<Record<string, unknown>> | null | undefined): StayCancellation =>
  (STAY_CANCELLATIONS as readonly unknown[]).includes(record?.cancellation)
    ? (record?.cancellation as StayCancellation)
    : 'free_24h';

/** A place to stay guests can book in the app (Stage F9): check-in and check-out times, and a ready room type. */
export const stayTakesBookings = (answers: StayAnswers | null | undefined): boolean =>
  !!answers && answers.check_in_from !== null && answers.check_out_until !== null && readyRooms(answers).length > 0;

// ── A booking's price lines ─────────────────────────────────────────────────────────────────────

/**
 * What the rooms taken cost for the stay, as price lines (canvas board 4): each room type's nights at each price, then
 * its extra beds; null when a room type or its extra bed has no price.
 */
export function stayQuote(
  picks: readonly RoomPick[],
  nights: readonly string[],
): { readonly lines: PriceLine[]; readonly total_fils: number } | null {
  const lines: PriceLine[] = [];
  for (const p of picks) {
    const groups = nightGroups(p.room, nights);
    if (groups === null) return null;
    const label = p.room.name?.en ?? '';
    for (const g of groups) {
      const count = p.count * g.nights;
      lines.push({
        kind: 'room',
        count,
        price_fils: g.price_fils,
        amount_fils: count * g.price_fils,
        label,
        rooms: p.count,
        nights: g.nights,
      });
    }
    if (p.extraBeds > 0) {
      if (p.room.extra_bed_fils === null) return null;
      const count = p.extraBeds * nights.length;
      lines.push({
        kind: 'extra_bed',
        count,
        price_fils: p.room.extra_bed_fils,
        amount_fils: count * p.room.extra_bed_fils,
        label,
        rooms: p.extraBeds,
        nights: nights.length,
      });
    }
  }
  return { lines, total_fils: lines.reduce((sum, l) => sum + l.amount_fils, 0) };
}

// ── What the app sends ──────────────────────────────────────────────────────────────────────────

/** A room type taken in a booking: how many rooms, and extra beds in all. */
export const StayRoomRequestSchema = z.strictObject({
  room_id: z.string().regex(VERSION_ID_PATTERN, 'value_invalid'),
  count: z.int({ error: 'number_invalid' }).min(1, 'number_invalid').max(MAX_STAY_ROOMS, 'rooms_too_many'),
  extra_beds: z
    .int({ error: 'number_invalid' })
    .min(0, 'number_invalid')
    .max(MAX_EXTRA_BEDS * MAX_STAY_ROOMS, 'number_invalid')
    .default(0),
});

/**
 * A stay as booked from the app (canvas boards 3 and 4): check-out (check-in is the booking's day), the room types taken
 * (up to 5 rooms in all, Q237), each child's age on arrival (Q232; the adults are the booking's), and the expected
 * arrival time if given (no free text, Q89).
 */
export const StayRequestSchema = z.strictObject({
  check_out: z.iso.date({ error: 'date_invalid' }),
  rooms: z
    .array(StayRoomRequestSchema)
    .min(1, 'room_needed')
    .max(MAX_STAY_ROOMS, 'rooms_too_many')
    .refine((rooms) => new Set(rooms.map((r) => r.room_id)).size === rooms.length, 'value_invalid')
    .refine((rooms) => rooms.reduce((sum, r) => sum + r.count, 0) <= MAX_STAY_ROOMS, 'rooms_too_many'),
  children_ages: z
    .array(z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(MAX_CHILD_AGE, 'number_invalid'))
    .max(MAX_GUESTS, 'number_invalid')
    .default([]),
  arrival: z.string().regex(START_TIME_PATTERN, 'time_invalid').nullable().default(null),
});
export type StayRequest = z.infer<typeof StayRequestSchema>;

/** The search bar's ages, as the app sends them ("6,9"). */
const agesList = z.preprocess(
  (value) => (typeof value === 'string' ? (value.trim() === '' ? [] : value.split(',').map((v) => Number(v))) : value),
  z.array(z.int().min(0).max(MAX_CHILD_AGE)).max(MAX_GUESTS),
);

/** GET /stays/availability (Q169): the search bar's dates, rooms and party; one stay, or every one. */
export const StaySearchQuerySchema = z.strictObject({
  check_in: z.iso.date(),
  nights: z.coerce.number().int().min(1).max(MAX_STAY_NIGHTS),
  rooms: z.coerce.number().int().min(1).max(MAX_STAY_ROOMS),
  adults: z.coerce.number().int().min(1).max(MAX_GUESTS),
  ages: agesList.default([]),
  listing: IdSchema.optional(),
});
export type StaySearchQuery = z.infer<typeof StaySearchQuerySchema>;

// ── What the API answers ────────────────────────────────────────────────────────────────────────

/** A room type on the asked dates (GET /stays/availability). */
export interface StayRoomOffer {
  readonly room_id: string;
  /** Rooms left on every night of the stay: the fewest of any night. */
  readonly left: number;
  /** One room for the whole stay; each night at its own price, grouped. */
  readonly stay_fils: number;
  readonly nights: readonly { readonly price_fils: number; readonly nights: number }[];
  /** One extra bed for the whole stay; null when the room type has none. */
  readonly extra_bed_fils: number | null;
  /** The stay is shorter than its minimum of nights (Q235). */
  readonly too_short: boolean;
}

/** Why a stay can't take the party on those dates. */
export type StayUnfit = 'not_bookable' | 'too_late' | 'closed' | 'ages' | 'full';

/** A place to stay on the asked dates. */
export interface StayOffer {
  readonly listing_id: string;
  readonly fits: boolean;
  readonly reason: StayUnfit | null;
  readonly rooms: readonly StayRoomOffer[];
  /** The suggested rooms (Q231) and their total, when it fits. */
  readonly mix: readonly { readonly room_id: string; readonly count: number; readonly extra_beds: number }[] | null;
  readonly total_fils: number | null;
  /** Free cancellation until (Q156); null when non-refundable. */
  readonly free_until: string | null;
}

/** GET /stays/availability: every published stay (or one) on the asked dates. */
export interface StayAvailabilityView {
  readonly check_in: string;
  readonly check_out: string;
  readonly nights: number;
  readonly stays: readonly StayOffer[];
}

// ── The place's calendar: rooms left each night (Provider Mode, canvas board 8; Q230) ──────────────

/** The most nights the calendar reads at once: a month and a bit. */
export const ROOM_NIGHTS_MAX_DAYS = 62;

/** A room type's night with rooms booked through Petra City or kept back by the place; any other night has them all. */
export interface RoomNight {
  readonly night: string;
  /** Rooms of Petra City's bookings that night: being paid (15 minutes), waiting, confirmed or checked in. */
  readonly booked: number;
  /** Rooms the place keeps back that night: sold on other sites, to walk-in guests, under repair (Q230). */
  readonly kept_back: number;
}

/** The calendar of a place to stay from one night to another: each room type's nights, and the nights it is closed. */
export interface RoomNightsView {
  readonly from: string;
  readonly to: string;
  readonly rooms: readonly {
    readonly id: string;
    readonly name: LocalizedText | null;
    readonly count: number;
    readonly nights: readonly RoomNight[];
  }[];
  /** Nights the whole place is marked sold out or not operating (B2): nothing is booked then. */
  readonly closed: readonly string[];
}

/** Rooms left to book through Petra City on a night: the room type's rooms, less booked, less kept back (never < 0). */
export const roomsLeftOn = (count: number, night: RoomNight | undefined): number =>
  Math.max(0, count - (night?.booked ?? 0) - (night?.kept_back ?? 0));

/** Which nights the calendar reads: from one night to another, at most ROOM_NIGHTS_MAX_DAYS of them. */
export const RoomNightsQuerySchema = z
  .object({ from: DateSchema, to: DateSchema })
  .refine((q) => q.to >= q.from && q.to <= addDays(q.from, ROOM_NIGHTS_MAX_DAYS - 1), {
    message: 'dates_invalid',
    path: ['to'],
  });

/**
 * The rooms of a room type the place keeps back, from one night to another (Q230): "This night only", or every night
 * up to a date. 0 gives them all back to Petra City.
 */
export const KeepRoomsRequestSchema = z.strictObject({
  room_id: z.string().regex(VERSION_ID_PATTERN, 'value_invalid'),
  from: DateSchema,
  to: DateSchema,
  kept_back: z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(MAX_ROOMS_OF_TYPE, 'number_invalid'),
});
export type KeepRoomsRequest = z.infer<typeof KeepRoomsRequestSchema>;
