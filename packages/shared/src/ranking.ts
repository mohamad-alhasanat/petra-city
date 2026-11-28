// The Petra City order (Stage F1; Mohamad, 2026-11-18, Q170–Q172): which card comes first on the five provider pages.
// The same functions run on the server (the content pack's ranking file, a provider's place in the list) and on the
// phone (offline, adding "New on Petra City" day by day), so both always give the same order.
//
// A listing's score out of 100: guest rating 40, listing quality 30, reliability 20, new 10 on the pages booked in the
// app; on the others (not booked in the app yet) guest rating 55, listing quality 35, new 10. Up to 3 of Mohamad's
// Recommended picks come first, labelled (Q171). Never counted: payment of any kind (Q172), offers, a hotel's official
// stars, distance, how many bookings a listing has. Same data, same order: nothing is random.
import type { AppCategory } from './categories.ts';
import type { BookingStatus, CancelledBy } from './booking.ts';
import { petraDate } from './events.ts';
import { LISTING_RULES } from './listings.ts';
import type { ListingType } from './listings.ts';
import type { ProviderCategory } from './model.ts';
import {
  EXPERIENCE_QUALITY_KEYS,
  TOUR_QUALITY_KEYS,
  experienceAnswered,
  experienceOf,
  tourAnswered,
  tourOf,
} from './questions/tour.ts';
import type { ExperienceQualityKey, TourQualityKey } from './questions/tour.ts';
import { TRANSPORT_QUALITY_KEYS, isBookedService, transportAnswered, transportOf } from './questions/transport.ts';
import type { TransportQualityKey } from './questions/transport.ts';
import { STAY_QUALITY_KEYS, stayAnswered, stayOf } from './questions/stay.ts';
import type { StayQualityKey } from './questions/stay.ts';
import { RESTAURANT_QUALITY_KEYS, restaurantAnswered, restaurantOf } from './questions/restaurant.ts';
import type { RestaurantQualityKey } from './questions/restaurant.ts';

/** The five pages with filters, Sort and the Petra City order (Q175); the other categories keep their own order. */
export const RANKED_CATEGORIES = [
  'tour_guides',
  'things_to_do',
  'transportation',
  'accommodation',
  'restaurants',
] as const satisfies readonly AppCategory[];
export type RankedCategory = (typeof RANKED_CATEGORIES)[number];
export const isRankedCategory = (value: string | null | undefined): value is RankedCategory =>
  typeof value === 'string' && (RANKED_CATEGORIES as readonly string[]).includes(value);

/** The kind of provider whose listings fill each page: its rules say whether it is booked and what it is asked. */
export const RANKED_PROVIDER_CATEGORY: Readonly<Record<RankedCategory, ProviderCategory>> = {
  tour_guides: 'tour_guide',
  things_to_do: 'experience',
  transportation: 'transport',
  accommodation: 'accommodation',
  restaurants: 'restaurant',
};

/** The page a provider's listings are on. */
export const rankedCategoryOf = (category: ProviderCategory): RankedCategory =>
  (Object.keys(RANKED_PROVIDER_CATEGORY) as RankedCategory[]).find((c) => RANKED_PROVIDER_CATEGORY[c] === category) ??
  'things_to_do';

// ── The four parts ──────────────────────────────────────────────────────────────────────────────────────────────────

/** Points of each part, out of 100 together. */
export interface RankWeights {
  readonly rating: number;
  readonly quality: number;
  readonly reliability: number;
  readonly fresh: number;
}
/** Pages booked in the app: bookings answered in time count (Q170). */
export const BOOKED_WEIGHTS: RankWeights = { rating: 40, quality: 30, reliability: 20, fresh: 10 };
/** Pages not booked in the app yet (restaurants never are): no bookings to count. */
export const NOT_BOOKED_WEIGHTS: RankWeights = { rating: 55, quality: 35, reliability: 0, fresh: 10 };
export const weightsOf = (category: RankedCategory): RankWeights =>
  LISTING_RULES[RANKED_PROVIDER_CATEGORY[category]].bookable ? BOOKED_WEIGHTS : NOT_BOOKED_WEIGHTS;

/** A part from 0 to 1, to 3 decimals: the server and the phone round it the same way. */
const roundPart = (value: number): number => Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000;

// Guest rating: a Bayesian average, so a listing with few reviews stays close to a starting average and one 5-star
// review cannot put it on top.

