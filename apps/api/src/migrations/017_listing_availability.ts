import type { Migration } from './helpers.ts';
import { createTable, id, time } from './helpers.ts';

/**
 * The calendar (B2, Mohamad 2026-11-09; Q93): the days a provider's listing is sold out or not operating, set in the
 * app's Provider Mode and applied at once, without review. A day with no row is available. One row per listing and
 * day; `day` is a date in Petra. The listing is a place, an experience or a service (`listing_type`), so there is no
 * foreign key: deleting a listing deletes its days in code (content/delete.ts).
 */
export const migration: Migration = {
  name: '017_listing_availability',

  async up(knex) {
    if ((await knex.schema.hasTable('listing_availability')) === true) return;
    await createTable(knex, 'listing_availability', (t) => {
      t.enu('listing_type', ['places', 'activities', 'amenities']).notNullable();
      id(t, 'listing_id').notNullable();
      t.date('day').notNullable();
      t.enu('status', ['sold_out', 'not_operating']).notNullable();
      time(t, 'updated_at').notNullable();
      t.primary(['listing_type', 'listing_id', 'day']);
      t.index(['day']);
    });
  },

  async down(knex) {
    await knex.schema.dropTableIfExists('listing_availability');
  },
};
