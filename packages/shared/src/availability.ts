// The calendar (B2, Mohamad 2026-11-09; Q93): the days a provider's listing is sold out or not operating, set in the
// app's Provider Mode and applied at once, without review. A day with nothing marked is available. Days are dates in
// Petra, from today to AVAILABILITY_DAYS_AHEAD days ahead. Restaurants have no calendar: visitors are not booked for a
// date there, and their regular closed days are in their opening hours.
//
// The days reach phones in the content pack's calendar file (pack.ts), which is written again each time a day changes.
// When bookings come (M3), these days cannot be booked.
import { z } from 'zod';
import type { ListingType } from './listings.ts';
import { AVAILABILITY_STATUSES } from './model.ts';
import type { AvailabilityStatus, ProviderCategory } from './model.ts';

/** How far ahead a day can be set, in days after today. */
export const AVAILABILITY_DAYS_AHEAD = 365;

/** What a provider sets a day to: available again, or one of the marked statuses. */
export const DAY_STATES = ['available', ...AVAILABILITY_STATUSES] as const;
export type DayState = (typeof DAY_STATES)[number];

/** Whether a kind of provider has a calendar (every one but restaurants). */
export const hasCalendar = (category: ProviderCategory): boolean => category !== 'restaurant';

/** A marked day. */
export interface AvailabilityDay {
  readonly day: string;
  readonly status: AvailabilityStatus;
}

/** GET and POST /account/listings/:type/:id/availability → the listing's marked days from today, in order. */
export interface ListingAvailabilityView {
  readonly days: readonly AvailabilityDay[];
}

/** POST /account/listings/:type/:id/availability: a day's new state, for this listing or all the provider's. */
export const SetAvailabilityRequestSchema = z.strictObject({
  day: z.iso.date(),
  status: z.enum(DAY_STATES),
  /** The same for every listing of the provider ("Same for all my listings"). */
  all: z.boolean().optional(),
});
export type SetAvailabilityRequest = z.infer<typeof SetAvailabilityRequestSchema>;

/** A date (YYYY-MM-DD) `n` days after another: calendar arithmetic, with no time zone involved. */
export function addDays(day: string, n: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

/** Whether a day can be set now: from today (in Petra) to AVAILABILITY_DAYS_AHEAD days ahead. */
export const dayInRange = (day: string, today: string): boolean =>
  day >= today && day <= addDays(today, AVAILABILITY_DAYS_AHEAD);

/** The content pack's calendar record of one listing in the app: its marked days, from the day the file was made. */
export interface PackAvailability {
  /** `${type}:${listing_id}`, as availabilityId makes it. */
  readonly id: string;
  readonly type: ListingType;
  readonly listing_id: string;
  readonly days: Readonly<Record<string, AvailabilityStatus>>;
}

/** The id of a listing's calendar record in the content pack. */
export const availabilityId = (type: ListingType, id: string): string => `${type}:${id}`;
