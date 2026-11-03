// Login rate limit, kept in MySQL (login_attempts) because cPanel may run several API processes.
//
// Failed attempts in the last 15 minutes are counted three ways. A success for an account resets its count:
// - the same account from the same address: 5;
// - the same account from any address: 20. This stops slow guessing from many addresses, and someone who
//   only wants to lock Mohamad out needs 20 tries every 15 minutes;
// - the same address, any account: 30.
import type { Knex } from 'knex';
import { toDbTime } from '../time.ts';

export const LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const LIMITS = { accountAndIp: 5, account: 20, ip: 30 } as const;
const KEEP_ATTEMPTS_MS = 30 * 24 * 60 * 60 * 1000;

/** Failed attempts since a time, and (for an account) after its last success, by row order. */
async function countFailures(db: Knex, where: Record<string, string>, since: string, afterId = 0): Promise<number> {
  const row = (await db('login_attempts')
    .where(where)
    .andWhere('success', false)
    .andWhere('at', '>', since)
    .andWhere('id', '>', afterId)
    .count({ n: '*' })
    .first()) as { n: number | string } | undefined;
  return Number(row?.n ?? 0);
}

/** True when this attempt must be refused (answer 429 and ask to try again in 15 minutes). */
export async function isRateLimited(
  db: Knex,
  { email, ip }: { email: string | null; ip: string | null },
  now: Date,
): Promise<boolean> {
  const since = toDbTime(new Date(now.getTime() - LIMIT_WINDOW_MS));
  if (email) {
    const lastSuccess = (await db('login_attempts').where({ email, success: true }).max({ id: 'id' }).first()) as
      { id: number | null } | undefined;
    const afterId = Number(lastSuccess?.id ?? 0);
    if (ip && (await countFailures(db, { email, ip }, since, afterId)) >= LIMITS.accountAndIp) return true;
    if ((await countFailures(db, { email }, since, afterId)) >= LIMITS.account) return true;
  }
  if (ip && (await countFailures(db, { ip }, since)) >= LIMITS.ip) return true;
  return false;
}

export async function recordAttempt(
  db: Knex,
  { email, ip, success }: { email: string | null; ip: string | null; success: boolean },
  now: Date,
): Promise<void> {
  await db('login_attempts').insert({ email, ip, at: toDbTime(now), success });
  if (success) {
    // Housekeeping: attempts older than 30 days are of no use.
    await db('login_attempts')
      .where('at', '<', toDbTime(new Date(now.getTime() - KEEP_ATTEMPTS_MS)))
      .delete();
  }
}
