// A provider's opening hours as a simple week (Q85, Mohamad 2026-11-07): each day open (from–to, Petra time) or closed,
// plus a short note, and how it becomes the hours the API keeps (one period for the whole year). Plain data, so it is
// tested without a phone; the editor is src/ui/week.tsx.
import { WEEK_DAYS } from '@petra-city/shared';
import type { HoursInput, WeekDay } from '@petra-city/shared';
import { en } from './text';

export interface DayDraft {
  readonly open: boolean;
  readonly from: string;
  readonly to: string;
}
export type WeekDraft = Readonly<Record<WeekDay, DayDraft>>;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const emptyWeek = (): WeekDraft =>
  Object.fromEntries(WEEK_DAYS.map((day) => [day, { open: true, from: '', to: '' }])) as Record<WeekDay, DayDraft>;

/** The form's week from saved hours (their first period): whether hours were given, the days and the note. */
export function weekFromHours(hours: HoursInput | null | undefined): { on: boolean; week: WeekDraft; note: string } {
  const period = hours?.periods[0];
  if (!hours || !period) return { on: false, week: emptyWeek(), note: '' };
  const week = Object.fromEntries(
    WEEK_DAYS.map((day) => {
      const value = period.days[day];
      if (value === 'closed') return [day, { open: false, from: '', to: '' }];
      if (value === null) return [day, { open: true, from: '', to: '' }];
      return [day, { open: true, from: value.open, to: value.close }];
    }),
  ) as Record<WeekDay, DayDraft>;
  return { on: true, week, note: en(hours.note) };
}

/** The hours to send: one period for the whole year, or null when the provider gives none. */
export function hoursFromWeek(on: boolean, week: WeekDraft, note: string): HoursInput | null {
  if (!on) return null;
  const days = Object.fromEntries(
    WEEK_DAYS.map((day) => {
      const d = week[day];
      if (!d.open) return [day, 'closed'];
      return [day, d.from && d.to ? { open: d.from, close: d.to } : null];
    }),
  ) as HoursInput['periods'][number]['days'];
  return {
    periods: [{ label: null, from: null, to: null, days }],
    note: note.trim() ? { en: note.trim() } : null,
  };
}

/** The first open day whose times are missing or not written as 09:00, or null when the week is complete. */
export function weekProblem(on: boolean, week: WeekDraft): WeekDay | null {
  if (!on) return null;
  return WEEK_DAYS.find((day) => week[day].open && !(TIME.test(week[day].from) && TIME.test(week[day].to))) ?? null;
}
