import { describe, expect, it } from 'vitest';
import { RATING_FROM_REVIEWS } from './review.ts';
import {
  ReplyRemoveRequestSchema,
  ReviewChangeRequestSchema,
  ReviewKeepRequestSchema,
  ReviewRemoveRequestSchema,
  ReviewReplyRequestSchema,
  ReviewReportRequestSchema,
  ReviewRequestSchema,
  canReport,
  changedAfterReply,
  filterProviderReviews,
  firstName,
  ratingShown,
  reviewRuleOf,
  reviewStanding,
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

describe("the provider's replies and reports (D2)", () => {
  const issue = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
    result.success ? null : (result.error?.issues[0]?.message ?? null);

  it('a reply: required, up to 1,000 characters, without phone numbers, links or emails (Q89, Q126)', () => {
    expect(ReviewReplyRequestSchema.parse({ text: '  Thank you for the visit.  ' })).toEqual({
      text: 'Thank you for the visit.',
    });
    expect(issue(ReviewReplyRequestSchema.safeParse({ text: '   ' }))).toBe('text_required');
    expect(issue(ReviewReplyRequestSchema.safeParse({ text: 'x'.repeat(1001) }))).toBe('text_too_long');
    expect(issue(ReviewReplyRequestSchema.safeParse({ text: 'Write to test@example.test' }))).toBe('contact_in_text');
  });

  it("a report: the provider's own reason, up to 500 characters (Q127)", () => {
    expect(ReviewReportRequestSchema.parse({ reason: 'Not a real visit.' })).toEqual({ reason: 'Not a real visit.' });
    expect(issue(ReviewReportRequestSchema.safeParse({ reason: '' }))).toBe('text_required');
    expect(issue(ReviewReportRequestSchema.safeParse({ reason: 'x'.repeat(501) }))).toBe('text_too_long');
    expect(issue(ReviewReportRequestSchema.safeParse({ reason: 'See https://example.test' }))).toBe('contact_in_text');
  });

  it('filters: all, not replied (Q128) and 1 to 3 stars', () => {
    const reviews = [
      { id: 'a', stars: 5, reply: null },
      { id: 'b', stars: 3, reply: 'Thank you.' },
      { id: 'c', stars: 1, reply: null },
      { id: 'd', stars: 4, reply: 'Thank you.' },
    ];
    const ids = (filter: 'all' | 'not_replied' | 'low') => filterProviderReviews(reviews, filter).map((r) => r.id);
    expect(ids('all')).toEqual(['a', 'b', 'c', 'd']);
    expect(ids('not_replied')).toEqual(['a', 'c']);
    expect(ids('low')).toEqual(['b', 'c']);
  });

  it('"Changed after your reply": only when the visitor changed it after the last reply', () => {
    expect(changedAfterReply('2026-11-03T10:00:00.000Z', null)).toBe(false);
    expect(changedAfterReply('2026-11-03T10:00:00.000Z', '2026-11-03T11:00:00.000Z')).toBe(false);
    expect(changedAfterReply('2026-11-03T12:00:00.000Z', '2026-11-03T11:00:00.000Z')).toBe(true);
  });
});

describe("Petra City's decisions on reviews (D3)", () => {
  const issue = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
    result.success ? null : (result.error?.issues[0]?.message ?? null);
  const WRITTEN = '2026-11-03T10:00:00.000Z';
  const REPORTED = '2026-11-03T11:00:00.000Z';
  const KEPT = '2026-11-03T12:00:00.000Z';

  it('a review is in the app, reported and waiting, or kept after a report', () => {
    expect(reviewStanding({ reported_at: null, report_kept_at: null })).toBe('in_app');
    expect(reviewStanding({ reported_at: REPORTED, report_kept_at: null })).toBe('reported');
    expect(reviewStanding({ reported_at: REPORTED, report_kept_at: KEPT })).toBe('kept');
  });

  it('a kept review is not reported again unless the visitor changes it (Q130)', () => {
    expect(canReport({ reported_at: null, report_kept_at: null, updated_at: WRITTEN })).toBe(true);
    // Waiting for Petra City: not sent twice.
    expect(canReport({ reported_at: REPORTED, report_kept_at: null, updated_at: WRITTEN })).toBe(false);
    // Kept, and the same review since.
    expect(canReport({ reported_at: REPORTED, report_kept_at: KEPT, updated_at: WRITTEN })).toBe(false);
    expect(canReport({ reported_at: REPORTED, report_kept_at: KEPT, updated_at: KEPT })).toBe(false);
    // Kept, then changed by the visitor.
    expect(canReport({ reported_at: REPORTED, report_kept_at: KEPT, updated_at: '2026-11-03T13:00:00.000Z' })).toBe(
      true,
    );
  });

  it("Petra City's reason is required, up to 500 characters, and may name its own email", () => {
    expect(ReviewKeepRequestSchema.parse({ updated_at: WRITTEN })).toEqual({ updated_at: WRITTEN });
    expect(issue(ReviewKeepRequestSchema.safeParse({ updated_at: 'yesterday' }))).not.toBeNull();
    expect(ReviewRemoveRequestSchema.parse({ updated_at: WRITTEN, reason: ' Not about a visit. ' })).toEqual({
      updated_at: WRITTEN,
      reason: 'Not about a visit.',
    });
    expect(issue(ReviewRemoveRequestSchema.safeParse({ updated_at: WRITTEN, reason: ' ' }))).toBe('text_required');
    expect(issue(ReviewRemoveRequestSchema.safeParse({ updated_at: WRITTEN, reason: 'x'.repeat(501) }))).toBe(
      'text_too_long',
    );
    expect(
      ReplyRemoveRequestSchema.safeParse({ replied_at: REPORTED, reason: 'Write to test@example.test' }).success,
    ).toBe(true);
  });
});
