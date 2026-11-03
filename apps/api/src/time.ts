// Times are stored in UTC as DATETIME(3) text, "YYYY-MM-DD HH:MM:SS.mmm". MySQL sessions use time zone +00:00
// and mysql2 returns times as text (dateStrings), so MySQL and SQLite (tests, local development) behave alike,
// and text comparison orders times correctly.

/** A JavaScript date in the database's form. */
export const toDbTime = (date: Date): string => date.toISOString().slice(0, 23).replace('T', ' ');

/** A database time as ISO 8601 ("…T…Z"), the form the API sends. */
export function fromDbTime(value: string): string;
export function fromDbTime(value: string | null | undefined): string | null;
export function fromDbTime(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const [date, clock = '00:00:00'] = value.split(' ');
  const [hms, ms = '0'] = clock.split('.');
  return `${date}T${hms}.${ms.padEnd(3, '0').slice(0, 3)}Z`;
}