/** How many reviews the starting average weighs. */
export const RATING_PRIOR_REVIEWS = 5;
/** Reviews a provider (or a page) needs before its own average becomes the starting average. */
export const PRIOR_FROM_REVIEWS = 5;
/** The starting average with nothing to go on: the middle of 1 to 5 stars. */
export const NEUTRAL_STARS = 3;

/** How many stars a set of reviews gave, and their sum. */
export interface StarTotals {
  readonly count: number;
  readonly sum: number;
}

/**
 * The starting average: the provider's own (from their 5th review, over all their listings, so a listing they start
 * again does not start from scratch), else the page's (from its 5th review), else 3 stars.
 */
export function ratingPrior(provider: StarTotals | null, page: StarTotals): number {
  if (provider && provider.count >= PRIOR_FROM_REVIEWS) return provider.sum / provider.count;
  if (page.count >= PRIOR_FROM_REVIEWS) return page.sum / page.count;
  return NEUTRAL_STARS;
}

/** The guest rating part, 0–1: (stars + 5 × the starting average) ÷ (reviews + 5), from 1–5 stars to 0–1. */
export function ratingPart(listing: StarTotals, prior: number): number {
  const average = (listing.sum + RATING_PRIOR_REVIEWS * prior) / (listing.count + RATING_PRIOR_REVIEWS);
  return roundPart((average - 1) / 4);
}

// Listing quality: what the provider filled in, with caps so padding does not pay.

/** Photos counted up to 8; description characters up to 600. */
export const QUALITY_PHOTOS = 8;
export const QUALITY_CHARACTERS = 600;
/** Shares of the quality part (they add up to 1). */
export const QUALITY_SHARES = { photos: 0.3, description: 0.2, price: 0.1, times: 0.1, details: 0.3 } as const;

/**
 * The details counted for every listing: what is included, the languages, whether wheelchair users and strollers can
 * join, and how long it takes where the category asks it. "Not included" is not counted: it can rightly be empty. A
 * category with its own questions adds them (Stage F3: a tour's, TOUR_QUALITY_KEYS; Stage F4: a Things To Do
 * listing's, EXPERIENCE_QUALITY_KEYS; Stage F7: a transport trip's, TRANSPORT_QUALITY_KEYS, when it is booked in the
 * app: one not booked keeps the details every listing has; Stage F8: a place to stay's; Stage F10: a restaurant's,
 * RESTAURANT_QUALITY_KEYS). Places to stay and restaurants are not asked what is included (Q229, F10 canvas).
 */
export const DETAIL_KEYS = ['included', 'languages', 'wheelchair', 'stroller', 'duration_min'] as const;
export type DetailKey =
  | (typeof DETAIL_KEYS)[number]
  | TourQualityKey
  | ExperienceQualityKey
  | TransportQualityKey
  | StayQualityKey
  | RestaurantQualityKey;

export interface QualityFacts {
  readonly photos: number;
  readonly characters: number;
  /** A price with its unit (a restaurant: its price level or its price range in words, Stage F10). */
  readonly priced: boolean;
  /** Start times or opening hours. */
  readonly timed: boolean;
  /** The details its category asks, each answered or not. */
  readonly details: readonly { readonly key: DetailKey; readonly answered: boolean }[];
}

const words = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : (((value as { en?: unknown } | null | undefined)?.en as string | undefined) ?? '');
const filled = (value: unknown): boolean => Array.isArray(value) && value.length > 0;

