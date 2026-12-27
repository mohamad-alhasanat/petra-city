// Provider Mode → Bookings, the rules on the phone (C2.2, Mohamad 2026-11-10; the canvas's P7–P9): which bookings wait
// for the provider's answer, which are coming (the visitors to welcome) and which are past; the day pills, the lists by
// day and the search (Q348 A); how each reads; and checking a code without signal from what the phone saved (Q118).
// Plain TypeScript, tested without a phone.
import { addDays, checkInOutcome, petraDate } from '@petra-city/shared';
import type { CheckInOutcome, ProviderBookingView } from '@petra-city/shared';

/** A check-in made without signal, waiting on the phone to be sent with its own time. */
export interface PendingCheckIn {
  readonly code: string;
  readonly at: string;
}

const waitingInTime = (b: ProviderBookingView, now: Date) =>
  b.status === 'waiting' && (b.reply_by === null || Date.parse(b.reply_by) > now.getTime());
const isComing = (b: ProviderBookingView, now: Date) =>
  (b.status === 'confirmed' || b.status === 'checked_in') && b.day >= petraDate(now);

/** Waiting for the provider's answer, still in time: the soonest reply first. */
export const toConfirm = (list: readonly ProviderBookingView[], now: Date): ProviderBookingView[] =>
  list
    .filter((b) => waitingInTime(b, now))
    .sort((a, b) => Date.parse(a.reply_by ?? a.starts_at) - Date.parse(b.reply_by ?? b.starts_at));

/** Confirmed or checked in, today or later: the soonest first. */
export const coming = (list: readonly ProviderBookingView[], now: Date): ProviderBookingView[] =>
  list.filter((b) => isComing(b, now)).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));

/** Everything else (earlier days; declined, missed or cancelled): the newest first. */
export const past = (list: readonly ProviderBookingView[], now: Date): ProviderBookingView[] =>
  list
    .filter((b) => !waitingInTime(b, now) && !isComing(b, now))
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));

/**
 * The day pills over the coming bookings (Mohamad, 2026-12-27, Q348 A): All, on when the tab opens, so a booking months
 * ahead is never hidden; today; tomorrow; the next 7 days (from today); and Later, after those 7 days.
 */
export const QUICK_DAYS = ['all', 'today', 'tomorrow', 'week', 'later'] as const;
export type QuickDays = (typeof QUICK_DAYS)[number];

export function onQuickDays(b: ProviderBookingView, days: QuickDays, now: Date): boolean {
  const today = petraDate(now);
  if (days === 'all') return true;
  if (days === 'today') return b.day === today;
  if (days === 'tomorrow') return b.day === addDays(today, 1);
  if (days === 'week') return b.day >= today && b.day <= addDays(today, 6);
  return b.day > addDays(today, 6);
}

/** A list as days, in its own order: each day's bookings go under one date line (Q348 A). */
export function byDay(list: readonly ProviderBookingView[]): { day: string; bookings: ProviderBookingView[] }[] {
  const days: { day: string; bookings: ProviderBookingView[] }[] = [];
  for (const b of list) {
    const last = days[days.length - 1];
    if (last && last.day === b.day) last.bookings.push(b);
    else days.push({ day: b.day, bookings: [b] });
  }
  return days;
}

/** How a day's date line reads (Q348 A): today and tomorrow say so, and a day in another year carries its year. */
export function dayLine(day: string, now: Date): { when: 'today' | 'tomorrow' | null; withYear: boolean } {
  const today = petraDate(now);
  return {
    when: day === today ? 'today' : day === addDays(today, 1) ? 'tomorrow' : null,
    withYear: day.slice(0, 4) !== today.slice(0, 4),
  };
}

/** The search: a booking code (with or without "PC-"), the visitor's name, or the listing. */
export function matchesSearch(b: ProviderBookingView, text: string): boolean {
  const q = text.trim().toLowerCase();
  if (!q) return true;
  const code = b.code.toLowerCase();
  const bare = q.replace(/^pc-?/, '');
  return (
    code.includes(q) ||
    (bare.length > 0 && code.slice(3).includes(bare)) ||
    (b.visitor ?? '').toLowerCase().includes(q) ||
    b.listing_name.toLowerCase().includes(q)
  );
}

/** How a booking reads for its provider. */
export type ProviderStatus =
  | 'waiting'
  | 'confirmed'
  | 'checked_in'
  | 'not_checked_in'
  | 'declined'
  | 'missed'
  | 'cancelled_visitor'
  | 'cancelled_provider'
  | 'cancelled_petra_city'
  /** A shared departure that did not have its fewest passengers at its deadline (Stage H3): everyone refunded. */
  | 'cancelled_minimum'
  /** Petra City marked "Provider didn't show" (C4.2, Q255): refunded, not paid out. */
  | 'no_show';

export function providerStatus(b: ProviderBookingView, now: Date): ProviderStatus {
  switch (b.status) {
    case 'waiting':
      return waitingInTime(b, now) ? 'waiting' : 'missed';
    case 'expired':
      return 'missed';
    case 'confirmed':
      return b.day < petraDate(now) ? 'not_checked_in' : 'confirmed';
    case 'checked_in':
      return 'checked_in';
    case 'declined':
      return 'declined';
    case 'cancelled':
      return b.money?.no_show ? 'no_show' : `cancelled_${b.cancelled_by ?? 'visitor'}`;
    // Never sent to the provider: not paid yet, or never paid (Part 6).
    case 'paying':
    case 'unpaid':
      return 'missed';
  }
}

/** Whole hours left to answer (at least 0). */
export const hoursLeft = (replyBy: string, now: Date): number =>
  Math.max(0, Math.floor((Date.parse(replyBy) - now.getTime()) / 3_600_000));

/**
 * What the phone can say about a code without signal (Q118), from the bookings it saved: `not_on_phone` when it does
 * not have that booking (booked after it last had signal, or another provider's).
 */
export function checkOnPhone(
  code: string,
  list: readonly ProviderBookingView[],
  pending: readonly PendingCheckIn[],
  at: Date,
): { outcome: CheckInOutcome | 'not_on_phone'; booking: ProviderBookingView | null } {
  const booking = list.find((b) => b.code === code) ?? null;
  if (!booking) return { outcome: 'not_on_phone', booking: null };
  if (pending.some((p) => p.code === code)) return { outcome: 'already', booking };
  return { outcome: checkInOutcome(booking, at), booking };
}

/** The saved list with a booking checked in on this phone. */
export const markCheckedIn = (list: readonly ProviderBookingView[], code: string, at: Date): ProviderBookingView[] =>
  list.map((b) => (b.code === code ? { ...b, status: 'checked_in', checked_in_at: at.toISOString() } : b));

/** The saved list with one booking as the API now says it is. */
export const withBooking = (
  list: readonly ProviderBookingView[],
  booking: ProviderBookingView,
): ProviderBookingView[] =>
  list.some((b) => b.id === booking.id) ? list.map((b) => (b.id === booking.id ? booking : b)) : [booking, ...list];
