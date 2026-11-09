// A provider's business profile and the public "Hosted by" card (B3, Mohamad 2026-11-09; Q95; the canvas's Business
// profile screen, P5). The provider writes the name shown to visitors, a short about and the languages they speak, and
// adds their own logo and cover photo; Mohamad reviews it like a listing. The approved copy reaches the app in the
// content pack's hosts file: a card on each of the provider's listings, which opens their page. No contact details
// ever (Q89): visitors book in the app.
import { z } from 'zod';
import { contactInText } from './contact.ts';
import type { FieldProblem } from './content.ts';
import type { ListingPhoto, ListingState } from './listings.ts';
import type { LocalizedText, ProfileStatus, ProviderCategory } from './model.ts';

/** How long the about can be: a short text, as on a card. */
export const PROFILE_ABOUT_MAX = 600;

const name = z.string().trim().min(1, 'text_required').max(200, 'text_too_long');
const languages = z
  .array(z.string().trim().min(1, 'choice_required').max(64, 'choice_required'))
  .max(40, 'choice_required')
  .default([]);

/** The profile as it is sent for review: everything needed (its checks: profileProblems). */
export const ProfileInputSchema = z.strictObject({
  display_name: name,
  about: z.string().trim().min(1, 'text_required').max(PROFILE_ABOUT_MAX, 'text_too_long'),
  languages,
});
export type ProfileInput = z.infer<typeof ProfileInputSchema>;

/** The profile saved while the provider writes it: only the name is needed. */
export const ProfileDraftSchema = ProfileInputSchema.extend({
  about: z.string().trim().max(PROFILE_ABOUT_MAX, 'text_too_long').default(''),
});

/** POST /account/provider/profile: the profile, with the revision the provider saw; `send` sends it for review. */
export const SaveProfileRequestSchema = z.strictObject({
  revision: z.int().min(0),
  data: z.unknown(),
  send: z.boolean().optional(),
});

/** What stops a profile from being sent or published: a phone number, link or email in its words (Q89). */
export function profileProblems(input: Pick<ProfileInput, 'display_name' | 'about'>): FieldProblem[] {
  const problems: FieldProblem[] = [];
  for (const field of ['display_name', 'about'] as const) {
    if (contactInText(input[field])) problems.push({ field, message: 'contact_in_text' });
  }
  return problems;
}

/** The two photos of a profile. */
export const PROFILE_PHOTOS = ['logo', 'cover'] as const;
export type ProfilePhotoSlot = (typeof PROFILE_PHOTOS)[number];

/** Where a profile stands, in the provider's words; `none` before it is first saved. */
export function profileState(
  status: ProfileStatus | null,
  live: boolean,
  reviewNote: string | null,
): ListingState | 'none' {
  if (status === null) return 'none';
  if (status === 'published') return 'live';
  if (status === 'draft') return reviewNote ? 'sent_back' : 'draft';
  return live ? 'change_waiting' : 'waiting';
}

/** GET /account/provider/profile: the profile being written (or the application's name to start from). */
export interface ProviderProfileView {
  readonly category: ProviderCategory;
  readonly state: ListingState | 'none';
  /** An approved version is in the app. */
  readonly live: boolean;
  readonly review_note: string | null;
  readonly revision: number;
  readonly profile: ProfileInput;
  readonly logo: ListingPhoto | null;
  readonly cover: ListingPhoto | null;
}

/** A profile's fields with its photos (media ids), as the dashboard compares them. */
export interface ProfileVersion {
  readonly display_name: string;
  readonly about: string;
  readonly languages: readonly string[];
  readonly logo_media_id: string | null;
  readonly cover_media_id: string | null;
}

/** A provider's profile on their page in the dashboard: the version waiting (or written) and the approved one. */
export interface ProfileReview {
  readonly state: ListingState | 'none';
  readonly revision: number;
  readonly review_note: string | null;
  readonly sent_at: string | null;
  /** The version the provider wrote. */
  readonly current: ProfileVersion;
  /** The version in the app; null before the first approval. */
  readonly live: ProfileVersion | null;
  /** What stops publishing (a phone number, link or email in its words). */
  readonly problems: readonly FieldProblem[];
}

/** POST /providers/:id/profile/publish and /send_back: the revision shown, and the reason for sending it back. */
export const ProfileDecisionRequestSchema = z.strictObject({
  revision: z.int().min(0),
  note: z.string().trim().min(1, 'text_required').max(1000, 'text_too_long').optional(),
});

/** The content pack's record of one approved profile (hosts file). */
export interface PackHost {
  /** The provider's id: their listings in the pack carry it as `provider_id`. */
  readonly id: string;
  readonly category: ProviderCategory;
  readonly name: string;
  readonly about: LocalizedText;
  readonly languages: readonly string[];
  readonly logo: string | null;
  readonly cover: string | null;
}
