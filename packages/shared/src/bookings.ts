// Bookings (C2.1, Mohamad 2026-11-10; Q104–Q118; the canvas's "Book" screens, My bookings and A booking). A visitor
// books a bookable listing (booking.ts: its rules) for a day, a start time and some guests; the booking keeps the price
// as booked, the total, Petra City's 20% and the provider's 80% (in fils), and a code the visitor shows at the meeting
// point. No money moves yet (Q109): paying comes with C3, and booking stays switched off for real visitors until then.
// Petra keeps UTC+3 all year (hours.ts), so a day and a start time in Petra are one exact moment.
import { z } from 'zod';
import { AVAILABILITY_DAYS_AHEAD, addDays } from './availability.ts';
import { MAX_GUESTS, START_TIME_PATTERN } from './booking.ts';
import type { BookingRules, BookingStatus, CancelledBy, Refund } from './booking.ts';
import type { HoursInput } from './content.ts';
import { todayHours } from './hours.ts';
import { providerShareFils } from './listings.ts';
import { IdSchema } from './model.ts';

/** Petra's offset from UTC, all year. */
export const PETRA_UTC_OFFSET = '+03:00';
/** How far ahead visitors can book: the provider's calendar's range (Q114). */
export const BOOKING_DAYS_AHEAD = AVAILABILITY_DAYS_AHEAD;
/** "Any time in opening hours": a start every 30 minutes (Q113). */
export const OPENING_HOURS_STEP_MIN = 30;
/** The provider confirms within 24 hours (Provider Agreement, Q79). */
export const REPLY_HOURS = 24;
/** A visitor who cancels at least 24 hours before the start gets everything back (Q79). */
export const FULL_REFUND_HOURS = 24;

const HOUR_MS = 60 * 60 * 1000;

/** The moment a booking starts: its day and time in Petra. */
export const startsAtOf = (day: string, time: string): Date => new Date(`${day}T${time}:00${PETRA_UTC_OFFSET}`);

/** Whether a day can be booked from today (in Petra): from today to a year ahead (Q114). */
export const bookableDay = (day: string, today: string): boolean =>
  day >= today && day <= addDays(today, BOOKING_DAYS_AHEAD);

/**
 * The total for the guests, in fils (Q111): per person, the price times the guests; per hour, the price times the
 * listing's length in hours (null without a length); per night, null (not for Things To Do or Tour Guides); per group,
 * per trip and any unit Mohamad adds himself, the price once.
 */
export function bookingTotalFils(
  unit: string | null,
  priceFils: number,
  guests: number,
  durationMin: number | null,
): number | null {
  if (unit === 'person') return priceFils * guests;
  if (unit === 'hour') return durationMin && durationMin > 0 ? Math.round((priceFils * durationMin) / 60) : null;
  if (unit === 'night') return null;
  return priceFils;
}

/** Petra City's 20% and the provider's 80% of a total, in fils (Provider Agreement §4). */
export function bookingSplit(totalFils: number): { commission_fils: number; provider_fils: number } {
  const provider = providerShareFils(totalFils);
  return { commission_fils: totalFils - provider, provider_fils: provider };
}

const minutesOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const timeOf = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/**
 * The start times a listing offers on a day, in Petra time: its set start times, or (any time in its opening hours) a
 * start every 30 minutes from opening until the last one that still ends by closing, using its length (30 minutes
 * without one, Q113). None when it is closed that day or its hours are not known. Hours that close at or before they
 * open run past midnight: starts are offered until midnight.
 */
export function startTimesOn(
  rules: Pick<BookingRules, 'timing' | 'start_times'>,
  hours: HoursInput | null | undefined,
  durationMin: number | null,
  day: string,
): string[] {
  if (rules.timing === 'start_times') return [...rules.start_times];
  const today = todayHours(hours, startsAtOf(day, '12:00'));
  if (today.state !== 'open') return [];
  const open = minutesOf(today.open);
  let close = minutesOf(today.close);
  if (close <= open) close = 24 * 60;
  const length = durationMin && durationMin > 0 ? durationMin : OPENING_HOURS_STEP_MIN;
  const times: string[] = [];
  for (let m = open; m + length <= close && m < 24 * 60; m += OPENING_HOURS_STEP_MIN) times.push(timeOf(m));
  return times;
}

