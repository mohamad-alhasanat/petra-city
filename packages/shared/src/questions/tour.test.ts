import { describe, expect, it } from 'vitest';
import { qualityFacts } from '../ranking.ts';
import {
  NO_TOUR_INPUT,
  TOUR_QUALITY_KEYS,
  TourInputSchema,
  tourColumns,
  tourInputOf,
  tourOf,
  tourProblems,
} from './tour.ts';

/** Test spots: one inside Petra District, one outside it. */
const INSIDE: [number, number] = [35.44, 30.32];
const OUTSIDE: [number, number] = [35.2, 30.32];

describe("a tour's answers (Stage F3, Q182–Q184)", () => {
  it('starts with nothing said, and keeps nothing when nothing is said (Q182: all optional)', () => {
    expect(TourInputSchema.parse({})).toEqual(NO_TOUR_INPUT);
    expect(NO_TOUR_INPUT).toMatchObject({ private: null, pickup: null, end: null, stops: [], transport: [] });
    expect(tourColumns(NO_TOUR_INPUT)).toBeNull();
  });

  it('keeps pickup words only with a pickup, and the end’s words and pin only when it ends elsewhere (Q184)', () => {
    const input = TourInputSchema.parse({
      private: true,
      pickup: false,
      pickup_info: 'Test hotels',
      end: 'meeting_point',
      end_info: 'Test end',
      end_location: INSIDE,
      fitness: 'moderate',
      stops: [{ name: ' Test stop ', location: INSIDE, minutes: 30 }],
    });
    expect(tourColumns(input)).toMatchObject({
      private: true,
      pickup: false,
      pickup_info: null,
      end: 'meeting_point',
      end_info: null,
      end_location: null,
      fitness: 'moderate',
      stops: [{ name: { en: 'Test stop' }, location: INSIDE, minutes: 30 }],
    });
    const elsewhere = tourColumns({ ...input, pickup: true, end: 'elsewhere' });
    expect(elsewhere).toMatchObject({
      pickup_info: { en: 'Test hotels' },
      end_info: { en: 'Test end' },
      end_location: INSIDE,
    });
    expect(tourInputOf(elsewhere)).toEqual({ ...input, pickup: true, end: 'elsewhere' });
  });

  it('needs a stop’s name and spot, not its minutes (Q183)', () => {
    expect(TourInputSchema.safeParse({ stops: [{ name: '', location: INSIDE }] }).success).toBe(false);
    expect(TourInputSchema.safeParse({ stops: [{ name: 'Test stop' }] }).success).toBe(false);
    expect(TourInputSchema.parse({ stops: [{ name: 'Test stop', location: INSIDE }] }).stops[0]?.minutes).toBeNull();
  });

  it('refuses a spot outside Petra District, and a provider’s contact details in the words', () => {
    const answers = tourColumns(
      TourInputSchema.parse({
        pickup: true,
        pickup_info: 'Call +962 79 000 0000',
        end: 'elsewhere',
        end_location: OUTSIDE,
        stops: [
          { name: 'Test stop', location: INSIDE },
          { name: 'Test far stop', location: OUTSIDE },
        ],
      }),
    );
    expect(tourProblems(answers, 'tour')).toEqual([
      { field: 'tour.pickup_info', message: 'contact_in_text' },
      { field: 'tour.end_location', message: 'outside_boundary' },
      { field: 'tour.stops.1.location', message: 'outside_boundary' },
    ]);
    // Petra City's own words are its own: only the spots count.
    expect(tourProblems(answers, 'details.tour', { contact: false }).map((p) => p.message)).toEqual([
      'outside_boundary',
      'outside_boundary',
    ]);
  });

  it('reads a damaged copy as no answers', () => {
    expect(tourOf({ details: { tour: { private: 'yes' } } })).toBeNull();
    expect(tourOf({ details: null })).toBeNull();
  });

  it("counts a tour's answers in its listing quality, and only on Tour Guides", () => {
    const tour = tourColumns(TourInputSchema.parse({ private: false, fitness: 'easy', stops: [] }));
    const facts = qualityFacts('activities', 'tour_guides', { details: { tour } });
    const keys = facts.details.map((d) => d.key);
    expect(keys).toEqual(expect.arrayContaining([...TOUR_QUALITY_KEYS]));
    expect(facts.details.filter((d) => d.key.startsWith('tour_') && d.answered).map((d) => d.key)).toEqual([
      'tour_private',
      'tour_fitness',
    ]);
    const experience = qualityFacts('activities', 'things_to_do', { details: { tour } });
    expect(experience.details.some((d) => d.key.startsWith('tour_'))).toBe(false);
  });
});
