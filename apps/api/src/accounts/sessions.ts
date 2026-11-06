// Visitor account sessions (step M1.1). The phone app keeps a random token in the phone's secure storage and sends
// it as `Authorization: Bearer <token>`. Only its SHA-256 hash is stored, as for dashboard sessions: a copy of the
// database cannot be used to sign in, and signing out, a password change or deleting the account ends it at once.
// (Random tokens rather than JWTs for that reason: every one can be ended on the server.)
import type { NextFunction, Request, Response } from 'express';
import type { Knex } from 'knex';
import type { AccountClient } from '@petra-city/shared';
import { newToken, tokenHash } from '../auth/secrets.ts';
import { clientIp, sendError } from '../http.ts';
import { toDbTime } from '../time.ts';
import type { AccountRow } from './rows.ts';
import { ACCOUNT_COLUMNS } from './rows.ts';

/** Signed in for 90 days without use, and a year at most; then sign in again. */
export const ACCOUNT_SESSION_IDLE_MS = 90 * 24 * 60 * 60 * 1000;
export const ACCOUNT_SESSION_MAX_MS = 365 * 24 * 60 * 60 * 1000;
/** How often a session in use is extended (fewer database writes than on every request). */
const REFRESH_EVERY_MS = 60 * 60 * 1000;

/** Starts a session and returns its token (sent to the app once, never stored). */
export async function startAccountSession(
  db: Knex,
  accountId: string,
  client: AccountClient,
  req: Request,
  now: Date,
): Promise<string> {
  const token = newToken();
  await db('account_sessions').insert({
    token_hash: tokenHash(token),
    account_id: accountId,
    client,
    created_at: toDbTime(now),
    last_seen_at: toDbTime(now),
    expires_at: toDbTime(new Date(now.getTime() + ACCOUNT_SESSION_IDLE_MS)),
    ip: clientIp(req),
    user_agent: (req.get('user-agent') ?? '').slice(0, 255) || null,
  });
  // Housekeeping: sessions that have ended are of no use.
  await db('account_sessions').where('expires_at', '<=', toDbTime(now)).delete();
  return token;
}

export interface SignedInAccount {
  readonly account: AccountRow;
  readonly sessionHash: string;
}

interface SessionJoinRow extends AccountRow {
  session_created_at: string;
  session_last_seen_at: string;
}

/** The bearer token of a request, if it has one in the right shape. */
function bearerToken(req: Request): string | null {
  const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.get('authorization') ?? '');
  return match?.[1] ?? null;
}

const parseDbTime = (value: string) => Date.parse(`${value.replace(' ', 'T')}Z`);

/** The signed-in account for this request, or null. Only active accounts with a session that has not ended count. */
export async function currentAccount(db: Knex, req: Request, now: Date): Promise<SignedInAccount | null> {
  const token = bearerToken(req);
  if (!token) return null;
  const sessionHash = tokenHash(token);
  const row = (await db('account_sessions')
    .join('accounts', 'accounts.id', 'account_sessions.account_id')
    .where('account_sessions.token_hash', sessionHash)
    .andWhere('account_sessions.expires_at', '>', toDbTime(now))
    .andWhere('accounts.status', 'active')
    .first([
      ...ACCOUNT_COLUMNS.map((column) => `accounts.${column}`),
      'account_sessions.created_at as session_created_at',
      'account_sessions.last_seen_at as session_last_seen_at',
    ])) as SessionJoinRow | undefined;
  if (!row) return null;
  if (now.getTime() - parseDbTime(row.session_last_seen_at) >= REFRESH_EVERY_MS) {
    const expires = Math.min(
      now.getTime() + ACCOUNT_SESSION_IDLE_MS,
      parseDbTime(row.session_created_at) + ACCOUNT_SESSION_MAX_MS,
    );
    await db('account_sessions')
      .where({ token_hash: sessionHash })
      .update({ last_seen_at: toDbTime(now), expires_at: toDbTime(new Date(expires)) });
  }
  const { session_created_at: _created, session_last_seen_at: _seen, ...account } = row;
  return { account, sessionHash };
}

/** Finds the signed-in account for each request on the account routes. */
export const loadAccount = (db: Knex, now: () => Date) => async (req: Request, res: Response, next: NextFunction) => {
  res.locals.account = await currentAccount(db, req, now());
  next();
};

export const signedInAccount = (res: Response): SignedInAccount | null =>
  (res.locals.account as SignedInAccount | null | undefined) ?? null;

export const requireAccount = (_req: Request, res: Response, next: NextFunction) =>
  signedInAccount(res) ? next() : sendError(res, 401, 'not_signed_in');

/** The signed-in account. Only for routes behind requireAccount. */
export function myAccount(res: Response): SignedInAccount {
  const signed = signedInAccount(res);
  if (!signed) throw new Error('No signed-in account on a protected route');
  return signed;
}

export const endAccountSession = (db: Knex, sessionHash: string) =>
  db('account_sessions').where({ token_hash: sessionHash }).delete();

/** Ends every session of an account, except optionally the current one. */
export function endAccountSessions(db: Knex, accountId: string, keepSessionHash?: string) {
  const query = db('account_sessions').where({ account_id: accountId });
  if (keepSessionHash) query.andWhereNot({ token_hash: keepSessionHash });
  return query.delete();
}
