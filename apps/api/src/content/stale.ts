// Records to check again (task 1.9). The dashboard always computes the list fresh; the weekly cron job
// (scripts/stale-check.ts) runs the same check and writes it to the change log, so there is a history of checks.
//
//   GET /stale-records
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import { CONTENT_TYPES, STALE_TYPES, daysSince, isStale, staleLimit } from '@petra-city/shared';
import type { ContentStatus, LocalizedText, StaleItem, StaleReport } from '@petra-city/shared';
import { writeAudit } from '../audit.ts';
import { requireUser } from '../auth/guard.ts';
import { fromDbTime } from '../time.ts';
import { parseJson } from './rows.ts';

type Values = Record<string, unknown>;

/** Every record in the app whose published copy was last verified too long ago, most overdue first. */
export async function staleRecords(db: Knex, now: Date): Promise<StaleItem[]> {
  const items: StaleItem[] = [];
  for (const type of STALE_TYPES) {
    const rows = (await db(type)
      .whereNotNull('published_data')
      .whereNot({ status: 'archived' })
      .select('id', 'status', 'last_verified', 'published_data')) as Values[];
    for (const row of rows) {
      const published = parseJson(row.published_data) as Values | null;
      const shown = (published?.last_verified as string | null | undefined) ?? null;
      if (!isStale(type, shown, now)) continue;
      const current = row.last_verified ? String(row.last_verified).slice(0, 10) : null;
      items.push({
        type,
        id: String(row.id),
        title: (published?.[CONTENT_TYPES[type].title] as LocalizedText | null)?.en ?? '',
        status: row.status as ContentStatus,
        last_verified: shown,
        days: shown ? daysSince(shown, now) : null,
        limit: staleLimit(type),
        checked_again: current && (!shown || current > shown) ? current : null,
      });
    }
  }
  // Never verified first, then the longest overdue.
  return items.sort((a, b) => (b.days ?? Infinity) - b.limit - ((a.days ?? Infinity) - a.limit));
}

/** The weekly check: written to the change log with the count, so Home can say when it last ran. */
export async function recordWeeklyCheck(db: Knex, now: Date): Promise<StaleItem[]> {
  const items = await staleRecords(db, now);
  await writeAudit(
    db,
    {
      userId: null,
      action: 'stale.weekly',
      entityType: 'stale_check',
      after: { count: items.length, items: items.map((i) => ({ type: i.type, id: i.id, days: i.days })) },
      note: String(items.length),
    },
    now,
  );
  return items;
}

export function staleRoutes({ db, now }: { db: Knex; now: () => Date }): Router {
  const router = express.Router();
  router.get('/stale-records', requireUser, async (_req, res) => {
    const at = now();
    const last = (await db('audit_log').where({ action: 'stale.weekly' }).orderBy('id', 'desc').first('at', 'note')) as
      { at: string; note: string | null } | undefined;
    const report: StaleReport = {
      checked_at: at.toISOString(),
      items: await staleRecords(db, at),
      last_weekly: last ? { at: fromDbTime(String(last.at)), count: Number(last.note ?? 0) } : null,
    };
    res.json(report);
  });
  return router;
}
