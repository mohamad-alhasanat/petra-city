// Test helpers: an API on an in-memory database, a minimal browser, and the owner and editor accounts.
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type { Knex } from 'knex';
import type { ElevationGrid, ProviderCategory } from '@petra-city/shared';
import { needsDocuments, newId } from '@petra-city/shared';
import { expect } from 'vitest';
import type { GoogleVerifier } from '../accounts/google.ts';
import { createApp } from '../app.ts';
import { SESSION_COOKIE } from '../auth/sessions.ts';
import { runMigrations } from '../migrate.ts';
import type { MonitoringConfig } from '../config.ts';
import type { MailMessage } from '../mail.ts';
import type { Storage } from '../storage/index.ts';
import { createSqliteDatabase } from './sqlite.ts';

/** A store that keeps files in memory (tests only). */
export function memoryStorage(): Storage & { files: Map<string, Uint8Array> } {
  const files = new Map<string, Uint8Array>();
  return {
    driver: 'local',
    files,
    put: async (key, body) => {
      files.set(key, typeof body === 'string' ? new TextEncoder().encode(body) : body);
    },
    get: async (key) => files.get(key) ?? null,
    delete: async (key) => {
      files.delete(key);
    },
    url: (key) => `http://localhost/uploads/${key}`,
    stat: async (key) => (files.has(key) ? { size: (files.get(key) as Uint8Array).byteLength } : null),
    list: async (prefix = '') =>
      [...files].filter(([key]) => key.startsWith(prefix)).map(([key, v]) => ({ key, size: v.byteLength })),
  };
}

// Test values only (local in-memory database).
export const SETUP_CODE = 'test-setup-code-123';
export const OWNER = { name: 'Owner Test', email: 'Owner@Example.test', password: 'owner-test-password-1' };
export const EDITOR = { name: 'Editor Test', email: 'editor@example.test', password: 'editor-test-password-1' };
/**
 * What a Things To Do or Tour Guides listing needs to be sent from C1 on: its booking rules, and its pin (the meeting
 * point) inside Petra District. Test values only.
 */
export const TEST_BOOKING = {
  lng: 35.44,
  lat: 30.32,
  booking_timing: 'start_times',
  start_times: ['18:30'],
  book_until_hours: 2,
  max_guests: 10,
  instant_confirm: false,
  meeting_point: 'Test meeting point.',
  places: 4,
} as const;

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
  /** Sends a file as the dashboard does (task 1.6): raw bytes, with this site as the origin. */
  async upload(
    path: string,
    bytes: Uint8Array,
    contentType: string,
    origin: string | null = this.base,
  ): Promise<Reply> {
    const res = await fetch(`${this.base}/api${path}`, {
      method: 'POST',
      headers: {
        'content-type': contentType,
        ...(origin ? { origin } : {}),
        ...(this.cookie ? { cookie: this.cookie } : {}),
      },
      body: bytes,
    });
    const text = await res.text();
    return {
      status: res.status,
      body: text ? (JSON.parse(text) as Record<string, unknown>) : null,
      headers: res.headers,
      setCookie: [],
    };
  }
  post = (path: string, body: unknown = {}) => this.send('POST', path, body);
}

export interface TestApi {
  db: Knex;
  /** Every email the API sent (visitor account codes), oldest first. */
  mails: MailMessage[];
  /** The private uploads folder and the public content store, in memory. */
  uploads: ReturnType<typeof memoryStorage>;
  content: ReturnType<typeof memoryStorage>;
  browser: () => Browser;
  advance: (ms: number) => void;
  /** The test clock now (for the server jobs run straight from a test). */
  now: () => Date;
}

const servers: { server: Server; db: Knex }[] = [];

