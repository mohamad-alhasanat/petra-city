// Bookings (C2.1, Mohamad 2026-11-10; Q104–Q118; the canvas's "Book" screens, My bookings and A booking). A visitor
// books a bookable listing (booking.ts: its rules) for a day, a start time and a number counted in the listing's price
// unit (Q147 A: guests per person, families per family…); the booking keeps the price as booked, the total, Petra
// City's 20% and the provider's 80% (in fils), and a code the visitor shows at the meeting point. The visitor pays when
// booking (Part 6, payments.ts); booking stays switched off for real visitors until the real payment company (Q109),
// except for the accounts Mohamad names to try the sandbox (Q153 A).
// Petra keeps UTC+3 all year (hours.ts), so a day and a start time in Petra are one exact moment.
//
// Provider Mode → Bookings (C2.2, Mohamad 2026-11-10; the canvas's P7–P9): the provider confirms or declines a waiting
// booking, cancels a confirmed one (with a reason the visitor reads, Q116), and checks visitors in by their code, typed
// or scanned (Q117), also without signal (Q118). They see the visitor as "Sara M." and never their contact (Q115).
import { z } from 'zod';
import { ContactPhoneSchema } from './phones.ts';
import { AVAILABILITY_DAYS_AHEAD, addDays } from './availability.ts';
import {
  BOOKING_CODE_PATTERN,
  FREE_CANCELLATION_HOURS,
  MAX_GUESTS,
  START_TIME_PATTERN,
  VERSION_ID_PATTERN,
} from './booking.ts';
import type { BookingCancellation, BookingRules, BookingStatus, CancelledBy, Refund } from './booking.ts';
import { contactInText } from './contact.ts';
import type { HoursInput } from './content.ts';
import { petraDate } from './events.ts';
import { todayHours } from './hours.ts';
import { providerShareFils } from './listings.ts';
import { IdSchema } from './model.ts';
import type { BookedStay, BookedTrip, DepartureCancelledBy, DepartureStatus } from './model.ts';
import type { BookingContactView, MoneyLineView } from './payouts.ts';
import type { PaidState, PaymentView } from './payments.ts';
import { StayRequestSchema } from './questions/stayBooking.ts';
import { RideRequestSchema, TripRequestSchema } from './questions/transport.ts';
import type { PriceLine } from './versions.ts';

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
 * The total, in fils (Q111, Q146, Q147 A): the price times the number the visitor chose, counted in the listing's
 * price unit (2 families × the price per family); per hour, the price times the listing's length in hours (null
 * without a length; the visitor does not choose hours, and the number counts the guests); per night, null (not for
 * Things To Do or Tour Guides).
 */
export function bookingTotalFils(
  unit: string | null,
  priceFils: number,
  count: number,
  durationMin: number | null,
): number | null {
  if (unit === 'hour') return durationMin && durationMin > 0 ? Math.round((priceFils * durationMin) / 60) : null;
  if (unit === 'night') return null;
  return priceFils * count;
}

/**
 * Whether a booking's number counts guests (per person, per hour, or without a unit: "2 guests") rather than the
 * listing's price unit ("2 × Per Family": families, vehicles…, Q147 A). The listing's "up to … per booking" and its
 * places count the same.
 */
export const countsGuests = (unit: string | null): boolean => unit === null || unit === 'person' || unit === 'hour';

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

/**
 * The last moment a booking can be cancelled for everything back under its rule: 24 hours before the start for a tour,
 * a trip or a stay's "1 day", 3, 7 or 14 days before a stay's check-in (Q156, Stage F9); null when it is
 * non-refundable.
 */
export const freeUntilOf = (cancellation: BookingCancellation, startsAt: Date): Date | null => {
  const hours = FREE_CANCELLATION_HOURS[cancellation];
  return hours === null ? null : new Date(startsAt.getTime() - hours * HOUR_MS);
};

/**
 * What a visitor who cancels now gets back under the booking's rule (Stage F5, Q156): everything until its free
 * cancellation ends (24 hours before, as before, Q79), nothing after it or when non-refundable. The provider or Petra
 * City cancelling refunds in full whatever the rule.
 */
