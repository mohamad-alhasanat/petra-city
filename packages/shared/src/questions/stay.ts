// A place to stay's own questions and its room types (Stage F8; Mohamad, 2026-11-24/25, Q220–Q228, canvas and plan
// approved 2026-11-25), after Booking.com's property questions, in our own words. Check-in from and until, and
// check-out until, in place of opening hours (Q227); the place's facilities (Q224); its house rules; and up to 10 room
// types (Q220), each with who fits (Q221), its beds, extra beds and free cribs (Q222), breakfast (Q223), up to 3 of the
// listing's own photos (Q226) and one price per night for the whole room (Q155, Q225). Booking them comes with F9.
// Kept in the listing's `details.stay` (model.ts). The words carry no phone numbers, links or emails (Q89).
import { z } from 'zod';
import { MAX_PRICE_FILS, START_TIME_PATTERN, VERSION_ID_PATTERN, VERSION_NAME_MAX } from '../booking.ts';
import { contactInText } from '../contact.ts';
import type { FieldProblem } from '../content.ts';
import {
  BREAKFAST_CHOICES,
  CHILDREN_RULES,
  MAX_BED_KINDS,
  MAX_BEDROOMS,
  MAX_BEDS_OF_TYPE,
  MAX_CHILD_FROM_AGE,
  MAX_EXTRA_BEDS,
  MAX_ROOM_PHOTOS,
  MAX_ROOM_SIZE_M2,
  MAX_ROOM_SLEEPS,
  MAX_ROOM_TYPES,
  MAX_MIN_NIGHTS,
  MAX_ROOMS_OF_TYPE,
  MAX_SEASONS,
  MAX_STAY_OPTIONS,
  PARTIES_RULES,
  PETS_RULES,
  SMOKING_RULES,
  StayAnswersSchema,
} from '../model.ts';
import type { LocalizedText, Room, Season, StayAnswers } from '../model.ts';
import { ULID_PATTERN } from '../ulid.ts';

const trimmedOrNull = (value: unknown) => {
  if (value === undefined) return null;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};
const optional = <T extends z.ZodType>(schema: T) => z.preprocess(trimmedOrNull, schema.nullable());
const whole = (min: number, max: number) =>
  optional(z.int({ error: 'number_invalid' }).min(min, 'number_invalid').max(max, 'number_invalid'));
const time = optional(z.string().regex(START_TIME_PATTERN, 'time_invalid'));
/** Values of a choice list (checked by the API, Q88), each once, in the order chosen. */
const optionValues = z
  .array(z.string().trim().min(1, 'choice_required').max(64, 'choice_required'))
  .max(MAX_STAY_OPTIONS, 'choice_required')
  .default([]);
const unique = (values: readonly string[]) => new Set(values).size === values.length;

// ── What the provider sends ─────────────────────────────────────────────────────────────────────

/** One bed type of a room type and how many (a value of the `bed_type` list). */
export const RoomBedInputSchema = z.strictObject({
  type: z.string().trim().min(1, 'choice_required').max(64, 'choice_required'),
  count: z.int({ error: 'number_invalid' }).min(1, 'number_invalid').max(MAX_BEDS_OF_TYPE, 'number_invalid'),
});

/** A price for chosen dates as the provider gives it (Q233, Stage F9): its first and last night, and its price per night. */
export const SeasonInputSchema = z.strictObject({
  from: z.iso.date({ error: 'date_invalid' }),
  to: z.iso.date({ error: 'date_invalid' }),
  price_fils: z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(MAX_PRICE_FILS, 'number_invalid'),
});

