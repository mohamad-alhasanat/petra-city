import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertValidKey, createLocalStorage, createS3Storage, joinUrl, migrateStorage } from './index.ts';
import type { Storage } from './index.ts';

const BASE_URL = 'https://cdn.example.test/content';

/** A tiny in-memory S3 server: enough of the API (PUT, GET, HEAD, DELETE, ListObjectsV2) to test the driver. */
function fakeS3(): Promise<{ server: Server; endpoint: string }> {
  const objects = new Map<string, Buffer>();
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const [, bucket, ...rest] = url.pathname.split('/');
    const key = rest.map(decodeURIComponent).join('/');
    if (bucket !== 'petra' || !req.headers.authorization?.startsWith('AWS4-HMAC-SHA256')) {
      res.writeHead(403).end();
      return;
    }
    if (req.method === 'PUT') {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        objects.set(key, Buffer.concat(chunks));
        res.writeHead(200).end();
      });
      return;
    }
    if (!key && url.searchParams.get('list-type') === '2') {
      const prefix = url.searchParams.get('prefix') ?? '';
      const items = [...objects].filter(([k]) => k.startsWith(prefix));
      const body = `<ListBucketResult><IsTruncated>false</IsTruncated>${items
        .map(([k, v]) => `<Contents><Key>${k.replace(/&/g, '&amp;')}</Key><Size>${v.length}</Size></Contents>`)
        .join('')}</ListBucketResult>`;
      res.writeHead(200, { 'content-type': 'application/xml' }).end(body);
      return;
    }
    const value = objects.get(key);
    if (req.method === 'DELETE') {
      objects.delete(key);
      res.writeHead(204).end();
    } else if (!value) {
      res.writeHead(404).end();
    } else if (req.method === 'HEAD') {
      res.writeHead(200, { 'content-length': value.length }).end();
    } else {
      res.writeHead(200).end(value);
    }
  });
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () =>
      resolve({ server, endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }),
    ),
  );
}

let tempDir = '';
let s3Server: Server | undefined;
const drivers: Record<string, () => Storage> = {};

beforeAll(async () => {
  tempDir = await mkdtemp(join(tmpdir(), 'petra-storage-'));
  const { server, endpoint } = await fakeS3();
  s3Server = server;
  drivers.local = () => createLocalStorage({ root: tempDir, baseUrl: BASE_URL });
  drivers.s3 = () =>
    createS3Storage({
      endpoint,
      bucket: 'petra',
      region: 'auto',
      accessKeyId: 'test-key',
      secretAccessKey: 'test-secret',
      baseUrl: BASE_URL,
    });
});

afterAll(async () => {
  await rm(tempDir, { recursive: true, force: true });
  await new Promise<void>((resolve) => (s3Server ? s3Server.close(() => resolve()) : resolve()));
});

describe.each(['local', 's3'])('%s driver (same contract)', (name) => {
  const storage = () => {
    const make = drivers[name];
    if (!make) throw new Error(`driver ${name} not set up`);
    return make();
  };

  it('puts, gets, stats and lists files', async () => {
    const s = storage();
    await s.put('content/v1/content.json', '{"ok":true}', 'application/json');
    await s.put('content/v1/images/a-b.webp', new Uint8Array([1, 2, 3]), 'image/webp');
    expect(new TextDecoder().decode((await s.get('content/v1/content.json')) ?? undefined)).toBe('{"ok":true}');
    expect(await s.stat('content/v1/images/a-b.webp')).toEqual({ size: 3 });
    expect(await s.list('content/v1/')).toEqual([
      { key: 'content/v1/content.json', size: 11 },
      { key: 'content/v1/images/a-b.webp', size: 3 },
    ]);
  });

  it('returns null for missing files and deletes idempotently', async () => {
    const s = storage();
    expect(await s.get('content/missing.json')).toBeNull();
    expect(await s.stat('content/missing.json')).toBeNull();
    await s.put('tmp/x.txt', 'x', 'text/plain');
    await s.delete('tmp/x.txt');
    await s.delete('tmp/x.txt');
    expect(await s.get('tmp/x.txt')).toBeNull();
  });

  it('builds URLs from CONTENT_BASE_URL only', () => {
    expect(storage().url('content/v1/images/a-b.webp')).toBe(`${BASE_URL}/content/v1/images/a-b.webp`);
  });

  it('rejects keys that could escape the store', async () => {
    await expect(storage().put('../etc/passwd', 'x', 'text/plain')).rejects.toThrow('Invalid storage key');
  });
});

describe('keys and URLs', () => {
  it('accepts normal keys and rejects unsafe ones', () => {
    expect(() => assertValidKey('content/v1/manifest.json')).not.toThrow();
    for (const bad of ['/abs', 'a/../b', 'a//b', '', 'a/./b', 'back\\slash']) {
      expect(() => assertValidKey(bad)).toThrow();
    }
  });

  it('joins base URLs with or without a trailing slash', () => {
    expect(joinUrl('https://x.test/content/', 'a.json')).toBe('https://x.test/content/a.json');
  });
});

describe('migrateStorage (local -> s3)', () => {
  it('copies everything, verifies sizes, never touches the source, and is safe to re-run', async () => {
    const root = await mkdtemp(join(tmpdir(), 'petra-migrate-'));
    try {
      const local = createLocalStorage({ root, baseUrl: BASE_URL });
      await local.put('content/v9/content.json', '{"v":9}', 'application/json');
      await local.put('content/v9/images/h1.webp', new Uint8Array(1000), 'image/webp');
      const s3 = drivers.s3?.();
      if (!s3) throw new Error('s3 driver not set up');

      const dry = await migrateStorage(local, s3, { dryRun: true });
      expect(dry).toMatchObject({ files: 2, copied: 2, problems: [] });
      expect(await s3.stat('content/v9/content.json')).toBeNull();

      expect(await migrateStorage(local, s3)).toMatchObject({ files: 2, copied: 2, skipped: 0, problems: [] });
      expect(await migrateStorage(local, s3)).toMatchObject({ copied: 0, skipped: 2, problems: [] });
      expect(await local.stat('content/v9/content.json')).toEqual({ size: 7 });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('reports files whose size does not match after the copy', async () => {
    const root = await mkdtemp(join(tmpdir(), 'petra-migrate-'));
    try {
      const local = createLocalStorage({ root, baseUrl: BASE_URL });
      await local.put('content/v8/a.json', '12345', 'application/json');
      const real = drivers.s3?.();
      if (!real) throw new Error('s3 driver not set up');
      // A target that silently truncates uploads.
      const broken: Storage = { ...real, put: (key) => real.put(key, '1', 'application/json') };
      const result = await migrateStorage(local, broken);
      expect(result.problems).toEqual(['content/v8/a.json: source 5, target 1']);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
