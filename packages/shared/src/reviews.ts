// Reviews (stage D, Mohamad 2026-11-11; Q122–Q125; M4; Terms of Use §5). A signed-in visitor rates a provider's listing
// 1 to 5 stars, with words if they like (up to 1,000 characters, without phone numbers, links or emails, Q89):
// - a listing that can be booked (Things To Do and Tour Guides; transport trips from Stage F7; places to stay once
//   they can be booked) only after a checked-in booking of it, one review per booking, marked "Booked through Petra
//   City";
// - a restaurant, a place to stay, or transport not booked in the app (Stage F7, Q213): any signed-in visitor, once
//   per listing;
// - archaeological sites, viewpoints, services and Mohamad's own records: no reviews (Q122).
// A review shows at once (Q123), with the visitor's first name only (Q125). Its listing's average shows from the third
// review (Q124). The visitor changes or deletes it at any time; deleting the account deletes their reviews (Q90).
import { z } from 'zod';
import { contactInText } from './contact.ts';
import { LISTING_RULES, LISTING_TYPES } from './listings.ts';
import type { ListingRule, ListingType } from './listings.ts';
import { DateTimeSchema, IdSchema } from './model.ts';
import { stayOf } from './questions/stay.ts';
import { stayTakesBookings } from './questions/stayBooking.ts';
import { isBookedService, transportServiceOf } from './questions/transport.ts';
import { MAX_STARS, RATING_FROM_REVIEWS, REVIEW_REASON_MAX, REVIEW_TEXT_MAX } from './review.ts';

/** How a listing is reviewed (Q122): after a checked-in booking of it, once per visitor, or not at all. */
export type ReviewRule = 'booking' | 'once' | null;

/**
 * A listing's review rule, from its table and its published fields: only a provider's listings are reviewed, and one
 * of a kind visitors can book (LISTING_RULES.bookable) only after a checked-in booking. A transport listing is booked
 * only with a service booked in the app (Stage F7, Q213), a place to stay only once it takes bookings (Stage F9: its
 * check-in and check-out and a ready room type): one not booked in the app is reviewed once per visitor, as before.
 */
