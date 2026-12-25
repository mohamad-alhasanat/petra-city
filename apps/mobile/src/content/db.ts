// The content on the phone (task 2.2): an expo-sqlite database filled from the content pack. The app reads only this
// while touring; it never calls the API or the server's database (CLAUDE.md → Architecture).
import { openDatabaseAsync } from 'expo-sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { PLAN_VERSION } from '@petra-city/shared';
import type { Plan } from '@petra-city/shared';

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
CREATE TABLE IF NOT EXISTS favourites (
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  added_at TEXT NOT NULL,
  PRIMARY KEY (kind, id)
);
CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY NOT NULL,
  plan TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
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

export type ContentKind =
  | 'places'
  | 'events'
  | 'activities'
  | 'amenities'
  | 'offers'
  | 'alerts'
  | 'trails'
  /** High ground marked on the dashboard's Safe points page (Q139): the map's Safe points layer. */
  | 'safe_points'
  | 'closures'
  | 'media'
  /** The choice lists' words (Q88). */
  | 'options'
  /** The app's visuals set in the dashboard: slot → photo. */
  | 'visuals'
  /** The providers' calendars (B2): a listing's days sold out or not operating. */
  | 'availability'
  /** The providers' approved business profiles (B3): the "Hosted by" card and their page. */
  | 'hosts'
  /** Visitors' reviews of providers' listings (D1): each listing's numbers and newest reviews. */
  | 'reviews'
  /** The Petra City order's parts of each listing on the five provider pages (Stage F1, Q170). */
  | 'ranking'
  /** Petra City's settings the app reads (Stage F8): the pin stays' distances are measured from (Q228). */
  | 'settings'
  /** The new Driver's shared departures still to leave (Stage H3), by listing: seats left are read live. */
  | 'departures';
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

/** Favourites stay on the phone only (no visitor accounts: SCOPE.md). */
export async function isFavourite(db: ContentDb, kind: ContentKind, id: string): Promise<boolean> {
  return Boolean(await db.getFirstAsync('SELECT 1 AS yes FROM favourites WHERE kind = ? AND id = ?', kind, id));
}

export async function setFavourite(db: ContentDb, kind: ContentKind, id: string, on: boolean): Promise<void> {
  if (on) {
    await db.runAsync(
      'INSERT OR IGNORE INTO favourites (kind, id, added_at) VALUES (?, ?, ?)',
      kind,
      id,
      new Date().toISOString(),
    );
  } else {
    await db.runAsync('DELETE FROM favourites WHERE kind = ? AND id = ?', kind, id);
  }
}

export interface Favourite {
  readonly kind: ContentKind;
  readonly id: string;
  /** Null when the record is no longer in the app. */
  readonly title: string | null;
}

export async function listFavourites(db: ContentDb): Promise<Favourite[]> {
  const rows = await db.getAllAsync<{ kind: ContentKind; id: string; title: string | null }>(
    `SELECT f.kind, f.id, r.title FROM favourites f
     LEFT JOIN records r ON r.kind = f.kind AND r.id = f.id ORDER BY f.added_at DESC`,
  );
  return rows;
}

/**
 * A trip plan (Stage G1): made on this phone and kept here (Q285: a draft never leaves the phone; anyone can plan
 * without an account, Q280). A plan made by an older app (another PLAN_VERSION) is not shown.
 */
export interface SavedTrip {
  readonly id: string;
  readonly plan: Plan;
  readonly created_at: string;
  readonly updated_at: string;
}

const tripOf = (row: { id: string; plan: string; created_at: string; updated_at: string }): SavedTrip | null => {
  try {
    const plan = JSON.parse(row.plan) as Plan;
    return plan.version === PLAN_VERSION
      ? { id: row.id, plan, created_at: row.created_at, updated_at: row.updated_at }
      : null;
  } catch {
    return null;
  }
};

/** The plans on this phone, the newest first. */
export async function listTrips(db: ContentDb): Promise<SavedTrip[]> {
  const rows = await db.getAllAsync<{ id: string; plan: string; created_at: string; updated_at: string }>(
    'SELECT id, plan, created_at, updated_at FROM trips ORDER BY created_at DESC',
  );
  return rows.flatMap((row) => tripOf(row) ?? []);
}

export async function getTrip(db: ContentDb, id: string): Promise<SavedTrip | null> {
  const row = await db.getFirstAsync<{ id: string; plan: string; created_at: string; updated_at: string }>(
    'SELECT id, plan, created_at, updated_at FROM trips WHERE id = ?',
    id,
  );
  return row ? tripOf(row) : null;
}

/** Saves a plan (a new one, or a change to one: it keeps when it was first made). */
export async function saveTrip(db: ContentDb, id: string, plan: Plan): Promise<void> {
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO trips (id, plan, created_at, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET plan = excluded.plan, updated_at = excluded.updated_at`,
    id,
    JSON.stringify(plan),
    now,
    now,
  );
}

/** Deletes a plan from this phone (the visitor asked, and confirmed). */
export async function deleteTrip(db: ContentDb, id: string): Promise<void> {
  await db.runAsync('DELETE FROM trips WHERE id = ?', id);
}

export interface SearchHit {
  readonly kind: ContentKind;
  readonly id: string;
  readonly title: string;
  /** The record, for its photo and its line under the name (Stage F1: search with photos). */
  readonly record: ContentRecord;
}

/** Offline search over names, summaries and descriptions (task 2.6). */
export async function searchRecords(db: ContentDb, query: string): Promise<SearchHit[]> {
  const q = `%${query.trim().replace(/[%_]/g, '')}%`;
  if (q === '%%') return [];
  const rows = await db.getAllAsync<{ kind: ContentKind; id: string; title: string; data: string }>(
    `SELECT kind, id, title, data FROM records
     WHERE kind IN ('places', 'trails', 'events', 'activities', 'amenities')
       AND (title LIKE ? OR json_extract(data, '$.summary.en') LIKE ? OR json_extract(data, '$.description.en') LIKE ?
            OR json_extract(data, '$.notes.en') LIKE ?)
     ORDER BY CASE WHEN title LIKE ? THEN 0 ELSE 1 END, title
     LIMIT 60`,
    q,
    q,
    q,
    q,
    q,
  );
  return rows.map((r) => ({ kind: r.kind, id: r.id, title: r.title, record: JSON.parse(r.data) as ContentRecord }));
}

/** Photos and recordings in the content that are not on the phone yet (task 3.5: download everything). */
export async function missingMedia(db: ContentDb): Promise<{ readonly id: string; readonly bytes: number }[]> {
  return db.getAllAsync<{ id: string; bytes: number }>(
    'SELECT id, bytes FROM media WHERE file IS NULL ORDER BY kind, id',
  );
}
