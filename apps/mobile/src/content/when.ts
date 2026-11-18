// When an event happens, in words, in Petra's time (task 2.3). Only what the editor entered: nothing is estimated.
import type { TFunction } from 'i18next';
import { PETRA_TIME_ZONE, WEEK_DAYS, happensOn } from '@petra-city/shared';
import type { RecurrenceInput, WeekDay } from '@petra-city/shared';

const dateTime = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: PETRA_TIME_ZONE, dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  );
const day = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', dateStyle: 'medium' }).format(new Date(`${date}T12:00:00Z`));

/** "Monday", "Monday and Wednesday", "Monday, Wednesday and Friday". */
function listDays(days: readonly WeekDay[], t: TFunction): string {
  const names = WEEK_DAYS.filter((d) => days.includes(d)).map((d) => t(`days.${d}`));
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} ${t('event.and')} ${names.at(-1)}`;
}

export function describeWhen(record: Readonly<Record<string, unknown>>, t: TFunction): string[] {
  const rule = record.recurrence as RecurrenceInput | null | undefined;
  if (rule) {
    const time = rule.end_time ? `${rule.start_time}–${rule.end_time}` : rule.start_time;
    const lines = [
      rule.freq === 'daily' ? t('event.daily', { time }) : t('event.weekly', { days: listDays(rule.days, t), time }),
    ];
    if (rule.from && rule.until) lines.push(t('event.between', { from: day(rule.from), until: day(rule.until) }));
    else if (rule.from) lines.push(t('event.from', { from: day(rule.from) }));
    else if (rule.until) lines.push(t('event.until', { until: day(rule.until) }));
    return lines;
  }
  const starts = typeof record.starts_at === 'string' ? record.starts_at : null;
  const ends = typeof record.ends_at === 'string' ? record.ends_at : null;
  if (!starts) return [];
  return [ends ? t('event.fromTo', { from: dateTime(starts), to: dateTime(ends) }) : dateTime(starts)];
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** How far ahead Things To Do's events row looks for an event's next day (Stage F1, Q176). */
export const EVENT_DAYS_AHEAD = 366;

/**
 * The next day an event happens, counted from today in Petra (0 is today), or null when it does not happen again within
 * a year (it is over). Petra keeps UTC+3 all year, so a day is always 24 hours.
 */
export function nextEventDay(record: Readonly<Record<string, unknown>>, at: Date): number | null {
  for (let d = 0; d <= EVENT_DAYS_AHEAD; d++) if (happensOn(record, new Date(at.getTime() + d * DAY_MS))) return d;
  return null;
}
