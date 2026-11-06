import type { Migration } from './helpers.ts';

/** The content tables whose records can be recommended: the Home row's six categories come from these. */
const TABLES = ['places', 'events', 'activities', 'amenities'];

/**
 * Q67 (Mohamad, 2026-11-06): Mohamad ticks "Recommended" on a record in the dashboard, and the app's Home shows it in
 * "Recommended for You", one card per category. Existing records start unticked.
 */
export const migration: Migration = {
  name: '006_recommended',

  async up(knex) {
    for (const table of TABLES) {
      await knex.schema.alterTable(table, (t) => {
        t.boolean('recommended').notNullable().defaultTo(false);
      });
    }
  },

  async down(knex) {
    for (const table of [...TABLES].reverse()) {
      await knex.schema.alterTable(table, (t) => {
        t.dropColumn('recommended');
      });
    }
  },
};
