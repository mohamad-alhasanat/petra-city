// Visitor accounts (Mohamad, 2026-11-07; step M1.1): request shapes and answers shared by the API and the apps.
// Browsing stays offline and needs no account; an account is needed to book, pay, review, or apply as a service
// provider. Accounts are separate from the dashboard's users (auth.ts): different table, sessions and rules.
import type { AdminDocumentView, DocumentsSummary } from './documents.ts';
import { z } from 'zod';
import { EmailSchema, PASSWORD_MAX_BYTES, PersonNameSchema, utf8Length } from './auth.ts';
import { DateTimeSchema, PROVIDER_CATEGORIES } from './model.ts';
import type { AvailabilityStatus, ProviderCategory, ProviderStatus } from './model.ts';
import type { ContentType } from './content.ts';
import type { ListingState, ListingType } from './listings.ts';
import type { ProfileReview } from './profile.ts';
import type { QualityLevel } from './quality.ts';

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
  /** "By creating an account you agree to the Terms of Use and the Privacy Policy" (Q79): sent by the button. */
  accept_terms: z.literal(true, { error: 'terms_required' }),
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
/** The ID token Google's sign-in sheet gives the app (a signed JWT, checked by the API; M1.4). */
export const GoogleIdTokenSchema = z.string().trim().min(20, 'google_token_invalid').max(8192, 'google_token_invalid');
/**
 * "Continue with Google" (M1.4, Q269–Q275): signs in, links Google to the account with the same email, or makes a new
 * account. The line under the button says continuing accepts the Terms of Use and the Privacy Policy (Q272 A), so the
 * button sends accept_terms.
 */
export const GoogleSignInRequestSchema = z.strictObject({
  id_token: GoogleIdTokenSchema,
  accept_terms: z.literal(true, { error: 'terms_required' }),
});
/**
 * The 6-digit code, the first time a Google account opens an existing account on an address Google cannot vouch for
 * (Q274 A): the same ID token again, with the code sent to that address.
 */
export const GoogleCodeRequestSchema = z.strictObject({ id_token: GoogleIdTokenSchema, code: EmailCodeSchema });
/**
 * Deleting the account asks once more who it is (Apple and Google require deletion inside the app): the password, or,
 * for an account without one, the linked Google account picked again (Q273 A).
 */
export const DeleteAccountRequestSchema = z.union([
  z.strictObject({ password: z.string().min(1).max(1000) }),
  z.strictObject({ id_token: GoogleIdTokenSchema }),
]);

// ── Service providers (step M1.2) ───────────────────────────────────────────────────────────────

/** A phone number as people type it: digits, spaces, dashes, brackets, an optional leading +. */
export const PhoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9 ()-]{5,22}[0-9]$/, 'phone_invalid');

const requiredLine = (max: number) => z.string().trim().min(1, 'text_required').max(max, 'text_too_long');
/** Empty boxes arrive as null. */
const blankToNull = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? null : value);

/** Apply (or apply again after a rejection) as a service provider: text only (Mohamad, 2026-11-07). */
export const ProviderApplicationRequestSchema = z.strictObject({
  category: z.enum(PROVIDER_CATEGORIES, { error: 'choice_required' }),
  business_name: requiredLine(200),
  phone: PhoneSchema,
  whatsapp: z.preprocess(blankToNull, PhoneSchema.nullable()),
  description: requiredLine(2000),
  location: requiredLine(300),
  /** "I am at least 18 years old and I accept the Provider Agreement" (Q79), ticked on the form. */
  accept_agreement: z.literal(true, { error: 'agreement_required' }),
});
export type ProviderApplicationRequest = z.infer<typeof ProviderApplicationRequestSchema>;

/** The dashboard approves or rejects the version it showed (`submitted_at`), so a changed application is seen first. */
export const ApproveProviderRequestSchema = z.strictObject({ submitted_at: DateTimeSchema });
export const RejectProviderRequestSchema = z.strictObject({
  submitted_at: DateTimeSchema,
  /** Why: shown to the applicant in the app and sent by email. */
  note: requiredLine(1000),
});

/** An application as its applicant sees it. */
export interface ProviderApplication {
  readonly category: ProviderCategory;
  readonly business_name: string;
  readonly phone: string;
  readonly whatsapp: string | null;
  readonly description: string;
  readonly location: string;
  readonly status: ProviderStatus;
  /** Why it was rejected; null otherwise. */
  readonly review_note: string | null;
  readonly submitted_at: string;
  readonly reviewed_at: string | null;
  /** The Provider Agreement version they accepted: the app asks again when a newer one is in force (Q209). */
  readonly agreement_version: string | null;
  /** Their licence documents in numbers (Stage F6): the app's Today, Account and application screens. */
  readonly documents: DocumentsSummary;
  /** The phone shown to their visitors (C4, Q263); Provider Mode asks for it until it is set. */
  readonly visitor_phone: string | null;
}

/** GET /account/me: the account, and its provider application if it has one. */
export interface AccountView {
  readonly account: Account;
  readonly provider: ProviderApplication | null;
}

