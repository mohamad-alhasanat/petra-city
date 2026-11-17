// A listing's booking rules (C1, Mohamad 2026-11-10; Q104–Q108; the canvas's "Add a listing · 4 Price and booking"):
// when visitors can come (set start times, or any time in the opening hours), how many hours before the start booking
// closes, the most guests in one booking, whether the provider confirms each booking (within 24 hours) or bookings are
// confirmed at once (Q106), and where to meet: the listing's pin and a line of words. Which categories take bookings is
// in LISTING_RULES (listings.ts: Things To Do and Tour Guides first, Q104). Bookings themselves come with C2.
import type { LocalizedText } from './model.ts';

/** When visitors can come: at the listing's start times, or any time in its opening hours. */
export const BOOKING_TIMINGS = ['start_times', 'opening_hours'] as const;
export type BookingTiming = (typeof BOOKING_TIMINGS)[number];

/** Booking closes at most this many hours before the start (approved 2026-11-10: 0 to 72). */
export const MAX_BOOK_UNTIL_HOURS = 72;
/**
 * The most one booking can have (approved 2026-11-10: 1 to 99), counted in the listing's price unit (Q147 A: guests
 * per person, families per family, vehicles per vehicle…; guests per hour).
 */
export const MAX_GUESTS = 99;
/** The most start times a listing has in a day. */
export const MAX_START_TIMES = 12;
/** The meeting point in words: a short line. */
export const MEETING_POINT_MAX = 160;
/** The most places a listing has at each time (C2.1, Q112; approved 2026-11-10: 1 to 999). */
export const MAX_PLACES = 999;
/** A start time, in Petra's time: 18:30. */
export const START_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Start times in the order of the day, each once. */
export const sortTimes = (times: readonly string[]): string[] => [...new Set(times)].sort();

/** The rules a listing carries, as the app shows them. */
export interface BookingRules {
  readonly timing: BookingTiming;
  readonly start_times: readonly string[];
  readonly book_until_hours: number | null;
  readonly max_guests: number | null;
  readonly instant_confirm: boolean;
  readonly meeting_point: LocalizedText | null;
  /** Places at each start time (for "any time in opening hours": places per day), Q112. */
  readonly places: number | null;
}

/** A record's (or published copy's) booking rules; null when it has none yet, so it cannot be booked. */
export function bookingRulesOf(record: Readonly<Record<string, unknown>>): BookingRules | null {
  const timing = record.booking_timing;
  if (timing !== 'start_times' && timing !== 'opening_hours') return null;
  const number = (value: unknown) => (typeof value === 'number' ? value : null);
  return {
    timing,
    start_times: Array.isArray(record.start_times) ? sortTimes(record.start_times.map(String)) : [],
    book_until_hours: number(record.book_until_hours),
    max_guests: number(record.max_guests),
    instant_confirm: record.instant_confirm === true,
    meeting_point: (record.meeting_point ?? null) as LocalizedText | null,
    places: number(record.places),
  };
}

// ── Bookings (C2.1) ─────────────────────────────────────────────────────────────────────────────

/**
 * Where a booking stands: waiting for its payment (Part 6: its places are kept 15 minutes, Q152), waiting for the
 * provider (who has 24 hours from the payment, or until the start if sooner), confirmed (at once when the listing says
 * "Confirm instantly", Q106), declined by the provider, expired (no answer in time, Q107), cancelled (by the visitor,
 * the provider or Petra City), checked in at the meeting point, or not paid (not paid in time, or left by the visitor:
 * nothing was charged and its places went back to others).
 */
export const BOOKING_STATUSES = [
  'waiting',
  'confirmed',
  'declined',
  'expired',
  'cancelled',
  'checked_in',
  'paying',
  'unpaid',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
/**
 * Not a booking yet, for anyone but its visitor and Petra City: being paid, or never paid. Its provider is never told
 * of it and never sees it, and its code checks nobody in.
 */
export const NOT_PAID: readonly BookingStatus[] = ['paying', 'unpaid'];
/** Who cancelled a booking. Petra City: the listing was deleted, or the provider's approval withdrawn. */
export const CANCELLED_BY = ['visitor', 'provider', 'petra_city'] as const;
export type CancelledBy = (typeof CANCELLED_BY)[number];
/** What the visitor gets back (Q79): everything, or nothing (a late cancellation). Paid back from Part 6 (C3). */
export const REFUNDS = ['full', 'none'] as const;
export type Refund = (typeof REFUNDS)[number];
/** Bookings whose guests take places (Q112); one being paid keeps them for 15 minutes (Q152). */
export const HOLDS_PLACES: readonly BookingStatus[] = ['paying', 'waiting', 'confirmed', 'checked_in'];

/**
 * A booking code, "PC-7K2Q": four characters without look-alikes (no 0, O, 1 or I), easy to read out and to type at
 * the meeting point.
 */
export const BOOKING_CODE_LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const BOOKING_CODE_PATTERN = /^PC-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/;
