// A tour's own questions (Stage F3; Mohamad, 2026-11-19, Q182–Q184; canvas approved the same day): what a tour guide
// answers in Provider Mode or Petra City in the dashboard, kept in the listing's `details.tour` (model.ts), and what
// the app shows and filters on. Every answer is optional (Q182 B). Each stop has its own spot, pasted from Google Maps
// or chosen on the map (Q183); pickup is said in words and the end has its own pin when it is elsewhere (Q184). Spots
// stay inside Petra District (CLAUDE.md: scope), and the words carry no phone numbers, links or emails (Q89).
import { z } from 'zod';
import { containsPosition } from '../boundary.ts';
import { contactInText } from '../contact.ts';
import type { FieldProblem } from '../content.ts';
import { PETRA_DISTRICT } from '../district.ts';
import type { LocalizedText, TourAnswers } from '../model.ts';
import { FITNESS_LEVELS, IdSchema, MAX_STOP_MINUTES, MAX_TOUR_STOPS, TOUR_ENDS, TourAnswersSchema } from '../model.ts';

/** The longest stop name, and the longest pickup or end in words. */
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
});
export type TourInput = z.infer<typeof TourInputSchema>;

/** Nothing said yet: every answer empty. */
export const NO_TOUR_INPUT: TourInput = TourInputSchema.parse({});

const text = (value: string | null): LocalizedText | null => (value === null || value === '' ? null : { en: value });
const list = (values: readonly string[]): string[] | null => (values.length === 0 ? null : [...values]);
const english = (value: LocalizedText | null | undefined): string | null => value?.en ?? null;

/**
 * The answers as the listing keeps them; null when nothing at all is said. Pickup words go only with a pickup, and the
 * end's words and pin only with an end somewhere else.
 */
export function tourColumns(input: TourInput): TourAnswers | null {
  const answers: TourAnswers = {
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
  };
  return Object.values(answers).every((value) => value === null) ? null : answers;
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
  };
}

/** A record's tour answers, read safely (an older or a damaged copy reads as none). */
export function tourOf(record: Readonly<Record<string, unknown>> | null | undefined): TourAnswers | null {
  const details = record?.details as { tour?: unknown } | null | undefined;
  const parsed = TourAnswersSchema.safeParse(details?.tour);
  return parsed.success ? parsed.data : null;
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
    for (const key of ['pickup_info', 'end_info'] as const) {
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

/** The tour's answers the listing quality counts (Stage F3: the plan's 30% part), each answered or not. */
export const TOUR_QUALITY_KEYS = [
  'tour_private',
  'tour_pickup',
  'tour_end',
  'tour_ticket',
  'tour_fitness',
  'tour_uneven',
  'tour_after_dark',
  'tour_stops',
] as const;
export type TourQualityKey = (typeof TOUR_QUALITY_KEYS)[number];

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
  }
}