/** The quality facts of a listing as the app gets it (its published copy, with `gallery`). */
export function qualityFacts(
  type: ListingType,
  category: RankedCategory,
  record: Readonly<Record<string, unknown>>,
): QualityFacts {
  const rule = LISTING_RULES[RANKED_PROVIDER_CATEGORY[category]];
  const description = type === 'amenities' ? record.notes : record.description;
  // A restaurant's answers (Stage F10): its price level counts as its price, as its words do.
  const restaurant = rule.questions === 'restaurant' ? restaurantOf(record) : null;
  const priced = rule.priceInWords
    ? words(record.price_info).trim() !== '' || (restaurant?.price_level ?? null) !== null
    : typeof record.price_fils === 'number' && typeof record.price_unit === 'string' && record.price_unit !== '';
  const hours = record.hours !== null && record.hours !== undefined;
  // A place to stay's check-in and check-out take the place of its opening hours (Stage F8, Q227).
  const stay = rule.questions === 'stay' ? stayOf(record) : null;
  // Set start times count as an activity's or a trip's times (a trip's from Stage F7).
  const timed =
    rule.questions === 'stay'
      ? stayAnswered(stay, 'stay_times')
      : type === 'places'
        ? hours
        : hours || filled(record.start_times);
  const transport = rule.questions === 'transport' ? transportOf(record) : null;
  const trips = isBookedService(transport?.service);
  const keys: DetailKey[] = [
    // A place to stay isn't asked what is included (Q229): its facilities, room features and breakfast say it; nor is a
    // restaurant (Stage F10): its features and menu say it.
    ...DETAIL_KEYS.filter(
      (key) =>
        (key !== 'duration_min' || rule.duration) &&
        (key !== 'included' || (rule.questions !== 'stay' && rule.questions !== 'restaurant')),
    ),
    ...(rule.questions === 'tour' ? TOUR_QUALITY_KEYS : rule.questions === 'experience' ? EXPERIENCE_QUALITY_KEYS : []),
    ...(trips ? TRANSPORT_QUALITY_KEYS : []),
    ...(rule.questions === 'stay' ? STAY_QUALITY_KEYS : []),
    ...(rule.questions === 'restaurant' ? RESTAURANT_QUALITY_KEYS : []),
  ];
  const tour = rule.questions === 'tour' ? tourOf(record) : null;
  const experience = rule.questions === 'experience' ? experienceOf(record) : null;
  const answered = (key: DetailKey): boolean => {
    if ((TRANSPORT_QUALITY_KEYS as readonly string[]).includes(key)) {
      return transportAnswered(transport, key as TransportQualityKey);
    }
    if ((STAY_QUALITY_KEYS as readonly string[]).includes(key)) return stayAnswered(stay, key as StayQualityKey);
    if ((RESTAURANT_QUALITY_KEYS as readonly string[]).includes(key)) {
      return restaurantAnswered(restaurant, key as RestaurantQualityKey);
    }
    if (rule.questions === 'experience' && (EXPERIENCE_QUALITY_KEYS as readonly string[]).includes(key)) {
      return experienceAnswered(experience, key as ExperienceQualityKey);
    }
    if ((TOUR_QUALITY_KEYS as readonly string[]).includes(key)) return tourAnswered(tour, key as TourQualityKey);
    if (key === 'included' || key === 'languages') return filled(record[key]);
    if (key === 'duration_min') return typeof record.duration_min === 'number';
    return typeof record[key] === 'boolean';
  };
  return {
    photos: Array.isArray(record.gallery) ? record.gallery.length : 0,
    characters: words(description).trim().length,
    priced,
    timed,
    details: keys.map((key) => ({ key, answered: answered(key) })),
  };
}

/** The listing quality part, 0–1. */
export function qualityPart(facts: QualityFacts): number {
  const s = QUALITY_SHARES;
  const answered =
    facts.details.length === 0 ? 1 : facts.details.filter((d) => d.answered).length / facts.details.length;
  return roundPart(
    (s.photos * Math.min(facts.photos, QUALITY_PHOTOS)) / QUALITY_PHOTOS +
      (s.description * Math.min(facts.characters, QUALITY_CHARACTERS)) / QUALITY_CHARACTERS +
      (facts.priced ? s.price : 0) +
      (facts.timed ? s.times : 0) +
      s.details * answered,
  );
}

// Reliability: the provider's bookings of the last 180 days that needed their answer, confirmed in time and not
// cancelled by them. Bookings never paid, still waiting, or cancelled by the visitor or Petra City do not count.

export const RELIABILITY_DAYS = 180;
/** How many bookings the starting share weighs. */
export const RELIABILITY_PRIOR_BOOKINGS = 5;
/** Bookings a page needs before its own share becomes the starting share (else 100%). */
export const PRIOR_FROM_BOOKINGS = 5;
/** Reliability leaves the server in steps of 5%, so nobody can work out a provider's bookings from it. */
export const RELIABILITY_STEP = 0.05;

/** How a booking counts for its provider's reliability, or null when it does not. */
export function bookingAnswer(booking: {
  readonly status: BookingStatus;
  readonly cancelled_by: CancelledBy | null;
}): 'good' | 'bad' | null {
  switch (booking.status) {
    case 'confirmed':
    case 'checked_in':
      return 'good';
    case 'declined':
    case 'expired':
      return 'bad';
    case 'cancelled':
      return booking.cancelled_by === 'provider' ? 'bad' : null;
    default:
      // Waiting for an answer, being paid, or never paid: nothing to count yet.
      return null;
  }
}

export interface AnswerTotals {
  readonly good: number;
  readonly total: number;
}

/** The starting share: the page's own (from its 5th counted booking), else 100%. */
export const reliabilityPrior = (page: AnswerTotals): number =>
  page.total >= PRIOR_FROM_BOOKINGS ? page.good / page.total : 1;

