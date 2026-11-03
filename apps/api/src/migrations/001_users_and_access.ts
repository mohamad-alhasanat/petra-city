import type { Migration } from './helpers.ts';
import { createTable, id, time } from './helpers.ts';

/** Dashboard users, sessions, invitations, the login rate limit, and the change log. */
export const migration: Migration = {
  name: '001_users_and_access',

  async up(knex) {
    await createTable(knex, 'users', (t) => {
      id(t, 'id').primary();
      t.string('email', 254).notNullable().unique();
      t.string('name', 120).notNullable();
      t.enu('role', ['owner', 'editor']).notNullable();
      // bcryptjs hash; empty while an invitation is pending.
      t.string('password_hash', 100).nullable();
      t.enu('status', ['invited', 'active', 'disabled']).notNullable();
      id(t, 'invited_by').nullable();
      time(t, 'last_login_at').nullable();
      time(t, 'created_at').notNullable();
      time(t, 'updated_at').notNullable();
      t.foreign('invited_by').references('users.id');
    });

    await createTable(knex, 'sessions', (t) => {
      t.specificType('token_hash', 'char(64)').primary();
      id(t, 'user_id').notNullable();
      time(t, 'created_at').notNullable();
      time(t, 'last_seen_at').notNullable();
      time(t, 'expires_at').notNullable();
      t.string('ip', 45).nullable();
      t.string('user_agent', 255).nullable();
      t.foreign('user_id').references('users.id');
      t.index(['user_id']);
      t.index(['expires_at']);
    });

    await createTable(knex, 'invitations', (t) => {
      id(t, 'id').primary();
      t.string('email', 254).notNullable();
      t.enu('role', ['owner', 'editor']).notNullable();
      t.specificType('token_hash', 'char(64)').notNullable().unique();
      time(t, 'expires_at').notNullable();
      time(t, 'used_at').nullable();
      id(t, 'created_by').notNullable();
      time(t, 'created_at').notNullable();
      t.foreign('created_by').references('users.id');
      t.index(['email']);
    });

    await createTable(knex, 'login_attempts', (t) => {
      t.bigIncrements('id');
      t.string('email', 254).nullable();
      t.string('ip', 45).nullable();
      time(t, 'at').notNullable();
      t.boolean('success').notNullable();
      t.index(['email', 'at']);
      t.index(['ip', 'at']);
    });

    await createTable(knex, 'audit_log', (t) => {
      t.bigIncrements('id');
      time(t, 'at').notNullable();
      id(t, 'user_id').nullable();
      t.string('action', 64).notNullable();
      t.string('entity_type', 40).notNullable();
      t.string('entity_id', 64).nullable();
      t.json('before').nullable();
      t.json('after').nullable();
      t.text('note').nullable();
      t.foreign('user_id').references('users.id');
      t.index(['entity_type', 'entity_id']);
      t.index(['at']);
    });
  },

  async down(knex) {
    for (const table of ['audit_log', 'login_attempts', 'invitations', 'sessions', 'users']) {
      await knex.schema.dropTable(table);
    }
  },
};
