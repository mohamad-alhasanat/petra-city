import type { Migration } from './helpers.ts';
import { createTable, id, time } from './helpers.ts';

/** Content pack versions, storage monitoring, and the daily 503/508 error counts. */
export const migration: Migration = {
  name: '003_operations',

  async up(knex) {
    await createTable(knex, 'content_versions', (t) => {
      id(t, 'id').primary();
      t.integer('n').unsigned().notNullable().unique();
      t.enu('status', ['building', 'published', 'failed']).notNullable();
      t.json('manifest').nullable();
      t.integer('files').unsigned().nullable();
      t.bigInteger('bytes').unsigned().nullable();
      id(t, 'published_by').nullable();
      time(t, 'published_at').nullable();
      t.text('notes').nullable();
      time(t, 'created_at').notNullable();
      t.foreign('published_by').references('users.id');
    });

    await createTable(knex, 'storage_usage', (t) => {
      t.bigIncrements('id');
      time(t, 'measured_at').notNullable();
      for (const column of [
        'content_bytes',
        'images_bytes',
        'audio_bytes',
        'database_bytes',
        'logs_bytes',
        'backups_bytes',
        'other_bytes',
        'total_bytes',
      ]) {
        t.bigInteger(column).unsigned().notNullable();
      }
      t.bigInteger('quota_bytes').unsigned().nullable();
      t.index(['measured_at']);
    });

    await createTable(knex, 'server_error_counts', (t) => {
      t.date('date').notNullable();
      t.smallint('status').unsigned().notNullable();
      t.integer('count').unsigned().notNullable();
      t.primary(['date', 'status']);
    });
  },

  async down(knex) {
    for (const table of ['server_error_counts', 'storage_usage', 'content_versions']) {
      await knex.schema.dropTable(table);
    }
  },
};