/** GET /providers: one line per application, for Mohamad's review in the dashboard. */
export interface ProviderListItem {
  readonly id: string;
  readonly category: ProviderCategory;
  readonly business_name: string;
  readonly location: string;
  readonly status: ProviderStatus;
  readonly submitted_at: string;
  readonly reviewed_at: string | null;
  readonly account_name: string;
  readonly account_email: string;
  /** Their business profile waits for review (B3). */
  readonly profile_waiting: boolean;
  /** Their licence documents in numbers (Stage F6): the list's Documents column. */
  readonly documents: DocumentsSummary;
}

/** GET /providers/:id */
/** How many listings and offers a provider has: withdrawing the approval deletes them for good (Q90). */
export interface ProviderOwned {
  readonly listings: number;
  readonly offers: number;
}

export interface ProviderDetail extends ProviderListItem {
  readonly phone: string;
  readonly whatsapp: string | null;
  readonly description: string;
  readonly review_note: string | null;
  readonly reviewed_by_name: string | null;
  readonly account_created_at: string;
  /** The Provider Agreement version accepted with the application, and when (null for applications sent before). */
  readonly agreement_version: string | null;
  readonly agreement_accepted_at: string | null;
  /** Their listings and offers now, so the dashboard can say what withdrawing the approval deletes. */
  readonly owned: ProviderOwned;
  /** Their listings and offers, listed on their page in the dashboard (A4, 2026-11-08). */
  readonly items: { readonly listings: readonly ProviderItem[]; readonly offers: readonly ProviderItem[] };
  /** Their business profile (B3, Q95); null before they first save one. */
  readonly profile: ProfileReview | null;
  /** Their bookings in numbers (C2.3), with how often they cancel (Q116). */
  readonly bookings: ProviderBookingStats;
  /** Their reviews in numbers (D3): how many, the average, and how many they reported that wait for Petra City. */
  readonly reviews: ProviderReviewStats;
  /** The days they marked in their listings' calendars (B2), from today, in order (E4: Overview and Calendar). */
  readonly closed_days: readonly ProviderClosedDay[];
  /** Their licence documents (Stage F6), newest first: only the owner sees this page's documents card. */
  readonly licence_documents: readonly AdminDocumentView[];
}

/** One marked day of one of a provider's listings (B2), on their page in the dashboard (E4). */
export interface ProviderClosedDay {
  readonly day: string;
  readonly status: AvailabilityStatus;
  readonly type: ListingType;
  readonly listing_id: string;
  readonly listing_name: string;
}

/** A provider's reviews in numbers (D3), on their page in the dashboard. */
export interface ProviderReviewStats {
  readonly count: number;
  /** One decimal; 0 without reviews. */
  readonly average: number;
  /** Reported by the provider and waiting for Petra City's decision. */
  readonly reported: number;
}

/**
 * A provider's bookings in numbers (C2.3, Q116), on their page in the dashboard: all of them, the ones they confirmed
 * (or that were confirmed at once), checked in, declined, not answered in time, and cancelled, by whom.
 */
export interface ProviderBookingStats {
  readonly total: number;
  readonly confirmed: number;
  readonly checked_in: number;
  readonly declined: number;
  readonly missed: number;
  readonly cancelled_by_provider: number;
  readonly cancelled_by_visitor: number;
  readonly cancelled_by_petra_city: number;
  /** Cancelled by them after contact details were shared, and "Provider didn't show", counted apart (C4.2, Q265). */
  readonly cancelled_after_sharing: number;
  readonly no_shows: number;
  /**
   * This month by the booking's day (E4, Q137 B): the bookings that stand and their 80% ("Their 80%"), booked, not paid
   * until payments start.
   */
  readonly month: { readonly month: string; readonly count: number; readonly provider_fils: number };
}

/** One of a provider's listings or offers on their page in the dashboard: where it stands, and a listing's quality. */
export interface ProviderItem {
  readonly type: ContentType;
  readonly id: string;
  readonly title: string;
  readonly state: ListingState;
  /** A listing's quality (Q94); null for an offer. */
  readonly quality: QualityLevel | null;
  /** An offer's last day and the listing it is on; null for a listing. */
  readonly ends_on: string | null;
  readonly listing_name: string | null;
}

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
  /** The Terms of Use version they accepted: the app shows a one-time notice when a newer one is in force (Q209). */
  readonly terms_version: string | null;
  /** Their phone for their bookings' contact details (C4, Q266), in international form; null until they give one. */
  readonly phone: string | null;
  /** The account has a password (an account made with Google has none until they set one with an emailed code). */
  readonly password_set: boolean;
  /** When a Google account was linked ("Continue with Google" opens this account, M1.4); null when none is. */
  readonly google_linked_at: string | null;
}

/**
 * The answer to signing in (and to verifying an email or resetting a password, which sign in too): the token the
 * app keeps in the phone's secure storage and sends as `Authorization: Bearer <token>`.
 */
export interface AccountSession extends AccountView {
  readonly token: string;
}

/**
 * The answer when a code was sent (or would have been). It never says whether the email has an account, so nobody
 * can use sign-up or "forgot password" to find out who uses Petra City.
 */
export interface CodeSent {
  /** verify_google: the code that links a Google account to an existing account the first time (Q274 A). */
  readonly next: 'verify_email' | 'reset_password' | 'verify_google';
  /** Minutes the code works for. */
  readonly expires_in_min: number;
}
