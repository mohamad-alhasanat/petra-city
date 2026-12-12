// Days for the calendar screens (B2, Mohamad 2026-11-09): the provider's month, in weeks from Sunday as in Jordan,
// and the visitor's next two weeks. Days are dates in Petra (YYYY-MM-DD); their words come from the phone's date
// formatting in English (Arabic later).
import { addDays } from '@petra-city/shared';

/** "2026-11" for a day. */
export const monthOf = (day: string): string => day.slice(0, 7);

/** The month `n` months after another ("2026-11" and 2 → "2027-01"). */
export function addMonths(month: string, n: number): string {
  const [year = 0, m = 1] = month.split('-').map(Number);
  const index = year * 12 + (m - 1) + n;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/** 0 for Sunday … 6 for Saturday. */
export const weekdayIndex = (day: string): number => new Date(`${day}T12:00:00Z`).getUTCDay();

/** `count` days from a day on. */
export const daysFrom = (day: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => addDays(day, i));

/** A month's days in weeks from Sunday, with empty places (null) before the 1st and after the last day. */
export function monthWeeks(month: string): (string | null)[][] {
  const first = `${month}-01`;
  const cells: (string | null)[] = Array.from({ length: weekdayIndex(first) }, () => null);
  for (let day = first; monthOf(day) === month; day = addDays(day, 1)) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/** A week from a Sunday, for the names over the month's columns. */
export const WEEK_FROM_SUNDAY = daysFrom('2026-11-01', 7);

const format = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });

/** "Thursday 12 November" */
export const longDay = (day: string): string => format(day, { weekday: 'long', day: 'numeric', month: 'long' });

/** "November 2026" */
export const monthName = (month: string): string => format(`${month}-01`, { month: 'long', year: 'numeric' });

/** "Thu" */
export const shortWeekday = (day: string): string => format(day, { weekday: 'short' });

/** "12" */
export const dayNumber = (day: string): string => String(Number(day.slice(8, 10)));

/** "Sun 13 Dec" (a plan's day, Stage G1). */
export const shortDate = (day: string): string => format(day, { weekday: 'short', day: 'numeric', month: 'short' });
