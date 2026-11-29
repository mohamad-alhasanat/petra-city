import { describe, expect, it } from 'vitest';
import {
  BOOKED_WEIGHTS,
  MAX_PINS,
  NOT_BOOKED_WEIGHTS,
  bookingAnswer,
  freshEndsOn,
  freshPart,
  petraCityOrder,
  qualityFacts,
  qualityPart,
  rankTips,
  ratingPart,
  ratingPrior,
  reliabilityPart,
  reliabilityPrior,
  scoreParts,
  weightsOf,
} from './ranking.ts';
import type { RankFacts, Rankable } from './ranking.ts';
import { EXPERIENCE_QUALITY_KEYS, ExperienceInputSchema, experienceColumns } from './questions/tour.ts';

const text = (n: number) => 'x'.repeat(n);
/** A Things To Do listing that answered every question its quality counts (Stage F4). */
const ANSWERED = experienceColumns(
  ExperienceInputSchema.parse({
    private: true,
    pickup: false,
    fitness: 'easy',
    uneven: false,
    after_dark: false,
    food: false,
    participation: 'hands_on',
    led_by: 'test_chef',
    venue: 'meeting_point',
  }),
);
const week = { periods: [{ label: null, from: null, to: null, days: {} }], note: null };
/** Noon in Petra (UTC+3) on a day. */
const noon = (day: string) => new Date(`${day}T09:00:00Z`);

describe('the weights', () => {
  it('count reliability on the pages booked in the app only', () => {
    expect(weightsOf('tour_guides')).toEqual(BOOKED_WEIGHTS);
    expect(weightsOf('things_to_do')).toEqual(BOOKED_WEIGHTS);
    // Transport trips are booked from Stage F7 (Q213).
    expect(weightsOf('transportation')).toEqual(BOOKED_WEIGHTS);
    // Places to stay are booked from Stage F9 (Q154); restaurants never.
    expect(weightsOf('accommodation')).toEqual(BOOKED_WEIGHTS);
    expect(weightsOf('restaurants')).toEqual(NOT_BOOKED_WEIGHTS);
  });

  it('add up to 100', () => {
    for (const w of [BOOKED_WEIGHTS, NOT_BOOKED_WEIGHTS])
      expect(w.rating + w.quality + w.reliability + w.fresh).toBe(100);
  });
});

describe('the guest rating part', () => {
  it('keeps a listing with one 5-star review close to the starting average', () => {
    const one = ratingPart({ count: 1, sum: 5 }, 3);
    const many = ratingPart({ count: 50, sum: 50 * 4.7 }, 3);
    expect(one).toBeCloseTo(((5 + 15) / 6 - 1) / 4, 3);
    expect(many).toBeGreaterThan(one);
  });

  it('is the starting average with no reviews, and 0 to 1 from 1 to 5 stars', () => {
    expect(ratingPart({ count: 0, sum: 0 }, 3)).toBe(0.5);
    expect(ratingPart({ count: 1000, sum: 5000 }, 3)).toBeCloseTo(0.998, 3);
    expect(ratingPart({ count: 1000, sum: 1000 }, 3)).toBeCloseTo(0.002, 3);
  });

  it("starts from the provider's own average from their 5th review, else the page's, else 3 stars", () => {
    expect(ratingPrior({ count: 5, sum: 10 }, { count: 50, sum: 225 })).toBe(2);
    expect(ratingPrior({ count: 4, sum: 4 }, { count: 50, sum: 225 })).toBe(4.5);
    expect(ratingPrior(null, { count: 4, sum: 20 })).toBe(3);
  });
});

