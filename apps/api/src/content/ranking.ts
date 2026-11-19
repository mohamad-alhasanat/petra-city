// The Petra City order on the server (Stage F1; Mohamad, 2026-11-18, Q170–Q172): each live listing's guest rating,
// listing quality and reliability parts, for the content pack's ranking file (phones add "New on Petra City" and sort
// offline, with the same shared functions) and for a provider's place in the list. The bookings behind reliability
// never leave the server: the file carries the share in steps of 5% only.
import type { Knex } from 'knex';
import {
  RELIABILITY_DAYS,
  availabilityId,
  bookingAnswer,
  categoryOf,
  freshEndsOn,
  isRankedCategory,
  petraCityOrder,
  qualityFacts,
  qualityPart,
  rankedCategoryOf,
  ratingPart,
  ratingPrior,
  reliabilityPart,
  reliabilityPrior,
  scoreParts,
  weightsOf,
} from '@petra-city/shared';
import type {
  AnswerTotals,
  BookingStatus,
  CancelledBy,
  ListingRank,
  PackRanking,
  ProviderCategory,
  QualityFacts,
  RankFacts,
  Rankable,
  RankedCategory,
  StarTotals,
} from '@petra-city/shared';
import { toDbTime } from '../time.ts';
import type { LiveListing } from './pack.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const keyOf = (l: Pick<LiveListing, 'type' | 'id'>): string => availabilityId(l.type, l.id);
const words = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : (((value as { en?: unknown } | null | undefined)?.en as string | undefined) ?? '');

/** A live listing on one of the five provider pages, with what the order needs of it. */
interface RankedListing {
  readonly listing: LiveListing;
  readonly category: RankedCategory;
  readonly name: string;
  readonly recommended: boolean;
  readonly stars: StarTotals;
  readonly quality: QualityFacts;
  /** The provider's bookings counted for reliability (null for Petra City's own records). */
  readonly answers: AnswerTotals | null;
  readonly facts: RankFacts;
}

const add = (map: Map<string, StarTotals>, key: string, stars: StarTotals) => {
  const was = map.get(key) ?? { count: 0, sum: 0 };
  map.set(key, { count: was.count + stars.count, sum: was.sum + stars.sum });
};

/** Every live listing on the five provider pages, with its parts as the order uses them. */
async function rankedListings(db: Knex, listings: readonly LiveListing[], at: Date): Promise<RankedListing[]> {
  const onPages = listings
    .map((listing) => ({ listing, category: categoryOf(listing.type, listing.record) }))
    .filter((l): l is { listing: LiveListing; category: RankedCategory } => isRankedCategory(l.category));

  // Stars: of each listing, each provider (over their live listings) and each page.
  const byListing = new Map<string, StarTotals>();
  for (const row of (await db('reviews').select('listing_type', 'listing_id', 'stars')) as {
    listing_type: string;
    listing_id: string;
    stars: number;
  }[]) {
    add(byListing, `${row.listing_type}:${row.listing_id}`, { count: 1, sum: Number(row.stars) });
  }
  const byProvider = new Map<string, StarTotals>();
  const byPage = new Map<string, StarTotals>();
  for (const { listing, category } of onPages) {
    const stars = byListing.get(keyOf(listing));
    if (!stars) continue;
    if (listing.providerId) add(byProvider, listing.providerId, stars);
    add(byPage, category, stars);
  }

  // Bookings of the last 180 days that needed the provider's answer: each provider's, and each page's together.
  const pageOf = new Map(
    ((await db('providers').select('id', 'category')) as { id: string; category: ProviderCategory }[]).map((p) => [
      p.id,
      rankedCategoryOf(p.category),
    ]),
  );
  const answersOf = new Map<string, { good: number; total: number }>();
  const pageAnswers = new Map<string, { good: number; total: number }>();
  const since = toDbTime(new Date(at.getTime() - RELIABILITY_DAYS * DAY_MS));
  for (const row of (await db('bookings')
    .whereNotNull('provider_id')
    .where('created_at', '>=', since)
    .select('provider_id', 'status', 'cancelled_by')) as {
    provider_id: string;
    status: BookingStatus;
    cancelled_by: CancelledBy | null;
  }[]) {
    const answer = bookingAnswer(row);
    if (answer === null) continue;
    for (const [map, key] of [
      [answersOf, row.provider_id],
      [pageAnswers, pageOf.get(row.provider_id) ?? ''],
    ] as const) {
      const was = map.get(key) ?? { good: 0, total: 0 };
      map.set(key, { good: was.good + (answer === 'good' ? 1 : 0), total: was.total + 1 });
    }
  }

  return onPages.map(({ listing, category }): RankedListing => {
    const stars = byListing.get(keyOf(listing)) ?? { count: 0, sum: 0 };
    const provider = listing.providerId ? (byProvider.get(listing.providerId) ?? null) : null;
    const quality = qualityFacts(listing.type, category, listing.record);
    const booked = weightsOf(category).reliability > 0;
    const answers = listing.providerId ? (answersOf.get(listing.providerId) ?? { good: 0, total: 0 }) : null;
    return {
      listing,
      category,
      name: words(listing.record.name ?? listing.record.title),
      recommended: listing.record.recommended === true,
      stars,
      quality,
      answers,
      facts: {
        rating: ratingPart(stars, ratingPrior(provider, byPage.get(category) ?? { count: 0, sum: 0 })),
        quality: qualityPart(quality),
        reliability: booked
          ? reliabilityPart(
              answers ?? { good: 0, total: 0 },
              reliabilityPrior(pageAnswers.get(category) ?? { good: 0, total: 0 }),
            )
          : null,
        first_published_at: listing.firstPublishedAt,
      },
    };
  });
}

