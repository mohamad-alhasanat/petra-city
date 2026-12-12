// Trip interests (Stage G1; Mohamad, 2026-12-10, Q284 A): a choice list Mohamad edits (Choice lists → Trip interests).
// Each option says what it includes, in the option's `rules`: the app categories, the Things To Do types (any, or the ones
// he chooses) and the trails (none, all, or the ones he chooses). A visitor picks one or more in step 3 of Plan my trip;
// what matches comes first in the plan (Q286).
import { z } from 'zod';
import { IdSchema, TOUR_GUIDE_KIND } from '../model.ts';
import type { TRIP_INTEREST_OPTIONS } from '../model.ts';

/** The categories an interest may include: the app's, with events apart from Things To Do (an evening interest). */
export const INTEREST_CATEGORIES = [
  'archaeological_sites',
  'viewpoints',
  'tour_guides',
  'things_to_do',
  'restaurants',
  'events',
] as const;
export type InterestCategory = (typeof INTEREST_CATEGORIES)[number];

export const INTEREST_TRAILS = ['none', 'all', 'chosen'] as const;
export type InterestTrails = (typeof INTEREST_TRAILS)[number];

/** The most Things To Do types and trails one interest names. */
export const MAX_INTEREST_KINDS = 50;
export const MAX_INTEREST_TRAILS = 200;

export const InterestRulesSchema = z.strictObject({
  categories: z
    .array(z.enum(INTEREST_CATEGORIES, { error: 'choice_required' }))
    .max(INTEREST_CATEGORIES.length)
    .transform((list) => [...new Set(list)]),
  /** Things To Do types (values of the `activity_kind` list) it includes; null: any type. */
  kinds: z
    .array(z.string().trim().min(1).max(64))
    .max(MAX_INTEREST_KINDS)
    .nullable()
    .transform((list) => (list === null ? null : [...new Set(list)])),
  trails: z.enum(INTEREST_TRAILS, { error: 'choice_required' }),
  /** The trails it includes when `trails` is "chosen". */
  trail_ids: z
    .array(IdSchema)
    .max(MAX_INTEREST_TRAILS)
    .transform((list) => [...new Set(list)]),
});
export type InterestRules = z.infer<typeof InterestRulesSchema>;

/** An interest that includes nothing yet (a new option): Mohamad then says what it includes. */
export const NO_INTEREST_RULES: InterestRules = { categories: [], kinds: null, trails: 'none', trail_ids: [] };

/**
 * What the starter interests include (the G canvas, board 21, 2026-12-11). Where the canvas says "the types you choose",
 * no Things To Do type is chosen yet (an empty list): Mohamad picks them, so nothing is invented. The same values are
 * written out in migration 043.
 */
export const STARTER_INTEREST_RULES: Readonly<Record<(typeof TRIP_INTEREST_OPTIONS)[number], InterestRules>> = {
  history_archaeology: {
    categories: ['archaeological_sites', 'tour_guides'],
    kinds: null,
    trails: 'none',
    trail_ids: [],
  },
  hiking_viewpoints: { categories: ['viewpoints'], kinds: null, trails: 'all', trail_ids: [] },
  food_cooking: { categories: ['restaurants', 'things_to_do'], kinds: [], trails: 'none', trail_ids: [] },
  culture_local_life: { categories: ['things_to_do'], kinds: [], trails: 'none', trail_ids: [] },
  family_time: { categories: ['things_to_do'], kinds: [], trails: 'none', trail_ids: [] },
  evenings: { categories: ['events', 'things_to_do'], kinds: [], trails: 'none', trail_ids: [] },
};

/** An option's rules, read safely: none, or a damaged copy, reads as including nothing. */
export function interestRulesOf(value: unknown): InterestRules {
  let raw = value;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw) as unknown;
    } catch {
      raw = null;
    }
  }
  const parsed = InterestRulesSchema.safeParse(raw);
  return parsed.success ? parsed.data : NO_INTEREST_RULES;
}

/** POST /options/:id/rules: what a trip interest includes, with the version shown. */
export const SaveInterestRulesRequestSchema = z.strictObject({
  updated_at: z.string().min(1),
  rules: InterestRulesSchema,
});

/** A trip interest as the planner and the wizard read it (from the content pack's options file). */
export interface TripInterest {
  readonly value: string;
  readonly label: string;
  readonly rules: InterestRules;
}

/** What a record is, for matching interests: an app category and an activity's type, or a trail. */
export type InterestSubject =
  | { readonly category: Exclude<InterestCategory, 'things_to_do'> }
  | { readonly category: 'things_to_do'; readonly kind: string }
  | { readonly category: 'trails'; readonly id: string };

/** Whether an interest includes a record. */
export function interestIncludes(rules: InterestRules, subject: InterestSubject): boolean {
  if (subject.category === 'trails') {
    return rules.trails === 'all' || (rules.trails === 'chosen' && rules.trail_ids.includes(subject.id));
  }
  if (!rules.categories.includes(subject.category)) return false;
  if (subject.category !== 'things_to_do') return true;
  return rules.kinds === null || rules.kinds.includes(subject.kind);
}

/** The chosen interests (their values, in the visitor's order) that include a record. */
export function matchedInterests(
  interests: readonly TripInterest[],
  chosen: readonly string[],
  subject: InterestSubject,
): string[] {
  return chosen.filter((value) => {
    const interest = interests.find((i) => i.value === value);
    return interest !== undefined && interestIncludes(interest.rules, subject);
  });
}

/** An activity's subject: a tour guide's tour is Tour Guides, every other type Things To Do. */
export const activitySubject = (kind: string): InterestSubject =>
  kind === TOUR_GUIDE_KIND ? { category: 'tour_guides' } : { category: 'things_to_do', kind };