/** Whether a start can still be booked at this moment: not later than the listing's "book until" hours before it. */
export const stillBookable = (startsAt: Date, bookUntilHours: number, at: Date): boolean =>
  startsAt.getTime() - bookUntilHours * HOUR_MS > at.getTime();

/** When the provider must answer by: 24 hours after the booking, or the start if that is sooner (Q106, Q107). */
export const replyByOf = (bookedAt: Date, startsAt: Date): Date =>
  new Date(Math.min(bookedAt.getTime() + REPLY_HOURS * HOUR_MS, startsAt.getTime()));

/** What a visitor who cancels now gets back (Q79): everything at least 24 hours before the start, otherwise nothing. */
export const visitorRefund = (startsAt: Date, at: Date): Refund =>
  startsAt.getTime() - at.getTime() >= FULL_REFUND_HOURS * HOUR_MS ? 'full' : 'none';

/** The last moment a visitor can cancel and get everything back. */
export const fullRefundUntil = (startsAt: Date): Date => new Date(startsAt.getTime() - FULL_REFUND_HOURS * HOUR_MS);

// ── Requests ────────────────────────────────────────────────────────────────────────────────────

/** POST /account/bookings: a listing, a day and a start time in Petra, and the guests. */
export const BookingRequestSchema = z.strictObject({
  listing_id: IdSchema,
  day: z.iso.date({ error: 'date_invalid' }),
  start_time: z.string().regex(START_TIME_PATTERN, 'time_invalid'),
  guests: z.int({ error: 'number_invalid' }).min(1, 'number_invalid').max(MAX_GUESTS, 'number_invalid'),
});
export type BookingRequest = z.infer<typeof BookingRequestSchema>;

// ── Answers ─────────────────────────────────────────────────────────────────────────────────────

/** GET /bookings/open: whether booking is switched on (off for real visitors until payments, Q109). */
export interface BookingsOpenView {
  readonly open: boolean;
}

/** Why a start time cannot be booked now: too late (the listing's "book until"), or its places are taken. */
export type TimeClosed = 'too_late' | 'full';

/** GET /bookings/times: a listing's start times on a day, with the places left at each (Q112). */
export interface BookingTimesView {
  readonly day: string;
  /** The day is marked sold out or not operating in the provider's calendar (B2), or out of range. */
  readonly day_closed: boolean;
  readonly times: readonly {
    readonly time: string;
    readonly left: number;
    readonly closed: TimeClosed | null;
  }[];
  readonly max_guests: number;
}

/** A booking as its visitor sees it (My bookings, A booking): everything needed offline at the meeting point. */
export interface BookingView {
  readonly id: string;
  readonly code: string;
  readonly status: BookingStatus;
  /** The listing, while it is in the guide (null once deleted). */
  readonly listing_id: string | null;
  readonly listing_name: string;
  readonly provider_name: string | null;
  readonly day: string;
  readonly start_time: string;
  readonly starts_at: string;
  readonly guests: number;
  readonly price_fils: number;
  readonly price_unit: string | null;
  readonly total_fils: number;
  /** The meeting point as booked: its words and its pin. */
  readonly meeting_point: string | null;
  readonly lng: number | null;
  readonly lat: number | null;
  readonly instant: boolean;
  /** Waiting: the provider answers by then. */
  readonly reply_by: string | null;
  readonly cancelled_by: CancelledBy | null;
  readonly cancel_reason: string | null;
  readonly refund: Refund | null;
  readonly created_at: string;
}

/** GET /account/bookings: the signed-in visitor's bookings, the next first, then the past ones newest first. */
export interface MyBookingsView {
  readonly bookings: readonly BookingView[];
}
