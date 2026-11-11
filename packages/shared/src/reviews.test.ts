import { describe, expect, it } from 'vitest';
import { RATING_FROM_REVIEWS } from './review.ts';
import {
  ReviewChangeRequestSchema,
  ReviewRequestSchema,
  firstName,
  ratingShown,
  reviewRuleOf,
  summarize,
} from './reviews.ts';

const ID = '01KTEST0000000000000000000';
const PROVIDER = '01KTEST0000000000000000001';

describe('reviews (D1)', () => {
  it("follow the listing's kind (Q122): after a booking, once, or not at all", () => {
    // Things To Do and Tour Guides can be booked: reviewed after a checked-in booking.
    expect(reviewRuleOf('activities', { provider_id: PROVIDER, kind: 'cooking' })).toBe('booking');
    expect(reviewRuleOf('activities', { provider_id: PROVIDER, kind: 'guided_tour' })).toBe('booking');
    // Restaurants, places to stay and transport cannot be booked yet: once per visitor.
    expect(reviewRuleOf('places', { provider_id: PROVIDER, category: 'food' })).toBe('once');
    expect(reviewRuleOf('places', { provider_id: PROVIDER, category: 'accommodation' })).toBe('once');
    expect(reviewRuleOf('amenities', { provider_id: PROVIDER, type: 'transport' })).toBe('once');
    // Mohamad's own records (no provider) and other kinds: none.
    expect(reviewRuleOf('places', { provider_id: null, category: 'archaeological' })).toBeNull();
    expect(reviewRuleOf('places', { category: 'food' })).toBeNull();
    expect(reviewRuleOf('places', { provider_id: PROVIDER, category: 'viewpoint' })).toBeNull();
    expect(reviewRuleOf('amenities', { provider_id: PROVIDER, type: 'toilet' })).toBeNull();
  });

  it('show the first name only (Q125), and the average from the third review (Q124)', () => {
    expect(firstName('  Sara   Test ')).toBe('Sara');
    expect(firstName('Sara')).toBe('Sara');
    expect(summarize([5, 4, 5])).toEqual({ count: 3, average: 4.7, bars: [2, 1, 0, 0, 0] });
    expect(summarize([])).toEqual({ count: 0, average: 0, bars: [0, 0, 0, 0, 0] });
    expect(summarize([1, 2, 3, 4, 5]).average).toBe(3);
    expect(RATING_FROM_REVIEWS).toBe(3);
    expect(ratingShown(2)).toBe(false);
    expect(ratingShown(3)).toBe(true);
  });

  it('take 1 to 5 stars and words without contact details (Q89)', () => {
    const base = { listing_type: 'activities', listing_id: ID };
    expect(ReviewRequestSchema.parse({ ...base, stars: 5, text: '  A warm evening.  ' })).toEqual({
      ...base,
      booking_id: null,
      stars: 5,
      text: 'A warm evening.',
    });
    // Words are optional: empty is none.
    expect(ReviewRequestSchema.parse({ ...base, stars: 4, text: '   ' }).text).toBeNull();
    expect(ReviewRequestSchema.parse({ ...base, stars: 4 }).text).toBeNull();
    const problem = (body: unknown) => ReviewRequestSchema.safeParse(body).error?.issues[0]?.message;
    expect(problem({ ...base, stars: 0 })).toBe('stars_required');
    expect(problem({ ...base, stars: 6 })).toBe('stars_required');
    expect(problem({ ...base, stars: 4.5 })).toBe('stars_required');
    expect(problem({ ...base, stars: 4, text: 'x'.repeat(1001) })).toBe('text_too_long');
    expect(problem({ ...base, stars: 4, text: 'Call +000 00 000 0000' })).toBe('contact_in_text');
    expect(ReviewChangeRequestSchema.parse({ stars: 3, text: 'Changed.' })).toEqual({ stars: 3, text: 'Changed.' });
  });
});
