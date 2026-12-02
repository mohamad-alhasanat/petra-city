// Dashboard login: request shapes, password rules and permissions, shared by the API and the dashboard.
// Users are Mohamad (owner) and the editors he invites. Visitor accounts are separate (accounts.ts).
import { z } from 'zod';
import type { Role, User } from './model.ts';

export const PASSWORD_MIN_LENGTH = 12;
/** bcrypt only uses the first 72 bytes of a password, so longer ones are refused rather than silently cut. */
export const PASSWORD_MAX_BYTES = 72;

/** Length of a string in UTF-8 bytes. */
export function utf8Length(value: string): number {
  let bytes = 0;
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

export const PasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, 'password_too_short')
  .refine((value) => utf8Length(value) <= PASSWORD_MAX_BYTES, 'password_too_long');

/** Emails are compared and stored in lowercase. */
export const EmailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email('email_invalid'));
export const PersonNameSchema = z.string().trim().min(1, 'name_required').max(120);
/** The one-time token in an invitation link: 32 random bytes, base64url. */
export const InvitationTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'invalid_invitation');

export const SetupRequestSchema = z.strictObject({
  setup_code: z.string().min(1).max(200),
  name: PersonNameSchema,
  email: EmailSchema,
  password: PasswordSchema,
});
export const LoginRequestSchema = z.strictObject({
  email: EmailSchema,
  password: z.string().min(1).max(1000),
});
export const ChangePasswordRequestSchema = z.strictObject({
  current_password: z.string().min(1).max(1000),
  new_password: PasswordSchema,
});
export const InviteRequestSchema = z.strictObject({ name: PersonNameSchema, email: EmailSchema });
export const InvitationLookupRequestSchema = z.strictObject({ token: InvitationTokenSchema });
export const AcceptInvitationRequestSchema = z.strictObject({
  token: InvitationTokenSchema,
  name: PersonNameSchema,
  password: PasswordSchema,
});

export type SetupRequest = z.infer<typeof SetupRequestSchema>;
export type LoginRequest = z.infer<typeof LoginRequestSchema>;
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;
export type InviteRequest = z.infer<typeof InviteRequestSchema>;
export type AcceptInvitationRequest = z.infer<typeof AcceptInvitationRequestSchema>;

/** GET /api/auth/status */
export interface AuthStatus {
  /** No account exists yet: the dashboard shows the one-time setup page. */
  readonly setup_required: boolean;
  /** Setup needs SETUP_CODE in the server's .env (at least 12 characters). */
  readonly setup_enabled: boolean;
  readonly user: User | null;
}

/** A pending invitation, as the owner sees it. The link itself is shown only once, when it is created. */
export interface PendingInvitation {
  readonly id: string;
  readonly email: string;
  readonly expires_at: string;
  readonly created_at: string;
}

/** POST /api/users/invite → the one-time link's token, shown once. */
export interface InviteResponse {
  readonly user: User;
  readonly token: string;
  readonly expires_at: string;
}

/** POST /api/auth/invitation → who the invitation is for. */
export interface InvitationDetails {
  readonly email: string;
  readonly name: string;
  readonly role: Role;
  readonly expires_at: string;
}

/**
 * Who may do what (Q52, 2026-11-03): editors draft and send for review; only the owner publishes,
 * deletes records permanently (Q90; the dashboard asks once more), closes segments, sends alerts, manages editors, and cleans up storage.
 */
export const PERMISSIONS = {
  'content.edit': ['owner', 'editor'],
  'content.submit_for_review': ['owner', 'editor'],
  'content.publish': ['owner'],
  'content.delete': ['owner'],
  /** The dashboard's choice lists (Q88). */
  'options.manage': ['owner'],
  /** The app's visuals: category covers and banners. */
  'visuals.manage': ['owner'],
  'segment.close': ['owner'],
  'alert.send': ['owner'],
  'users.manage': ['owner'],
  /** Measure storage now and delete confirmed cleanup suggestions (task 1.10). */
  'storage.manage': ['owner'],
  /** See service-provider applications (their phone numbers included) and approve or reject them (step M1.2). */
  'providers.review': ['owner'],
  /** See every booking (the visitor's name and email included, Q120) and cancel one for Petra City (C2.3, Q119). */
  'bookings.manage': ['owner'],
  /** See every review, decide the reported ones, and remove a review or a provider's reply (D3, Q129–Q132). */
  'reviews.manage': ['owner'],
  /** Set a place to stay's official rating, from its certificate (Stage F8, Q165): only the owner. */
  'ratings.manage': ['owner'],
  /** Petra City's own settings: the pin stays' distances are measured from (Stage F8, Q228). */
  'settings.manage': ['owner'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export const can = (role: Role, permission: Permission): boolean =>
  (PERMISSIONS[permission] as readonly Role[]).includes(role);

/** Error codes the API returns as `{ "error": code }`. The dashboard shows a message for each. */
export const API_ERRORS = [
  'invalid_request',
  'json_required',
  'bad_origin',
  'not_found',
  'internal_error',
  'database_unavailable',
  'not_signed_in',
  'forbidden',
  'invalid_credentials',
  'account_disabled',
  'too_many_attempts',
  'setup_closed',
  'setup_disabled',
  'invalid_setup_code',
  'invalid_invitation',
  'user_exists',
  'password_incorrect',
  'cannot_change_own_account',
  // Content editing (task 1.3)
  'revision_conflict',
  'not_allowed_now',
  'publish_blocked',
  // Trail routes (task 1.5a)
  'route_too_short',
  // Trail points and segments (task 1.5b)
  'point_in_use',
  'storage_full',
  'measure_too_slow',
  // Visitor accounts (step M1.1)
  'email_not_verified',
  'mail_unavailable',
  // Provider listings (step M2.1): the account is not an approved provider.
  'not_a_provider',
  // Choice lists (Q88): a built-in list's option is never deleted, nor an open list's needed one (Q142); one in use
  // waits until no record uses it.
  'option_built_in',
  'option_needed',
  'option_in_use',
  // Bookings (C2.1): booking is switched off (for real visitors until payments, Q109).
  'bookings_closed',
  // Licence documents (Stage F6): Approve needs a checked document on Tour Guides, Transportation and Accommodation
  // (Q206); a provider accepts the Provider Agreement in force before sending (Q209).
  'documents_needed',
  'agreement_outdated',
  // Payouts (C4): the server has no PAYOUT_KEY yet; a provider still owed money asked to delete their account (Q249).
  'payouts_unavailable',
  'payout_pending',
  // Mark paid (C4.2): what the payout pays changed after the page was opened; the provider has no payout details yet.
  'payout_changed',
  'payout_details_missing',
  // Google sign-in (M1.4): the server has no Google client set; Google's token did not check out; Google has not
  // confirmed the Google account's email; the Google account picked to delete an account is not the linked one.
  'google_unavailable',
  'google_token_invalid',
  'google_email_unverified',
  'google_account_mismatch',
] as const;
export type ApiErrorCode = (typeof API_ERRORS)[number];