/** One room type as the provider gives it (canvas board 3): a draft may leave numbers out; sending needs them. */
export const RoomInputSchema = z.strictObject({
  id: z.string().regex(VERSION_ID_PATTERN, 'value_invalid'),
  name: z.string().trim().max(VERSION_NAME_MAX, 'text_too_long').default(''),
  count: whole(1, MAX_ROOMS_OF_TYPE),
  whole_place: z.boolean({ error: 'choice_required' }).default(false),
  bedrooms: whole(1, MAX_BEDROOMS),
  beds: z
    .array(RoomBedInputSchema)
    .max(MAX_BED_KINDS, 'too_many_beds')
    .default([])
    .refine((beds) => unique(beds.map((b) => b.type)), 'value_invalid'),
  sleeps: whole(1, MAX_ROOM_SLEEPS),
  max_adults: whole(1, MAX_ROOM_SLEEPS),
  size_m2: whole(1, MAX_ROOM_SIZE_M2),
  features: optionValues,
  breakfast: optional(z.enum(BREAKFAST_CHOICES, { error: 'choice_required' })),
  extra_beds: whole(0, MAX_EXTRA_BEDS),
  extra_bed_fils: whole(0, MAX_PRICE_FILS),
  cribs: z.boolean({ error: 'choice_required' }).default(false),
  photos: z
    .array(z.string().regex(ULID_PATTERN, 'value_invalid'))
    .max(MAX_ROOM_PHOTOS, 'too_many_photos')
    .default([])
    .refine(unique, 'value_invalid'),
  price_fils: whole(0, MAX_PRICE_FILS),
  /** Booking (Stage F9): the fewest nights (Q235) and prices for chosen dates (Q233). */
  min_nights: whole(1, MAX_MIN_NIGHTS),
  seasons: z.array(SeasonInputSchema).max(MAX_SEASONS, 'too_many_seasons').default([]),
});
export type RoomInput = z.infer<typeof RoomInputSchema>;

/** A place to stay's answers as Provider Mode sends them (canvas boards 1 and 2), in plain words. */
export const StayInputSchema = z.strictObject({
  check_in_from: time,
  check_in_until: time,
  check_out_until: time,
  facilities: optionValues,
  children: optional(z.enum(CHILDREN_RULES, { error: 'choice_required' })),
  children_from_age: whole(1, MAX_CHILD_FROM_AGE),
  pets: optional(z.enum(PETS_RULES, { error: 'choice_required' })),
  smoking: optional(z.enum(SMOKING_RULES, { error: 'choice_required' })),
  parties: optional(z.enum(PARTIES_RULES, { error: 'choice_required' })),
  quiet_from: time,
  quiet_until: time,
  rooms: z
    .array(RoomInputSchema)
    .max(MAX_ROOM_TYPES, 'too_many_rooms')
    .default([])
    .refine((rooms) => unique(rooms.map((r) => r.id)), 'value_invalid'),
});
export type StayInput = z.infer<typeof StayInputSchema>;

/** Nothing said yet. */
export const NO_STAY_INPUT: StayInput = StayInputSchema.parse({});

const text = (value: string | null | undefined): LocalizedText | null =>
  value === null || value === undefined || value.trim() === '' ? null : { en: value.trim() };
const english = (value: LocalizedText | null | undefined): string | null => value?.en ?? null;
/** None chosen is kept as null; each value once. */
const listOrNull = (values: readonly string[]): string[] | null => (values.length === 0 ? null : [...new Set(values)]);

const roomColumns = (r: RoomInput): Room => {
  const extra = r.extra_beds !== null && r.extra_beds > 0;
  return {
    id: r.id,
    name: text(r.name),
    count: r.count,
    whole_place: r.whole_place,
    // Bedrooms belong to a whole place (Q168).
    bedrooms: r.whole_place ? r.bedrooms : null,
    beds: r.beds.length === 0 ? null : r.beds.map((b) => ({ type: b.type, count: b.count })),
    sleeps: r.sleeps,
    max_adults: r.max_adults,
    size_m2: r.size_m2,
    features: listOrNull(r.features),
    breakfast: r.breakfast,
    extra_beds: r.extra_beds,
    // A price per extra bed only where there are extra beds.
    extra_bed_fils: extra ? r.extra_bed_fils : null,
    cribs: r.cribs,
    photos: listOrNull(r.photos),
    price_fils: r.price_fils,
    // 1 night, or none said: any stay (Q235).
    min_nights: r.min_nights !== null && r.min_nights > 1 ? r.min_nights : null,
    seasons:
      r.seasons.length === 0 ? null : r.seasons.map((s) => ({ from: s.from, to: s.to, price_fils: s.price_fils })),
  };
};

