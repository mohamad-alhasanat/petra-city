import knex from 'knex';
import type { Knex } from 'knex';
import { OPTION_LISTS, TABLES } from '@petra-city/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../migrate.ts';
import { createSqliteDatabase } from '../testing/sqlite.ts';
import { fromDbTime, toDbTime } from '../time.ts';
import { setEnumValues } from './helpers.ts';
import { MIGRATIONS } from './index.ts';

interface ColumnInfo {
  name: string;
  notnull: number;
  pk: number;
}

let db: Knex;

beforeAll(async () => {
  db = createSqliteDatabase();
  const report = await runMigrations(db);
  expect(report).toMatchObject({ status: 'ok', latest: '041_payout_notifications' });
});

afterAll(async () => {
  await db.destroy();
});

async function columns(table: string): Promise<ColumnInfo[]> {
  return (await db.raw(`PRAGMA table_info(${table})`)) as ColumnInfo[];
}

async function createSql(table: string): Promise<string> {
  const row = (await db('sqlite_master').where({ type: 'table', name: table }).first('sql')) as { sql: string };
  return row.sql;
}

/** The values of an enum-like zod field, or null for other fields. */
function enumValues(field: unknown): string[] | null {
  const def = (field as { def?: { type?: string; innerType?: unknown; entries?: Record<string, string> } }).def;
  if (def?.type === 'nullable') return enumValues(def.innerType);
  return def?.type === 'enum' && def.entries ? Object.values(def.entries) : null;
}

describe('database migrations', () => {
  it('apply nothing the second time', async () => {
    expect(await runMigrations(db)).toMatchObject({ status: 'ok', applied: [] });
  });

  describe.each(Object.entries(TABLES))('table %s', (table, { schema, extraColumns }) => {
    const shape = schema.shape as Record<string, { safeParse(value: unknown): { success: boolean } }>;

    it('has exactly the columns of its shared schema', async () => {
      const actual = (await columns(table)).map((c) => c.name).sort();
      expect(actual).toEqual([...Object.keys(shape), ...extraColumns].sort());
    });

    it('allows NULL exactly where the schema does', async () => {
      for (const column of await columns(table)) {
        const field = shape[column.name];
        if (!field) continue; // extra columns (password_hash) are checked by the API's own tests
        const columnAllowsNull = column.notnull === 0 && column.pk === 0;
        expect({ column: column.name, nullable: columnAllowsNull }).toEqual({
          column: column.name,
          nullable: field.safeParse(null).success,
        });
      }
    });

    it('allows the same values as the schema in every enum column', async () => {
      const sql = await createSql(table);
      for (const [name, field] of Object.entries(shape)) {
        const values = enumValues(field);
        if (!values) continue;
        // Knex writes `x` in ('a', 'b') when it creates a table, and `x` in('a' , 'b') when it rebuilds one.
        const match = new RegExp('`' + name + '` in ?\\(([^)]*)\\)', 'i').exec(sql);
        expect(match, `${table}.${name} has no allowed-values check`).not.toBeNull();
        const allowed = (match?.[1] ?? '').split(',').map((v) => v.trim().replace(/^'|'$/g, ''));
        expect({ column: name, allowed }).toEqual({ column: name, allowed: values });
      }
    });
  });

  it('seeds every built-in option of every choice list, in order (Q88)', async () => {
    for (const [list, rule] of Object.entries(OPTION_LISTS)) {
      const rows = (await db('options').where({ list }).orderBy('position').select('value', 'system')) as {
        value: string;
        system: number | boolean;
      }[];
      expect({ list, values: rows.map((r) => r.value) }).toEqual({ list, values: [...rule.builtIn] });
      expect(rows.every((r) => Boolean(r.system))).toBe(true);
    }
  });

  it('creates every table in TABLES and nothing else', async () => {
    const rows = (await db('sqlite_master').where({ type: 'table' }).select('name')) as { name: string }[];
    const tables = rows.map((r) => r.name).filter((n) => !n.startsWith('knex_') && !n.startsWith('sqlite_'));
    expect(tables.sort()).toEqual(Object.keys(TABLES).sort());
  });

  it('roll back cleanly, newest first', async () => {
    const scratch = createSqliteDatabase();
    try {
      await runMigrations(scratch);
      for (const migration of [...MIGRATIONS].reverse()) await migration.down(scratch);
      const rows = (await scratch('sqlite_master').where({ type: 'table' }).select('name')) as { name: string }[];
      expect(rows.map((r) => r.name).filter((n) => !n.startsWith('knex_') && !n.startsWith('sqlite_'))).toEqual([]);
    } finally {
      await scratch.destroy();
    }
  });
});

