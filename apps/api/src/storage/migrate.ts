import type { Storage } from './types.ts';

const CONTENT_TYPES: Record<string, string> = {
  json: 'application/json',
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  svg: 'image/svg+xml',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
};

export const contentTypeFor = (key: string): string =>
  CONTENT_TYPES[key.slice(key.lastIndexOf('.') + 1).toLowerCase()] ?? 'application/octet-stream';

export interface MigrationResult {
  readonly files: number;
  readonly bytes: number;
  readonly copied: number;
  readonly skipped: number;
  /** Files missing in the target, or with a different size, after the copy. Empty means safe to switch. */
  readonly problems: string[];
}

/**
 * Copies every file from `source` to `target` (skipping files already there with the same size),
 * then verifies that every source file exists in the target with the same size. Never deletes anything.
 */
export async function migrateStorage(
  source: Storage,
  target: Storage,
  { dryRun = false }: { dryRun?: boolean } = {},
): Promise<MigrationResult> {
  const files = await source.list();
  let copied = 0;
  let skipped = 0;
  for (const file of files) {
    const existing = await target.stat(file.key);
    if (existing?.size === file.size) {
      skipped += 1;
      continue;
    }
    if (!dryRun) {
      const body = await source.get(file.key);
      if (!body) throw new Error(`${file.key} disappeared during the copy`);
      await target.put(file.key, body, contentTypeFor(file.key));
    }
    copied += 1;
  }
  const bytes = files.reduce((sum, f) => sum + f.size, 0);
  if (dryRun) return { files: files.length, bytes, copied, skipped, problems: [] };

  const remote = new Map((await target.list()).map((f) => [f.key, f.size]));
  const problems = files
    .filter((f) => remote.get(f.key) !== f.size)
    .map((f) => `${f.key}: source ${f.size}, target ${remote.get(f.key) ?? 'missing'}`);
  return { files: files.length, bytes, copied, skipped, problems };
}
