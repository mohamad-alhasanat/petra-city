import type { Migration } from './helpers.ts';

/** The tables whose records have a type from an open list: places (restaurants, places to stay), services (transport). */
const TABLES = ['places', 'amenities'] as const;

/**
 * Several types for restaurants, places to stay and transport services (Part 5, Q144 B; Mohamad approved 2026-11-16):
 * `places.kinds` and `amenities.kinds`, up to 3 values of their type list in the order chosen. Each record's type so
 * far becomes its first; `kind` stays as the first type, for app builds made before. Experiences keep one kind.
 */
export const migration: Migration = {
  name: '029_several_types',

  async up(knex) {
    for (const table of TABLES) {
      // A run that stopped halfway on MySQL (no undo for schema changes) skips what is done.
      if ((await knex.schema.hasColumn(table, 'kinds')) !== true) {
        await knex.schema.alterTable(table, (t) => {
          t.json('kinds').nullable();
        });
      }
      const rows = (await knex(table).whereNotNull('kind').whereNull('kinds').select('id', 'kind')) as {
        id: string;
        kind: string;
      }[];
      for (const row of rows)
        await knex(table)
          .where({ id: row.id })
          .update({ kinds: JSON.stringify([row.kind]) });
    }
  },

  async down(knex) {
    for (const table of TABLES) {
      if ((await knex.schema.hasColumn(table, 'kinds')) === true) {
        await knex.schema.alterTable(table, (t) => {
          t.dropColumn('kinds');
        });
      }
    }
  },
};
