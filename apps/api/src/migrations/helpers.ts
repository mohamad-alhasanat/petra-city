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
  /** Knex runs each migration in a transaction unless this says otherwise (a SQLite table rebuild needs it off). */
  readonly config?: { readonly transaction?: boolean };
}

export const isMysql = (knex: Knex): boolean => knex.client.dialect === 'mysql';

/**
 * Rebuilds a SQLite table from an edited copy of its CREATE TABLE statement, the way SQLite documents it (new table, copy,
 * drop, rename, indexes), with foreign keys off for the swap. SQLite cannot change a column's CHECK constraint or NOT
 * NULL in place. The migration that calls this must run outside a transaction (SQLite ignores the foreign-key switch
 * inside one). The columns stay the same and in the same order.
 */
export async function rebuildSqliteTable(knex: Knex, table: string, edit: (createSql: string) => string) {
  const current = (await knex('sqlite_master').where({ type: 'table', name: table }).first('sql')) as { sql: string };
  const indexes = (await knex('sqlite_master')
    .where({ type: 'index', tbl_name: table })
    .whereNotNull('sql')
    .select('sql')) as { sql: string }[];
  const quote = (name: string) => '`' + name + '`';
  const edited = edit(current.sql);
  if (edited === current.sql) throw new Error(`${table}: nothing to change`);
  const next = edited.replace(/^CREATE TABLE [`"]?\w+[`"]?/i, `CREATE TABLE ${quote(`${table}_next`)}`);
  await knex.raw('PRAGMA foreign_keys = OFF');
  try {
    await knex.transaction(async (trx) => {
      await trx.raw(next);
      await trx.raw(`INSERT INTO ${quote(`${table}_next`)} SELECT * FROM ${quote(table)}`);
      await trx.raw(`DROP TABLE ${quote(table)}`);
      await trx.raw(`ALTER TABLE ${quote(`${table}_next`)} RENAME TO ${quote(table)}`);
      for (const index of indexes) await trx.raw(index.sql);
    });
  } finally {
    await knex.raw('PRAGMA foreign_keys = ON');
  }
}

/**
 * Changes the allowed values of an enum column (required, unless `nullable`). MySQL changes the column in place; SQLite
 * (tests and local development) rebuilds the table (rebuildSqliteTable), so the migration that calls this must run
 * outside a transaction.
 */
export async function setEnumValues(
  knex: Knex,
  table: string,
  column: string,
  values: readonly string[],
  { nullable = false }: { nullable?: boolean } = {},
) {
  if (isMysql(knex)) {
    await knex.schema.alterTable(table, (t) => {
      const enu = t.enu(column, [...values]);
      (nullable ? enu.nullable() : enu.notNullable()).alter();
    });
    return;
  }
  const quote = (name: string) => '`' + name + '`';
  const list = values.map((v) => `'${v}'`).join(', ');
  // Knex writes `x` in ('a', 'b') when it creates a table, and `x` in('a' , 'b') when it rebuilds one.
  const check = new RegExp(`${quote(column)} in ?\\([^)]*\\)`, 'i');
  await rebuildSqliteTable(knex, table, (sql) => {
    if (!check.test(sql)) throw new Error(`${table}.${column} has no allowed-values check to change`);
    return sql.replace(check, `${quote(column)} in (${list})`);
  });
}

/**
 * Lets a ULID column (char(26)) be empty, or requires it again. MySQL changes the column in place (its foreign key
 * stays); SQLite rebuilds the table, so the migration that calls this must run outside a transaction.
 */
export async function setIdNullable(knex: Knex, table: string, column: string, nullable: boolean) {
  if (isMysql(knex)) {
    await knex.schema.alterTable(table, (t) => {
      const c = t.specificType(column, 'char(26)');
      (nullable ? c.nullable() : c.notNullable()).alter();
    });
    return;
  }
  // Knex writes `x` char(26) not null when it creates a table, and `x` char(26) NOT NULL (or NULL) when it rebuilds one.
  const definition = new RegExp('`' + column + '` char\\(26\\)( not null| null)?', 'i');
  await rebuildSqliteTable(knex, table, (sql) =>
    sql.replace(definition, '`' + column + '` char(26) ' + (nullable ? 'NULL' : 'NOT NULL')),
  );
}

/**
 * Turns an enum column into free text (an open choice list, Q88), or back into an enum (`values`). MySQL changes the
 * column in place; SQLite rebuilds the table, so the migration that calls this must run outside a transaction.
 */
export async function setColumnText(
  knex: Knex,
  table: string,
  column: string,
  { length, nullable, values }: { length: number; nullable: boolean; values?: readonly string[] },
) {
  if (isMysql(knex)) {
    await knex.schema.alterTable(table, (t) => {
      const c = values ? t.enu(column, [...values]) : t.string(column, length);
      (nullable ? c.nullable() : c.notNullable()).alter();
    });
    return;
  }
  const quote = '`' + column + '`';
  // Knex writes `x` text check (`x` in ('a')) not null, or `x` text NOT NULL CHECK (`x` in('a' , 'b')) when rebuilt.
  const definition = new RegExp(
    quote +
      ' (text|varchar\\(\\d+\\))( not null| null)?( check \\(' +
      quote +
      ' in ?\\([^)]*\\)\\))?( not null| null)?',
    'i',
  );
  const nullness = nullable ? 'NULL' : 'NOT NULL';
  const next = values
    ? `${quote} text ${nullness} CHECK (${quote} in (${values.map((v) => `'${v}'`).join(', ')}))`
    : `${quote} varchar(${length}) ${nullness}`;
  await rebuildSqliteTable(knex, table, (sql) => {
    if (!definition.test(sql)) throw new Error(`${table}.${column} not found`);
    return sql.replace(definition, next);
  });
}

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
