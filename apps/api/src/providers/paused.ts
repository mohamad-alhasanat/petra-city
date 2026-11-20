// Licence documents (Stage F6, Q173, Q208): a business on Tour Guides, Transportation or Accommodation whose 30 days
// ended without a checked document has its listings and offers out of the app (the content pack, the Petra City order,
// booking) until one is checked. Nothing on the listings themselves changes, and nothing is deleted.
import type { Knex } from 'knex';
import { toDbTime } from '../time.ts';

/** The businesses whose listings are out of the app now. */
export async function pausedProviderIds(db: Knex, now: Date): Promise<Set<string>> {
  const ids = (await db('providers')
    .whereNotNull('documents_due_at')
    .andWhere('documents_due_at', '<=', toDbTime(now))
    .pluck('id')) as string[];
  return new Set(ids);
}

/** Whether one business's listings are out of the app now. */
export async function providerPaused(db: Knex, providerId: string, now: Date): Promise<boolean> {
  const row = await db('providers')
    .where({ id: providerId })
    .whereNotNull('documents_due_at')
    .andWhere('documents_due_at', '<=', toDbTime(now))
    .first('id');
  return row !== undefined;
}
