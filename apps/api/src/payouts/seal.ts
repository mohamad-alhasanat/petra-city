// Payout details are kept sealed (C4, Q78, Q247): AES-256-GCM with the server's key (PAYOUT_KEY in its .env, made on
// the server and never in the repo or a chat; a local file in development, a fixed one in tests). The database and its
// backups hold only the sealed text and the last 4 characters; without the key nothing can be read back.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { PayoutDetails } from '@petra-city/shared';

/** The key's length: 32 bytes (AES-256). */
export const PAYOUT_KEY_BYTES = 32;
const VERSION = 'v1';

/** PAYOUT_KEY, read: 32 bytes written in base64; anything else is refused at start, so payouts never use a weak key. */
export function payoutKeyOf(text: string | undefined): Buffer | null {
  const value = text?.trim();
  if (!value) return null;
  const key = Buffer.from(value, 'base64');
  if (key.length !== PAYOUT_KEY_BYTES) {
    throw new Error(`PAYOUT_KEY must be ${PAYOUT_KEY_BYTES} random bytes written in base64`);
  }
  return key;
}

/** A new key, in base64 (local development makes one; the server's is made on the server). */
export const newPayoutKey = (): string => randomBytes(PAYOUT_KEY_BYTES).toString('base64');

/** Seals a provider's payout details: "v1.<iv>.<tag>.<text>", each part base64url. */
export function sealPayoutDetails(key: Buffer, details: PayoutDetails): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const text = Buffer.concat([cipher.update(JSON.stringify(details), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString('base64url'), tag.toString('base64url'), text.toString('base64url')].join('.');
}

/** Opens sealed payout details; null when they were sealed with another key or changed since. */
export function openPayoutDetails(key: Buffer, sealed: string): PayoutDetails | null {
  const [version, iv, tag, text] = sealed.split('.');
  if (version !== VERSION || !iv || !tag || !text) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    const json = Buffer.concat([decipher.update(Buffer.from(text, 'base64url')), decipher.final()]).toString('utf8');
    return JSON.parse(json) as PayoutDetails;
  } catch {
    return null;
  }
}
