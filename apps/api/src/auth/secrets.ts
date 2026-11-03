// Random tokens, password hashing and constant-time comparison for the login.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { compare, hash } from 'bcryptjs';

/** A random token for a session cookie or an invitation link: 32 bytes, base64url (43 characters). */
export const newToken = (): string => randomBytes(32).toString('base64url');

/** Only this hash of a token is stored, so a copy of the database cannot be used to sign in. */
export const tokenHash = (token: string): string => createHash('sha256').update(token).digest('hex');

/** Compares two strings in constant time (for the setup code). */
export function sameSecret(a: string, b: string): boolean {
  const left = createHash('sha256').update(a).digest();
  const right = createHash('sha256').update(b).digest();
  return timingSafeEqual(left, right);
}

export const hashPassword = (password: string, cost: number): Promise<string> => hash(password, cost);

export const verifyPassword = (password: string, passwordHash: string): Promise<boolean> =>
  compare(password, passwordHash);

const dummyHashes = new Map<number, Promise<string>>();
/**
 * A hash to compare against when the email is unknown, so a wrong email takes as long as a wrong password and
 * does not reveal which emails have accounts.
 */
export function dummyHash(cost: number): Promise<string> {
  let value = dummyHashes.get(cost);
  if (!value) {
    value = hash(newToken(), cost);
    dummyHashes.set(cost, value);
  }
  return value;
}
