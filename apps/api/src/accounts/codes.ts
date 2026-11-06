// The 6-digit codes sent by email (step M1.1): one to confirm the address after sign-up, one to reset a password.
// A code works once, for 10 minutes and 5 tries. Only a hash is stored. A new code replaces the earlier ones.
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import type { Knex } from 'knex';
import { newId } from '@petra-city/shared';
import type { AccountCodePurpose } from '@petra-city/shared';
import { toDbTime } from '../time.ts';

export const CODE_TTL_MS = 10 * 60 * 1000;
export const CODE_MAX_ATTEMPTS = 5;

const hashCode = (id: string, code: string) => createHash('sha256').update(`${id}:${code}`).digest('hex');

interface CodeRow {
  id: string;
  code_hash: string;
  attempts: number;
  expires_at: string;
}

/** Makes a new code for the account (the earlier unused ones of the same purpose stop working) and returns it. */
export async function issueCode(db: Knex, accountId: string, purpose: AccountCodePurpose, now: Date): Promise<string> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const id = newId(now.getTime());
  await db('account_codes').where({ account_id: accountId, purpose }).whereNull('used_at').delete();
  await db('account_codes').insert({
    id,
    account_id: accountId,
    purpose,
    code_hash: hashCode(id, code),
    attempts: 0,
    expires_at: toDbTime(new Date(now.getTime() + CODE_TTL_MS)),
    used_at: null,
    created_at: toDbTime(now),
  });
  return code;
}

/**
 * Checks a code typed by the visitor. Right: it is used up, and true. Wrong: one try fewer, and false. An expired
 * code, or one tried 5 times, is always false.
 */
export async function useCode(
  db: Knex,
  accountId: string,
  purpose: AccountCodePurpose,
  code: string,
  now: Date,
): Promise<boolean> {
  const row = (await db('account_codes')
    .where({ account_id: accountId, purpose })
    .whereNull('used_at')
    .andWhere('expires_at', '>', toDbTime(now))
    .orderBy('created_at', 'desc')
    .first('id', 'code_hash', 'attempts', 'expires_at')) as CodeRow | undefined;
  if (!row || Number(row.attempts) >= CODE_MAX_ATTEMPTS) return false;
  const right = timingSafeEqual(Buffer.from(hashCode(row.id, code), 'hex'), Buffer.from(row.code_hash, 'hex'));
  if (!right) {
    await db('account_codes')
      .where({ id: row.id })
      .update({ attempts: Number(row.attempts) + 1 });
    return false;
  }
  // Used once only: the update counts only if nobody used it in between.
  const updated = await db('account_codes')
    .where({ id: row.id })
    .whereNull('used_at')
    .update({ used_at: toDbTime(now) });
  return updated === 1;
}
