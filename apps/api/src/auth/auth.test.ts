import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type { Knex } from 'knex';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import { runMigrations } from '../migrate.ts';
import { createSqliteDatabase } from '../testing/sqlite.ts';
import { LIMITS, LIMIT_WINDOW_MS } from './rate-limit.ts';
import { INVITATION_TTL_MS } from './routes.ts';
import { SESSION_COOKIE, SESSION_IDLE_MS, SESSION_MAX_MS } from './sessions.ts';

// Test values only (local in-memory database).
const SETUP_CODE = 'test-setup-code-123';
const OWNER = { name: 'Owner Test', email: 'Owner@Example.test', password: 'owner-test-password-1' };
const EDITOR = { name: 'Editor Test', email: 'editor@example.test', password: 'editor-test-password-1' };

interface Reply {
  status: number;
  body: Record<string, unknown> | null;
  headers: Headers;
  setCookie: string[];
}

/** A minimal browser: keeps the session cookie between requests. */
class Browser {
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

interface TestApi {
  db: Knex;
  browser: () => Browser;
  advance: (ms: number) => void;
}

const servers: { server: Server; db: Knex }[] = [];

async function startApi({ setupCode = SETUP_CODE as string | null } = {}): Promise<TestApi> {
  const db = createSqliteDatabase();
  await runMigrations(db);
  let clock = new Date('2026-11-03T10:00:00.000Z');
  const app = createApp({
    checkDatabase: async () => 'ok',
    version: 'test',
    schemaStatus: async () => ({ status: 'ok', latest: '003_operations', applied: [] }),
    db,
    auth: { setupCode, cookieSecure: true, bcryptCost: 4 },
    now: () => clock,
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

afterEach(async () => {
  for (const { server, db } of servers.splice(0)) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.destroy();
  }
});

/** Creates the owner through the setup page; returns the owner's browser. */
async function setUpOwner(api: TestApi): Promise<Browser> {
  const owner = api.browser();
  const res = await owner.post('/auth/setup', { setup_code: SETUP_CODE, ...OWNER });
  expect(res.status).toBe(201);
  return owner;
}

/** The owner invites the editor; the editor accepts. Returns the editor's browser and user id. */
async function addEditor(api: TestApi, owner: Browser): Promise<{ editor: Browser; id: string }> {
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

describe('first setup', () => {
  it('is required while no account exists, and needs SETUP_CODE', async () => {
    const api = await startApi({ setupCode: null });
    const status = await api.browser().get('/auth/status');
    expect(status.body).toEqual({ setup_required: true, setup_enabled: false, user: null });
    const res = await api.browser().post('/auth/setup', { setup_code: 'anything-long-enough', ...OWNER });
    expect(res).toMatchObject({ status: 403, body: { error: 'setup_disabled' } });
  });

  it('refuses a setup code shorter than 12 characters', async () => {
    const api = await startApi({ setupCode: 'short' });
    expect((await api.browser().get('/auth/status')).body).toMatchObject({ setup_enabled: false });
  });

  it('refuses a wrong code, and limits tries from one address', async () => {
    const api = await startApi();
    const browser = api.browser();
    const wrong = await browser.post('/auth/setup', { ...OWNER, setup_code: 'wrong-code-wrong-code' });
    expect(wrong).toMatchObject({ status: 403, body: { error: 'invalid_setup_code' } });
    for (let i = 1; i < LIMITS.ip; i++) await browser.post('/auth/setup', { ...OWNER, setup_code: `wrong-${i}` });
    const limited = await browser.post('/auth/setup', { setup_code: SETUP_CODE, ...OWNER });
    expect(limited).toMatchObject({ status: 429, body: { error: 'too_many_attempts' } });
    expect(limited.headers.get('retry-after')).toBe(String(LIMIT_WINDOW_MS / 1000));
  });

  it('creates the owner, signs them in with a secure cookie, then closes for good', async () => {
    const api = await startApi();
    const owner = api.browser();
    const res = await owner.post('/auth/setup', { setup_code: SETUP_CODE, ...OWNER });
    expect(res.status).toBe(201);
    expect(res.body?.user).toMatchObject({
      name: OWNER.name,
      email: 'owner@example.test',
      role: 'owner',
      status: 'active',
    });
    const cookie = res.setCookie.find((c) => c.startsWith(`${SESSION_COOKIE}=`)) ?? '';
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api/i);

    expect((await owner.get('/auth/status')).body).toMatchObject({ setup_required: false, user: { role: 'owner' } });
    const again = await api.browser().post('/auth/setup', { setup_code: SETUP_CODE, ...EDITOR });
    expect(again).toMatchObject({ status: 409, body: { error: 'setup_closed' } });
    const audit = await api.db('audit_log').select('action');
    expect(audit.map((a: { action: string }) => a.action)).toContain('user.setup_owner');
  });

  it('refuses a short password', async () => {
    const api = await startApi();
    const res = await api.browser().post('/auth/setup', { setup_code: SETUP_CODE, ...OWNER, password: 'tiny-pw' });
    expect(res).toMatchObject({ status: 400, body: { error: 'invalid_request' } });
    expect(JSON.stringify(res.body)).toContain('password_too_short');
    expect(JSON.stringify(res.body)).not.toContain('tiny-pw'); // the submitted value is never echoed
  });
});

describe('sign in', () => {
  it('accepts the right password (email in any case) and signs out', async () => {
    const api = await startApi();
    await setUpOwner(api);
    const browser = api.browser();
    const res = await browser.post('/auth/login', { email: 'OWNER@example.test', password: OWNER.password });
    expect(res).toMatchObject({ status: 200, body: { user: { email: 'owner@example.test' } } });
    expect((await browser.get('/auth/me')).status).toBe(200);
    expect((await browser.post('/auth/logout')).status).toBe(204);
    expect(browser.cookie).toBeNull();
    expect((await browser.get('/auth/me')).body).toEqual({ error: 'not_signed_in' });
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const api = await startApi();
    await setUpOwner(api);
    const wrongPassword = await api.browser().post('/auth/login', { email: OWNER.email, password: 'not-the-password' });
    const unknownEmail = await api
      .browser()
      .post('/auth/login', { email: 'nobody@example.test', password: OWNER.password });
    expect(wrongPassword).toMatchObject({ status: 401, body: { error: 'invalid_credentials' } });
    expect(unknownEmail).toMatchObject({ status: 401, body: { error: 'invalid_credentials' } });
  });

  it('stops guessing after 5 failures, and lets the owner back in 15 minutes later', async () => {
    const api = await startApi();
    await setUpOwner(api);
    const browser = api.browser();
    for (let i = 0; i < LIMITS.accountAndIp; i++) {
      expect((await browser.post('/auth/login', { email: OWNER.email, password: `guess-${i}` })).status).toBe(401);
    }
    const limited = await browser.post('/auth/login', { email: OWNER.email, password: OWNER.password });
    expect(limited).toMatchObject({ status: 429, body: { error: 'too_many_attempts', retry_after_s: 900 } });
    api.advance(LIMIT_WINDOW_MS + 1000);
    expect((await browser.post('/auth/login', { email: OWNER.email, password: OWNER.password })).status).toBe(200);
  });

  it('ends a session after 7 days unused, and after 30 days in any case', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    api.advance(SESSION_IDLE_MS + 1000);
    expect((await owner.get('/auth/me')).status).toBe(401);

    const browser = api.browser();
    await browser.post('/auth/login', { email: OWNER.email, password: OWNER.password });
    for (let day = 0; day < 31; day++) {
      api.advance(24 * 60 * 60 * 1000);
      const res = await browser.get('/auth/me');
      if ((day + 1) * 24 * 60 * 60 * 1000 < SESSION_MAX_MS) expect(res.status).toBe(200);
      else expect(res.status).toBe(401);
    }
  });

  it('never sends a password hash', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    await addEditor(api, owner);
    for (const res of [await owner.get('/auth/me'), await owner.get('/users'), await owner.get('/auth/status')]) {
      expect(JSON.stringify(res.body)).not.toMatch(/password_hash|\$2[aby]\$/);
    }
  });
});

describe('cross-site protection', () => {
  it('refuses changes that are not JSON, or that come from another site', async () => {
    const api = await startApi();
    await setUpOwner(api);
    const form = await api
      .browser()
      .send('POST', '/auth/login', undefined, { 'content-type': 'application/x-www-form-urlencoded' });
    expect(form).toMatchObject({ status: 415, body: { error: 'json_required' } });
    const foreign = await api
      .browser()
      .send(
        'POST',
        '/auth/login',
        { email: OWNER.email, password: OWNER.password },
        { origin: 'https://evil.example' },
      );
    expect(foreign).toMatchObject({ status: 403, body: { error: 'bad_origin' } });
  });

  it('answers 400 to a body that is not valid JSON', async () => {
    const api = await startApi();
    const res = await fetch(`${api.browser().base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{not json',
    });
    expect(res.status).toBe(400);
  });
});

describe('editors', () => {
  it('are invited by the owner with a one-time link that works once', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const invite = await owner.post('/users/invite', { name: EDITOR.name, email: EDITOR.email });
    expect(invite).toMatchObject({ status: 201, body: { user: { role: 'editor', status: 'invited' } } });
    const token = invite.body?.token as string;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // Only the token's hash is stored.
    expect(JSON.stringify(await api.db('invitations').select())).not.toContain(token);

    const editor = api.browser();
    expect((await editor.post('/auth/invitation', { token })).body).toMatchObject({
      email: EDITOR.email,
      name: EDITOR.name,
      role: 'editor',
    });
    const accepted = await editor.post('/auth/invitation/accept', {
      token,
      name: 'Editor Renamed',
      password: EDITOR.password,
    });
    expect(accepted).toMatchObject({
      status: 201,
      body: { user: { name: 'Editor Renamed', status: 'active', role: 'editor' } },
    });
    expect((await editor.get('/auth/me')).status).toBe(200);

    const reused = await api
      .browser()
      .post('/auth/invitation/accept', { token, name: 'X', password: 'another-password-123' });
    expect(reused).toMatchObject({ status: 404, body: { error: 'invalid_invitation' } });
    expect((await api.browser().post('/auth/login', { email: EDITOR.email, password: EDITOR.password })).status).toBe(
      200,
    );
  });

  it('cannot be invited by an editor, and editors cannot manage users', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { editor } = await addEditor(api, owner);
    expect((await editor.post('/users/invite', { name: 'Someone', email: 'someone@example.test' })).status).toBe(403);
    expect((await editor.get('/users')).status).toBe(403);
    expect((await api.browser().get('/users')).status).toBe(401);
  });

  it('get a link that expires after 7 days; a new link replaces the old one', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const first = await owner.post('/users/invite', { name: EDITOR.name, email: EDITOR.email });
    const second = await owner.post('/users/invite', { name: EDITOR.name, email: EDITOR.email });
    expect((await api.browser().post('/auth/invitation', { token: first.body?.token })).status).toBe(404);
    expect((await api.browser().post('/auth/invitation', { token: second.body?.token })).status).toBe(200);
    expect(((await owner.get('/users')).body?.invitations as unknown[]).length).toBe(1);
    api.advance(INVITATION_TTL_MS + 1000);
    expect((await api.browser().post('/auth/invitation', { token: second.body?.token })).status).toBe(404);
  });

  it('cannot be invited twice once active', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    await addEditor(api, owner);
    const again = await owner.post('/users/invite', { name: EDITOR.name, email: EDITOR.email });
    expect(again).toMatchObject({ status: 409, body: { error: 'user_exists' } });
  });

  it('can be disabled by the owner (signed out at once) and enabled again', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { editor, id } = await addEditor(api, owner);
    expect((await owner.post(`/users/${id}/disable`)).body).toMatchObject({ user: { status: 'disabled' } });
    expect((await editor.get('/auth/me')).status).toBe(401);
    const login = await api.browser().post('/auth/login', { email: EDITOR.email, password: EDITOR.password });
    expect(login).toMatchObject({ status: 403, body: { error: 'account_disabled' } });
    expect((await owner.post(`/users/${id}/enable`)).body).toMatchObject({ user: { status: 'active' } });
    expect((await api.browser().post('/auth/login', { email: EDITOR.email, password: EDITOR.password })).status).toBe(
      200,
    );
    const actions = (await api.db('audit_log').orderBy('id').select('action')).map((a: { action: string }) => a.action);
    expect(actions).toEqual([
      'user.setup_owner',
      'user.invited',
      'user.invitation_accepted',
      'user.disabled',
      'user.enabled',
    ]);
  });

  it('the owner cannot disable their own account', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const id = ((await owner.get('/auth/me')).body?.user as { id: string }).id;
    expect((await owner.post(`/users/${id}/disable`)).body).toEqual({ error: 'cannot_change_own_account' });
  });
});

describe('changing your password', () => {
  it('needs the current password, and signs out your other sessions', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const otherDevice = api.browser();
    await otherDevice.post('/auth/login', { email: OWNER.email, password: OWNER.password });

    const wrong = await owner.post('/auth/password', {
      current_password: 'not-it',
      new_password: 'a-new-password-123',
    });
    expect(wrong).toMatchObject({ status: 403, body: { error: 'password_incorrect' } });
    expect(
      (await owner.post('/auth/password', { current_password: OWNER.password, new_password: 'a-new-password-123' }))
        .status,
    ).toBe(204);

    expect((await owner.get('/auth/me')).status).toBe(200);
    expect((await otherDevice.get('/auth/me')).status).toBe(401);
    expect((await api.browser().post('/auth/login', { email: OWNER.email, password: OWNER.password })).status).toBe(
      401,
    );
    expect(
      (await api.browser().post('/auth/login', { email: OWNER.email, password: 'a-new-password-123' })).status,
    ).toBe(200);
  });
});

describe('without a database', () => {
  it('login routes answer 503, health still answers', async () => {
    const app = createApp({ checkDatabase: async () => 'not_configured', version: 'test' });
    const server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    try {
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      expect((await fetch(`${base}/api/auth/status`)).status).toBe(503);
      expect((await fetch(`${base}/api/health`)).status).toBe(200);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
