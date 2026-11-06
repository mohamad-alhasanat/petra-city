import type { Migration } from './helpers.ts';
import { contentColumns, createTable, id } from './helpers.ts';

/**
 * Q66, Q75 (Mohamad, 2026-11-06): offers, deals from restaurants, places to stay and experiences, in the app's Offers
 * category. Each comes from exactly one place or one experience (checked by the API), and shows from `starts_on` (or
 * as soon as it is published) until `ends_on`. No picture, price or location of its own.
 */
export const migration: Migration = {
  name: '007_offers',

  async up(knex) {
    await createTable(knex, 'offers', (t) => {
      id(t, 'id').primary();
      t.json('title').notNullable();
      t.json('details').nullable();
      id(t, 'place_id').nullable();
      id(t, 'activity_id').nullable();
      t.date('starts_on').nullable();
      t.date('ends_on').notNullable();
      contentColumns(t);
      // The published copy (Q55), as on every content table (migration 004).
      t.json('published_data').nullable();
      t.foreign('place_id').references('places.id');
      t.foreign('activity_id').references('activities.id');
      t.index(['ends_on']);
    });
  },

  async down(knex) {
    await knex.schema.dropTable('offers');
  },
};
