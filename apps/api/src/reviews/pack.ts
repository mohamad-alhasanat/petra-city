// The content pack's reviews file (D1, Mohamad 2026-11-11; Q122–Q125): every reviewed listing still in the app, with its
// numbers (how many, the average, the stars in bars) and its newest reviews (at most 50), each with the visitor's first
// name only (Q125). Written with each version and again whenever a review changes, like the calendar (B2), so phones
// show reviews without signal and never read the database while touring.
import type { Knex } from 'knex';
import { LISTING_TYPES, PACK_REVIEWS_SHOWN, availabilityId, firstName, summarize } from '@petra-city/shared';
import type { ListingType, PackReview, PackReviews } from '@petra-city/shared';
import { fromDbTime } from '../time.ts';

interface ReviewRow {
  id: string;
  listing_type: ListingType;
  listing_id: string;
  booking_id: string | null;
  stars: number;
  text: string | null;
  reply_text: string | null;
  created_at: string;
  visitor_name: string | null;
}

export async function packReviews(db: Knex): Promise<PackReviews[]> {
  const rows = (await db('reviews')
    .join('accounts', 'accounts.id', 'reviews.account_id')
    .orderBy([
      { column: 'reviews.created_at', order: 'desc' },
      { column: 'reviews.id', order: 'desc' },
    ])
    .select(
      'reviews.id',
      'reviews.listing_type',
      'reviews.listing_id',
      'reviews.booking_id',
      'reviews.stars',
      'reviews.text',
      'reviews.reply_text',
      'reviews.created_at',
      'accounts.name as visitor_name',
    )) as ReviewRow[];
  const records: PackReviews[] = [];
  for (const type of LISTING_TYPES) {
    const mine = rows.filter((r) => r.listing_type === type);
    if (mine.length === 0) continue;
    // Only listings in the app: a listing taken out keeps no reviews in the pack.
    const ids = [...new Set(mine.map((r) => r.listing_id))];
    const live = new Set((await db(type).whereIn('id', ids).whereNotNull('published_data').pluck('id')) as string[]);
    const byListing = new Map<string, ReviewRow[]>();
    for (const row of mine) {
      if (!live.has(row.listing_id)) continue;
      byListing.set(row.listing_id, [...(byListing.get(row.listing_id) ?? []), row]);
    }
    for (const [listingId, reviews] of byListing) {
      records.push({
        id: availabilityId(type, listingId),
        type,
        listing_id: listingId,
        ...summarize(reviews.map((r) => Number(r.stars))),
        reviews: reviews.slice(0, PACK_REVIEWS_SHOWN).map((r): PackReview => ({
          id: r.id,
          stars: Number(r.stars),
          text: r.text,
          name: firstName(r.visitor_name ?? ''),
          at: fromDbTime(r.created_at) as string,
          booked: r.booking_id !== null,
          reply: r.reply_text,
        })),
      });
    }
  }
  return records;
}
