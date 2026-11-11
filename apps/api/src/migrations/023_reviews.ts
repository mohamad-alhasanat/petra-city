import type { Migration } from './helpers.ts';
import { createTable, id, time } from './helpers.ts';

/**
 * Reviews (stage D1, Mohamad 2026-11-11; Q122–Q125): a visitor's stars (1–5) and words (optional, up to 1,000
 * characters) on a provider's listing, after a checked-in booking for one that can be booked (one review per booking),
 * once per visitor for the others. The provider's public reply (D2) and a report (D3) have their columns now, so the
 * table is not changed again. Deleting the visitor's account deletes their reviews; deleting a listing deletes its
 * reviews (in the code: a listing lives in one of three tables); the provider leaves it (set to empty) when deleted.
 */
export const migration: Migration = {
  name: '023_reviews',

  async up(knex) {
    if ((await knex.schema.hasTable('reviews')) === true) return;
    await createTable(knex, 'reviews', (t) => {
      id(t, 'id').primary();
      id(t, 'account_id').notNullable();
      t.enu('listing_type', ['places', 'activities', 'amenities']).notNullable();
      id(t, 'listing_id').notNullable();
      id(t, 'provider_id').nullable();
      id(t, 'booking_id').nullable().unique();
      t.integer('stars').unsigned().notNullable();
      t.string('text', 1000).nullable();
      t.string('reply_text', 1000).nullable();
      time(t, 'replied_at').nullable();
      t.string('report_reason', 500).nullable();
      time(t, 'reported_at').nullable();
      time(t, 'created_at').notNullable();
      time(t, 'updated_at').notNullable();
      t.foreign('account_id').references('accounts.id').onDelete('CASCADE');
      t.foreign('provider_id').references('providers.id').onDelete('SET NULL');
      t.foreign('booking_id').references('bookings.id').onDelete('SET NULL');
      t.index(['listing_type', 'listing_id', 'created_at']);
      t.index(['account_id']);
      t.index(['provider_id']);
    });
  },

  async down(knex) {
    await knex.schema.dropTableIfExists('reviews');
  },
};
