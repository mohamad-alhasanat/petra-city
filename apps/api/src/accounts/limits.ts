// Rate limits for visitor accounts (step M1.1), kept in MySQL (account_attempts) because cPanel may run several API
// processes. Apart from the dashboard's login_attempts, so visitor traffic never locks a dashboard login.
//
// - Sign-in, failures in 15 minutes: 5 for one email from one address, 20 for one email, 30 from one address
//   (as for the dashboard). A successful sign-in clears the email's count.
// - Sign-up, from one address: 10 an hour.
// - Codes sent by email: 5 an hour to one email, 20 an hour from one address (nobody can flood an inbox).
// - Wrong codes, in 15 minutes: 30 from one address (each code also dies after 5 wrong tries: codes.ts).
import type { Knex } from 'knex';
import type { AccountAttemptKind } from '@petra-city/shared';
import { toDbTime } from '../time.ts';

const MINUTE = 60 * 1000;

interface Limit {
  readonly windowMs: number;
  /** Count only failures (sign-in, codes) or every attempt (sign-up, sending). */
  readonly failuresOnly: boolean;
  readonly emailAndIp?: number;
  readonly email?: number;
  readonly ip?: number;
}

export const ACCOUNT_LIMITS: Readonly<Record<AccountAttemptKind, Limit>> = {
  sign_in: { windowMs: 15 * MINUTE, failuresOnly: true, emailAndIp: 5, email: 20, ip: 30 },
  sign_up: { windowMs: 60 * MINUTE, failuresOnly: false, ip: 10 },
  send_code: { windowMs: 60 * MINUTE, failuresOnly: false, email: 5, ip: 20 },
  check_code: { windowMs: 15 * MINUTE, failuresOnly: true, ip: 30 },
};

const KEEP_ATTEMPTS_MS = 30 * 24 * 60 * MINUTE;

interface Who {
  readonly email: string | null;
  readonly ip: string | null;
}

async function count(
  db: Knex,
  kind: AccountAttemptKind,
  where: Record<string, string>,
  since: string,
  afterId: number,
) {
  const query = db('account_attempts')
    .where({ kind, ...where })
    .andWhere('at', '>', since)
    .andWhere('id', '>', afterId);
  if (ACCOUNT_LIMITS[kind].failuresOnly) query.andWhere('success', false);
  const row = (await query.count({ n: '*' }).first()) as { n: number | string } | undefined;
  return Number(row?.n ?? 0);
}

/** True when this attempt must be refused (answer 429). */
export async function accountLimited(db: Knex, kind: AccountAttemptKind, { email, ip }: Who, now: Date) {
  const limit = ACCOUNT_LIMITS[kind];
  const since = toDbTime(new Date(now.getTime() - limit.windowMs));
  let afterId = 0;
  if (email && kind === 'sign_in') {
    // A successful sign-in clears the count for that email.
    const last = (await db('account_attempts').where({ kind, email, success: true }).max({ id: 'id' }).first()) as
      { id: number | null } | undefined;
    afterId = Number(last?.id ?? 0);
  }
  if (email && ip && limit.emailAndIp && (await count(db, kind, { email, ip }, since, afterId)) >= limit.emailAndIp) {
    return true;
  }
  if (email && limit.email && (await count(db, kind, { email }, since, afterId)) >= limit.email) return true;
  if (ip && limit.ip && (await count(db, kind, { ip }, since, 0)) >= limit.ip) return true;
  return false;
}

export async function recordAccountAttempt(
  db: Knex,
  kind: AccountAttemptKind,
  { email, ip, success }: Who & { readonly success: boolean },
  now: Date,
): Promise<void> {
  await db('account_attempts').insert({ kind, email, ip, at: toDbTime(now), success });
  if (kind === 'sign_in' && success) {
    // Housekeeping: attempts older than 30 days are of no use.
    await db('account_attempts')
      .where('at', '<', toDbTime(new Date(now.getTime() - KEEP_ATTEMPTS_MS)))
      .delete();
  }
}

/** Seconds to tell the app to wait (the limit's window). */
export const retryAfterSeconds = (kind: AccountAttemptKind) => ACCOUNT_LIMITS[kind].windowMs / 1000;