/** A place to stay's answers as the listing keeps them; null when nothing at all is said. */
export function stayColumns(input: StayInput): StayAnswers | null {
  const answers: StayAnswers = {
    check_in_from: input.check_in_from,
    check_in_until: input.check_in_until,
    check_out_until: input.check_out_until,
    facilities: listOrNull(input.facilities),
    children: input.children,
    // The age belongs to "children from a set age".
    children_from_age: input.children === 'from_age' ? input.children_from_age : null,
    pets: input.pets,
    smoking: input.smoking,
    parties: input.parties,
    quiet_from: input.quiet_from,
    quiet_until: input.quiet_until,
    rooms: input.rooms.length === 0 ? null : input.rooms.map(roomColumns),
  };
  return Object.values(answers).every((v) => v === null) ? null : answers;
}

/** A listing's kept answers as the provider's form shows them. */
export function stayInputOf(answers: StayAnswers | null | undefined): StayInput {
  if (!answers) return { ...NO_STAY_INPUT, facilities: [], rooms: [] };
  return {
    check_in_from: answers.check_in_from,
    check_in_until: answers.check_in_until,
    check_out_until: answers.check_out_until,
    facilities: [...(answers.facilities ?? [])],
    children: answers.children,
    children_from_age: answers.children_from_age,
    pets: answers.pets,
    smoking: answers.smoking,
    parties: answers.parties,
    quiet_from: answers.quiet_from,
    quiet_until: answers.quiet_until,
    rooms: (answers.rooms ?? []).map((r) => ({
      id: r.id,
      name: english(r.name) ?? '',
      count: r.count,
      whole_place: r.whole_place,
      bedrooms: r.bedrooms,
      beds: (r.beds ?? []).map((b) => ({ type: b.type, count: b.count })),
      sleeps: r.sleeps,
      max_adults: r.max_adults,
      size_m2: r.size_m2,
      features: [...(r.features ?? [])],
      breakfast: r.breakfast,
      extra_beds: r.extra_beds,
      extra_bed_fils: r.extra_bed_fils,
      cribs: r.cribs,
      photos: [...(r.photos ?? [])],
      price_fils: r.price_fils,
      min_nights: r.min_nights,
      seasons: (r.seasons ?? []).map((s) => ({ from: s.from, to: s.to, price_fils: s.price_fils })),
    })),
  };
}

/** A record's stay answers, read safely (an older or a damaged copy reads as none). */
export function stayOf(record: Readonly<Record<string, unknown>> | null | undefined): StayAnswers | null {
  const details = record?.details as { stay?: unknown } | null | undefined;
  const parsed = StayAnswersSchema.safeParse(details?.stay);
  return parsed.success ? parsed.data : null;
}

/**
 * Where a room type's date ranges go wrong (the provider's and the dashboard's form): a range ending before it starts,
 * or one overlapping an earlier one. Null when they are fine.
 */
export function seasonProblem(
  seasons: readonly Season[] | null | undefined,
): { readonly index: number; readonly message: 'ends_before_start' | 'dates_overlap' } | null {
  const list = seasons ?? [];
  for (let i = 0; i < list.length; i += 1) {
    const s = list[i] as Season;
    if (s.to < s.from) return { index: i, message: 'ends_before_start' };
    for (let j = 0; j < i; j += 1) {
      const other = list[j] as Season;
      if (s.from <= other.to && other.from <= s.to) return { index: i, message: 'dates_overlap' };
    }
  }
  return null;
}

// ── What sending and publishing need ────────────────────────────────────────────────────────────

/**
 * What stops a place to stay's answers from being sent or published, beyond their shape (plan approved 2026-11-25):
 * check-in from and check-out until; the age, for children from a set age; both ends of the quiet hours; at least one
 * room type, each with its name, how many, who fits (adults no more than it sleeps), its bedrooms if a whole place, the
 * price of its extra beds, and its price per night; and (`contact`: a provider's words, Q89) no phone number, link or
 * email in a room type's name. `at` is the answers' path in the form ("stay" in Provider Mode, "details.stay" in the
 * dashboard), so each problem names its box.
 */
