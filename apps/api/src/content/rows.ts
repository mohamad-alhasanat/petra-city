// Database rows ⇄ the records the API sends. The column kinds come from the shared schema of each table,
// so a new column needs no change here.
//
// MySQL (mysql2) returns JSON columns parsed and booleans as 0/1; SQLite returns JSON as text. Times are
// stored as UTC text (time.ts) and sent as ISO 8601.
import { TABLES } from '@petra-city/shared';
import type { TableName } from '@petra-city/shared';
import { fromDbTime, toDbTime } from '../time.ts';

type ColumnKind = 'json' | 'bool' | 'datetime' | 'plain';

const JSON_TYPES = new Set(['object', 'record', 'union', 'array', 'tuple', 'unknown']);

function kindOf(field: unknown): ColumnKind {
  const def = (field as { def?: { type?: string; innerType?: unknown; format?: string } }).def;
  if (!def?.type) return 'plain';
  if (def.type === 'nullable' || def.type === 'optional') return kindOf(def.innerType);
  if (JSON_TYPES.has(def.type)) return 'json';
  if (def.type === 'boolean') return 'bool';
  if (def.type === 'string' && def.format === 'datetime') return 'datetime';
  return 'plain';
}

const kindsCache = new Map<TableName, Map<string, ColumnKind>>();

function columnKinds(table: TableName): Map<string, ColumnKind> {
  let kinds = kindsCache.get(table);
  if (!kinds) {
    const shape = TABLES[table].schema.shape as Record<string, unknown>;
    kinds = new Map(Object.entries(shape).map(([column, field]) => [column, kindOf(field)]));
    kindsCache.set(table, kinds);
  }
  return kinds;
}

export const parseJson = (value: unknown): unknown => (typeof value === 'string' ? JSON.parse(value) : value);

/** A database row as the API sends it. Columns outside the shared schema (password_hash) are left out. */
export function fromRow<T>(table: TableName, row: Readonly<Record<string, unknown>>): T {
  const record: Record<string, unknown> = {};
  for (const [column, kind] of columnKinds(table)) {
    const value = row[column];
    if (value === null || value === undefined) {
      record[column] = null;
    } else if (kind === 'json') {
      record[column] = parseJson(value);
    } else if (kind === 'bool') {
      record[column] = Boolean(value);
    } else if (kind === 'datetime') {
      record[column] = fromDbTime(String(value));
    } else {
      record[column] = value;
    }
  }
  return record as T;
}

/** API values in the database's form, for an insert or update of these columns. */
export function toRow(table: TableName, values: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const kinds = columnKinds(table);
  const row: Record<string, unknown> = {};
  for (const [column, value] of Object.entries(values)) {
    const kind = kinds.get(column) ?? 'plain';
    if (value === null || value === undefined) row[column] = null;
    else if (kind === 'json') row[column] = JSON.stringify(value);
    else if (kind === 'datetime') row[column] = toDbTime(new Date(String(value)));
    else row[column] = value;
  }
  return row;
}

/** True when the column holds a time (ISO in the API). */
export const isTimeColumn = (table: TableName, column: string) => columnKinds(table).get(column) === 'datetime';

/** JSON with sorted keys: two values are the same when this text is the same (MySQL reorders JSON keys). */
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v !== null && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
      : v,
  );
}
