// The calendar's days in the database (B2, Mohamad 2026-11-09; Q93): listing_availability, one row per listing and
// marked day (sold out or not operating). A day with no row is available. Used by the provider's calendar routes, the
// record page in the dashboard, the content pack (the calendar file) and deleting a listing.
import type { Knex } from 'knex';
import { LISTING_TYPES, availabilityId } from '@petra-city/shared';
import type { AvailabilityDay, AvailabilityStatus, DayState, ListingType, PackAvailability } from '@petra-city/shared';
import { toDbTime } from '../time.ts';

interface DayRow {
  listing_type: ListingType;
  listing_id: string;
  day: string;
  status: AvailabilityStatus;
}

/** A listing's marked days from a day on (today in Petra), in order. */
export async function markedDays(db: Knex, type: ListingType, id: string, from: string): Promise<AvailabilityDay[]> {
  const rows = (await db('listing_availability')
    .where({ listing_type: type, listing_id: id })
    .where('day', '>=', from)
    .orderBy('day')
    .select('day', 'status')) as AvailabilityDay[];
  return rows.map((r) => ({ day: String(r.day), status: r.status }));
}

/** Sets one day of these listings (all of one type): marked, or available again (its rows deleted). */
export async function setDay(
  db: Knex,
  type: ListingType,
  ids: readonly string[],
  day: string,
  state: DayState,
  at: Date,
): Promise<void> {
  if (ids.length === 0) return;
  await db.transaction(async (trx) => {
    await trx('listing_availability').where({ listing_type: type, day }).whereIn('listing_id', ids).delete();
    if (state === 'available') return;
    await trx('listing_availability').insert(
      ids.map((id) => ({ listing_type: type, listing_id: id, day, status: state, updated_at: toDbTime(at) })),
    );
  });
}

/** Deletes a listing's days (deleting the listing, Q90). */
export async function deleteDays(db: Knex, type: ListingType, id: string): Promise<void> {
  await db('listing_availability').where({ listing_type: type, listing_id: id }).delete();
}

/**
 * The content pack's calendar records: the marked days from a day on (today in Petra) of every listing in the app (one
 * with a published copy, Q55). A listing not in the app yet has none: its days wait in the database until it is.
 */
export async function packAvailability(db: Knex, from: string): Promise<PackAvailability[]> {
  const rows = (await db('listing_availability')
    .where('day', '>=', from)
    .orderBy(['listing_type', 'listing_id', 'day'])
    .select('listing_type', 'listing_id', 'day', 'status')) as DayRow[];
  const records: PackAvailability[] = [];
  for (const type of LISTING_TYPES) {
    const mine = rows.filter((r) => r.listing_type === type);
    if (mine.length === 0) continue;
    const ids = [...new Set(mine.map((r) => r.listing_id))];
    const live = new Set((await db(type).whereIn('id', ids).whereNotNull('published_data').pluck('id')) as string[]);
    const days = new Map<string, Record<string, AvailabilityStatus>>();
    for (const row of mine) {
      if (!live.has(row.listing_id)) continue;
      const listing = days.get(row.listing_id) ?? {};
      listing[String(row.day)] = row.status;
      days.set(row.listing_id, listing);
    }
    for (const [id, listingDays] of days) {
      records.push({ id: availabilityId(type, id), type, listing_id: id, days: listingDays });
    }
  }
  return records;
}