export const visitorRefundFor = (cancellation: BookingCancellation, startsAt: Date, at: Date): Refund => {
  const until = freeUntilOf(cancellation, startsAt);
  return until !== null && at.getTime() <= until.getTime() ? 'full' : 'none';
};

// ── Provider Mode (C2.2) ────────────────────────────────────────────────────────────────────────

/** The longest reason a provider gives when declining or cancelling (the visitor reads it, Q116). */
export const BOOKING_REASON_MAX = 300;
/** The most check-ins one request sends (the ones made without signal go together, Q118). */
export const MAX_CHECK_INS = 50;

/**
 * The visitor as the provider sees them (Q115): the first name and the first letter of the family name, "Sara M.".
 * One name stays as it is. Null without a name (the visitor deleted their account).
 */
export function shortName(name: string | null | undefined): string | null {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  const first = words[0];
  if (!first) return null;
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  const initial = last ? [...last][0] : undefined;
  return initial ? `${first} ${initial.toUpperCase()}.` : first;
}

/** A booking code as the visitor shows it: "pc 7k2q", "7K2Q" and "PC-7K2Q" all read as "PC-7K2Q". */
export function normalBookingCode(text: string): string {
  const letters = text.toUpperCase().replace(/[^0-9A-Z]/g, '');
  return `PC-${letters.startsWith('PC') ? letters.slice(2) : letters}`;
}

// ── The dashboard (C2.3) ────────────────────────────────────────────────────────────────────────

/** A provider has not answered a booking after this many hours: the dashboard's menu and Home count it (canvas D1). */
export const SLOW_REPLY_HOURS = 20;

/** The days the dashboard's Bookings list shows, by the booking's day in Petra: the next 7 days start today. */
export const BOOKING_DAYS = ['all', 'today', 'tomorrow', 'week', 'month'] as const;
export type BookingDays = (typeof BOOKING_DAYS)[number];

