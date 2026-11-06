// Visitor accounts (Mohamad, 2026-11-07; step M1.1): request shapes and answers shared by the API and the apps.
// Browsing stays offline and needs no account; an account is needed to book, pay, review, or apply as a service
// provider. Accounts are separate from the dashboard's users (auth.ts): different table, sessions and rules.
import { z } from 'zod';
import { EmailSchema, PASSWORD_MAX_BYTES, PersonNameSchema, utf8Length } from './auth.ts';

/** Mohamad, 2026-11-07: at least 8 characters for visitors (the dashboard keeps 12). */
export const ACCOUNT_PASSWORD_MIN_LENGTH = 8;

export const AccountPasswordSchema = z
  .string()
  .min(ACCOUNT_PASSWORD_MIN_LENGTH, 'account_password_too_short')
  .refine((value) => utf8Length(value) <= PASSWORD_MAX_BYTES, 'password_too_long');

/** The 6-digit code sent by email (verifying the address, resetting the password). */
export const ACCOUNT_CODE_LENGTH = 6;
export const EmailCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'code_invalid');

export const SignUpRequestSchema = z.strictObject({
  name: PersonNameSchema,
  email: EmailSchema,
  password: AccountPasswordSchema,
});
/**
 * Confirming the email also takes the sign-up's password, so whoever confirms the address knows the account's
 * password (someone who signed up first with another person's address cannot keep theirs).
 */
export const VerifyEmailRequestSchema = z.strictObject({
  email: EmailSchema,
  code: EmailCodeSchema,
  password: z.string().min(1).max(1000),
});
/** A new code for an address not verified yet. */
export const ResendCodeRequestSchema = z.strictObject({ email: EmailSchema });
export const SignInRequestSchema = z.strictObject({
  email: EmailSchema,
  password: z.string().min(1).max(1000),
});
export const ForgotPasswordRequestSchema = z.strictObject({ email: EmailSchema });
export const ResetPasswordRequestSchema = z.strictObject({
  email: EmailSchema,
  code: EmailCodeSchema,
  password: AccountPasswordSchema,
});
export const ChangeAccountPasswordRequestSchema = z.strictObject({
  current_password: z.string().min(1).max(1000),
  new_password: AccountPasswordSchema,
});
export const UpdateAccountRequestSchema = z.strictObject({ name: PersonNameSchema });
/** Deleting the account asks for the password once more (Apple and Google require deletion inside the app). */
export const DeleteAccountRequestSchema = z.strictObject({ password: z.string().min(1).max(1000) });

export type SignUpRequest = z.infer<typeof SignUpRequestSchema>;
export type SignInRequest = z.infer<typeof SignInRequestSchema>;
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;

/** An account as the API sends it to its owner. */
export interface Account {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly email_verified: boolean;
  readonly created_at: string;
}

/**
 * The answer to signing in (and to verifying an email or resetting a password, which sign in too): the token the
 * app keeps in the phone's secure storage and sends as `Authorization: Bearer <token>`.
 */
export interface AccountSession {
  readonly token: string;
  readonly account: Account;
}

/**
 * The answer when a code was sent (or would have been). It never says whether the email has an account, so nobody
 * can use sign-up or "forgot password" to find out who uses Petra City.
 */
export interface CodeSent {
  readonly next: 'verify_email' | 'reset_password';
  /** Minutes the code works for. */
  readonly expires_in_min: number;
}
