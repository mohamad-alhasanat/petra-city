import type { Knex } from 'knex';
import { toDbTime } from './time.ts';

export interface AuditEntryInput {
  readonly userId: string | null;
  readonly action: string;
  readonly entityType: string;
  readonly entityId?: string | null;
  readonly before?: unknown;
  readonly after?: unknown;
  readonly note?: string | null;
}

/** Writes one line of the change log (audit_log). Never pass secrets: password hashes and tokens stay out. */
export async function writeAudit(db: Knex, entry: AuditEntryInput, now: Date = new Date()): Promise<void> {
  await db('audit_log').insert({
    at: toDbTime(now),
    user_id: entry.userId,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId ?? null,
    before: entry.before === undefined ? null : JSON.stringify(entry.before),
    after: entry.after === undefined ? null : JSON.stringify(entry.after),
    note: entry.note ?? null,
  });
}
