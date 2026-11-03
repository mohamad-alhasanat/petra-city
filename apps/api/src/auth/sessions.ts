// Login sessions: a random token in a secure, HTTP-only cookie; only its hash is stored in MySQL (Q31).
import type { Request, Response } from 'express';
import type { Knex } from 'knex';
import { clientIp, readCookie } from '../http.ts';
import { toDbTime } from '../time.ts';
import { newToken, tokenHash } from './secrets.ts';
import type { UserRow } from './users.ts';
import { USER_COLUMNS } from './users.ts';

export const SESSION_COOKIE = 'petra_session';
/** A session ends after 7 days without use, and after 30 days in any case. */
export const SESSION_IDLE_MS = 7 * 24 * 60 * 60 * 1000;
export const SESSION_MAX_MS = 30 * 24 * 60 * 60 * 1000;
/** How often a session in use is extended (fewer database writes than on every request). */
const REFRESH_EVERY_MS = 10 * 60 * 1000;

interface CookieSettings {
  readonly secure: boolean;
}

function setCookie(res: Response, token: string, maxAgeMs: number, { secure }: CookieSettings) {
  // Path /api: the cookie is only ever sent to the API, never with the dashboard's own files.
  res.cookie(SESSION_COOKIE, token, { httpOnly: true, secure, sameSite: 'strict', path: '/api', maxAge: maxAgeMs });
}

export function clearSessionCookie(res: Response, { secure }: CookieSettings) {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, secure, sameSite: 'strict', path: '/api' });
}

/** Starts a session for the user and sets its cookie. */
export async function startSession(
  db: Knex,
  userId: string,
  req: Request,
  res: Response,
  now: Date,
  cookie: CookieSettings,
): Promise<void> {
  const token = newToken();
  await db('sessions').insert({
    token_hash: tokenHash(token),
    user_id: userId,
    created_at: toDbTime(now),
    last_seen_at: toDbTime(now),
    expires_at: toDbTime(new Date(now.getTime() + SESSION_IDLE_MS)),
    ip: clientIp(req),
    user_agent: (req.get('user-agent') ?? '').slice(0, 255) || null,
  });
  // Housekeeping: sessions that have ended are of no use.
  await db('sessions').where('expires_at', '<=', toDbTime(now)).delete();
  setCookie(res, token, SESSION_IDLE_MS, cookie);
}

export interface SignedIn {
  readonly user: UserRow;
  readonly sessionHash: string;
}

interface SessionJoinRow extends UserRow {
  session_created_at: string;
  session_last_seen_at: string;
}

/**
 * The signed-in user for this request, or null. Only active users with a session that has not ended count.
 * A session in use is extended (sliding), up to its 30-day limit.
 */
export async function currentSession(
  db: Knex,
  req: Request,
  res: Response,
  now: Date,
  cookie: CookieSettings,
): Promise<SignedIn | null> {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token || token.length > 100) return null;
  const sessionHash = tokenHash(token);
  const row = (await db('sessions')
    .join('users', 'users.id', 'sessions.user_id')
    .where('sessions.token_hash', sessionHash)
    .andWhere('sessions.expires_at', '>', toDbTime(now))
    .andWhere('users.status', 'active')
    .first([
      ...USER_COLUMNS.map((column) => `users.${column}`),
      'sessions.created_at as session_created_at',
      'sessions.last_seen_at as session_last_seen_at',
    ])) as SessionJoinRow | undefined;
  if (!row) return null;

  const lastSeen = Date.parse(`${row.session_last_seen_at.replace(' ', 'T')}Z`);
  if (now.getTime() - lastSeen >= REFRESH_EVERY_MS) {
    const created = Date.parse(`${row.session_created_at.replace(' ', 'T')}Z`);
    const expires = Math.min(now.getTime() + SESSION_IDLE_MS, created + SESSION_MAX_MS);
    await db('sessions')
      .where({ token_hash: sessionHash })
      .update({ last_seen_at: toDbTime(now), expires_at: toDbTime(new Date(expires)) });
    setCookie(res, token, expires - now.getTime(), cookie);
  }

  const { session_created_at: _created, session_last_seen_at: _seen, ...user } = row;
  return { user, sessionHash };
}

/** Ends one session. */
export const endSession = (db: Knex, sessionHash: string) => db('sessions').where({ token_hash: sessionHash }).delete();

/** Ends every session of a user, except optionally the current one. */
export function endUserSessions(db: Knex, userId: string, keepSessionHash?: string) {
  const query = db('sessions').where({ user_id: userId });
  if (keepSessionHash) query.andWhereNot({ token_hash: keepSessionHash });
  return query.delete();
}
