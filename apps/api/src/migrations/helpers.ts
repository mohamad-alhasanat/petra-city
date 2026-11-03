// Column helpers shared by the migrations. Plain MySQL 8 / MariaDB SQL only (no spatial extensions or other
// host-specific features), so the database can move to any host. The same migrations also run on SQLite in
// the tests and in local development.
//
// A migration is frozen once it has run on the server: never edit one, add a new migration instead.
// Allowed values are therefore written out here, not imported; a test checks them against packages/shared.
import type { Knex } from 'knex';

export interface Migration {
  readonly name: string;
  up(knex: Knex): Promise<void>;
  down(knex: Knex): Promise<void>;
}

const isMysql = (knex: Knex): boolean => knex.client.dialect === 'mysql';

/** Creates a table with InnoDB and full Unicode (utf8mb4) on MySQL. */
export function createTable(knex: Knex, name: string, build: (t: Knex.CreateTableBuilder) => void) {
  return knex.schema.createTable(name, (t) => {
    if (isMysql(knex)) {
      t.engine('InnoDB');
      t.charset('utf8mb4');
      t.collate('utf8mb4_unicode_ci');
    }
    build(t);
  });
}

/** A ULID column (26 characters). */
export const id = (t: Knex.CreateTableBuilder, name: string) => t.specificType(name, 'char(26)');

/** A UTC time with milliseconds. Times are always set by the API (sessions use time zone +00:00). */
export const time = (t: Knex.CreateTableBuilder, name: string) => t.datetime(name, { precision: 3 });

/** WGS84 longitude and latitude, 7 decimals (about 1 cm). */
export function lngLat(t: Knex.CreateTableBuilder, nullable: boolean) {
  const lng = t.decimal('lng', 10, 7);
  const lat = t.decimal('lat', 10, 7);
  if (nullable) {
    lng.nullable();
    lat.nullable();
  } else {
    lng.notNullable();
    lat.notNullable();
  }
}

/** Provenance, workflow status and bookkeeping: on every content record (docs/DATA_MODEL.md → Conventions). */
export function contentColumns(t: Knex.CreateTableBuilder) {
  t.enu('status', ['draft', 'in_review', 'published', 'archived']).notNullable().defaultTo('draft');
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
  t.foreign('source_id').references('sources.id');
  t.foreign('created_by').references('users.id');
  t.foreign('updated_by').references('users.id');
  t.index(['status']);
}