describe('the listing quality part', () => {
  const tour = {
    gallery: ['a', 'b', 'c', 'd', 'e'],
    description: { en: text(420) },
    price_fils: 25000,
    price_unit: 'person',
    start_times: ['09:00'],
    hours: null,
    included: ['dinner'],
    languages: null,
    wheelchair: true,
    stroller: null,
    duration_min: 180,
  };

  it('counts photos up to 8, characters up to 600, the price, the times and the details', () => {
    const facts = qualityFacts('activities', 'things_to_do', tour);
    expect(facts).toEqual({
      photos: 5,
      characters: 420,
      priced: true,
      timed: true,
      details: [
        { key: 'included', answered: true },
        { key: 'languages', answered: false },
        { key: 'wheelchair', answered: true },
        { key: 'stroller', answered: false },
        { key: 'duration_min', answered: true },
        // A Things To Do listing's own questions (Stage F4), not answered here.
        ...EXPERIENCE_QUALITY_KEYS.map((key) => ({ key, answered: false })),
      ],
    });
    // 0.3 × 5/8 + 0.2 × 420/600 + 0.1 + 0.1 + 0.3 × 3/14
    expect(qualityPart(facts)).toBeCloseTo(0.5918, 3);
  });

  it('caps photos and characters, so padding does not pay', () => {
    const full = qualityFacts('activities', 'things_to_do', {
      ...tour,
      gallery: Array.from({ length: 12 }, (_, i) => String(i)),
      description: { en: text(4000) },
      languages: ['en'],
      stroller: false,
      details: { experience: ANSWERED },
    });
    expect(qualityPart(full)).toBe(1);
  });

  it('asks how long only where the category does, and reads a restaurant’s price in words and a service’s notes', () => {
    const restaurant = qualityFacts('places', 'restaurants', {
      gallery: [],
      description: { en: 'Good food' },
      price_info: { en: 'Mid-range' },
      hours: week,
    });
    // A restaurant isn't asked what is included either (Stage F10): its own answers count instead.
    expect(restaurant.details.map((d) => d.key)).toEqual([
      'languages',
      'wheelchair',
      'stroller',
      'restaurant_meals',
      'restaurant_features',
      'restaurant_dietary',
      'restaurant_menu',
    ]);
    // A place to stay isn't asked what is included (Q229).
    const stay = qualityFacts('places', 'accommodation', { gallery: [], description: { en: 'Test stay' } });
    expect(stay.details.map((d) => d.key)).not.toContain('included');
    expect(stay.details.map((d) => d.key)).toContain('stay_rooms');
    expect(restaurant.priced).toBe(true);
    expect(restaurant.characters).toBe(9);
    const driver = qualityFacts('amenities', 'transportation', { notes: { en: text(30) }, price_fils: null });
    expect(driver.characters).toBe(30);
    expect(driver.priced).toBe(false);
    expect(driver.timed).toBe(false);
  });

  it('gives tips with the points each would add, biggest first', () => {
    const tips = rankTips('things_to_do', qualityFacts('activities', 'things_to_do', tour));
    // Quality weighs 30: 11 of 14 details = 30 × 0.3 × 11/14; 3 photos = 30 × 0.3 × 3/8; 180 characters = 30 × 0.2 × 180/600.
    expect(tips).toEqual([
      { kind: 'details', keys: ['languages', 'stroller', ...EXPERIENCE_QUALITY_KEYS], points: 7.1 },
      { kind: 'photos', count: 3, points: 3.4 },
      { kind: 'characters', count: 180, points: 1.8 },
    ]);
    // With its own questions answered, only the two details are left.
    const answered = rankTips(
      'things_to_do',
      qualityFacts('activities', 'things_to_do', { ...tour, details: { experience: ANSWERED } }),
    );
    expect(answered.find((tip) => tip.kind === 'details')).toEqual({
      kind: 'details',
      keys: ['languages', 'stroller'],
      points: 1.3,
    });
  });
});

describe('the reliability part', () => {
  it('counts answers, not waiting, unpaid or others’ cancellations', () => {
    expect(bookingAnswer({ status: 'confirmed', cancelled_by: null })).toBe('good');
    expect(bookingAnswer({ status: 'checked_in', cancelled_by: null })).toBe('good');
    expect(bookingAnswer({ status: 'declined', cancelled_by: null })).toBe('bad');
    expect(bookingAnswer({ status: 'expired', cancelled_by: null })).toBe('bad');
    expect(bookingAnswer({ status: 'cancelled', cancelled_by: 'provider' })).toBe('bad');
    expect(bookingAnswer({ status: 'cancelled', cancelled_by: 'visitor' })).toBeNull();
    expect(bookingAnswer({ status: 'cancelled', cancelled_by: 'petra_city' })).toBeNull();
    for (const status of ['waiting', 'paying', 'unpaid'] as const) {
      expect(bookingAnswer({ status, cancelled_by: null })).toBeNull();
    }
  });

  it('starts from the page’s share from its 5th booking, else 100%, in steps of 5%', () => {
    expect(reliabilityPrior({ good: 3, total: 4 })).toBe(1);
    expect(reliabilityPrior({ good: 9, total: 10 })).toBe(0.9);
    // (14 + 5 × 0.9) / 19 = 0.9737 → 0.95
    expect(reliabilityPart({ good: 14, total: 14 }, 0.9)).toBe(0.95);
    expect(reliabilityPart({ good: 0, total: 0 }, 1)).toBe(1);
    // (0 + 5) / 10 = 0.5
    expect(reliabilityPart({ good: 0, total: 5 }, 1)).toBe(0.5);
  });
});

