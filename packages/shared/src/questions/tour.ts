// An activity's own questions: a tour's (Stage F3; Mohamad, 2026-11-19, Q182–Q184) and a Things To Do listing's
// (Stage F4, Q185–Q193). What a provider answers in Provider Mode or Petra City in the dashboard, kept in the listing's
// `details.tour` or `details.experience` (model.ts), and what the app shows and filters on. Every answer is optional
// (Q182 B). Each stop has its own spot, pasted from Google Maps or chosen on the map (Q183); pickup is said in words and
// the end has its own pin when it is elsewhere (Q184), as does a Things To Do listing's place when it is not the meeting
// point (Q189). With food served (Q185, Q193) come a sample menu in words (Q186) and dietary options (Q187). Spots stay
// inside Petra District (CLAUDE.md: scope), and the words carry no phone numbers, links or emails (Q89).
import { z } from 'zod';
import { containsPosition } from '../boundary.ts';
import { contactInText } from '../contact.ts';
import type { FieldProblem } from '../content.ts';
import { PETRA_DISTRICT } from '../district.ts';
import type { ExperienceAnswers, LocalizedText, TourAnswers } from '../model.ts';
import {
  ExperienceAnswersSchema,
  FITNESS_LEVELS,
  IdSchema,
  MAX_STOP_MINUTES,
  MAX_TOUR_STOPS,
  MENU_MAX,
  PARTICIPATION,
  TOUR_ENDS,
  TOUR_GUIDE_KIND,
  TourAnswersSchema,
  VENUES,
} from '../model.ts';

/** The longest stop name, and the longest pickup, end or place in words. */
export const STOP_NAME_MAX = 120;
export const TOUR_WORDS_MAX = 200;

const trimmedOrNull = (value: unknown) => {
  if (value === undefined) return null;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};
const optional = <T extends z.ZodType>(schema: T) => z.preprocess(trimmedOrNull, schema.nullable());
const yesNo = z.boolean({ error: 'choice_required' }).nullable().default(null);
const OptionValues = z
  .array(z.string().trim().min(1, 'choice_required').max(64, 'choice_required'))
  .max(40, 'choice_required')
  .default([]);
const SpotInput = z.tuple(
  [
    z.number({ error: 'number_invalid' }).min(-180, 'lng_invalid').max(180, 'lng_invalid'),
    z.number({ error: 'number_invalid' }).min(-90, 'lat_invalid').max(90, 'lat_invalid'),
  ],
  { error: 'spot_needed' },
);

/** One stop as the provider gives it: its name and its spot are needed, the minutes are not. */
export const TourStopInputSchema = z.strictObject({
  name: z.string().trim().min(1, 'text_required').max(STOP_NAME_MAX, 'text_too_long'),
  location: SpotInput,
  minutes: optional(
    z.int({ error: 'number_invalid' }).min(1, 'number_too_small').max(MAX_STOP_MINUTES, 'number_too_big'),
  ),
});

/** A tour's answers as Provider Mode sends them, in plain words; none given is "not said". */
export const TourInputSchema = z.strictObject({
  private: yesNo,
  transport: OptionValues,
  pickup: yesNo,
  pickup_info: optional(z.string().max(TOUR_WORDS_MAX, 'text_too_long')),
  end: optional(z.enum(TOUR_ENDS, { error: 'choice_required' })),
  end_info: optional(z.string().max(TOUR_WORDS_MAX, 'text_too_long')),
  end_location: SpotInput.nullable().default(null),
  entry_ticket: yesNo,
  fitness: optional(z.enum(FITNESS_LEVELS, { error: 'choice_required' })),
  uneven: yesNo,
  after_dark: yesNo,
  bring: OptionValues,
  not_suitable: OptionValues,
  stops: z.array(TourStopInputSchema).max(MAX_TOUR_STOPS, 'too_many_stops').default([]),
  trail_id: optional(IdSchema),
  food: yesNo,
  menu: optional(z.string().max(MENU_MAX, 'text_too_long')),
  dietary: OptionValues,
});
export type TourInput = z.infer<typeof TourInputSchema>;

/** A Things To Do listing's answers as Provider Mode sends them (Stage F4): a tour's and its own. */
export const ExperienceInputSchema = TourInputSchema.extend({
  venue: optional(z.enum(VENUES, { error: 'choice_required' })),
  venue_info: optional(z.string().max(TOUR_WORDS_MAX, 'text_too_long')),
  venue_location: SpotInput.nullable().default(null),
  participation: optional(z.enum(PARTICIPATION, { error: 'choice_required' })),
  led_by: optional(z.string().max(64, 'choice_required')),
});
export type ExperienceInput = z.infer<typeof ExperienceInputSchema>;

/** Nothing said yet: every answer empty. */
export const NO_TOUR_INPUT: TourInput = TourInputSchema.parse({});
export const NO_EXPERIENCE_INPUT: ExperienceInput = ExperienceInputSchema.parse({});