export function reviewRuleOf(type: ListingType, record: Readonly<Record<string, unknown>>): ReviewRule {
  if (typeof record.provider_id !== 'string' || record.provider_id === '') return null;
  const kinds = (Object.values(LISTING_RULES) as ListingRule[]).filter(
    (rule) => rule.type === type && (rule.fixed === null || record[rule.fixed.field] === rule.fixed.value),
  );
  if (kinds.length === 0) return null;
  const booked = (rule: ListingRule) =>
    rule.bookable &&
    (rule.questions !== 'transport' || isBookedService(transportServiceOf(record))) &&
    (rule.questions !== 'stay' || stayTakesBookings(stayOf(record)));
  return kinds.some(booked) ? 'booking' : 'once';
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

// ── The provider's side (D2, Mohamad 2026-11-11; Q126–Q128; the canvas's P11, P11A and P11B) ──────

/** Words a provider writes about a review: required, no phone numbers, links or emails (Q89). */
const providerWords = (max: number) =>
  z
    .string()
    .trim()
    .min(1, 'text_required')
    .max(max, 'text_too_long')
    .refine((text) => !contactInText(text), 'contact_in_text');

/** POST /account/provider/reviews/:id/reply: the public reply, one per review, changed or removed later (Q126). */
export const ReviewReplyRequestSchema = z.strictObject({ text: providerWords(REVIEW_TEXT_MAX) });
export type ReviewReplyRequest = z.infer<typeof ReviewReplyRequestSchema>;

/** POST /account/provider/reviews/:id/report: why, in the provider's own words (Q127); Petra City decides (D3). */
export const ReviewReportRequestSchema = z.strictObject({ reason: providerWords(REVIEW_REASON_MAX) });
export type ReviewReportRequest = z.infer<typeof ReviewReportRequestSchema>;

/** One review of the provider's listings, as the provider reads it (Reviews, P11). */
export interface ProviderReviewView {
  readonly id: string;
  readonly listing_type: ListingType;
  readonly listing_id: string;
  readonly listing_name: string;
  /** The visitor's first name (Q125). */
  readonly name: string;
  readonly stars: number;
  readonly text: string | null;
  /** Written after a checked-in booking: "Booked through Petra City" (Q122). */
  readonly booked: boolean;
  readonly created_at: string;
  /** The visitor changed it after the provider's reply: "Changed after your reply". */
  readonly changed_after_reply: boolean;
  readonly reply: string | null;
  readonly replied_at: string | null;
  /** When the provider reported it, and why; it stays reported until Petra City decides (D3). */
  readonly reported_at: string | null;
  readonly report_reason: string | null;
  /** When Petra City kept it after that report (D3, Q130): "Petra City checked this review and kept it". */
  readonly report_kept_at: string | null;
  /** Whether the provider may report it now (`canReport`). */
  readonly can_report: boolean;
}

/** GET /account/provider/reviews: the numbers of all the provider's listings, how many wait for a reply, the reviews. */
export interface ProviderReviewsView extends ReviewSummary {
  readonly not_replied: number;
  /** Newest first. */
  readonly reviews: readonly ProviderReviewView[];
}

/** The filters on the provider's Reviews (P11): all, the ones without a reply yet (Q128), and 1 to 3 stars. */
export type ProviderReviewFilter = 'all' | 'not_replied' | 'low';
/** "1 to 3 stars": a review with this many stars or fewer. */
export const LOW_STARS_MAX = 3;

export function filterProviderReviews<R extends Pick<ProviderReviewView, 'reply' | 'stars'>>(
  reviews: readonly R[],
  filter: ProviderReviewFilter,
): readonly R[] {
  if (filter === 'not_replied') return reviews.filter((r) => r.reply === null);
  if (filter === 'low') return reviews.filter((r) => r.stars <= LOW_STARS_MAX);
  return reviews;
}

/** Whether the visitor changed their review after the provider's last reply (two ISO moments). */
export const changedAfterReply = (updatedAt: string, repliedAt: string | null): boolean =>
  repliedAt !== null && Date.parse(updatedAt) > Date.parse(repliedAt);

// ── Petra City's side: the dashboard (D3, Mohamad 2026-11-12; Q129–Q132; the canvas's DR1) ────────

/** Where a review stands for Petra City: in the app, reported by its provider and waiting, or kept after a report. */
export const REVIEW_STANDINGS = ['in_app', 'reported', 'kept'] as const;
export type ReviewStanding = (typeof REVIEW_STANDINGS)[number];

interface ReportState {
  readonly reported_at: string | null;
  readonly report_kept_at: string | null;
}

export const reviewStanding = (r: ReportState): ReviewStanding =>
  r.reported_at === null ? 'in_app' : r.report_kept_at === null ? 'reported' : 'kept';

/**
 * Whether its provider may report a review (Q130): one never reported, or one Petra City kept once the visitor has
 * changed it since. A report that waits for Petra City is not sent twice.
 */
export const canReport = (r: ReportState & { readonly updated_at: string }): boolean =>
  r.reported_at === null || (r.report_kept_at !== null && Date.parse(r.updated_at) > Date.parse(r.report_kept_at));

/** Petra City's reason, which the visitor or the provider reads: required. It may name Petra City's own email. */
const ourWords = z.string().trim().min(1, 'text_required').max(REVIEW_REASON_MAX, 'text_too_long');

/** POST /marketplace/reviews/:id/keep: the reported review as the dashboard showed it (the visitor's last change). */
export const ReviewKeepRequestSchema = z.strictObject({ updated_at: DateTimeSchema });

/** POST /marketplace/reviews/:id/remove: the review as shown, and the reason the visitor reads (Q131). */
export const ReviewRemoveRequestSchema = z.strictObject({ updated_at: DateTimeSchema, reason: ourWords });

/** POST /marketplace/reviews/:id/reply/remove: the reply as shown, and the reason the provider reads (Q132). */
export const ReplyRemoveRequestSchema = z.strictObject({ replied_at: DateTimeSchema, reason: ourWords });

/** A review as the dashboard's owner reads it (MARKETPLACE → Reviews). */
export interface AdminReviewView {
  readonly id: string;
  readonly listing_type: ListingType;
  readonly listing_id: string;
  readonly listing_name: string;
  readonly provider_id: string | null;
  /** The business name; null once the provider is deleted. */
  readonly provider_name: string | null;
  /** The visitor's first name, as the app shows it (Q125). */
  readonly name: string;
  readonly stars: number;
  readonly text: string | null;
  /** Written after a checked-in booking (Q122). */
  readonly booked: boolean;
  readonly created_at: string;
  /** The visitor's last change: a decision is taken on the version the dashboard showed. */
  readonly updated_at: string;
  readonly reply: string | null;
  readonly replied_at: string | null;
  readonly standing: ReviewStanding;
  readonly reported_at: string | null;
  readonly report_reason: string | null;
  readonly report_kept_at: string | null;
}

/** The two lists of MARKETPLACE → Reviews: the reported ones waiting for a decision, and all of them. */
export const REVIEW_LISTS = ['reported', 'all'] as const;
export type ReviewList = (typeof REVIEW_LISTS)[number];

/** GET /marketplace/reviews/summary: how many reported reviews wait for Petra City (the menu and Home). */
export interface ReviewsSummary {
  readonly reported: number;
}

/** GET /marketplace/reviews: the chosen reviews (at most 500), and how many have each number of stars. */
export interface AdminReviewsView extends ReviewsSummary {
  /** Reported: the oldest report first. All: the newest review first. */
  readonly reviews: readonly AdminReviewView[];
  /** For the chosen listing, provider and search, before the stars filter: 5 stars down to 1. */
  readonly bars: readonly number[];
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