/** A month by the booking's day in Petra: its first day and the next month's ("2026-11-01", "2026-12-01"). */
export function monthOf(today: string): { month: string; first: string; next: string } {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    month: today.slice(0, 7),
    first: `${today.slice(0, 7)}-01`,
    next: month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01`,
  };
}

/**
 * A booking that stands, for the money (Q121, the Provider Agreement §5): waiting, confirmed or checked in, or cancelled
 * late by the visitor (no refund: paid out as completed). Declined, not answered in time and refunded in full: nothing.
 */
export const bookingStands = (b: { status: BookingStatus; refund: Refund | null }): boolean =>
  b.status === 'waiting' ||
  b.status === 'confirmed' ||
  b.status === 'checked_in' ||
  (b.status === 'cancelled' && b.refund === 'none');

/** A visitor is checked in on the booking's day, in Petra (with or without signal, Q118). */
export const checkInDay = (day: string, at: Date): boolean => petraDate(at) === day;

/**
 * What a check-in came to:
 * - `checked_in`: done now;
 * - `already`: it was checked in before;
 * - `not_found`: none of this provider's bookings has this code;
 * - `not_confirmed`: it still waits for the provider's answer (confirm it first);
 * - `not_valid`: it was declined, cancelled or not confirmed in time;
 * - `not_today`: it is for another day.
 */
export const CHECK_IN_OUTCOMES = [
  'checked_in',
  'already',
  'not_found',
  'not_confirmed',
  'not_valid',
  'not_today',
] as const;
export type CheckInOutcome = (typeof CHECK_IN_OUTCOMES)[number];

/**
 * Where a booking stands for a check-in at a moment (the booking is the provider's own, with that code). A place to stay
 * checks its guest in on any day of the stay, from check-in until check-out (Stage F9); the others on their day.
 */
export function checkInOutcome(
  b: { status: BookingStatus; day: string; stay?: { readonly check_out: string } | null },
  at: Date,
): CheckInOutcome {
  if (b.status === 'checked_in') return 'already';
  if (b.status === 'waiting') return 'not_confirmed';
  if (b.status !== 'confirmed') return 'not_valid';
  if (b.stay) {
    const today = petraDate(at);
    return b.day <= today && today <= b.stay.check_out ? 'checked_in' : 'not_today';
  }
  return checkInDay(b.day, at) ? 'checked_in' : 'not_today';
}

// ── Requests ────────────────────────────────────────────────────────────────────────────────────

const partyCount = (min: number) =>
  z.int({ error: 'number_invalid' }).min(min, 'number_invalid').max(MAX_GUESTS, 'number_invalid');

/**
 * POST /account/bookings: a listing, its version (none: the first; Stage F5), a day and a start time in Petra, and who's
 * coming: adults, children and infants (only adults where ages are not asked, Q197). An app made before F5 sends
 * `guests` instead, booked as adults of the first version.
 */
export const BookingRequestSchema = z
  .strictObject({
    listing_id: IdSchema,
    version_id: z.string().regex(VERSION_ID_PATTERN, 'value_invalid').nullable().optional(),
    day: z.iso.date({ error: 'date_invalid' }),
    start_time: z.string().regex(START_TIME_PATTERN, 'time_invalid'),
    guests: partyCount(1).optional(),
    adults: partyCount(1).optional(),
    children: partyCount(0).optional(),
    infants: partyCount(0).optional(),
    /**
     * A transport trip (Stage F7; questions/transport.ts): the direction, passengers, bags, child seats, hours, the time
     * back, the visitor's pickup and drop-off, their flight. Its vehicle is `version_id`; adults are not sent.
     */
    trip: TripRequestSchema.optional(),
    /**
     * A ride on the new Driver's route (Stage H2; questions/transport.ts): the passengers and the luggage by size. Its
     * route is `version_id`; the whole car is booked, or seats on the departure named (Stage H3).
     */
    ride: RideRequestSchema.optional(),
    /** Seats on one of the driver's shared departures (Stage H3): the departure, on the route `version_id`. */
    departure_id: IdSchema.optional(),
    /**
     * A place to stay (Stage F9; questions/stayBooking.ts): check-out (the day is check-in), the room types taken, each
     * child's age and the expected arrival; the adults are the booking's adults.
     */
    stay: StayRequestSchema.optional(),
    /**
     * The visitor's phone (C4, Q266), shared with the provider once the contact details open; saved in their account
     * for next time. An app made before C4 sends none: the account's is used, and a booking without any is refused.
     */
    phone: ContactPhoneSchema.optional(),
  })
  .refine((b) => b.adults !== undefined || b.guests !== undefined || b.trip !== undefined || b.ride !== undefined, {
    path: ['adults'],
    message: 'adult_needed',
  });
export type BookingRequest = z.infer<typeof BookingRequestSchema>;

/**
 * POST /account/provider/bookings/:id/decline and …/cancel: the provider's reason, which the visitor reads (Q116), in a
 * few words, without a phone number, link or email (Q89).
 */
export const BookingReasonRequestSchema = z.strictObject({
  reason: z
    .string()
    .trim()
    .min(1, 'text_required')
    .max(BOOKING_REASON_MAX, 'text_too_long')
    .refine((text) => !contactInText(text), 'contact_in_text'),
});
export type BookingReasonRequest = z.infer<typeof BookingReasonRequestSchema>;

/**
 * The driver removes a shared departure (Stage H3, Q332 A): one nobody has booked goes at once; one with bookings is
 * cancelled, each visitor refunded in full, with a reason they read (as any booking the provider cancels, Q116).
 */
export const DepartureCancelRequestSchema = z.strictObject({
  reason: z
    .string()
    .trim()
    .max(BOOKING_REASON_MAX, 'text_too_long')
    .refine((text) => !contactInText(text), 'contact_in_text')
    .optional(),
});
export type DepartureCancelRequest = z.infer<typeof DepartureCancelRequestSchema>;

/**
 * POST /marketplace/bookings/:id/cancel (C2.3, Q119): Petra City's reason, which the visitor and the provider read. It
 * may name Petra City's own email: the rule against contact details is for providers (Q89).
 */
export const PetraCityReasonRequestSchema = z.strictObject({
  reason: z.string().trim().min(1, 'text_required').max(BOOKING_REASON_MAX, 'text_too_long'),
});

/**
 * POST /account/provider/check-ins: visitors checked in by their code, each at the moment it was done on the phone (the
 * ones done without signal are sent together later, Q118).
 */
export const CheckInRequestSchema = z.strictObject({
  check_ins: z
    .array(
      z.strictObject({
        code: z.string().regex(BOOKING_CODE_PATTERN, 'booking_code_invalid'),
        at: z.iso.datetime({ offset: true, error: 'time_invalid' }),
      }),
    )
    .min(1, 'value_invalid')
    .max(MAX_CHECK_INS, 'value_invalid'),
});
export type CheckInRequest = z.infer<typeof CheckInRequestSchema>;

// ── Answers ─────────────────────────────────────────────────────────────────────────────────────

/**
 * GET /bookings/open: whether booking is switched on for this visitor (off for real visitors until the real payment
 * company, Q109; on for the accounts Mohamad names to try the sandbox, Q153 A), and whether payments are pretend.
 */
export interface BookingsOpenView {
  readonly open: boolean;
  readonly sandbox: boolean;
}

/** Why a start time cannot be booked now: too late (the listing's "book until"), or its places are taken. */
export type TimeClosed = 'too_late' | 'full';

/** A start time on a day, with the places left (people, or groups for a group price, Q196). */
export interface BookingTime {
  readonly time: string;
  readonly left: number;
  readonly closed: TimeClosed | null;
}

/**
 * GET /bookings/times: a listing's start times on a day, with the places left at each (Q112): the first version's (as
 * an app made before F5 reads them), and every version's (Stage F5, Q199: each shows as a card).
 */
export interface BookingTimesView {
  readonly day: string;
  /** The day is marked sold out or not operating in the provider's calendar (B2), or out of range; every version. */
  readonly day_closed: boolean;
  readonly times: readonly BookingTime[];
  readonly max_guests: number;
  readonly versions: readonly { readonly id: string | null; readonly times: readonly BookingTime[] }[];
}

/**
 * A booking's version and who's coming, as booked (Stage F5): the version's name (null: a listing's only version), the
 * adults, children and infants (null for a booking made before F5, which counted `guests` in its price unit), the
 * price lines, and its cancellation rule with the last moment for a free cancellation (null: non-refundable).
 */
export interface BookedParty {
  readonly version_name: string | null;
  readonly adults: number | null;
  readonly children: number | null;
  readonly infants: number | null;
  readonly lines: readonly PriceLine[] | null;
  readonly cancellation: BookingCancellation;
  readonly free_until: string | null;
  /** A transport booking's trip as booked (Stage F7), with when its vehicle is free again; null for the others. */
  readonly trip: BookedTripView | null;
  /** A place to stay's booking as booked (Stage F9): check-out, rooms, children's ages, cribs, arrival; null for the others. */
  readonly stay: BookedStay | null;
}

/**
 * A transport booking's trip, as the visitor, the driver and Petra City see it (Stage F7): the trip as booked, and when
 * its vehicle is free again (the driver's and the dashboard's; Q216). The passengers are the booking's `guests`.
 */
export interface BookedTripView extends BookedTrip {
  readonly kept_until: string | null;
  /** Seats on a shared departure (Stage H3): the departure as it stands now; null (or missing) for every other trip. */
  readonly departure?: DepartureView | null;
}

/**
 * A shared departure as it stands (Stage H3; design boards 8, 10, 15 and 16): its route, when it leaves, its fewest
 * passengers and deadline, whether it runs yet, and the car's seats and bags with those booked (being paid for,
 * confirmed or checked in). Its seats are the car's passengers (Q334 A); each seat's bag allowance is the car's bags ÷
 * its seats, rounded up (Q325 A).
 */
export interface DepartureView {
  readonly id: string;
  readonly route_id: string;
  readonly day: string;
  readonly start_time: string;
  readonly starts_at: string;
  /** Until when it keeps the car: twice the route's time, the trip and the way back (Q324). */
  readonly ends_at: string;
  readonly min_passengers: number;
  readonly decide_hours: number;
  readonly decides_at: string;
  readonly status: DepartureStatus;
  readonly cancelled_by: DepartureCancelledBy | null;
  readonly seats: number;
  /** Seats held: paid, or being paid for (kept 15 minutes). */
  readonly booked: number;
  /** Seats paid: a driver cancelling a departure with any gives their reason (Q116). */
  readonly paid: number;
  /** Bags its bookings bring, and those left (the car’s bags, first come, first served: Q325). */
  readonly large_booked: number;
  readonly small_booked: number;
  readonly large_left: number;
  readonly small_left: number;
  /** Each seat's bag allowance. */
  readonly allowance: { readonly large: number; readonly small: number };
}

/** GET and POST /account/listings/amenities/:id/departures: the listing's departures from today, soonest first. */
export interface ListingDeparturesView {
  readonly departures: readonly DepartureView[];
}

/**
 * GET /bookings/departures?listing=&route=: a route's departures visitors can book seats on (Stage H3), soonest
 * first, read live: the seats and bags left change as others book.
 */
export interface RideDeparturesView {
  readonly route_id: string;
  readonly departures: readonly DepartureView[];
}

/** A booking as its visitor sees it (My bookings, A booking): everything needed offline at the meeting point. */
export interface BookingView extends BookedParty {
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
  /** How many, in the price unit (Q147 A). */
  readonly guests: number;
  readonly price_fils: number;
  readonly price_unit: string | null;
  readonly total_fils: number;
  /** Being paid: its places are kept until then (Q152 A). */
  readonly pay_by: string | null;
  /** Its payments and refunds, oldest first (Part 6): each done one with its receipt. */
  readonly payments: readonly PaymentView[];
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
  /** When the provider checked the visitor in (C2.2). */
  readonly checked_in_at: string | null;
  readonly created_at: string;
  /** The provider's name and phone for visitors, once the contact details open (C4, Q262–Q264). */
  readonly contacts: BookingContactView;
  /** Petra City marked "Provider didn't show" (C4.2, Q255): its reason is Petra City's, not the provider's. */
  readonly no_show: boolean;
}

/** GET /account/bookings: the signed-in visitor's bookings, the next first, then the past ones newest first. */
export interface MyBookingsView {
  readonly bookings: readonly BookingView[];
}

/**
 * A booking as its provider sees it (C2.2; Provider Mode → Bookings): the visitor as "Sara M." (Q115, Q262); their full
 * name and phone once the contact details open (C4, Q262–Q264); and when the provider is paid for it (C4).
 */
export interface ProviderBookingView extends BookedParty {
  readonly id: string;
  readonly code: string;
  readonly status: BookingStatus;
  /** The listing, while it is in the guide (null once deleted). */
  readonly listing_id: string | null;
  readonly listing_name: string;
  /** "Sara M."; null once the visitor deleted their account. */
  readonly visitor: string | null;
  readonly day: string;
  readonly start_time: string;
  readonly starts_at: string;
  /** How many, in the price unit (Q147 A: "2 × Per Family"). */
  readonly guests: number;
  readonly price_fils: number;
  readonly price_unit: string | null;
  /** The total, Petra City's 20% and the provider's 80%, in fils. */
  readonly total_fils: number;
  readonly commission_fils: number;
  readonly provider_fils: number;
  readonly meeting_point: string | null;
  readonly instant: boolean;
  /** Waiting: the provider answers by then, or it expires (Q107). */
  readonly reply_by: string | null;
  readonly cancelled_by: CancelledBy | null;
  /** The provider's reason when they declined or cancelled it (Q116). */
  readonly cancel_reason: string | null;
  readonly refund: Refund | null;
  readonly confirmed_at: string | null;
  readonly checked_in_at: string | null;
  readonly created_at: string;
  /** The visitor's full name and phone, once the contact details open (C4, Q262–Q264). */
  readonly contacts: BookingContactView;
  /**
   * When the provider is paid for it (C4): its money's state and payout day, whether Petra City marked "Provider didn't
   * show" and the statement it was paid in (C4.2); null when nothing was paid.
   */
  readonly money: Pick<MoneyLineView, 'state' | 'payout_day' | 'late_cancel' | 'no_show' | 'payout_number'> | null;
}

/** GET /account/provider/bookings: the provider's bookings, the coming ones first (soonest first), then the past ones. */
export interface ProviderBookingsView {
  readonly bookings: readonly ProviderBookingView[];
}

/** A booking in the dashboard's list (C2.3): the listing and provider, the visitor, when, guests, money, status. */
export interface AdminBookingRow {
  readonly id: string;
  readonly code: string;
  readonly status: BookingStatus;
  readonly listing_id: string | null;
  readonly listing_name: string;
  readonly provider_id: string | null;
  readonly provider_name: string | null;
  /** The visitor's name; null once they deleted their account. */
  readonly visitor: string | null;
  readonly day: string;
  readonly start_time: string;
  readonly starts_at: string;
  /** How many: people since Stage F5; before, in the price unit (Q147 A). */
  readonly guests: number;
  readonly price_unit: string | null;
  /** Its adults (Stage F5); null for a booking made before, whose guests counted the price unit. */
  readonly adults: number | null;
  readonly total_fils: number;
  readonly commission_fils: number;
  readonly provider_fils: number;
  readonly reply_by: string | null;
  readonly cancelled_by: CancelledBy | null;
  readonly refund: Refund | null;
  /** Its payment in a word (Part 6): waiting for it, paid, paid back, or nothing paid. */
  readonly paid: PaidState;
  readonly created_at: string;
  /** The version booked (Stage F5): a transport booking's vehicle (Stage F7). */
  readonly version_name: string | null;
  /** A transport booking's two ends as booked, or its area as `from` (Stage F7); null for the others. */
  readonly trip_ends: { readonly from: string | null; readonly to: string | null } | null;
  /** A place to stay's check-out day, nights and rooms as booked (Stage F9); null for the others. */
  readonly stay_dates: { readonly check_out: string; readonly nights: number; readonly rooms: number } | null;
  /**
   * Cancelled by the provider after its contact details were shared (C4.2, Q265): when they were shared, when it was
   * cancelled, and the reason the provider gave. "Provider didn't show" is not one (`no_show`).
   */
  readonly shared_cancel: {
    readonly shared_at: string;
    readonly cancelled_at: string;
    readonly reason: string | null;
  } | null;
  /** Petra City marked "Provider didn't show" (C4.2, Q255): when, and who. */
  readonly no_show: { readonly at: string; readonly by: string | null } | null;
}

/** This month's bookings that stand (Q121), by the booking's day in Petra: how many, and the money as booked. */
export interface BookingMonth {
  readonly month: string;
  readonly count: number;
  readonly total_fils: number;
  readonly commission_fils: number;
  readonly provider_fils: number;
}

/** GET /marketplace/bookings/summary: for the menu and Home. */
export interface BookingsSummary {
  /** Waiting for the provider for more than 20 hours. */
  readonly slow: number;
  readonly month: BookingMonth;
}

/** GET /marketplace/bookings: the chosen bookings (at most 500), how many in each status, and the month. */
export interface AdminBookingsView extends BookingsSummary {
  readonly bookings: readonly AdminBookingRow[];
  /** In the chosen days, for the chosen provider and search, before the status filter. */
  readonly counts: Readonly<Record<BookingStatus, number>>;
  /** Of those, cancelled by the provider after contact details were shared (C4.2, Q265). */
  readonly shared_cancels: number;
}

/** The Bookings list's flag (C4.2, Q265): only the ones the provider cancelled after contact details were shared. */
export const BOOKING_FLAGS = ['shared_cancel'] as const;
export type BookingFlag = (typeof BOOKING_FLAGS)[number];

/** GET /marketplace/bookings/:id: one booking, with the visitor's email (the owner only, Q120) and its history. */
export interface AdminBookingView extends AdminBookingRow, BookedParty {
  readonly visitor_email: string | null;
  readonly listing_type: 'places' | 'activities' | 'amenities';
  readonly meeting_point: string | null;
  readonly instant: boolean;
  readonly price_fils: number;
  /** Being paid: its places are kept until then (Q152 A). */
  readonly pay_by: string | null;
  /** Its payments and refunds, oldest first, with their receipts (Part 6). */
  readonly payments: readonly PaymentView[];
  readonly cancel_reason: string | null;
  readonly confirmed_at: string | null;
  readonly checked_in_at: string | null;
  readonly ended_at: string | null;
  readonly updated_at: string;
  /** How many bookings this provider cancelled after contact details were shared, this one included (C4.2, Q265). */
  readonly provider_shared_cancels: number;
}

/** POST /account/provider/check-ins: what each check-in came to, with the booking when it is the provider's. */
export interface CheckInsView {
  readonly results: readonly {
    readonly code: string;
    readonly at: string;
    readonly outcome: CheckInOutcome;
    readonly booking: ProviderBookingView | null;
  }[];
}
