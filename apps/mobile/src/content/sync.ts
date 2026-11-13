// Getting the latest content (task 2.2): when online, read content/manifest.json and download only what changed into
// the phone's database; photos are saved by fingerprint. Offline, or if anything fails, the phone keeps what it has.
import { Directory, File, Paths } from 'expo-file-system';
import type { PackManifest } from '@petra-city/shared';
import { manifestUrl } from '../config';
import type { ContentDb } from './db';
import { setMeta } from './db';
import { isManifest, mediaFileName, planSync, recordsOf } from './plan';
import type { LocalState } from './plan';

export type SyncResult =
  | { readonly state: 'updated'; readonly version: number; readonly files: number; readonly photos: number }
  | { readonly state: 'current'; readonly version: number }
  | { readonly state: 'offline' }
  | { readonly state: 'app_too_old' }
  | { readonly state: 'failed'; readonly message: string };

export interface SyncProgress {
  readonly done: number;
  readonly total: number;
}

const mediaDir = () => new Directory(Paths.document, 'media');

async function localState(db: ContentDb): Promise<LocalState> {
  const files = await db.getAllAsync<{ name: string; sha256: string }>('SELECT name, sha256 FROM files');
  const media = await db.getAllAsync<{ id: string; sha256: string; file: string | null }>(
    'SELECT id, sha256, file FROM media',
  );
  return {
    files: Object.fromEntries(files.map((f) => [f.name, f.sha256])),
    media: Object.fromEntries(
      media.map((m) => [m.id, { sha256: m.sha256, downloaded: Boolean(m.file && new File(m.file).exists) }]),
    ),
  };
}

const titleOf = (record: Record<string, unknown>): string => {
  const text = (record.name ?? record.title) as { en?: string } | null | undefined;
  return text?.en ?? '';
};

/** Downloads one photo or recording now (audio is downloaded only when the visitor asks: CLAUDE.md). */
export async function downloadMediaFile(db: ContentDb, id: string): Promise<string> {
  const m = await db.getFirstAsync<{ sha256: string; url: string; file: string | null }>(
    'SELECT sha256, url, file FROM media WHERE id = ?',
    id,
  );
  if (!m) throw new Error('This file is not in the content.');
  if (m.file && new File(m.file).exists) return m.file;
  const dir = mediaDir();
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const target = new File(dir, mediaFileName(m));
  if (!target.exists) await File.downloadFileAsync(m.url, target);
  await db.runAsync('UPDATE media SET file = ? WHERE id = ?', target.uri, id);
  return target.uri;
}

/** Downloads what changed. Never throws: the result says what happened. */
export async function syncContent(db: ContentDb, onProgress?: (p: SyncProgress) => void): Promise<SyncResult> {
  let body: unknown;
  try {
    const res = await fetch(manifestUrl, { headers: { 'cache-control': 'no-cache' } });
    if (!res.ok) return { state: 'failed', message: `The content list answered ${res.status}.` };
    body = await res.json().catch(() => null);
  } catch {
    return { state: 'offline' };
  }
  // Something other than the content list answered (a web page, bot protection): the phone keeps what it has.
  if (!isManifest(body)) return { state: 'failed', message: 'The content list could not be read.' };
  const manifest: PackManifest = body;
  try {
    const plan = planSync(await localState(db), manifest);
    if (plan.tooNew) return { state: 'app_too_old' };
    const total = plan.files.length + plan.download.length;
    let done = 0;
    onProgress?.({ done, total });

    for (const entry of plan.files) {
      const res = await fetch(entry.url);
      if (!res.ok) throw new Error(`${entry.name} answered ${res.status}.`);
      // Checked before anything of this kind is replaced: a reply that is not the file changes nothing.
      const records = recordsOf(entry.name, await res.json().catch(() => null));
      if (!records) throw new Error(`${entry.name} could not be read.`);
      await db.withTransactionAsync(async () => {
        await db.runAsync('DELETE FROM records WHERE kind = ?', entry.name);
        for (const record of records) {
          await db.runAsync(
            'INSERT INTO records (kind, id, title, data) VALUES (?, ?, ?, ?)',
            entry.name,
            String(record.id),
            titleOf(record),
            JSON.stringify(record),
          );
        }
        await db.runAsync(
          'INSERT OR REPLACE INTO files (name, sha256, version) VALUES (?, ?, ?)',
          entry.name,
          entry.sha256,
          manifest.version,
        );
      });
      onProgress?.({ done: ++done, total });
    }

    // Every photo and recording the content uses is listed; photos are downloaded now, audio when asked for.
    for (const m of manifest.media) {
      await db.runAsync(
        `INSERT INTO media (id, kind, sha256, mime, bytes, url, file) VALUES (?, ?, ?, ?, ?, ?, NULL)
         ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, mime = excluded.mime, bytes = excluded.bytes,
           url = excluded.url, file = CASE WHEN media.sha256 = excluded.sha256 THEN media.file ELSE NULL END,
           sha256 = excluded.sha256`,
        m.id,
        m.kind,
        m.sha256,
        m.mime,
        m.bytes,
        m.url,
      );
    }
    const dir = mediaDir();
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    let photos = 0;
    for (const m of plan.download) {
      const target = new File(dir, mediaFileName(m));
      if (!target.exists) await File.downloadFileAsync(m.url, target);
      await db.runAsync('UPDATE media SET file = ? WHERE id = ?', target.uri, m.id);
      photos++;
      onProgress?.({ done: ++done, total });
    }
    for (const id of plan.remove) {
      const row = await db.getFirstAsync<{ file: string | null }>('SELECT file FROM media WHERE id = ?', id);
      if (row?.file) {
        const old = new File(row.file);
        if (old.exists) old.delete();
      }
      await db.runAsync('DELETE FROM media WHERE id = ?', id);
    }

    await setMeta(db, 'version', String(manifest.version));
    await setMeta(db, 'built_at', manifest.built_at);
    await setMeta(db, 'checked_at', new Date().toISOString());
    return total === 0
      ? { state: 'current', version: manifest.version }
      : { state: 'updated', version: manifest.version, files: plan.files.length, photos };
  } catch (error) {
    return { state: 'failed', message: error instanceof Error ? error.message : String(error) };
  }
}
