// Test helpers: an API on an in-memory database, a minimal browser, and the owner and editor accounts.
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type { Knex } from 'knex';
import type { ElevationGrid } from '@petra-city/shared';
import { expect } from 'vitest';
import { createApp } from '../app.ts';
import { SESSION_COOKIE } from '../auth/sessions.ts';
import { runMigrations } from '../migrate.ts';
import { createSqliteDatabase } from './sqlite.ts';

// Test values only (local in-memory database).
export const SETUP_CODE = 'test-setup-code-123';
export const OWNER = { name: 'Owner Test', email: 'Owner@Example.test', password: 'owner-test-password-1' };
export const EDITOR = { name: 'Editor Test', email: 'editor@example.test', password: 'editor-test-password-1' };

export interface Reply {
  status: number;
  body: Record<string, unknown> | null;
  headers: Headers;
  setCookie: string[];
}

/** A minimal browser: keeps the session cookie between requests. */
export class Browser {
  cookie: string | null = null;
  readonly base: string;
  constructor(base: string) {
    this.base = base;
  }

  async send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply> {
    const res = await fetch(`${this.base}/api${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = res.headers.getSetCookie();
    for (const header of setCookie) {
      const [pair = ''] = header.split(';');
      const [name, value] = pair.split('=');
      if (name === SESSION_COOKIE) this.cookie = value ? `${SESSION_COOKIE}=${value}` : null;
    }
    const text = await res.text();
    return {
      status: res.status,
      body: text ? (JSON.parse(text) as Record<string, unknown>) : null,
      headers: res.headers,
      setCookie,
    };
  }
  get = (path: string) => this.send('GET', path);
  post = (path: string, body: unknown = {}) => this.send('POST', path, body);
}

export interface TestApi {
  db: Knex;
  browser: () => Browser;
  advance: (ms: number) => void;
}

const servers: { server: Server; db: Knex }[] = [];

export async function startApi({
  setupCode = SETUP_CODE as string | null,
  elevation = null as ElevationGrid | null,
} = {}): Promise<TestApi> {
  const db = createSqliteDatabase();
  await runMigrations(db);
  let clock = new Date('2026-11-03T10:00:00.000Z');
  const app = createApp({
    checkDatabase: async () => 'ok',
    version: 'test',
    schemaStatus: async () => ({ status: 'ok', latest: '004_published_copy', applied: [] }),
    db,
    auth: { setupCode, cookieSecure: true, bcryptCost: 4 },
    now: () => clock,
    elevation,
  });
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  servers.push({ server, db });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    db,
    browser: () => new Browser(base),
    advance: (ms) => {
      clock = new Date(clock.getTime() + ms);
    },
  };
}

/** Stops every API started by startApi (call in afterEach). */
export async function stopApis() {
  for (const { server, db } of servers.splice(0)) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.destroy();
  }
}

/** Creates the owner through the setup page; returns the owner's browser. */
export async function setUpOwner(api: TestApi): Promise<Browser> {
  const owner = api.browser();
  const res = await owner.post('/auth/setup', { setup_code: SETUP_CODE, ...OWNER });
  expect(res.status).toBe(201);
  return owner;
}

/** The owner invites the editor; the editor accepts. Returns the editor's browser and user id. */
export async function addEditor(api: TestApi, owner: Browser): Promise<{ editor: Browser; id: string }> {
  const invite = await owner.post('/users/invite', { name: EDITOR.name, email: EDITOR.email });
  expect(invite.status).toBe(201);
  const editor = api.browser();
  const accepted = await editor.post('/auth/invitation/accept', {
    token: invite.body?.token,
    name: EDITOR.name,
    password: EDITOR.password,
  });
  expect(accepted.status).toBe(201);
  return { editor, id: (accepted.body?.user as { id: string }).id };
}
