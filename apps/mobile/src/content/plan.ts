// What to download (task 2.2): compares what the phone has with the content manifest, so only what changed is fetched
// (CLAUDE.md → Architecture). Pure: no React Native here, so it is unit-tested.
import { PACK_SCHEMA } from '@petra-city/shared';
import type { PackFileEntry, PackManifest, PackMediaEntry } from '@petra-city/shared';

/** What the phone already has: each file's fingerprint, and each photo or recording it keeps. */
export interface LocalState {
  readonly files: Readonly<Record<string, string>>;
  /** Media id → its fingerprint and whether the file is on the phone. */
  readonly media: Readonly<Record<string, { readonly sha256: string; readonly downloaded: boolean }>>;
}

export interface SyncPlan {
  /** The app is too old for this content: it keeps what it has until it is updated. */
  readonly tooNew: boolean;
  readonly files: readonly PackFileEntry[];
  /** Photos to download now. Audio is an optional download (CLAUDE.md), fetched when the visitor asks. */
  readonly download: readonly PackMediaEntry[];
  /** Media the content no longer uses (their files are removed from the phone). */
  readonly remove: readonly string[];
}

export function planSync(local: LocalState, manifest: PackManifest): SyncPlan {
  if (manifest.schema > PACK_SCHEMA) return { tooNew: true, files: [], download: [], remove: [] };
  const files = manifest.files.filter((f) => local.files[f.name] !== f.sha256);
  const download = manifest.media.filter((m) => {
    if (m.kind !== 'image') return false;
    const have = local.media[m.id];
    return !have || !have.downloaded || have.sha256 !== m.sha256;
  });
  const wanted = new Set(manifest.media.map((m) => m.id));
  const remove = Object.keys(local.media).filter((id) => !wanted.has(id));
  return { tooNew: false, files, download, remove };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A content list as the server writes it. Anything else (a web page, or the hosting's bot protection answering
 * "Access denied" with a 200, as on 2026-11-13) is not one, and changes nothing on the phone.
 */
export function isManifest(value: unknown): value is PackManifest {
  return (
    isObject(value) &&
    typeof value.schema === 'number' &&
    typeof value.version === 'number' &&
    typeof value.built_at === 'string' &&
    Array.isArray(value.files) &&
    Array.isArray(value.media)
  );
}

/**
 * The records in a downloaded file, or null when it is not one of the pack's files: then nothing of that kind is
 * replaced on the phone (an empty list would have wiped it).
 */
export function recordsOf(name: string, body: unknown): Record<string, unknown>[] | null {
  if (!isObject(body)) return null;
  // network.json holds the path network as one object; every other file is a list of records.
  if (name === 'network') {
    return Array.isArray(body.nodes) && Array.isArray(body.edges) ? [{ ...body, id: 'network' }] : null;
  }
  if (!Array.isArray(body.records)) return null;
  return body.records.filter(isObject).map((record) => ({ ...record }));
}

/** The file name a photo or recording is kept under on the phone: its fingerprint, so it never needs refreshing. */
export function mediaFileName(entry: Pick<PackMediaEntry, 'sha256' | 'url'>): string {
  const ext = /\.([a-z0-9]+)$/i.exec(entry.url)?.[1]?.toLowerCase() ?? 'bin';
  return `${entry.sha256}.${ext}`;
}
