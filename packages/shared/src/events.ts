// Whether an event happens on a day in Petra (task 2.5, Home → today's events), from what the editor entered only:
// a one-off date range, or a repeat (every day, or every week on chosen days) between optional dates.
import type { RecurrenceInput } from './content.ts';
import { PETRA_TIME_ZONE, petraDay } from './hours.ts';

/** A moment's calendar date in Petra, as YYYY-MM-DD. */
export function petraDate(at: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: PETRA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function happensOn(record: Readonly<Record<string, unknown>>, at: Date): boolean {
  const today = petraDate(at);
  const rule = record.recurrence as RecurrenceInput | null | undefined;
  if (rule) {
    if (rule.from && today < rule.from) return false;
    if (rule.until && today > rule.until) return false;
    return rule.freq === 'daily' || rule.days.includes(petraDay(at).day);
  }
  if (typeof record.starts_at !== 'string') return false;
  const first = petraDate(new Date(record.starts_at));
  const last = typeof record.ends_at === 'string' ? petraDate(new Date(record.ends_at)) : first;
  return today >= first && today <= last;
}
