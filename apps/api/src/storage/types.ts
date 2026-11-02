/**
 * One storage interface for every file the API keeps (draft media, published images, audio, content packs).
 * Drivers: `local` (a folder on the hosting account, used now) and `s3` (Cloudflare R2 or any S3-compatible store).
 * Keys are relative paths such as `content/v3/content.json`; URLs are always built from CONTENT_BASE_URL.
 */
export interface Storage {
  readonly driver: 'local' | 's3';
  put(key: string, body: Uint8Array | string, contentType: string): Promise<void>;
  /** The file's bytes, or null when it does not exist. */
  get(key: string): Promise<Uint8Array | null>;
  /** Deletes the file; deleting a missing file is not an error. */
  delete(key: string): Promise<void>;
  /** Public URL of the file: CONTENT_BASE_URL + key. */
  url(key: string): string;
  /** Size in bytes, or null when the file does not exist. Used to verify migrations. */
  stat(key: string): Promise<{ size: number } | null>;
  /** Every file under a prefix, with its size. Used to verify migrations and to measure usage. */
  list(prefix?: string): Promise<{ key: string; size: number }[]>;
}

const SAFE_KEY = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;

/** Rejects absolute paths, `..`, empty segments and unusual characters, so a key can never escape the store. */
export function assertValidKey(key: string): void {
  if (!SAFE_KEY.test(key) || key.split('/').some((segment) => segment === '.' || segment === '..')) {
    throw new Error(`Invalid storage key: ${JSON.stringify(key)}`);
  }
}

/** Joins CONTENT_BASE_URL and a key, encoding each path segment. */
export function joinUrl(baseUrl: string, key: string): string {
  assertValidKey(key);
  return `${baseUrl.replace(/\/+$/, '')}/${key.split('/').map(encodeURIComponent).join('/')}`;
}
