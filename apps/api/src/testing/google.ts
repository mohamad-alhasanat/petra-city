// Test helpers for Google sign-in (M1.4): a key pair made for the test, a token checker that trusts only it, and ID
// tokens signed with it as Google would sign them. Test values only: nothing here reaches Google.
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { googleVerifier } from '../accounts/google.ts';
import type { GoogleVerifier } from '../accounts/google.ts';

export const TEST_GOOGLE_CLIENT_ID = 'petra-city-test-web.apps.googleusercontent.com';

/** What a test token says about its Google account; the rest defaults to a confirmed address. */
export interface TestGoogleClaims {
  readonly sub: string;
  readonly email: string;
  readonly name?: string;
  readonly email_verified?: boolean;
  readonly hd?: string;
}

export interface TestGoogle {
  readonly verifier: GoogleVerifier;
  /** An ID token made at `issuedAt` (the test clock), valid for an hour, as Google makes them. */
  token(
    claims: TestGoogleClaims,
    issuedAt: Date,
    options?: { audience?: string; issuer?: string; signedByOther?: boolean },
  ): Promise<string>;
}

/** A key pair for the test, and a token checker that trusts only it. */
export async function testGoogle(): Promise<TestGoogle> {
  const google = await generateKeyPair('RS256', { extractable: true });
  const other = await generateKeyPair('RS256', { extractable: true });
  const jwk = { ...(await exportJWK(google.publicKey)), kid: 'test-key', alg: 'RS256', use: 'sig' };
  return {
    verifier: googleVerifier([TEST_GOOGLE_CLIENT_ID], createLocalJWKSet({ keys: [jwk] })),
    token: async (claims, issuedAt, options = {}) => {
      const iat = Math.floor(issuedAt.getTime() / 1000);
      return new SignJWT({ email_verified: true, ...claims })
        .setProtectedHeader({ alg: 'RS256', kid: 'test-key', typ: 'JWT' })
        .setIssuer(options.issuer ?? 'https://accounts.google.com')
        .setAudience(options.audience ?? TEST_GOOGLE_CLIENT_ID)
        .setIssuedAt(iat)
        .setExpirationTime(iat + 3600)
        .sign(options.signedByOther ? other.privateKey : google.privateKey);
    },
  };
}
