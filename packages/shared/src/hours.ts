// Today's opening hours from the hours an editor typed (task 1.6), as the app will show them. Petra keeps Jordan's
// time, so "today" is taken in Asia/Amman whatever the computer's time zone.
import { WEEK_DAYS } from './content.ts';
import type { HoursInput, WeekDay } from './content.ts';

export const PETRA_TIME_ZONE = 'Asia/Amman';

type Period = HoursInput['periods'][number];

/** The month-day ("MM-DD") and week day of a moment in Petra. */
export function petraDay(at: Date): { monthDay: string; day: WeekDay } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: PETRA_TIME_ZONE,
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const day = get('weekday').slice(0, 3).toLowerCase() as WeekDay;
  return { monthDay: `${get('month')}-${get('day')}`, day: WEEK_DAYS.includes(day) ? day : 'mon' };
}

/** Whether a period covers a month-day; a period may run across the new year (11-01 to 03-31). */
export function periodCovers(period: Period, monthDay: string): boolean {
  if (!period.from || !period.to) return true;
  return period.from <= period.to
    ? monthDay >= period.from && monthDay <= period.to
    : monthDay >= period.from || monthDay <= period.to;
}

export type Today =
  | { readonly state: 'none' }
  | { readonly state: 'unknown'; readonly period: Period }
  | { readonly state: 'closed'; readonly period: Period }
  | { readonly state: 'open'; readonly period: Period; readonly open: string; readonly close: string };

/** Today's hours: open (with times), closed, not known, or no hours entered for today's season. */
export function todayHours(hours: HoursInput | null | undefined, at: Date): Today {
  if (!hours) return { state: 'none' };
  const { monthDay, day } = petraDay(at);
  const period = hours.periods.find((p) => periodCovers(p, monthDay));
  if (!period) return { state: 'none' };
  const value = period.days[day];
  if (value === null || value === undefined) return { state: 'unknown', period };
  if (value === 'closed') return { state: 'closed', period };
  return { state: 'open', period, open: value.open, close: value.close };
}

/** The time of day in Petra, as "HH:MM" (24 hours), the way hours are typed. */
export function petraTime(at: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: PETRA_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('hour')}:${get('minute')}`;
}

/**
 * The part of the day for a greeting, by the hour in Petra: morning 5:00–11:59, afternoon to 17:59, evening (Provider
 * Mode's Today in the app, and the dashboard's Home from E2: one rule for both).
 */
export function dayPart(at: Date): 'morning' | 'afternoon' | 'evening' {
  const hour = Number(petraTime(at).slice(0, 2));
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'evening';
}

/** Whole days from one moment to a later one, by the calendar in Petra: 0 on the same day, 1 the day before. */
export function petraDaysBetween(earlier: Date, later: Date): number {
  // en-CA writes the date as YYYY-MM-DD.
  const day = (at: Date) =>
    Date.parse(
      `${new Intl.DateTimeFormat('en-CA', { timeZone: PETRA_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)}T00:00:00Z`,
    );
  return Math.round((day(later) - day(earlier)) / 86_400_000);
}

export type OpenNow =
  /** No hours entered for today's season: say nothing. */
  | { readonly state: 'none' }
  | { readonly state: 'unknown' }
  | { readonly state: 'open'; readonly closes: string }
  /** Closed now, and opens later today. */
  | { readonly state: 'opens_later'; readonly opens: string }
  /** Today's hours are over. */
  | { readonly state: 'closed_now' }
  | { readonly state: 'closed_today' };

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Whether a place is open at this moment, from the hours an editor typed (the map's preview card): open until when, or
 * when it opens. Hours that close at or before they open run past midnight (18:00–02:00), so yesterday's may still run.
 */
export function openNow(hours: HoursInput | null | undefined, at: Date): OpenNow {
  const now = petraTime(at);
  // Petra keeps UTC+3 all year (no summer time), so a day earlier is exactly 24 hours.
  const yesterday = todayHours(hours, new Date(at.getTime() - DAY_MS));
  if (yesterday.state === 'open' && yesterday.close <= yesterday.open && now < yesterday.close) {
    return { state: 'open', closes: yesterday.close };
  }
  const today = todayHours(hours, at);
  if (today.state === 'none' || today.state === 'unknown') return { state: today.state };
  if (today.state === 'closed') return { state: 'closed_today' };
  if (now < today.open) return { state: 'opens_later', opens: today.open };
  const pastMidnight = today.close <= today.open;
  if (pastMidnight || now < today.close) return { state: 'open', closes: today.close };
  return { state: 'closed_now' };
}
