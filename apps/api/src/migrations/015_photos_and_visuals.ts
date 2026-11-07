import type { Migration } from './helpers.ts';
import { createTable, id, setIdNullable, time } from './helpers.ts';

/**
 * Photos of experiences and services (M2.4: a provider's own photos of their listing, Q81), as places already have
 * (place_media); and the app's visuals edited in the dashboard (Mohamad, 2026-11-07: SYSTEM → App visuals): one
 * photo per slot (a category's cover, a Home banner), replacing the image built into the app. A photo a provider
 * uploads has no dashboard author, so `media.created_by` may be empty.
 */
export const migration: Migration = {
  name: '015_photos_and_visuals',
  // SQLite rebuilds the media table to let created_by be empty, with foreign keys off: not inside a transaction.
  config: { transaction: false },

  async up(knex) {
    if ((await knex.schema.hasTable('activity_media')) !== true) {
      await createTable(knex, 'activity_media', (t) => {
        id(t, 'activity_id').notNullable();
        id(t, 'media_id').notNullable();
        t.integer('position').unsigned().notNullable();
        t.primary(['activity_id', 'media_id']);
        t.foreign('activity_id').references('activities.id');
        t.foreign('media_id').references('media.id');
        t.index(['media_id']);
      });
    }
    if ((await knex.schema.hasTable('amenity_media')) !== true) {
      await createTable(knex, 'amenity_media', (t) => {
        id(t, 'amenity_id').notNullable();
        id(t, 'media_id').notNullable();
        t.integer('position').unsigned().notNullable();
        t.primary(['amenity_id', 'media_id']);
        t.foreign('amenity_id').references('amenities.id');
        t.foreign('media_id').references('media.id');
        t.index(['media_id']);
      });
    }
    if ((await knex.schema.hasTable('app_visuals')) !== true) {
      await createTable(knex, 'app_visuals', (t) => {
        t.string('slot', 64).primary();
        id(t, 'media_id').notNullable();
        id(t, 'updated_by').nullable();
        time(t, 'updated_at').notNullable();
        t.foreign('media_id').references('media.id');
        t.foreign('updated_by').references('users.id');
      });
    }
    await setIdNullable(knex, 'media', 'created_by', true);
  },

  async down(knex) {
    const unowned = await knex('media').whereNull('created_by').first('id');
    if (unowned) throw new Error('media has photos uploaded by providers: they need a dashboard author first');
    await setIdNullable(knex, 'media', 'created_by', false);
    await knex.schema.dropTable('app_visuals');
    await knex.schema.dropTable('amenity_media');
    await knex.schema.dropTable('activity_media');
  },
};
