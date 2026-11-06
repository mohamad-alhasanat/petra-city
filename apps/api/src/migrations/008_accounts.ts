import type { Migration } from './helpers.ts';
import { createTable, id, time } from './helpers.ts';

/**
 * Visitor accounts (Mohamad, 2026-11-07; accounts and marketplace, step M1.1): sign-up with a code sent by email,
 * sign-in, sessions for the phone app (and later the web app), and their rate limits. Separate from the dashboard's
 * users, sessions and login_attempts. Deleting an account deletes its sessions and codes with it.
 */
export const migration: Migration = {
  name: '008_accounts',

  async up(knex) {
    await createTable(knex, 'accounts', (t) => {
      id(t, 'id').primary();
      t.string('email', 254).notNullable().unique();
      t.string('name', 120).notNullable();
      // Null for an account that signs in with Google or Apple only (later).
      t.string('password_hash', 100).nullable();
      time(t, 'email_verified_at').nullable();
      t.enu('status', ['active', 'disabled']).notNullable().defaultTo('active');
      time(t, 'last_login_at').nullable();
      time(t, 'created_at').notNullable();
      time(t, 'updated_at').notNullable();
    });

    await createTable(knex, 'account_sessions', (t) => {
      t.specificType('token_hash', 'char(64)').primary();
      id(t, 'account_id').notNullable();
      t.enu('client', ['app', 'web']).notNullable();
      time(t, 'created_at').notNullable();
      time(t, 'last_seen_at').notNullable();
      time(t, 'expires_at').notNullable();
      t.string('ip', 45).nullable();
      t.string('user_agent', 255).nullable();
      t.foreign('account_id').references('accounts.id').onDelete('CASCADE');
      t.index(['account_id']);
      t.index(['expires_at']);
    });

    await createTable(knex, 'account_codes', (t) => {
      id(t, 'id').primary();
      id(t, 'account_id').notNullable();
      t.enu('purpose', ['verify_email', 'reset_password']).notNullable();
      t.specificType('code_hash', 'char(64)').notNullable();
      t.integer('attempts').unsigned().notNullable().defaultTo(0);
      time(t, 'expires_at').notNullable();
      time(t, 'used_at').nullable();
      time(t, 'created_at').notNullable();
      t.foreign('account_id').references('accounts.id').onDelete('CASCADE');
      t.index(['account_id', 'purpose']);
    });

    await createTable(knex, 'account_attempts', (t) => {
      t.bigIncrements('id');
      t.enu('kind', ['sign_up', 'sign_in', 'send_code', 'check_code']).notNullable();
      t.string('email', 254).nullable();
      t.string('ip', 45).nullable();
      time(t, 'at').notNullable();
      t.boolean('success').notNullable();
      t.index(['kind', 'email', 'at']);
      t.index(['kind', 'ip', 'at']);
    });
  },

  async down(knex) {
    await knex.schema.dropTable('account_attempts');
    await knex.schema.dropTable('account_codes');
    await knex.schema.dropTable('account_sessions');
    await knex.schema.dropTable('accounts');
  },
};
