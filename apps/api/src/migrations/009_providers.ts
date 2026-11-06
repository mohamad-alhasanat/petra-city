import type { Migration } from './helpers.ts';
import { createTable, id, time } from './helpers.ts';

/**
 * Service-provider applications (Mohamad, 2026-11-07; step M1.2): one per account, text only (no documents), reviewed
 * by Mohamad in the dashboard. Deleting the account deletes its application.
 */
export const migration: Migration = {
  name: '009_providers',

  async up(knex) {
    await createTable(knex, 'providers', (t) => {
      id(t, 'id').primary();
      id(t, 'account_id').notNullable().unique();
      t.enu('category', ['transport', 'tour_guide', 'restaurant', 'accommodation', 'experience']).notNullable();
      t.string('business_name', 200).notNullable();
      t.string('phone', 32).notNullable();
      t.string('whatsapp', 32).nullable();
      t.text('description').notNullable();
      t.string('location', 300).notNullable();
      t.enu('status', ['pending', 'approved', 'rejected']).notNullable().defaultTo('pending');
      t.text('review_note').nullable();
      id(t, 'reviewed_by').nullable();
      time(t, 'reviewed_at').nullable();
      time(t, 'submitted_at').notNullable();
      time(t, 'created_at').notNullable();
      time(t, 'updated_at').notNullable();
      t.foreign('account_id').references('accounts.id').onDelete('CASCADE');
      t.foreign('reviewed_by').references('users.id');
      t.index(['status', 'submitted_at']);
    });
  },

  async down(knex) {
    await knex.schema.dropTable('providers');
  },
};
