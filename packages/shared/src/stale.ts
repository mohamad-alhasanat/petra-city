// Records to check again (task 1.9; DATA_SOURCES.md → Staleness): a record in the app is checked against its source
// again when it was last verified more than 90 days ago, events after 30 days. Alerts are left out: they are
// time-bound safety notices with their own start and end.
import type { ContentType } from './content.ts';
import type { ContentStatus } from './model.ts';

export const STALE_AFTER_DAYS = 90;
const STALE_AFTER_DAYS_BY_TYPE: Partial<Record<ContentType, number>> = { events: 30 };

/** The kinds of record that are checked for staleness. */
export const STALE_TYPES = [
  'trails',
  'places',
  'events',
  'activities',
  'amenities',
] as const satisfies readonly ContentType[];

/** How many days a record of this type may go without being verified again. */
export const staleLimit = (type: ContentType): number => STALE_AFTER_DAYS_BY_TYPE[type] ?? STALE_AFTER_DAYS;

const DAY_MS = 86_400_000;

/** Whole days from a YYYY-MM-DD date to the day of `today` (both as calendar dates in UTC). */
export function daysSince(day: string, today: Date): number {
  const [y = 0, m = 1, d = 1] = day.slice(0, 10).split('-').map(Number);
  const then = Date.UTC(y, m - 1, d);
  const now = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.floor((now - then) / DAY_MS);
}

/** Whether a record last verified on this date should be checked again (never verified counts as stale). */
export function isStale(type: ContentType, lastVerified: string | null | undefined, today: Date): boolean {
  return !lastVerified || daysSince(lastVerified, today) > staleLimit(type);
}

export interface StaleItem {
  readonly type: ContentType;
  readonly id: string;
  readonly title: string;
  readonly status: ContentStatus;
  /** As visitors see it: the published copy's date. */
  readonly last_verified: string | null;
  readonly days: number | null;
  readonly limit: number;
  /** A newer date in the version waiting to be published: checked again, not in the app yet. */
  readonly checked_again: string | null;
}

/** GET /stale-records */
export interface StaleReport {
  readonly checked_at: string;
  readonly items: readonly StaleItem[];
  /** The last weekly check (cron job), with how many records it found. */
  readonly last_weekly: { readonly at: string; readonly count: number } | null;
}