export function stayProblems(
  answers: StayAnswers | null | undefined,
  at: string,
  { contact = true }: { contact?: boolean } = {},
): FieldProblem[] {
  const problems: FieldProblem[] = [];
  const field = (key: string) => `${at}.${key}`;
  if (!answers?.check_in_from) problems.push({ field: field('check_in_from'), message: 'time_required' });
  if (!answers?.check_out_until) problems.push({ field: field('check_out_until'), message: 'time_required' });
  if (answers?.children === 'from_age' && answers.children_from_age === null) {
    problems.push({ field: field('children_from_age'), message: 'number_required' });
  }
  if (answers && (answers.quiet_from === null) !== (answers.quiet_until === null)) {
    problems.push({
      field: field(answers.quiet_from === null ? 'quiet_from' : 'quiet_until'),
      message: 'time_required',
    });
  }
  const rooms = answers?.rooms ?? [];
  if (rooms.length === 0) problems.push({ field: field('rooms'), message: 'room_needed' });
  rooms.forEach((r, i) => {
    const at = (key: string) => field(`rooms.${i}.${key}`);
    if (!r.name) problems.push({ field: at('name'), message: 'text_required' });
    else if (contact && contactInText(r.name.en)) problems.push({ field: at('name'), message: 'contact_in_text' });
    for (const key of ['count', 'sleeps', 'max_adults'] as const) {
      if (r[key] === null) problems.push({ field: at(key), message: 'number_required' });
    }
    // Children fill the places the adults leave (Q221): never more adults than the room sleeps.
    if (r.sleeps !== null && r.max_adults !== null && r.max_adults > r.sleeps) {
      problems.push({ field: at('max_adults'), message: 'number_too_big' });
    }
    if (r.whole_place && r.bedrooms === null) problems.push({ field: at('bedrooms'), message: 'number_required' });
    if (r.extra_beds !== null && r.extra_beds > 0 && r.extra_bed_fils === null) {
      problems.push({ field: at('extra_bed_fils'), message: 'price_missing' });
    }
    if (r.price_fils === null) problems.push({ field: at('price_fils'), message: 'price_missing' });
    // Prices for chosen dates (Q233): each ends on or after it starts, and none overlaps another.
    const season = seasonProblem(r.seasons);
    if (season) {
      const box = season.message === 'ends_before_start' ? 'to' : 'from';
      problems.push({ field: at(`seasons.${season.index}.${box}`), message: season.message });
    }
  });
  return problems;
}

/** A room type visitors can be shown with its price: its name, how many, who fits, and its price per night. */
export const roomReady = (r: Room): boolean =>
  r.name !== null &&
  r.count !== null &&
  r.sleeps !== null &&
  r.max_adults !== null &&
  r.max_adults <= r.sleeps &&
  (!r.whole_place || r.bedrooms !== null) &&
  r.price_fils !== null;

/** The room types shown to visitors: the ready ones, in the provider's order. */
export const readyRooms = (answers: StayAnswers | null | undefined): Room[] => (answers?.rooms ?? []).filter(roomReady);

/**
 * The listing's price on cards, in the price filter and in the Petra City order (as Q201: "From" its cheapest room type),
 * per night. Null for a place to stay without a priced room type yet, which keeps its own price and unit.
 */
export function stayPrice(
  answers: StayAnswers | null | undefined,
): { readonly price_fils: number; readonly price_unit: 'night' } | null {
  const prices = readyRooms(answers).map((r) => r.price_fils as number);
  return prices.length === 0 ? null : { price_fils: Math.min(...prices), price_unit: 'night' };
}

/** The prices per night of its room types, for the price filter (a stay counts once, Q201). */
export const roomPrices = (answers: StayAnswers | null | undefined): number[] =>
  readyRooms(answers).map((r) => r.price_fils as number);