/** The reliability part, 0–1 in steps of 5%: (good + 5 × the starting share) ÷ (counted + 5). */
export function reliabilityPart(provider: AnswerTotals, prior: number): number {
  const share = (provider.good + RELIABILITY_PRIOR_BOOKINGS * prior) / (provider.total + RELIABILITY_PRIOR_BOOKINGS);
  return Math.round(Math.round(share / RELIABILITY_STEP) * RELIABILITY_STEP * 100) / 100;
}

// New on Petra City: a lift in a listing's first two weeks, fading out by its 60th day, counted in whole days in Petra
// so the order stays the same all day, on the phone and on the server.

export const FRESH_FULL_DAYS = 14;
export const FRESH_END_DAYS = 60;
const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (isoDay: string): number => Date.parse(`${isoDay}T00:00:00Z`) / DAY_MS;

/** Whole days in Petra since the listing was first published, or null when that is not known. */
export function daysLive(firstPublishedAt: string | null, at: Date): number | null {
  if (!firstPublishedAt) return null;
  const first = new Date(firstPublishedAt);
  if (Number.isNaN(first.getTime())) return null;
  return dayNumber(petraDate(at)) - dayNumber(petraDate(first));
}

/** The new part, 0–1: 1 up to day 14, then down to 0 at day 60. */
export function freshPart(firstPublishedAt: string | null, at: Date): number {
  const days = daysLive(firstPublishedAt, at);
  if (days === null || days >= FRESH_END_DAYS) return 0;
  if (days <= FRESH_FULL_DAYS) return 1;
  return roundPart((FRESH_END_DAYS - days) / (FRESH_END_DAYS - FRESH_FULL_DAYS));
}

/** The Petra day the lift ends (day 60), or null when the first publish is not known. */
export function freshEndsOn(firstPublishedAt: string | null): string | null {
  if (!firstPublishedAt) return null;
  const first = new Date(firstPublishedAt);
  if (Number.isNaN(first.getTime())) return null;
  return new Date((dayNumber(petraDate(first)) + FRESH_END_DAYS) * DAY_MS).toISOString().slice(0, 10);
}

// ── The score and the order ─────────────────────────────────────────────────────────────────────────────────────────

/** What the server knows of a listing, as the ranking file carries it. */
export interface RankFacts {
  /** Guest rating part, 0–1. */
  readonly rating: number;
  /** Listing quality part, 0–1. */
  readonly quality: number;
  /** Reliability part, 0–1 in steps of 5%; null on pages not booked in the app. */
  readonly reliability: number | null;
  /** When it was first published (ISO), or null. */
  readonly first_published_at: string | null;
}

/** Each part in points, and the score out of 100. */
export interface ScoreParts {
  readonly rating: number;
  readonly quality: number;
  readonly reliability: number;
  readonly fresh: number;
  readonly total: number;
}

const points = (value: number): number => Math.round(value * 1e6) / 1e6;

export function scoreParts(category: RankedCategory, facts: RankFacts, at: Date): ScoreParts {
  const w = weightsOf(category);
  const rating = points(w.rating * facts.rating);
  const quality = points(w.quality * facts.quality);
  // A booked page without a known share (an old file): no bookings to go on, so the starting 100%.
  const reliability = points(w.reliability * (facts.reliability ?? 1));
  const fresh = points(w.fresh * freshPart(facts.first_published_at, at));
  return { rating, quality, reliability, fresh, total: points(rating + quality + reliability + fresh) };
}

/** At most 3 Recommended picks per page come first (Q171). */
export const MAX_PINS = 3;

/** A listing to order: its key (type:id), name, how many reviews it has, Mohamad's tick, and its facts. */
export interface Rankable {
  readonly key: string;
  readonly name: string;
  readonly reviews: number;
  readonly recommended: boolean;
  /** Null when the phone has no ranking for it yet (it then comes after the others). */
  readonly facts: RankFacts | null;
}

export interface Ranked<T extends Rankable> {
  readonly item: T;
  /** Its score out of 100, or null when it has no facts. */
  readonly score: number | null;
  /** One of the Recommended picks shown first, with the label. */
  readonly pinned: boolean;
}

