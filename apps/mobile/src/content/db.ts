// The content on the phone (task 2.2): an expo-sqlite database filled from the content pack. The app reads only this
// while touring; it never calls the API or the server's database (CLAUDE.md → Architecture).
import { openDatabaseAsync } from 'expo-sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';

export type ContentDb = SQLiteDatabase;

const SCHEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS files (name TEXT PRIMARY KEY NOT NULL, sha256 TEXT NOT NULL, version INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS records (
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (kind, id)
);
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  url TEXT NOT NULL,
  file TEXT
);
`;

export async function openContentDb(): Promise<ContentDb> {
  const db = await openDatabaseAsync('content.db');
  await db.execAsync(SCHEMA);
  return db;
}

export async function getMeta(db: ContentDb, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setMeta(db: ContentDb, key: string, value: string): Promise<void> {
  await db.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', key, value);
}

export type ContentKind = 'places' | 'events' | 'activities' | 'amenities' | 'alerts' | 'trails' | 'closures' | 'media';
export type ContentRecord = Readonly<Record<string, unknown>> & { readonly id: string };

export async function listRecords(db: ContentDb, kind: ContentKind): Promise<ContentRecord[]> {
  const rows = await db.getAllAsync<{ data: string }>('SELECT data FROM records WHERE kind = ? ORDER BY title', kind);
  return rows.map((r) => JSON.parse(r.data) as ContentRecord);
}

export async function getRecord(db: ContentDb, kind: ContentKind, id: string): Promise<ContentRecord | null> {
  const row = await db.getFirstAsync<{ data: string }>('SELECT data FROM records WHERE kind = ? AND id = ?', kind, id);
  return row ? (JSON.parse(row.data) as ContentRecord) : null;
}

export async function countRecords(db: ContentDb): Promise<Record<string, number>> {
  const rows = await db.getAllAsync<{ kind: string; n: number }>(
    'SELECT kind, COUNT(*) AS n FROM records GROUP BY kind',
  );
  return Object.fromEntries(rows.map((r) => [r.kind, r.n]));
}

/** Where a photo is on the phone, or null while it is not downloaded. */
export async function mediaFile(db: ContentDb, id: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ file: string | null }>('SELECT file FROM media WHERE id = ?', id);
  return row?.file ?? null;
}
