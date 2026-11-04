import type { Migration } from './helpers.ts';

/** Every table with the content workflow (status, provenance, revision). */
const CONTENT_TABLES = [
  'media',
  'places',
  'trail_nodes',
  'trail_edges',
  'trails',
  'amenities',
  'events',
  'activities',
  'alerts',
];

/**
 * Q55 (Mohamad, 2026-11-04): the last published version of each record is kept in `published_data`, so the app
 * keeps showing it while a change waits for review. The content pack is built from this copy.
 */
export const migration: Migration = {
  name: '004_published_copy',

  async up(knex) {
    for (const table of CONTENT_TABLES) {
      await knex.schema.alterTable(table, (t) => {
        t.json('published_data').nullable();
      });
    }
  },

  async down(knex) {
    for (const table of [...CONTENT_TABLES].reverse()) {
      await knex.schema.alterTable(table, (t) => {
        t.dropColumn('published_data');
      });
    }
  },
};