/** The bedrooms of its whole places (Q168), for the Bedrooms filter. */
export const wholePlaceBedrooms = (answers: StayAnswers | null | undefined): number[] =>
  readyRooms(answers).flatMap((r) => (r.whole_place && r.bedrooms !== null ? [r.bedrooms] : []));

/** Whether one of its room types has breakfast in the price (Q223), for the Breakfast included filter. */
export const breakfastIncluded = (answers: StayAnswers | null | undefined): boolean =>
  readyRooms(answers).some((r) => r.breakfast === 'included');

/** Every ready room type includes breakfast: the card says "Breakfast included", else "Breakfast in some rooms". */
export const breakfastInAll = (answers: StayAnswers | null | undefined): boolean => {
  const rooms = readyRooms(answers);
  return rooms.length > 0 && rooms.every((r) => r.breakfast === 'included');
};

/** The most people a room type sleeps with its extra beds (Q222). */
export const sleepsWithExtraBeds = (r: Room): number => (r.sleeps ?? 0) + (r.extra_beds ?? 0);

// ── Photos (Q226) ───────────────────────────────────────────────────────────────────────────────

/** A room type's photos that the listing's gallery holds, in the order picked. */
export const roomPhotosIn = (r: Room, gallery: readonly string[]): string[] =>
  (r.photos ?? []).filter((id) => gallery.includes(id));

/** The room types' photos the gallery does not hold: each a problem on its room type's photos. */
export function strayRoomPhotos(answers: StayAnswers | null | undefined, gallery: readonly string[], at: string) {
  const problems: FieldProblem[] = [];
  (answers?.rooms ?? []).forEach((r, i) => {
    if ((r.photos ?? []).some((id) => !gallery.includes(id))) {
      problems.push({ field: `${at}.rooms.${i}.photos`, message: 'photo_not_found' });
    }
  });
  return problems;
}

/** The answers without a photo the listing no longer has (it was deleted); null when no room type named it. */
export function withoutRoomPhoto(answers: StayAnswers | null | undefined, mediaId: string): StayAnswers | null {
  if (!answers?.rooms?.some((r) => r.photos?.includes(mediaId))) return null;
  return {
    ...answers,
    rooms: answers.rooms.map((r) => {
      const photos = (r.photos ?? []).filter((id) => id !== mediaId);
      return { ...r, photos: photos.length === 0 ? null : photos };
    }),
  };
}

// ── Distances (Q228) ────────────────────────────────────────────────────────────────────────────

/**
 * A straight-line distance as visitors read it (canvas boards 4, 5 and 8): under 1 km in metres, to the nearest 50 (at
 * least 50 m); under 10 km in kilometres with one decimal; further in whole kilometres.
 */
export function distanceParts(metres: number): { readonly amount: string; readonly unit: 'm' | 'km' } {
  if (metres < 975) return { amount: String(Math.max(50, Math.round(metres / 50) * 50)), unit: 'm' };
  if (metres < 9950) return { amount: (Math.round(metres / 100) / 10).toFixed(1).replace(/\.0$/, ''), unit: 'km' };
  return { amount: String(Math.round(metres / 1000)), unit: 'km' };
}

// ── The listing quality's part for the category's own questions ─────────────────────────────────

/** The answers the listing quality counts (Stage F8: the plan's 30% part), each answered or not. */
export const STAY_QUALITY_KEYS = ['stay_times', 'stay_facilities', 'stay_rules', 'stay_rooms'] as const;
export type StayQualityKey = (typeof STAY_QUALITY_KEYS)[number];

export function stayAnswered(answers: StayAnswers | null, key: StayQualityKey): boolean {
  if (!answers) return false;
  switch (key) {
    case 'stay_times':
      return answers.check_in_from !== null && answers.check_out_until !== null;
    case 'stay_facilities':
      return (answers.facilities ?? []).length > 0;
    case 'stay_rules':
      return [answers.children, answers.pets, answers.smoking, answers.parties].some((v) => v !== null);
    case 'stay_rooms':
      return readyRooms(answers).length > 0;
  }
}
