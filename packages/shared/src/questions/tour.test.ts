import { describe, expect, it } from 'vitest';
import { qualityFacts } from '../ranking.ts';
import {
  EXPERIENCE_QUALITY_KEYS,
  ExperienceInputSchema,
  NO_EXPERIENCE_INPUT,
  NO_TOUR_INPUT,
  TOUR_QUALITY_KEYS,
  TourInputSchema,
  activityAnswersOf,
  experienceColumns,
  experienceInputOf,
  experienceOf,
  experienceProblems,
  leaderWords,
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
    // A Things To Do listing counts its own answers (Stage F4), never a tour's.
    const experience = qualityFacts('activities', 'things_to_do', { details: { tour } });
    expect(experience.details.filter((d) => d.answered)).toEqual([]);
    expect(experience.details.map((d) => d.key)).toEqual(expect.arrayContaining([...EXPERIENCE_QUALITY_KEYS]));
  });
});

describe("food, and a Things To Do listing's own questions (Stage F4, Q185–Q193)", () => {
  it('keeps the sample menu and dietary options only with food served (Q185)', () => {
    const input = TourInputSchema.parse({ food: false, menu: 'Test menu', dietary: ['test_vegan'] });
    expect(tourColumns(input)).toMatchObject({ food: false, menu: null, dietary: null });
    const served = tourColumns({ ...input, food: true });
    expect(served).toMatchObject({ food: true, menu: { en: 'Test menu' }, dietary: ['test_vegan'] });
    expect(tourInputOf(served)).toEqual({ ...input, food: true });
  });

  it('reads answers saved before F4, without the food questions, as not said', () => {
    const before = tourColumns(TourInputSchema.parse({ private: true }));
    const { food: _food, menu: _menu, dietary: _dietary, ...saved } = before!;
    expect(tourOf({ details: { tour: saved } })).toMatchObject({
      private: true,
      food: null,
      menu: null,
      dietary: null,
    });
  });

  it("keeps a Things To Do listing's place words and pin only when it is elsewhere (Q189)", () => {
    expect(ExperienceInputSchema.parse({})).toEqual(NO_EXPERIENCE_INPUT);
    expect(experienceColumns(NO_EXPERIENCE_INPUT)).toBeNull();
    const input = ExperienceInputSchema.parse({
      venue: 'meeting_point',
      venue_info: 'Test farm',
      venue_location: INSIDE,
      participation: 'hands_on',
      led_by: 'test_chef',
    });
    expect(experienceColumns(input)).toMatchObject({
      venue: 'meeting_point',
      venue_info: null,
      venue_location: null,
      participation: 'hands_on',
      led_by: 'test_chef',
    });
    const elsewhere = experienceColumns({ ...input, venue: 'elsewhere' });
    expect(elsewhere).toMatchObject({ venue_info: { en: 'Test farm' }, venue_location: INSIDE });
    expect(experienceInputOf(elsewhere)).toEqual({ ...input, venue: 'elsewhere' });
  });

  it('refuses a place outside Petra District, and contact details in the menu or the place words', () => {
    const answers = experienceColumns(
      ExperienceInputSchema.parse({
        food: true,
        menu: 'Write to test@example.test',
        venue: 'elsewhere',
        venue_info: 'Call +962 79 000 0000',
        venue_location: OUTSIDE,
      }),
    );
    expect(experienceProblems(answers, 'experience')).toEqual([
      { field: 'experience.menu', message: 'contact_in_text' },
      { field: 'experience.venue_info', message: 'contact_in_text' },
      { field: 'experience.venue_location', message: 'outside_boundary' },
    ]);
    expect(experienceProblems(answers, 'details.experience', { contact: false }).map((p) => p.message)).toEqual([
      'outside_boundary',
    ]);
  });

  it("reads an activity's answers whichever its page", () => {
    const tour = tourColumns(TourInputSchema.parse({ private: true, food: true, dietary: ['test_vegan'] }));
    expect(activityAnswersOf({ kind: 'guided_tour', details: { tour } })).toMatchObject({
      private: true,
      dietary: ['test_vegan'],
      participation: null,
      venue: null,
    });
    const experience = experienceColumns(ExperienceInputSchema.parse({ participation: 'both' }));
    expect(activityAnswersOf({ kind: 'cooking', details: { experience } })).toMatchObject({ participation: 'both' });
    // A Things To Do listing never reads a tour's answers, nor a tour a Things To Do listing's.
    expect(activityAnswersOf({ kind: 'cooking', details: { tour } })).toBeNull();
    expect(experienceOf({ details: { experience: { participation: 'dance' } } })).toBeNull();
  });

  it("counts a Things To Do listing's answers that fit any experience, not its stops", () => {
    const experience = experienceColumns(
      ExperienceInputSchema.parse({
        food: false,
        participation: 'watch',
        stops: [{ name: 'Test stop', location: INSIDE }],
      }),
    );
    const facts = qualityFacts('activities', 'things_to_do', { details: { experience } });
    expect(facts.details.filter((d) => d.answered).map((d) => d.key)).toEqual([
      'tour_food',
      'experience_participation',
    ]);
    expect(facts.details.some((d) => d.key === 'tour_stops')).toBe(false);
  });
});

describe('who leads an experience, in words (Q191)', () => {
  it('reads "Led by a chef", with an before a vowel, and keeps capitals', () => {
    expect(['Chef', 'Instructor', 'Host', ' Test  guide ', 'TEST cook', ''].map(leaderWords)).toEqual([
      'a chef',
      'an instructor',
      'a host',
      'a test guide',
      'a TEST cook',
      '',
    ]);
  });
});
