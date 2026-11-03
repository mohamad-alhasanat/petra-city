import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import type { DatabaseStatus } from './app.ts';
import { readConfig } from './config.ts';

let server: Server | undefined;

async function start(status: DatabaseStatus): Promise<string> {
  const app = createApp({ checkDatabase: async () => status, version: 'test' });
  server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

afterEach(async () => {
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  server = undefined;
});

describe('GET /api/health', () => {
  it('is ok without a database configured', async () => {
    const base = await start('not_configured');
    const res = await fetch(`${base}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'ok', database: 'not_configured', version: 'test' });
  });

  it('also answers without the /api prefix (cPanel may strip it)', async () => {
    const base = await start('ok');
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'ok', database: 'ok' });
  });

  it('returns 503 when the database does not answer', async () => {
    const base = await start('error');
    const res = await fetch(`${base}/api/health`);
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ status: 'degraded', database: 'error' });
  });

  it('reports the schema, and is degraded when a migration failed', async () => {
    const app = createApp({
      checkDatabase: async () => 'ok',
      version: 'test',
      schemaStatus: async () => ({ status: 'error', latest: null, applied: [], error: 'boom' }),
    });
    server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const res = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/health`);
    expect(res.status).toBe(503);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ status: 'degraded', database: 'ok', schema: 'error', migration: null });
    expect(JSON.stringify(body)).not.toContain('boom');
  });

  it('returns JSON 404 for unknown routes and hides the framework header', async () => {
    const base = await start('ok');
    const res = await fetch(`${base}/api/nope`);
    expect(res.status).toBe(404);
    expect(res.headers.get('x-powered-by')).toBeNull();
    expect(await res.json()).toEqual({ error: 'not_found' });
  });
});

describe('readConfig', () => {
  it('has no database until name, user and password are all set', () => {
    expect(readConfig({ DATABASE_NAME: 'db', DATABASE_USER: 'u' }).database).toBeNull();
    expect(readConfig({ DATABASE_NAME: 'db', DATABASE_USER: 'u', DATABASE_PASSWORD: 'p' }).database).toEqual({
      host: 'localhost',
      port: 3306,
      database: 'db',
      user: 'u',
      password: 'p',
    });
  });

  it('uses the MySQL socket when DATABASE_SOCKET is set (cPanel users exist only for localhost)', () => {
    const config = readConfig({
      DATABASE_NAME: 'db',
      DATABASE_USER: 'u',
      DATABASE_PASSWORD: 'p',
      DATABASE_SOCKET: '/var/lib/mysql/mysql.sock',
    });
    expect(config.database?.socketPath).toBe('/var/lib/mysql/mysql.sock');
  });
});
