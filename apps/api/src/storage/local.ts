import { mkdir, readFile, readdir, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import type { Storage } from './types.ts';
import { assertValidKey, joinUrl } from './types.ts';

const isMissing = (error: unknown): boolean => (error as NodeJS.ErrnoException)?.code === 'ENOENT';

/** Files in a folder on the hosting account. */
export function createLocalStorage({ root, baseUrl }: { root: string; baseUrl: string }): Storage {
  const pathOf = (key: string): string => {
    assertValidKey(key);
    return join(root, ...key.split('/'));
  };

  async function walk(dir: string): Promise<{ key: string; size: number }[]> {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    }
    const files: { key: string; size: number }[] = [];
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) files.push(...(await walk(full)));
      else if (entry.isFile() && !entry.name.endsWith('.tmp')) {
        files.push({ key: relative(root, full).split(sep).join('/'), size: (await stat(full)).size });
      }
    }
    return files;
  }

  return {
    driver: 'local',
    async put(key, body) {
      const path = pathOf(key);
      await mkdir(dirname(path), { recursive: true });
      // Write to a temporary file first, so readers never see a half-written file.
      const temp = `${path}.${process.pid}.${Date.now()}.tmp`;
      await writeFile(temp, body);
      await rename(temp, path);
    },
    async get(key) {
      try {
        return new Uint8Array(await readFile(pathOf(key)));
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    },
    async delete(key) {
      const path = pathOf(key);
      await rm(path, { force: true });
      // Folders left empty go too (a deleted content version leaves nothing behind); a folder with files stays.
      const top = resolve(root);
      for (let dir = resolve(dirname(path)); dir.startsWith(top + sep); dir = dirname(dir)) {
        try {
          await rmdir(dir);
        } catch {
          break;
        }
      }
    },
    url: (key) => joinUrl(baseUrl, key),
    async stat(key) {
      try {
        const info = await stat(pathOf(key));
        return info.isFile() ? { size: info.size } : null;
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    },
    async list(prefix = '') {
      const files = await walk(root);
      return files.filter((f) => f.key.startsWith(prefix)).sort((a, b) => a.key.localeCompare(b.key));
    },
  };
}
