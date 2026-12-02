// Google sign-in (M1.4; Mohamad, 2026-11-29, Q269–Q271; plan approved 2026-12-02 with Q272–Q275). The app gets an ID
// token from Google's own sign-in sheet (Android's Credential Manager) and sends it; the API checks it here with `jose`
// (pure JavaScript) against Google's public keys: signed by Google, issued by Google, for Petra City's client
// (GOOGLE_CLIENT_IDS), and not expired. Google's password never reaches Petra City.
//
// The Google account is known by its `sub` (Google never reuses it). Its email finds an existing account only when
// Google vouches for the address: a Gmail address, or a work (Google Workspace) address (the `hd` claim). Any other
// address that already has an account gets a 6-digit code the first time (Q274 A).
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { JWTVerifyGetKey } from 'jose';
import { EmailSchema, PersonNameSchema } from '@petra-city/shared';

/** Where Google publishes the keys that sign its ID tokens (cached by jose; fetched again when Google changes them). */
export const GOOGLE_KEYS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
/** The two ways Google writes itself as the issuer. */
export const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
/** Deleting an account with Google (Q273 A) needs a Google account picked in the last 10 minutes. */
export const GOOGLE_FRESH_MS = 10 * 60 * 1000;

/** A Google account, as its checked ID token describes it. */
export interface GoogleIdentity {
  /** Google's ID for the Google account. */
  readonly sub: string;
  /** Its email address, in lower case. */
  readonly email: string;
  /** Google has confirmed the address belongs to the Google account. */
  readonly emailVerified: boolean;
  /** Its name, or null when Google gave none. */
  readonly name: string | null;
  /** The Google Workspace domain of a work account (`hd`), or null. */
  readonly hostedDomain: string | null;
  /** When Google made the token. */
  readonly issuedAt: Date;
}

/**
 * Checks an ID token: the Google account, or null when the token is not a valid Google ID token for Petra City. Throws
 * when Google's keys cannot be reached (the visitor can try again later).
 */
export type GoogleVerifier = (idToken: string, now: Date) => Promise<GoogleIdentity | null>;

/** jose's codes for a token that is wrong, forged, expired or for someone else: the visitor's token, not the network. */
const TOKEN_ERRORS = new Set([
  'ERR_JWT_EXPIRED',
  'ERR_JWT_CLAIM_VALIDATION_FAILED',
  'ERR_JWT_INVALID',
  'ERR_JWS_INVALID',
  'ERR_JWS_SIGNATURE_VERIFICATION_FAILED',
  'ERR_JWKS_NO_MATCHING_KEY',
  'ERR_JWKS_MULTIPLE_MATCHING_KEYS',
  'ERR_JOSE_ALG_NOT_ALLOWED',
  'ERR_JOSE_NOT_SUPPORTED',
]);

/** GOOGLE_CLIENT_IDS, read: the OAuth client IDs whose tokens Petra City accepts (the Web client the app names). */
export function googleClientIds(value: string | undefined): string[] {
  return (value ?? '')
    .split(/[\s,;]+/)
    .map((id) => id.trim())
    .filter((id) => /^[\w.-]+\.apps\.googleusercontent\.com$/.test(id));
}

/** The token checker for these client IDs; tests pass their own keys. */
export function googleVerifier(
  clientIds: readonly string[],
  keys: JWTVerifyGetKey = createRemoteJWKSet(new URL(GOOGLE_KEYS_URL)),
): GoogleVerifier {
  return async (idToken, now) => {
    let payload: Record<string, unknown>;
    try {
      ({ payload } = await jwtVerify(idToken, keys, {
        issuer: GOOGLE_ISSUERS,
        audience: [...clientIds],
        algorithms: ['RS256'],
        currentDate: now,
        clockTolerance: 60,
        requiredClaims: ['sub', 'email', 'iat', 'exp'],
      }));
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      if (typeof code === 'string' && TOKEN_ERRORS.has(code)) return null;
      throw error;
    }
    const { sub, email, email_verified: verified, name, hd, iat } = payload;
    const address = EmailSchema.safeParse(email);
    if (typeof sub !== 'string' || sub === '' || sub.length > 255 || !address.success || typeof iat !== 'number') {
      return null;
    }
    const personName = PersonNameSchema.safeParse(typeof name === 'string' ? name.slice(0, 120) : '');
    return {
      sub,
      email: address.data,
      // Older tokens wrote it as a string.
      emailVerified: verified === true || verified === 'true',
      name: personName.success ? personName.data : null,
      hostedDomain: typeof hd === 'string' && hd.trim() !== '' ? hd.trim().toLowerCase() : null,
      issuedAt: new Date(iat * 1000),
    };
  };
}

/**
 * Google vouches for the address (Google's guidance): a confirmed Gmail address, or a confirmed address of a work
 * account (Google Workspace, `hd`). Then it may open the account with the same email at once; any other address needs
 * the code once (Q274 A).
 */
export function googleVouchesFor(identity: GoogleIdentity): boolean {
  if (!identity.emailVerified) return false;
  return identity.email.endsWith('@gmail.com') || identity.hostedDomain !== null;
}

/** A name for a new account when Google gave none: the part of the address before the @. */
export const nameFromEmail = (email: string): string => email.split('@')[0]?.slice(0, 120) || 'Petra City visitor';