const text = (value: string | null): LocalizedText | null => (value === null || value === '' ? null : { en: value });
const list = (values: readonly string[]): string[] | null => (values.length === 0 ? null : [...values]);
const english = (value: LocalizedText | null | undefined): string | null => value?.en ?? null;
const nothingSaid = (answers: Readonly<Record<string, unknown>>) => Object.values(answers).every((v) => v === null);

/**
 * A tour's answers as the listing keeps them. Pickup words go only with a pickup, the end's words and pin only with an
 * end somewhere else, and the sample menu and dietary options only with food served.
 */
function tourAnswersOf(input: TourInput): TourAnswers {
  const food = input.food === true;
  return {
    private: input.private,
    transport: list(input.transport),
    pickup: input.pickup,
    pickup_info: input.pickup === true ? text(input.pickup_info) : null,
    end: input.end,
    end_info: input.end === 'elsewhere' ? text(input.end_info) : null,
    end_location: input.end === 'elsewhere' ? input.end_location : null,
    entry_ticket: input.entry_ticket,
    fitness: input.fitness,
    uneven: input.uneven,
    after_dark: input.after_dark,
    bring: list(input.bring),
    not_suitable: list(input.not_suitable),
    stops:
      input.stops.length === 0
        ? null
        : input.stops.map((stop) => ({ name: { en: stop.name }, location: stop.location, minutes: stop.minutes })),
    trail_id: input.trail_id,
    food: input.food,
    menu: food ? text(input.menu) : null,
    dietary: food ? list(input.dietary) : null,
  };
}

/** A tour's answers as the listing keeps them; null when nothing at all is said. */
export function tourColumns(input: TourInput): TourAnswers | null {
  const answers = tourAnswersOf(input);
  return nothingSaid(answers) ? null : answers;
}

/** A Things To Do listing's answers as kept (the place's words and pin only when it is elsewhere); null when none. */
export function experienceColumns(input: ExperienceInput): ExperienceAnswers | null {
  const elsewhere = input.venue === 'elsewhere';
  const answers: ExperienceAnswers = {
    ...tourAnswersOf(input),
    venue: input.venue,
    venue_info: elsewhere ? text(input.venue_info) : null,
    venue_location: elsewhere ? input.venue_location : null,
    participation: input.participation,
    led_by: input.led_by,
  };
  return nothingSaid(answers) ? null : answers;
}

/** A listing's kept answers as the provider's form shows them (nothing said for a listing without any). */
export function tourInputOf(answers: TourAnswers | null | undefined): TourInput {
  if (!answers) return { ...NO_TOUR_INPUT };
  return {
    private: answers.private,
    transport: answers.transport ?? [],
    pickup: answers.pickup,
    pickup_info: english(answers.pickup_info),
    end: answers.end,
    end_info: english(answers.end_info),
    end_location: answers.end_location,
    entry_ticket: answers.entry_ticket,
    fitness: answers.fitness,
    uneven: answers.uneven,
    after_dark: answers.after_dark,
    bring: answers.bring ?? [],
    not_suitable: answers.not_suitable ?? [],
    stops: (answers.stops ?? []).map((stop) => ({
      name: stop.name.en,
      location: stop.location,
      minutes: stop.minutes,
    })),
    trail_id: answers.trail_id,
    food: answers.food,
    menu: english(answers.menu),
    dietary: answers.dietary ?? [],
  };
}

export function experienceInputOf(answers: ExperienceAnswers | null | undefined): ExperienceInput {
  if (!answers) return { ...NO_EXPERIENCE_INPUT };
  return {
    ...tourInputOf(answers),
    venue: answers.venue,
    venue_info: english(answers.venue_info),
    venue_location: answers.venue_location,
    participation: answers.participation,
    led_by: answers.led_by,
  };
}

/** A record's tour answers, read safely (an older or a damaged copy reads as none). */
export function tourOf(record: Readonly<Record<string, unknown>> | null | undefined): TourAnswers | null {
  const details = record?.details as { tour?: unknown } | null | undefined;
  const parsed = TourAnswersSchema.safeParse(details?.tour);
  return parsed.success ? parsed.data : null;
}

/** A record's Things To Do answers, read safely. */
export function experienceOf(record: Readonly<Record<string, unknown>> | null | undefined): ExperienceAnswers | null {
  const details = record?.details as { experience?: unknown } | null | undefined;
  const parsed = ExperienceAnswersSchema.safeParse(details?.experience);
  return parsed.success ? parsed.data : null;
}

/**
 * An activity's answers, whichever its page: a tour's (with nothing said of a Things To Do listing's own questions) or
 * a Things To Do listing's. What the app's pages, filters and Go read.
 */
export function activityAnswersOf(
  record: Readonly<Record<string, unknown>> | null | undefined,
): ExperienceAnswers | null {
  if (record?.kind !== TOUR_GUIDE_KIND) return experienceOf(record);
  const tour = tourOf(record);
  return tour
    ? { ...tour, venue: null, venue_info: null, venue_location: null, participation: null, led_by: null }
    : null;
}

