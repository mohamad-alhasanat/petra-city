// Rejected service-provider applications are deleted 14 days after the rejection (Privacy Policy → How long we keep
// it; Mohamad, 2026-11-07). Run by the API at most once an hour while it is in use, and by the weekly server job
// (scripts/stale-check.ts) in case it is not. Each deletion is written to the change log, without the details.
import type { Knex } from 'knex';
import { writeAudit } from '../audit.ts';
import type { Storage } from '../storage/types.ts';
import { toDbTime } from '../time.ts';
import { deleteProviderDocuments } from './documents.ts';

export const REJECTED_KEEP_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Deletes the applications rejected more than 14 days ago, with their licence documents and their files (Stage F6);
 * returns how many.
 */
export async function purgeRejectedApplications(db: Knex, now: Date, uploads: Storage | null = null): Promise<number> {
  const cutoff = toDbTime(new Date(now.getTime() - REJECTED_KEEP_DAYS * DAY_MS));
  const old = (await db('providers')
    .where({ status: 'rejected' })
    .andWhere('reviewed_at', '<', cutoff)
    .select('id', 'category')) as { id: string; category: string }[];
  for (const row of old) {
    // Only if it is still rejected (the applicant may have applied again in between).
    if ((await db('providers').where({ id: row.id, status: 'rejected' }).first('id')) === undefined) continue;
    await deleteProviderDocuments(db, uploads, [row.id]);
    const deleted = await db('providers').where({ id: row.id, status: 'rejected' }).delete();
    if (deleted === 1) {
      await writeAudit(
        db,
        {
          userId: null,
          action: 'provider.purge',
          entityType: 'providers',
          entityId: row.id,
          before: { status: 'rejected', category: row.category },
          note: `${REJECTED_KEEP_DAYS} days after the rejection`,
        },
        now,
      );
    }
  }
  return old.length;
}

/** Runs the purge at most once an hour (per API process), on the requests that use the database. */
export function hourlyPurge(db: Knex, now: () => Date, uploads: Storage | null = null) {
  let last = 0;
  return async (): Promise<void> => {
    const t = now();
    if (t.getTime() - last < 60 * 60 * 1000) return;
    last = t.getTime();
    try {
      await purgeRejectedApplications(db, t, uploads);
    } catch (error) {
      console.error('Rejected applications not purged:', error);
    }
  };
}
