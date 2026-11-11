// Reviews (stage D, Mohamad 2026-11-11; Q122–Q125; M4; Terms of Use §5). A signed-in visitor rates a provider's listing
// 1 to 5 stars, with words if they like (up to 1,000 characters, without phone numbers, links or emails, Q89):
// - a listing that can be booked (Things To Do and Tour Guides now; the others once they can be booked) only after a
//   checked-in booking of it, one review per booking, marked "Booked through Petra City";
// - a restaurant, place to stay or transport, which cannot be booked yet: any signed-in visitor, once per listing;
// - archaeological sites, viewpoints, services and Mohamad's own records: no reviews (Q122).
// A review shows at once (Q123), with the visitor's first name only (Q125). Its listing's average shows from the third
// review (Q124). The visitor changes or deletes it at any time; deleting the account deletes their reviews (Q90).
import { z } from 'zod';
import { contactInText } from './contact.ts';
import { LISTING_RULES, LISTING_TYPES } from './listings.ts';
import type { ListingRule, ListingType } from './listings.ts';
import { IdSchema } from './model.ts';
import { MAX_STARS, RATING_FROM_REVIEWS, REVIEW_TEXT_MAX } from './review.ts';

/** How a listing is reviewed (Q122): after a checked-in booking of it, once per visitor, or not at all. */
export type ReviewRule = 'booking' | 'once' | null;

/**
 * A listing's review rule, from its table and its published fields: only a provider's listings are reviewed, and one
 * of a kind visitors can book (LISTING_RULES.bookable) only after a checked-in booking.
 */
export function reviewRuleOf(type: ListingType, record: Readonly<Record<string, unknown>>): ReviewRule {
  if (typeof record.provider_id !== 'string' || record.provider_id === '') return null;
  const kinds = (Object.values(LISTING_RULES) as ListingRule[]).filter(
    (rule) => rule.type === type && (rule.fixed === null || record[rule.fixed.field] === rule.fixed.value),
  );
  if (kinds.length === 0) return null;
  return kinds.some((rule) => rule.bookable) ? 'booking' : 'once';
}

/** The name a review shows: the visitor's first name only (Q125). */
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? '';

/** A listing's reviews in numbers: how many, the average (one decimal) and how many of each star, 5 down to 1. */
export interface ReviewSummary {
  readonly count: number;
  readonly average: number;
  readonly bars: readonly number[];
}

export function summarize(stars: readonly number[]): ReviewSummary {
  const bars = [5, 4, 3, 2, 1].map((n) => stars.filter((s) => s === n).length);
  const count = stars.length;
  const average = count === 0 ? 0 : Math.round((stars.reduce((a, b) => a + b, 0) / count) * 10) / 10;
  return { count, average, bars };
}

/** Whether a listing's average shows (on its page, its card and the map): from its third review (Q124). */
export const ratingShown = (count: number): boolean => count >= RATING_FROM_REVIEWS;

// ── Requests ────────────────────────────────────────────────────────────────────────────────────

/** The words, if any: trimmed, at most 1,000 characters, no phone numbers, links or emails (Q89). Empty is none. */
const ReviewWords = z
  .string()
  .trim()
  .max(REVIEW_TEXT_MAX, 'text_too_long')
  .refine((text) => !contactInText(text), 'contact_in_text')
  .transform((text) => (text === '' ? null : text));

const Stars = z.int({ error: 'stars_required' }).min(1, 'stars_required').max(MAX_STARS, 'stars_required');

/** POST /account/reviews: a listing, the booking it came from (for one that can be booked), stars and words. */
export const ReviewRequestSchema = z.strictObject({
  listing_type: z.enum(LISTING_TYPES),
  listing_id: IdSchema,
  booking_id: IdSchema.nullable().default(null),
  stars: Stars,
  text: ReviewWords.nullable().default(null),
});
export type ReviewRequest = z.infer<typeof ReviewRequestSchema>;

/** POST /account/reviews/:id: the visitor changes their stars and words. */
export const ReviewChangeRequestSchema = z.strictObject({
  stars: Stars,
  text: ReviewWords.nullable().default(null),
});
export type ReviewChangeRequest = z.infer<typeof ReviewChangeRequestSchema>;

// ── Views ───────────────────────────────────────────────────────────────────────────────────────

/** One of the visitor's own reviews (My reviews). */
export interface MyReviewView {
  readonly id: string;
  readonly listing_type: ListingType;
  readonly listing_id: string;
  readonly listing_name: string;
  /** Written after this booking ("Booked through Petra City"); null for a listing that cannot be booked. */
  readonly booking_id: string | null;
  readonly stars: number;
  readonly text: string | null;
  /** The provider's public reply (D2). */
  readonly reply: string | null;
  readonly replied_at: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

/** A checked-in booking the visitor has not reviewed yet (My reviews → Waiting for your review). */
export interface ReviewWaitingView {
  readonly booking_id: string;
  readonly listing_type: ListingType;
  readonly listing_id: string;
  readonly listing_name: string;
  readonly day: string;
  readonly start_time: string;
}

/** GET /account/reviews. */
export interface MyReviewsView {
  readonly reviews: readonly MyReviewView[];
  readonly waiting: readonly ReviewWaitingView[];
}

// ── The content pack's reviews file ─────────────────────────────────────────────────────────────

/** A review as the app shows it, offline. */
export interface PackReview {
  readonly id: string;
  readonly stars: number;
  readonly text: string | null;
  /** The visitor's first name (Q125). */
  readonly name: string;
  readonly at: string;
  /** Written after a checked-in booking: "Booked through Petra City" (Q122). */
  readonly booked: boolean;
  /** The provider's public reply (D2). */
  readonly reply: string | null;
}

/** One listing's reviews in the pack: its numbers, and its newest reviews (at most 50), newest first. */
export interface PackReviews extends ReviewSummary {
  /** `${type}:${listing_id}`, as the calendar's records. */
  readonly id: string;
  readonly type: ListingType;
  readonly listing_id: string;
  readonly reviews: readonly PackReview[];
}
