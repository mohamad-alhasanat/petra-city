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
/**
 * Who cancelled a booking. Petra City: the listing was deleted, or the provider's approval withdrawn. Minimum: a seat on
 * a shared departure that had too few passengers at its deadline, cancelled by itself with a full refund (Stage H3,
 * Q312 A); it never counts against the driver.
 */
export const CANCELLED_BY = ['visitor', 'provider', 'petra_city', 'minimum'] as const;
export type CancelledBy = (typeof CANCELLED_BY)[number];
/** What the visitor gets back (Q79): everything, or nothing (a late cancellation). Paid back from Part 6 (C3). */
export const REFUNDS = ['full', 'none'] as const;
export type Refund = (typeof REFUNDS)[number];
/** How a provider is paid (C4, Q247): to an IBAN by bank transfer, to a CliQ alias, or to the mobile number linked to CliQ. */
export const PAYOUT_METHODS = ['iban', 'cliq_alias', 'cliq_mobile'] as const;
export type PayoutMethod = (typeof PAYOUT_METHODS)[number];
/** Bookings whose guests take places (Q112); one being paid keeps them for 15 minutes (Q152). */
export const HOLDS_PLACES: readonly BookingStatus[] = ['paying', 'waiting', 'confirmed', 'checked_in'];

/**
 * A booking code, "PC-7K2Q": four characters without look-alikes (no 0, O, 1 or I), easy to read out and to type at
 * the meeting point.
 */
export const BOOKING_CODE_LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const BOOKING_CODE_PATTERN = /^PC-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/;

// ── Versions, who's coming and cancellation (Stage F5; versions.ts) ──────────────────────────────────────────────

/** The most a listing may cost, in fils (10,000 JOD): far above anything in Petra, so a typo is caught. */
export const MAX_PRICE_FILS = 10_000_000;
/** The most versions a listing has (Q163): its own first one, and two more in `versions`. */
export const MAX_VERSIONS = 3;
/** A version's name, a few words ("Morning class"). */
export const VERSION_NAME_MAX = 60;
/** A second or third version's id, made when it is added and never changed: bookings name it. */
export const VERSION_ID_PATTERN = /^[a-z0-9]{4,16}$/;
/** The oldest a child can be (the listing's children's ages, Q157); adults are older. */
export const MAX_CHILD_AGE = 17;
/**
 * A listing's cancellation rule (Q156): free until 24 hours before the start, or non-refundable. Listings and bookings
 * made before F5 have free cancellation (Q198).
 */
export const CANCELLATIONS = ['free_24h', 'non_refundable'] as const;
export type Cancellation = (typeof CANCELLATIONS)[number];
/**
 * A place to stay's cancellation rule (Q156, Stage F9): free until 1, 3, 7 or 14 days before check-in, or
 * non-refundable. A booking keeps the rule it was made with, so a booking's rule is one of these too (a tour's and a
 * transport trip's two are among them).
 */
export const STAY_CANCELLATIONS = ['free_24h', 'free_3d', 'free_7d', 'free_14d', 'non_refundable'] as const;
export type StayCancellation = (typeof STAY_CANCELLATIONS)[number];
/** The rule a booking was made with: a tour's, a trip's or a stay's. */
export type BookingCancellation = StayCancellation;
/** How many hours before the start a free cancellation ends; null when it is non-refundable. */
export const FREE_CANCELLATION_HOURS: Readonly<Record<BookingCancellation, number | null>> = {
  free_24h: 24,
  free_3d: 72,
  free_7d: 168,
  free_14d: 336,
  non_refundable: null,
};
/**
 * A line of a booking's price, as booked (versions.ts → quoteOf; a transport trip's, questions/transport.ts → tripQuote:
 * the whole vehicle, or its hours; a place to stay's, questions/stayBooking.ts: a room type's nights at one price, or
 * its extra beds; the new Driver's seats on a shared departure, Stage H3).
 */
export const PRICE_LINE_KINDS = [
  'adult',
  'child',
  'infant',
  'person',
  'group',
  'hours',
  'vehicle',
  'room',
  'extra_bed',
  'seat',
] as const;
export type PriceLineKind = (typeof PRICE_LINE_KINDS)[number];