describe('026: Tour Guides apart from the experience types (Q149)', () => {
  const m026 = MIGRATIONS.find((m) => m.name === '026_tour_guides_apart')!;
  const kinds = async (scratch: Knex) =>
    (await scratch('options')
      .where({ list: 'activity_kind' })
      .orderBy('position')
      .select('value', 'label', 'position', 'system')) as {
      value: string;
      label: string;
      position: number;
      system: number | boolean;
    }[];

  it('takes "Guided tour" out of the list, keeping a new name as an ordinary type in its place', async () => {
    const scratch = createSqliteDatabase();
    try {
      await runMigrations(scratch);
      // As on the live server on 2026-11-15: "Guided tour" renamed, fourth in the list.
      await m026.down(scratch);
      await scratch('options')
        .where({ list: 'activity_kind', value: 'guided_tour' })
        .update({ label: JSON.stringify({ en: 'Test Adventure & Culture' }), position: 3 });
      await m026.up(scratch);
      const after = await kinds(scratch);
      expect(after.some((k) => k.value === 'guided_tour')).toBe(false);
      expect(after.find((k) => k.value === 'test_adventure_culture')).toMatchObject({
        label: JSON.stringify({ en: 'Test Adventure & Culture' }),
        position: 3,
      });
      expect(Boolean(after.find((k) => k.value === 'test_adventure_culture')?.system)).toBe(false);
    } finally {
      await scratch.destroy();
    }
  });

  it('only takes it out when it kept its first name, and puts it back at the end when undone', async () => {
    const scratch = createSqliteDatabase();
    try {
      await runMigrations(scratch);
      const before = (await kinds(scratch)).map((k) => k.value);
      await m026.down(scratch);
      expect((await kinds(scratch)).at(-1)).toMatchObject({
        value: 'guided_tour',
        label: JSON.stringify({ en: 'Guided tour' }),
      });
      await m026.up(scratch);
      expect((await kinds(scratch)).map((k) => k.value)).toEqual(before);
    } finally {
      await scratch.destroy();
    }
  });
});

describe('MySQL statements', () => {
  /** Runs the migrations against a MySQL client that records the SQL instead of sending it. */
  async function mysqlStatements(): Promise<string[]> {
    const mysql = knex({ client: 'mysql2' });
    const statements: string[] = [];
    const client = mysql.client as unknown as Record<string, unknown>;
    client.acquireConnection = async () => ({});
    client.releaseConnection = async () => undefined;
    client._query = async (_connection: unknown, query: { sql: string; response?: unknown }) => {
      statements.push(query.sql);
      query.response = [[], []];
      return query;
    };
    client.processResponse = () => [];
    try {
      for (const migration of MIGRATIONS) await migration.up(mysql);
    } finally {
      await mysql.destroy();
    }
    return statements;
  }

  it('create every table as InnoDB with full Unicode (utf8mb4)', async () => {
    const creates = (await mysqlStatements()).filter((sql) => sql.startsWith('create table'));
    expect(creates).toHaveLength(Object.keys(TABLES).length);
    for (const sql of creates) {
      expect(sql).toMatch(/default character set utf8mb4 collate utf8mb4_unicode_ci engine = InnoDB$/);
    }
  });

  it('give no JSON or TEXT column a default (MySQL 8.0.12 and older refuse it)', async () => {
    for (const sql of await mysqlStatements()) {
      // One column definition runs to the next comma or the closing parenthesis.
      expect(sql).not.toMatch(/`\w+` (json|text)\b[^,)]*\bdefault\b/i);
    }
  });
});

describe('database times', () => {
  it('round-trip between JavaScript dates and UTC DATETIME(3) text', () => {
    const date = new Date('2026-11-03T12:09:05.042Z');
    expect(toDbTime(date)).toBe('2026-11-03 12:09:05.042');
    expect(fromDbTime('2026-11-03 12:09:05.042')).toBe('2026-11-03T12:09:05.042Z');
    expect(fromDbTime('2026-11-03 12:09:05')).toBe('2026-11-03T12:09:05.000Z');
    expect(fromDbTime(null)).toBeNull();
  });
});

describe('changing allowed values (005_exit_points)', () => {
  it('keeps the rows and the foreign keys when SQLite rebuilds the table', async () => {
    const scratch = createSqliteDatabase();
    try {
      await scratch.schema.createTable('parents', (t) => {
        t.string('id').primary();
        t.enu('kind', ['a', 'b']).notNullable();
      });
      await scratch.schema.createTable('children', (t) => {
        t.string('id').primary();
        t.string('parent_id').references('parents.id');
      });
      await scratch('parents').insert({ id: 'p1', kind: 'a' });
      await scratch('children').insert({ id: 'c1', parent_id: 'p1' });

      await setEnumValues(scratch, 'parents', 'kind', ['a', 'b', 'c']);

      await scratch('parents').insert({ id: 'p2', kind: 'c' });
      expect(await scratch('parents').orderBy('id').select('id', 'kind')).toEqual([
        { id: 'p1', kind: 'a' },
        { id: 'p2', kind: 'c' },
      ]);
      await expect(scratch('parents').insert({ id: 'p3', kind: 'z' })).rejects.toThrow();
      await expect(scratch('children').insert({ id: 'c2', parent_id: 'nobody' })).rejects.toThrow();
      expect(await scratch('children').select('id')).toEqual([{ id: 'c1' }]);
    } finally {
      await scratch.destroy();
    }
  });
});
