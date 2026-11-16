import type { Migration } from './helpers.ts';
import { createTable, id, lngLat, time } from './helpers.ts';

/**
 * Safe points (Mohamad, 2026-11-14/16: Q139 A, Q22): high ground visitors can climb to in a flash flood, marked on the
 * dashboard's Safe points page anywhere in the district (until now only as points on recorded trails). A content
 * record like the others: draft → published, with a published copy for the content pack. The app's Safe points
 * layer shows them with the trails' points.
 *
 * Values written out, not imported (helpers.ts): a test checks the statuses against CONTENT_STATUSES.
 */
export const migration: Migration = {
  name: '027_safe_points',

  async up(knex) {
    if ((await knex.schema.hasTable('safe_points')) === true) return;
    await createTable(knex, 'safe_points', (t) => {
      id(t, 'id').primary();
      t.json('name').notNullable();
      t.json('notes').nullable();
      lngLat(t, false);
      id(t, 'photo_media_id').nullable();
      // Provenance (hidden since Q84), status and bookkeeping, as on every content record (no archive, Q90).
      t.enu('status', ['draft', 'in_review', 'published']).notNullable().defaultTo('draft');
      id(t, 'source_id').nullable();
      t.string('source_url', 2048).nullable();
      t.string('verified_by', 120).nullable();
      t.date('last_verified').nullable();
      t.enu('confidence', ['confirmed', 'needs_check']).notNullable().defaultTo('needs_check');
      id(t, 'created_by').notNullable();
      id(t, 'updated_by').nullable();
      time(t, 'created_at').notNullable();
      time(t, 'updated_at').notNullable();
      time(t, 'published_at').nullable();
      t.integer('revision').unsigned().notNullable().defaultTo(1);
      t.json('published_data').nullable();
      t.foreign('photo_media_id').references('media.id');
      t.foreign('source_id').references('sources.id');
      t.foreign('created_by').references('users.id');
      t.foreign('updated_by').references('users.id');
      t.index(['status']);
    });
  },

  async down(knex) {
    await knex.schema.dropTableIfExists('safe_points');
  },
};