export async function startApi({
  setupCode = SETUP_CODE as string | null,
  elevation = null as ElevationGrid | null,
  monitoring = null as { config: MonitoringConfig; quotaBytes: number | null } | null,
  /** false: no mail program (as on a server without MAIL_FROM). */
  mail = true,
  /** false: booking switched off (as on the server until the real payment company, Q109). */
  bookings = true,
  /** The accounts that can book while booking is off (BOOKING_TESTERS, Q153 A). */
  testers = [] as readonly string[],
  /** null: no PAYOUT_KEY (as on a server without it). */
  payoutKey = Buffer.alloc(32, 7) as Buffer | null,
  /** Checks Google ID tokens (M1.4): testing/google.ts makes one with test keys; null as without GOOGLE_CLIENT_IDS. */
  google = null as GoogleVerifier | null,
} = {}): Promise<TestApi> {
  const mails: MailMessage[] = [];
  const db = createSqliteDatabase();
  await runMigrations(db);
  const uploads = memoryStorage();
  const content = memoryStorage();
  let clock = new Date('2026-11-03T10:00:00.000Z');
  const app = createApp({
    checkDatabase: async () => 'ok',
    version: 'test',
    schemaStatus: async () => ({ status: 'ok', latest: '015_photos_and_visuals', applied: [] }),
    db,
    auth: { setupCode, cookieSecure: true, bcryptCost: 4 },
    now: () => clock,
    elevation,
    uploads,
    content,
    monitoring,
    mailer: mail
      ? async (message) => {
          mails.push(message);
        }
      : null,
    bookingsOpen: bookings,
    bookingTesters: testers,
    payoutKey,
    google,
  });
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  servers.push({ server, db });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    db,
    mails,
    uploads,
    content,
    browser: () => new Browser(base),
    advance: (ms) => {
      clock = new Date(clock.getTime() + ms);
    },
    now: () => clock,
  };
}

/**
 * Licence documents (Stage F6, Q206): a business on Tour Guides, Transportation or Accommodation is approved once one
 * of its documents is checked. For tests about something else: a checked document, written straight into the database.
 */
export async function checkDocumentFor(db: Knex, providerId: string): Promise<void> {
  const row = (await db('providers').where({ id: providerId }).first('category')) as
    { category: ProviderCategory } | undefined;
  if (!row || !needsDocuments(row.category)) return;
  const at = '2026-11-03 10:00:00.000';
  await db('provider_documents').insert({
    id: newId(Date.parse('2026-11-03T10:00:00Z')),
    provider_id: providerId,
    type: null,
    listing_type: null,
    listing_id: null,
    file_key: `documents/${providerId}/test.webp`,
    file_name: null,
    content_type: 'image/webp',
    bytes: 32,
    status: 'checked',
    note: null,
    added_by: 'petra_city',
    checked_by: null,
    checked_at: at,
    created_at: at,
    updated_at: at,
  });
}

/** A tiny made-up WebP file (its first bytes say WebP; enough for the upload checks). `seed` makes it unique. */
export function testWebp(seed = 0): Uint8Array {
  const bytes = new Uint8Array(32);
  bytes.set(new TextEncoder().encode('RIFF'), 0);
  bytes.set(new TextEncoder().encode('WEBPVP8 '), 8);
  bytes[20] = seed;
  return bytes;
}

/** Gives a place a gallery photo with a description, so it can be published (task 1.6). */
export async function addPhoto(browser: Browser, placeId: string, seed = 0): Promise<void> {
  const up = await browser.upload('/media/upload?kind=image&width=800&height=600', testWebp(seed), 'image/webp');
  expect([200, 201]).toContain(up.status);
  const media = up.body?.media as { id: string; revision: number };
  await browser.post(`/media/${media.id}`, {
    revision: media.revision,
    data: {
      alt: { en: 'Test photo' },
      credit: null,
      source_id: null,
      source_url: null,
      verified_by: null,
      last_verified: null,
      confidence: 'needs_check',
    },
  });
  expect((await browser.post(`/places/${placeId}/media`, { media_id: media.id, role: 'gallery' })).status).toBe(200);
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

/** A test visitor's sign-up and confirmed email (step M1.1); returns the session token and the auth header. */
export async function verifiedVisitor(
  api: TestApi,
  visitor = { name: 'Visitor Test', email: 'visitor@example.test', password: 'visitor-pass-1' },
): Promise<{ token: string; auth: Record<string, string> }> {
  const app = api.browser();
  expect((await app.post('/account/signup', { ...visitor, accept_terms: true })).status).toBe(202);
  const mail = api.mails.filter((m) => m.to === visitor.email).at(-1);
  const code = /\b(\d{6})\b/.exec(mail?.text ?? '')?.[1];
  const res = await app.post('/account/verify', { email: visitor.email, code, password: visitor.password });
  expect(res.status).toBe(200);
  const token = res.body?.token as string;
  return { token, auth: { authorization: `Bearer ${token}` } };
}
