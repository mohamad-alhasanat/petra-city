import type { Migration } from './helpers.ts';
import { createTable, id, time } from './helpers.ts';

/**
 * The app's inbox and Provider updates (B4, Mohamad 2026-11-09; Q98, Q100):
 * - `account_notifications`: one line per notification of an account (a decision on their application, listing,
 *   offer or business profile, or an update from Petra City), with what it opens and when it was read; deleted with
 *   the account.
 * - `provider_updates`: what Mohamad sent to providers from the dashboard, who it was for and how many received it.
 */
export const migration: Migration = {
  name: '019_notifications_and_updates',

  async up(knex) {
    if ((await knex.schema.hasTable('provider_updates')) !== true) {
      await createTable(knex, 'provider_updates', (t) => {
        id(t, 'id').primary();
        t.string('title', 120).notNullable();
        t.text('message').notNullable();
        t.json('audience').nullable();
        t.integer('recipients').unsigned().notNullable();
        id(t, 'created_by').nullable();
        time(t, 'created_at').notNullable();
        t.foreign('created_by').references('users.id');
        t.index(['created_at']);
      });
    }
    if ((await knex.schema.hasTable('account_notifications')) !== true) {
      await createTable(knex, 'account_notifications', (t) => {
        id(t, 'id').primary();
        id(t, 'account_id').notNullable();
        t.enu('kind', [
          'application_approved',
          'application_rejected',
          'approval_withdrawn',
          'listing_live',
          'listing_sent_back',
          'offer_live',
          'offer_sent_back',
          'profile_live',
          'profile_sent_back',
          'update',
        ]).notNullable();
        t.string('subject', 200).nullable();
        t.string('note', 1000).nullable();
        t.enu('target_type', ['places', 'activities', 'amenities', 'offers', 'profile', 'application', 'update'])
          .nullable();
        id(t, 'target_id').nullable();
        time(t, 'created_at').notNullable();
        time(t, 'read_at').nullable();
        t.foreign('account_id').references('accounts.id').onDelete('CASCADE');
        t.index(['account_id', 'created_at']);
        t.index(['kind', 'target_id']);
      });
    }
  },

  async down(knex) {
    await knex.schema.dropTableIfExists('account_notifications');
    await knex.schema.dropTableIfExists('provider_updates');
  },
};