/**
 * Who leads an experience, as visitors read it after "Led by" (Q191: "Led by a chef"): the list's words with a small
 * first letter (unless its first word is written in capitals), after "a" or "an". English only for now.
 */
export function leaderWords(label: string): string {
  const words = label.trim().replace(/\s+/g, ' ');
  if (words === '') return '';
  const first = words.split(' ')[0] ?? words;
  const capitals = first.length > 1 && first === first.toUpperCase();
  const small = capitals ? words : words.charAt(0).toLowerCase() + words.slice(1);
  return `${/^[aeiou]/i.test(words) ? 'an' : 'a'} ${small}`;
}

const inDistrict = (spot: readonly [number, number]) => containsPosition(PETRA_DISTRICT, [spot[0], spot[1]]);

/**
 * What stops a tour's answers from being sent or published (beyond their shape): a spot outside Petra District, and
 * (`contact`: a provider's words, Q89) a phone number, link or email in the words. `at` is the answers' path in the
 * form ("tour" in Provider Mode, "details.tour" in the dashboard), so each problem names its box.
 */
export function tourProblems(
  answers: TourAnswers | null | undefined,
  at: string,
  { contact = true }: { contact?: boolean } = {},
): FieldProblem[] {
  if (!answers) return [];
  const problems: FieldProblem[] = [];
  if (contact) {
    for (const key of ['pickup_info', 'end_info', 'menu'] as const) {
      if (contactInText(answers[key]?.en)) problems.push({ field: `${at}.${key}`, message: 'contact_in_text' });
    }
  }
  if (answers.end_location && !inDistrict(answers.end_location)) {
    problems.push({ field: `${at}.end_location`, message: 'outside_boundary' });
  }
  (answers.stops ?? []).forEach((stop, i) => {
    if (contact && contactInText(stop.name.en)) {
      problems.push({ field: `${at}.stops.${i}.name`, message: 'contact_in_text' });
    }
    if (!inDistrict(stop.location)) problems.push({ field: `${at}.stops.${i}.location`, message: 'outside_boundary' });
  });
  return problems;
}

/** A Things To Do listing's problems: a tour's, and its place's words and spot (Stage F4). */
export function experienceProblems(
  answers: ExperienceAnswers | null | undefined,
  at: string,
  { contact = true }: { contact?: boolean } = {},
): FieldProblem[] {
  if (!answers) return [];
  const problems = tourProblems(answers, at, { contact });
  if (contact && contactInText(answers.venue_info?.en)) {
    problems.push({ field: `${at}.venue_info`, message: 'contact_in_text' });
  }
  if (answers.venue_location && !inDistrict(answers.venue_location)) {
    problems.push({ field: `${at}.venue_location`, message: 'outside_boundary' });
  }
  return problems;
}

/** The tour's answers the listing quality counts (Stage F3: the plan's 30% part; food from F4), each answered or not. */
export const TOUR_QUALITY_KEYS = [
  'tour_private',
  'tour_pickup',
  'tour_end',
  'tour_ticket',
  'tour_fitness',
  'tour_uneven',
  'tour_after_dark',
  'tour_stops',
  'tour_food',
] as const;
export type TourQualityKey = (typeof TOUR_QUALITY_KEYS)[number];

/**
 * A Things To Do listing's: the questions that fit any experience (Stage F4). Stops, the trail, the Petra entry ticket
 * and where it ends are left out, so an experience in one place is not marked down for having none.
 */
export const EXPERIENCE_QUALITY_KEYS = [
  'tour_private',
  'tour_pickup',
  'tour_fitness',
  'tour_uneven',
  'tour_after_dark',
  'tour_food',
  'experience_participation',
  'experience_led_by',
  'experience_venue',
] as const;
export type ExperienceQualityKey = (typeof EXPERIENCE_QUALITY_KEYS)[number];

/** Whether a tour has answered one of the questions the quality counts. */
export function tourAnswered(answers: TourAnswers | null, key: TourQualityKey): boolean {
  if (!answers) return false;
  switch (key) {
    case 'tour_private':
      return answers.private !== null;
    case 'tour_pickup':
      return answers.pickup !== null;
    case 'tour_end':
      return answers.end !== null;
    case 'tour_ticket':
      return answers.entry_ticket !== null;
    case 'tour_fitness':
      return answers.fitness !== null;
    case 'tour_uneven':
      return answers.uneven !== null;
    case 'tour_after_dark':
      return answers.after_dark !== null;
    case 'tour_stops':
      return (answers.stops ?? []).length > 0;
    case 'tour_food':
      return answers.food !== null;
  }
}

/** Whether a Things To Do listing has answered one of the questions its quality counts. */
export function experienceAnswered(answers: ExperienceAnswers | null, key: ExperienceQualityKey): boolean {
  if (!answers) return false;
  switch (key) {
    case 'experience_participation':
      return answers.participation !== null;
    case 'experience_led_by':
      return answers.led_by !== null;
    case 'experience_venue':
      return answers.venue !== null;
    default:
      return tourAnswered(answers, key);
  }
}
