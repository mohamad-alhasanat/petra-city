// What a visitor tells the trip planner in the six steps of Plan my trip (Stage G1; Mohamad, 2026-12-10/11, Q283–Q287,
// Q294, Q298, his budget note): when, who is coming, interests, pace and hours, needs, the stay, arriving and leaving,
// and a budget in JOD. Kept with the plan on the phone, so a plan can be made again or changed.
import { z } from 'zod';
import { addDays } from '../availability.ts';
import { MAX_CHILD_AGE, MAX_GUESTS, START_TIME_PATTERN } from '../booking.ts';
import { TRIP_WORDS_MAX } from '../model.ts';
import { PACES, TRIP_PLANNER_DEFAULTS } from '../settings.ts';
import type { Pace, TripPlannerSettings } from '../settings.ts';

/** 1 to 7 days (Q287). */
export const MAX_PLAN_DAYS = 7;
/** The most interests a visitor picks at once. */
export const MAX_PLAN_INTERESTS = 20;
/** The highest budget the wizard takes, in JOD. */
export const MAX_BUDGET_JOD = 100_000;

/** Where the visitor sleeps (step 5): a place we find, one they booked themselves, or no night (a day visit). */
export const STAY_CHOICES = ['find', 'own', 'day_visit'] as const;
export type StayChoice = (typeof STAY_CHOICES)[number];

const clock = z.string({ error: 'time_invalid' }).regex(START_TIME_PATTERN, 'time_invalid');

/**
 * Arriving on the first day or leaving on the last (Q298): with a transfer, its pickup time and the place typed in the
 * visitor's words (Q158: never a pin); without one, the time they reach or leave Petra. Null time: "Not sure yet" (the
 * day's usual hours).
 */
export const TripEndSchema = z.strictObject({
  transfer: z.boolean(),
  place: z.string().trim().max(TRIP_WORDS_MAX, 'text_too_long'),
  time: clock.nullable(),
});
export type TripEnd = z.infer<typeof TripEndSchema>;

export const TripChoicesSchema = z
  .strictObject({
    /** The first day, a date in Petra. */
    start: z.iso.date({ error: 'date_invalid' }),
    days: z.int({ error: 'number_invalid' }).min(1, 'number_invalid').max(MAX_PLAN_DAYS, 'number_invalid'),
    adults: z.int({ error: 'number_invalid' }).min(1, 'adult_needed').max(MAX_GUESTS, 'too_many_guests'),
    /** Each child's age (under 18): each listing counts children and infants by its own ages (Q157). */
    children: z.array(z.int().min(0).max(MAX_CHILD_AGE)).max(MAX_GUESTS),
    /** Values of the `trip_interest` list. */
    interests: z.array(z.string().min(1).max(64)).min(1, 'choice_required').max(MAX_PLAN_INTERESTS),
    pace: z.enum(PACES, { error: 'choice_required' }),
    /** "Start my day around" and "Finish around" (Q294). */
    day_start: clock,
    day_end: clock,
    wheelchair: z.boolean(),
    stroller: z.boolean(),
    stay: z.enum(STAY_CHOICES, { error: 'choice_required' }),
    arrive: TripEndSchema,
    leave: TripEndSchema,
    /** For the whole group, for everything Petra City books, in fils (1 JOD = 1,000); null: no budget. */
    budget_fils: z
      .int({ error: 'number_invalid' })
      .min(0, 'number_invalid')
      .max(MAX_BUDGET_JOD * 1000, 'number_invalid')
      .nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.adults + value.children.length > MAX_GUESTS) {
      ctx.addIssue({ code: 'custom', path: ['children'], message: 'too_many_guests' });
    }
    if (value.day_end <= value.day_start) {
      ctx.addIssue({ code: 'custom', path: ['day_end'], message: 'ends_before_start' });
    }
    for (const end of ['arrive', 'leave'] as const) {
      if (value[end].transfer && value[end].place === '') {
        ctx.addIssue({ code: 'custom', path: [end, 'place'], message: 'text_required' });
      }
      if (value[end].transfer && value[end].time === null) {
        ctx.addIssue({ code: 'custom', path: [end, 'time'], message: 'time_required' });
      }
    }
    // One day: they leave after they arrive.
    if (
      value.days === 1 &&
      value.arrive.time !== null &&
      value.leave.time !== null &&
      value.leave.time <= value.arrive.time
    ) {
      ctx.addIssue({ code: 'custom', path: ['leave', 'time'], message: 'leaves_before_arriving' });
    }
    // A day visit has no night; a place to stay needs at least one (a plan of 2 days or more).
    if (value.stay === 'find' && value.days < 2) {
      ctx.addIssue({ code: 'custom', path: ['stay'], message: 'choice_required' });
    }
  });
export type TripChoices = z.infer<typeof TripChoicesSchema>;

/** The plan's dates, first to last. */
export const planDates = (choices: Pick<TripChoices, 'start' | 'days'>): string[] =>
  Array.from({ length: choices.days }, (_, i) => addDays(choices.start, i));

/** The nights a stay covers: every night of the plan but the last day's (none for a day visit). */
export const planNights = (choices: Pick<TripChoices, 'start' | 'days' | 'stay'>): string[] =>
  choices.stay === 'find' ? planDates(choices).slice(0, -1) : [];

/** Everyone who comes. */
export const guestsOf = (choices: Pick<TripChoices, 'adults' | 'children'>): number =>
  choices.adults + choices.children.length;

/** A new plan's first choices: the starting hours from Settings → Trip planner (Q294), a Moderate pace. */
export function firstChoices(start: string, settings: TripPlannerSettings = TRIP_PLANNER_DEFAULTS): TripChoices {
  return {
    start,
    days: 1,
    adults: 2,
    children: [],
    interests: [],
    pace: 'moderate' satisfies Pace,
    day_start: settings.day_start,
    day_end: settings.day_end,
    wheelchair: false,
    stroller: false,
    stay: 'day_visit',
    arrive: { transfer: false, place: '', time: null },
    leave: { transfer: false, place: '', time: null },
    budget_fils: null,
  };
}