/** Equal scores: more reviews first, then the listing live longer, then A to Z (then its key, so nothing is random). */
function compare<T extends Rankable>(a: Ranked<T>, b: Ranked<T>): number {
  const sa = a.score ?? -1;
  const sb = b.score ?? -1;
  if (sa !== sb) return sb - sa;
  if (a.item.reviews !== b.item.reviews) return b.item.reviews - a.item.reviews;
  const fa = a.item.facts?.first_published_at ?? null;
  const fb = b.item.facts?.first_published_at ?? null;
  if (fa !== fb) {
    if (fa === null) return 1;
    if (fb === null) return -1;
    const ta = Date.parse(fa);
    const tb = Date.parse(fb);
    if (ta !== tb) return ta - tb;
  }
  const na = a.item.name.toLowerCase();
  const nb = b.item.name.toLowerCase();
  if (na !== nb) return na < nb ? -1 : 1;
  return a.item.key < b.item.key ? -1 : a.item.key > b.item.key ? 1 : 0;
}

/** The Petra City order of one page: up to 3 Recommended picks first, then everyone by score. */
export function petraCityOrder<T extends Rankable>(
  category: RankedCategory,
  items: readonly T[],
  at: Date,
): Ranked<T>[] {
  const scored = items.map((item) => ({
    item,
    score: item.facts ? scoreParts(category, item.facts, at).total : null,
    pinned: false,
  }));
  const picks = new Set(
    scored
      .filter((r) => r.item.recommended)
      .sort(compare)
      .slice(0, MAX_PINS)
      .map((r) => r.item.key),
  );
  const pinned = scored.filter((r) => picks.has(r.item.key)).map((r) => ({ ...r, pinned: true }));
  const others = scored.filter((r) => !picks.has(r.item.key));
  return [...pinned.sort(compare), ...others.sort(compare)];
}

// ── What travels: the ranking file, and a provider's place in the list ─────────────────────────────────────────────

/** One listing in the content pack's ranking file (content/v{n}/ranking-{sha}.json). */
export interface PackRanking extends RankFacts {
  /** `type:id`, as the reviews file. */
  readonly id: string;
  readonly type: ListingType;
  readonly listing_id: string;
}

/** A provider's live listing in the Petra City order (GET /account/listings): only their own numbers. */
export interface ListingRank {
  readonly category: RankedCategory;
  /** Its place in the visitor's list (1 is first), Recommended picks included. */
  readonly position: number;
  readonly total: number;
  /** It is one of the Recommended picks shown first. */
  readonly pinned: boolean;
  /** Recommended picks above it. */
  readonly pinned_above: number;
  readonly weights: RankWeights;
  /** Points of each part and the score, as the order uses them. */
  readonly parts: ScoreParts;
  readonly rating: { readonly count: number; readonly average: number | null };
  readonly quality: QualityFacts;
  /** Bookings counted for reliability; null on pages not booked in the app. */
  readonly reliability: { readonly good: number; readonly total: number } | null;
  /** The Petra day "New on Petra City" ends, or null when unknown. */
  readonly fresh_ends_on: string | null;
}

/** One thing that would raise a listing's score, and about how many points it is worth now. */
export type RankTip =
  | { readonly kind: 'photos'; readonly count: number; readonly points: number }
  | { readonly kind: 'characters'; readonly count: number; readonly points: number }
  | { readonly kind: 'price'; readonly points: number }
  | { readonly kind: 'times'; readonly points: number }
  | { readonly kind: 'details'; readonly keys: readonly DetailKey[]; readonly points: number };

/** The tips for a listing's quality, biggest first, each with the points it would add (one decimal). */
export function rankTips(category: RankedCategory, facts: QualityFacts): RankTip[] {
  const w = weightsOf(category).quality;
  const s = QUALITY_SHARES;
  const one = (value: number) => Math.round(value * 10) / 10;
  const tips: RankTip[] = [];
  if (facts.photos < QUALITY_PHOTOS) {
    const count = QUALITY_PHOTOS - facts.photos;
    tips.push({ kind: 'photos', count, points: one((w * s.photos * count) / QUALITY_PHOTOS) });
  }
  if (facts.characters < QUALITY_CHARACTERS) {
    const count = QUALITY_CHARACTERS - facts.characters;
    tips.push({ kind: 'characters', count, points: one((w * s.description * count) / QUALITY_CHARACTERS) });
  }
  const missing = facts.details.filter((d) => !d.answered).map((d) => d.key);
  if (missing.length > 0) {
    tips.push({ kind: 'details', keys: missing, points: one((w * s.details * missing.length) / facts.details.length) });
  }
  if (!facts.priced) tips.push({ kind: 'price', points: one(w * s.price) });
  if (!facts.timed) tips.push({ kind: 'times', points: one(w * s.times) });
  return tips.filter((t) => t.points > 0).sort((a, b) => b.points - a.points);
}
