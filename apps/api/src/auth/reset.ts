// Password reset from the server (2026-11-04). The dashboard sends no email (Q53), so a forgotten password is reset by
// someone with access to the server: in cPanel → Terminal, `~/nodevenv/petra-api/20/bin/node ~/petra-api/reset-password.cjs`. The new password is
// typed there and never shown, logged or stored anywhere but as a bcrypt hash.
import type { Knex } from 'knex';
import { PasswordSchema } from '@petra-city/shared';
import { writeAudit } from '../audit.ts';
import { toDbTime } from '../time.ts';
import { recordAttempt } from './rate-limit.ts';
import { hashPassword } from './secrets.ts';
import { endUserSessions } from './sessions.ts';
import type { UserRow } from './users.ts';
import { USER_COLUMNS, findUserByEmail } from './users.ts';

export class ResetError extends Error {}

/** The account to reset: by email, or the owner when no email is given. */
export async function findAccount(db: Knex, email: string | null): Promise<UserRow> {
  const user = email
    ? await findUserByEmail(db, email.trim().toLowerCase())
    : ((await db('users').where({ role: 'owner' }).orderBy('created_at').first(USER_COLUMNS)) as UserRow | undefined);
  if (!user) throw new ResetError(email ? `No account with the email ${email}.` : 'There is no owner account yet.');
  if (user.status === 'invited') {
    throw new ResetError('This person has not accepted the invitation yet: send a new invitation link instead.');
  }
  return user;
}

/** The password rules of the dashboard (at least 12 characters, at most 72 bytes); null when the password is fine. */
export function passwordProblem(password: string): string | null {
  const result = PasswordSchema.safeParse(password);
  if (result.success) return null;
  return result.error.issues[0]?.message === 'password_too_long'
    ? 'Too long: at most 72 bytes (about 72 letters).'
    : 'Too short: at least 12 characters.';
}

/**
 * Sets a new password: every session of the account ends (all devices sign in again), the login limit is cleared
 * for the account, and the change log records the reset (without the password).
 */
export async function resetPassword(
  db: Knex,
  user: UserRow,
  password: string,
  { bcryptCost, now }: { bcryptCost: number; now: Date },
): Promise<void> {
  const problem = passwordProblem(password);
  if (problem) throw new ResetError(problem);
  await db('users')
    .where({ id: user.id })
    .update({ password_hash: await hashPassword(password, bcryptCost), updated_at: toDbTime(now) });
  await endUserSessions(db, user.id);
  // A success row ends the count of earlier failed sign-ins for this account (see rate-limit.ts).
  await recordAttempt(db, { email: user.email, ip: null, success: true }, now);
  await writeAudit(
    db,
    {
      userId: null,
      action: 'user.password_reset',
      entityType: 'user',
      entityId: user.id,
      note: 'Reset on the server (reset-password tool).',
    },
    now,
  );
}