/** The content pack's ranking file: every live listing on the five provider pages, in a steady order. */
export async function packRanking(db: Knex, listings: readonly LiveListing[], at: Date): Promise<PackRanking[]> {
  return (await rankedListings(db, listings, at))
    .map((r): PackRanking => ({
      id: keyOf(r.listing),
      type: r.listing.type,
      listing_id: r.listing.id,
      rating: r.facts.rating,
      quality: r.facts.quality,
      reliability: r.facts.reliability,
      first_published_at: r.facts.first_published_at,
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

const rankable = (r: RankedListing): Rankable & { readonly ranked: RankedListing } => ({
  key: keyOf(r.listing),
  name: r.name,
  reviews: r.stars.count,
  recommended: r.recommended,
  facts: r.facts,
  ranked: r,
});

/**
 * Live listings in the Petra City order, by `type:id`: their place in the visitor's list (Recommended picks included)
 * and their own numbers. Every listing on the five pages (the dashboard's Place column, Stage F2), or with `providerId`
 * only that provider's (their place in the list in Provider Mode). A listing the app does not carry has no place.
 */
export async function listingRanks(
  db: Knex,
  listings: readonly LiveListing[],
  at: Date,
  providerId: string | null = null,
): Promise<Map<string, ListingRank>> {
  const all = await rankedListings(db, listings, at);
  const ranks = new Map<string, ListingRank>();
  const wanted = (r: RankedListing) => providerId === null || r.listing.providerId === providerId;
  const pages = new Set(all.filter(wanted).map((r) => r.category));
  for (const category of pages) {
    const order = petraCityOrder(category, all.filter((r) => r.category === category).map(rankable), at);
    order.forEach((entry, index) => {
      const r = entry.item.ranked;
      if (!wanted(r)) return;
      ranks.set(entry.item.key, {
        category,
        position: index + 1,
        total: order.length,
        pinned: entry.pinned,
        pinned_above: order.slice(0, index).filter((e) => e.pinned).length,
        weights: weightsOf(category),
        parts: scoreParts(category, r.facts, at),
        rating: {
          count: r.stars.count,
          average: r.stars.count > 0 ? Math.round((r.stars.sum / r.stars.count) * 10) / 10 : null,
        },
        quality: r.quality,
        reliability: r.facts.reliability === null || !r.answers ? null : r.answers,
        fresh_ends_on: freshEndsOn(r.facts.first_published_at),
      });
    });
  }
  return ranks;
}