describe('the new part', () => {
  const first = '2026-11-01T10:00:00.000Z';

  it('is 1 for 14 days, then fades to 0 at day 60, in whole days in Petra', () => {
    expect(freshPart(first, noon('2026-11-01'))).toBe(1);
    expect(freshPart(first, noon('2026-11-15'))).toBe(1);
    // Day 37: (60 − 37) / 46 = 0.5
    expect(freshPart(first, noon('2026-12-08'))).toBe(0.5);
    expect(freshPart(first, noon('2026-12-31'))).toBe(0);
    expect(freshPart(null, noon('2026-11-01'))).toBe(0);
    expect(freshEndsOn(first)).toBe('2026-12-31');
  });

  it('counts the day in Petra: 23:30 in Petra is still that day', () => {
    // 20:30 UTC on 1 Nov is 23:30 in Petra; 21:30 UTC is already 2 Nov there.
    expect(freshPart('2026-09-02T20:30:00.000Z', noon('2026-11-01'))).toBe(0);
    expect(freshPart('2026-09-02T21:30:00.000Z', noon('2026-11-01'))).toBeCloseTo(1 / 46, 3);
  });
});

describe('the Petra City order', () => {
  const at = noon('2026-11-18');
  const facts = (
    rating: number,
    quality = 0.5,
    reliability: number | null = 1,
    first: string | null = null,
  ): RankFacts => ({
    rating,
    quality,
    reliability,
    first_published_at: first,
  });
  const item = (key: string, f: RankFacts | null, extra: Partial<Rankable> = {}): Rankable => ({
    key,
    name: key,
    reviews: 0,
    recommended: false,
    facts: f,
    ...extra,
  });
  const keys = (category: Parameters<typeof petraCityOrder>[0], items: Rankable[]) =>
    petraCityOrder(category, items, at).map((r) => r.item.key);

  it('scores 40 / 30 / 20 / 10 where booked, 55 / 35 / 10 elsewhere', () => {
    const f = facts(0.5, 0.5, 0.5, '2026-11-18T08:00:00.000Z');
    expect(scoreParts('things_to_do', f, at)).toEqual({
      rating: 20,
      quality: 15,
      reliability: 10,
      fresh: 10,
      total: 55,
    });
    expect(scoreParts('restaurants', { ...f, reliability: null }, at)).toEqual({
      rating: 27.5,
      quality: 17.5,
      reliability: 0,
      fresh: 10,
      total: 55,
    });
  });

  it('orders by score, best first', () => {
    expect(keys('things_to_do', [item('low', facts(0.2)), item('high', facts(0.9)), item('mid', facts(0.5))])).toEqual([
      'high',
      'mid',
      'low',
    ]);
  });

  it('puts up to 3 Recommended picks first, labelled, the best of them when more are ticked', () => {
    const items = [
      item('a', facts(0.9)),
      item('p1', facts(0.1), { recommended: true }),
      item('p2', facts(0.3), { recommended: true }),
      item('p3', facts(0.5), { recommended: true }),
      item('p4', facts(0.05), { recommended: true }),
    ];
    const order = petraCityOrder('accommodation', items, at);
    expect(order.map((r) => r.item.key)).toEqual(['p3', 'p2', 'p1', 'a', 'p4']);
    expect(order.filter((r) => r.pinned)).toHaveLength(MAX_PINS);
    expect(order.find((r) => r.item.key === 'p4')?.pinned).toBe(false);
  });

  it('breaks ties by more reviews, then the older listing, then A to Z', () => {
    const f = facts(0.5);
    expect(
      keys('restaurants', [
        item('b', f, { name: 'Bravo' }),
        item('a', f, { name: 'alpha' }),
        item('many', f, { name: 'Zulu', reviews: 9 }),
        item('old', { ...f, first_published_at: '2026-01-01T00:00:00.000Z' }, { name: 'Yankee' }),
      ]),
    ).toEqual(['many', 'old', 'a', 'b']);
  });

  it('lifts a new listing, and the lift fades', () => {
    const fresh = item('new', facts(0.5, 0.5, 1, '2026-11-10T08:00:00.000Z'));
    const older = item('older', facts(0.6, 0.5, 1, '2026-01-01T08:00:00.000Z'));
    // 0.1 rating × 40 = 4 points behind, 10 points of lift ahead.
    expect(keys('things_to_do', [older, fresh])).toEqual(['new', 'older']);
    expect(petraCityOrder('things_to_do', [older, fresh], noon('2027-01-20')).map((r) => r.item.key)).toEqual([
      'older',
      'new',
    ]);
  });

  it('puts listings with no facts yet at the end, A to Z, and never changes the order for the same data', () => {
    const items = [item('z', null), item('m', facts(0.1)), item('b', null)];
    expect(keys('things_to_do', items)).toEqual(['m', 'b', 'z']);
    expect(keys('things_to_do', [...items].reverse())).toEqual(['m', 'b', 'z']);
  });
});
