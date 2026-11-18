import type { Migration } from './helpers.ts';
import { time } from './helpers.ts';
import { toDbTime } from '../time.ts';

/** The tables of the providers' listings (and Petra City's own records of the same kinds). */
const TABLES = ['places', 'activities', 'amenities'] as const;

/** A DATETIME as the driver gave it (MySQL may give a Date), as the database stores it. */
const dbTime = (value: unknown): string | null =>
  value === null || value === undefined ? null : value instanceof Date ? toDbTime(value) : String(value);

/**
 * When a record was first published (Stage F1, Mohamad approved 2026-11-18): the "New on Petra City" part of the Petra
 * City order (Q170) counts from it. Set once, at the first publish, and never changed by later ones (`published_at`
 * moves with each publish). A record already live takes its first publish from the change log, or its last publish
 * when the log has none. Kept out of the dashboard and of the content pack's records: the ranking file carries it.
 */
export const migration: Migration = {
  name: '031_first_published',

  async up(knex) {
    for (const table of TABLES) {
      // A run that stopped halfway on MySQL (no undo for schema changes) skips what is done.
      if ((await knex.schema.hasColumn(table, 'first_published_at')) !== true) {
        await knex.schema.alterTable(table, (t) => {
          time(t, 'first_published_at').nullable();
        });
      }
      const live = (await knex(table)
        .whereNotNull('published_data')
        .whereNull('first_published_at')
        .select('id', 'published_at', 'updated_at')) as { id: string; published_at: unknown; updated_at: unknown }[];
      if (live.length === 0) continue;
      const logged = (await knex('audit_log')
        .where({ entity_type: table, action: 'content.publish' })
        .whereNotNull('entity_id')
        .groupBy('entity_id')
        .select('entity_id')
        .min({ first: 'at' })) as { entity_id: string; first: unknown }[];
      const firsts = new Map(logged.map((row) => [row.entity_id, dbTime(row.first)]));
      for (const row of live) {
        const first = firsts.get(row.id) ?? dbTime(row.published_at) ?? dbTime(row.updated_at);
        await knex(table).where({ id: row.id }).update({ first_published_at: first });
      }
    }
  },

  async down(knex) {
    for (const table of TABLES) {
      if ((await knex.schema.hasColumn(table, 'first_published_at')) === true) {
        await knex.schema.alterTable(table, (t) => {
          t.dropColumn('first_published_at');
        });
      }
    }
  },
};
