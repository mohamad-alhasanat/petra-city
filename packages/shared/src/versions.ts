// Versions of a listing, who's coming, the price lines and the cancellation rule (Stage F5; Mohamad, 2026-11-19, Q156,
// Q157, Q160, Q163, Q194–Q201; canvas approved the same day).
// - A bookable listing has up to 3 versions, each with its own name, length, price and how it counts, start times,
//   places and the most in one booking; its words, photos, meeting point, answers and cancellation stay the listing's
//   (Q194). The listing's own columns are its first version, so a listing made before F5, and an app made before, keep
//   working; `versions` holds the second and the third.
// - How a price counts (Q195): per person (each visitor pays; a child price for the listing's children's ages, infants
//   free, Q157); per hour (the price × the length, Q146); per night (not booked here); every other unit (per group, per
//   Family, per trip, Mohamad's own) is one price for the whole party, up to N people (Q160), and a group booking uses
//   one place (Q196).
// - Booking asks adults, children and infants only when a version has a child price (Q197); everyone, infants too, uses
//   a place, and every booking has an adult. A per-person version without a child price, in a listing where another
//   version has one, charges children the adult price; infants are free (canvas, approved).
// Money in fils. Pure, so it is tested without a database or a phone.
import { z } from 'zod';
import {
  CANCELLATIONS,
  MAX_CHILD_AGE,
  MAX_GUESTS,
  MAX_PLACES,
  MAX_PRICE_FILS,
  MAX_START_TIMES,
  MAX_VERSIONS,
  START_TIME_PATTERN,
  VERSION_ID_PATTERN,
  VERSION_NAME_MAX,
  sortTimes,
} from './booking.ts';
import type { BookingTiming, Cancellation, PriceLineKind } from './booking.ts';
import type { FieldProblem } from './content.ts';
import type { LocalizedText } from './model.ts';

/** How a version's price counts (Q195). */
export type PriceCount = 'person' | 'hour' | 'night' | 'group';

/** Per person and per hour as before; per night is not booked here; every other unit is one price for the party. */
export function priceCountOf(unit: string | null | undefined): PriceCount {
  if (!unit || unit === 'person') return 'person';
  if (unit === 'hour' || unit === 'night') return unit;
  return 'group';
}

/** A version as booking and the app's pages read it. */
export interface Version {
  /** Null for the listing's own first version. */
  readonly id: string | null;
  /** Its name in English (Arabic later); null for a listing's only version. */
  readonly name: string | null;
  readonly duration_min: number | null;
  readonly price_fils: number | null;
  readonly price_unit: string | null;
  /** Per person only: the price of a child of the listing's children's ages (Q157); null: the adult price. */
  readonly child_price_fils: number | null;
  /** One price for the party (Q195): the most people in one group (Q160). */
  readonly group_size: number | null;
  readonly start_times: readonly string[];
  /** Places at each start time (or per day): people, or groups for a group price (Q196). */
  readonly places: number | null;
  /** Per person or per hour: the most people in one booking. */
  readonly max_guests: number | null;
}

const int = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) ? value : null);
const words = (value: unknown): string | null => {
  const text = typeof value === 'string' ? value : ((value as LocalizedText | null | undefined)?.en ?? null);
  return typeof text === 'string' && text.trim() !== '' ? text.trim() : null;
};
const timesOf = (value: unknown): string[] =>
  Array.isArray(value)
    ? sortTimes(value.filter((t): t is string => typeof t === 'string' && START_TIME_PATTERN.test(t)))
    : [];
/** A JSON column: text in SQLite, a value in MySQL and in the published copy. */
function parsed(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

/** A version's own fields, as stored (the listing's columns for its first, an entry of `versions` for the others). */
function versionFrom(id: string | null, raw: Readonly<Record<string, unknown>>, name: unknown): Version {
  const unit = typeof raw.price_unit === 'string' && raw.price_unit !== '' ? raw.price_unit : null;
  const count = priceCountOf(unit);
  return {
    id,
    name: words(name),
    duration_min: int(raw.duration_min),
    price_fils: int(raw.price_fils),
    price_unit: unit,
    child_price_fils: count === 'person' ? int(raw.child_price_fils) : null,
    group_size: count === 'group' ? int(raw.group_size) : null,
    start_times: timesOf(raw.start_times),
    places: int(raw.places),
    max_guests: count === 'group' ? null : int(raw.max_guests),
  };
}

/** A listing's versions, its own first (always there), then its second and third. */
export function versionsOf(record: Readonly<Record<string, unknown>>): Version[] {
  const first = versionFrom(null, record, record.version_name);
  const extra = parsed(record.versions);
  const more = (Array.isArray(extra) ? extra : [])
    .filter(
      (v): v is Record<string, unknown> =>
        v !== null && typeof v === 'object' && typeof v.id === 'string' && VERSION_ID_PATTERN.test(v.id),
    )
    .map((v) => versionFrom(v.id as string, v, v.name));
  return [first, ...more].slice(0, MAX_VERSIONS);
}

/** The version a booking names (null or none: the first); null when the listing has no such version any more. */
export function versionById(versions: readonly Version[], id: string | null | undefined): Version | null {
  if (!id) return versions[0] ?? null;
  return versions.find((v) => v.id === id) ?? null;
}

/** The listing's children's ages (Q157): a child's price is for these; infants are younger and free. */
export interface ChildAges {
  readonly from: number;
  readonly to: number;
}

export function childAgesOf(record: Readonly<Record<string, unknown>>): ChildAges | null {
  const from = int(record.child_age_from);
  const to = int(record.child_age_to);
  return from !== null && to !== null && from <= to ? { from, to } : null;
}

/** Whether booking asks adults, children and infants (Q197): a per-person version has a child price, the listing its ages. */
export const asksAges = (versions: readonly Version[], ages: ChildAges | null): boolean =>
  ages !== null && versions.some((v) => priceCountOf(v.price_unit) === 'person' && v.child_price_fils !== null);

/** Who's coming. Without ages asked, everyone is counted as an adult. */
export interface Party {
  readonly adults: number;
  readonly children: number;
  readonly infants: number;
}
export const peopleOf = (party: Party): number => party.adults + party.children + party.infants;

/**
 * One line of a price: how many, at what price each, and the amount (an infant's is 0; an hours line counts minutes).
 * A place to stay's line (Stage F9) also names its room type, and how many rooms (or extra beds) for how many nights:
 * `count` is their product.
 */
export interface PriceLine {
  readonly kind: PriceLineKind;
  readonly count: number;
  readonly price_fils: number;
  readonly amount_fils: number;
  readonly label?: string;
  readonly rooms?: number;
  readonly nights?: number;
}

/** What a party pays for a version, and the places it uses at its start time (Q196). */
export interface Quote {
  readonly lines: readonly PriceLine[];
  readonly total_fils: number;
  readonly places: number;
  readonly people: number;
}

/**
 * What a party pays for a version, line by line, and the places it uses; null when the version cannot be priced (no
 * price or unit, per night, per hour without a length).
 */
export function quoteOf(version: Version, party: Party, agesAsked: boolean): Quote | null {
  const price = version.price_fils;
  if (price === null || version.price_unit === null) return null;
  const people = peopleOf(party);
  const count = priceCountOf(version.price_unit);
  if (count === 'night') return null;
  if (count === 'group') {
    return {
      lines: [{ kind: 'group', count: 1, price_fils: price, amount_fils: price }],
      total_fils: price,
      places: 1,
      people,
    };
  }
  if (count === 'hour') {
    const minutes = version.duration_min;
    if (!minutes || minutes <= 0) return null;
    const amount = Math.round((price * minutes) / 60);
    return {
      lines: [{ kind: 'hours', count: minutes, price_fils: price, amount_fils: amount }],
      total_fils: amount,
      places: people,
      people,
    };
  }
  if (!agesAsked) {
    return {
      lines: [{ kind: 'person', count: people, price_fils: price, amount_fils: price * people }],
      total_fils: price * people,
      places: people,
      people,
    };
  }
  const childPrice = version.child_price_fils ?? price;
  const lines: PriceLine[] = [
    { kind: 'adult', count: party.adults, price_fils: price, amount_fils: price * party.adults },
  ];
  if (party.children > 0) {
    lines.push({
      kind: 'child',
      count: party.children,
      price_fils: childPrice,
      amount_fils: childPrice * party.children,
    });
  }
  if (party.infants > 0) lines.push({ kind: 'infant', count: party.infants, price_fils: 0, amount_fils: 0 });
  return { lines, total_fils: lines.reduce((sum, l) => sum + l.amount_fils, 0), places: people, people };
}

/**
 * A version can be booked: it has its places, a price that gives a total, and its limit (its group size for one price
 * for the party, Q195; its most in one booking otherwise). A group price without its size waits until it is set.
 */
export const versionReady = (v: Version): boolean =>
  v.places !== null &&
  quoteOf(v, { adults: 1, children: 0, infants: 0 }, false) !== null &&
  (priceCountOf(v.price_unit) === 'group' ? v.group_size !== null : v.max_guests !== null);

/**
 * Why a party cannot book a version, places left aside: no adult; children or infants where only people are asked;
 * more than one group or one booking holds; a group price whose group size is not set yet (booking waits, Q195).
 */
export function partyProblem(version: Version, party: Party, agesAsked: boolean): string | null {
  if (party.adults < 1) return 'adult_needed';
  if (!agesAsked && (party.children > 0 || party.infants > 0)) return 'value_invalid';
  const people = peopleOf(party);
  if (people > MAX_GUESTS) return 'too_many_guests';
  if (priceCountOf(version.price_unit) === 'group') {
    if (version.group_size === null) return 'group_size_missing';
    return people > version.group_size ? 'group_too_big' : null;
  }
  return version.max_guests !== null && people > version.max_guests ? 'too_many_guests' : null;
}

/** A listing's cancellation rule (Q156); free until 24 hours before for one made before F5 (Q198). */
export const cancellationOf = (record: Readonly<Record<string, unknown>>): Cancellation =>
  record.cancellation === 'non_refundable' ? 'non_refundable' : 'free_24h';

/** Each version's price with its unit: the price filter and Sort by price look at every one (Q201). */
export const versionPrices = (versions: readonly Version[]): { readonly fils: number; readonly unit: string }[] =>
  versions.flatMap((v) => (v.price_fils !== null && v.price_unit ? [{ fils: v.price_fils, unit: v.price_unit }] : []));

/** The lowest of them, with its unit (Q201: "From 25 JOD per person"); null without a price. */
export function lowestPrice(versions: readonly Version[]): { readonly fils: number; readonly unit: string } | null {
  let lowest: { fils: number; unit: string } | null = null;
  for (const price of versionPrices(versions)) if (!lowest || price.fils < lowest.fils) lowest = price;
  return lowest;
}

/** Each version's length in minutes: the How long filter looks at every one (Q201). */
export const versionLengths = (versions: readonly Version[]): number[] =>
  versions.flatMap((v) => (v.duration_min !== null && v.duration_min > 0 ? [v.duration_min] : []));

// ── What Provider Mode and the dashboard send ─────────────────────────────────────────────────────────────────────

const nullable = (value: unknown) => (value === undefined || value === '' ? null : value);
const whole = (min: number, max: number) =>
  z.preprocess(
    nullable,
    z.int({ error: 'number_invalid' }).min(min, 'number_invalid').max(max, 'number_invalid').nullable(),
  );

/** A second or third version as Provider Mode or the dashboard sends it (its id made when it was added). */
export const VersionInputSchema = z.strictObject({
  id: z.string().regex(VERSION_ID_PATTERN, 'value_invalid'),
  name: z.string().trim().max(VERSION_NAME_MAX, 'text_too_long').default(''),
  duration_min: whole(0, 10080),
  price_fils: whole(0, MAX_PRICE_FILS),
  price_unit: z.preprocess(
    (value) => (typeof value === 'string' ? value.trim() || null : (value ?? null)),
    z.string().max(32, 'choice_required').nullable(),
  ),
  child_price_fils: whole(0, MAX_PRICE_FILS),
  group_size: whole(1, MAX_GUESTS),
  start_times: z.preprocess(
    (value) => value ?? [],
    z.array(z.string().trim().regex(START_TIME_PATTERN, 'time_invalid')).max(MAX_START_TIMES, 'times_too_many'),
  ),
  places: whole(1, MAX_PLACES),
  max_guests: whole(1, MAX_GUESTS),
});
export type VersionInput = z.infer<typeof VersionInputSchema>;

/** The second and third versions, none sent as null. */
export const VersionsInputSchema = z
  .array(VersionInputSchema)
  .max(MAX_VERSIONS - 1, 'too_many_versions')
  .refine((list) => new Set(list.map((v) => v.id)).size === list.length, 'value_invalid');

export const CancellationSchema = z.enum(CANCELLATIONS, { error: 'choice_required' });
export const ChildAgeSchema = whole(0, MAX_CHILD_AGE);

/** A version as stored in `versions` (a field that does not apply to how its price counts is left empty). */
export function versionColumns(input: VersionInput, timing: BookingTiming | null): Record<string, unknown> {
  const count = priceCountOf(input.price_unit);
  return {
    id: input.id,
    name: input.name.trim() === '' ? null : { en: input.name.trim() },
    duration_min: input.duration_min,
    price_fils: input.price_fils,
    price_unit: input.price_unit,
    child_price_fils: count === 'person' ? input.child_price_fils : null,
    group_size: count === 'group' ? input.group_size : null,
    start_times: timing === 'start_times' && input.start_times.length > 0 ? sortTimes(input.start_times) : null,
    places: input.places,
    max_guests: count === 'group' ? null : input.max_guests,
  };
}

/** A stored version back in the form's shape. */
export function versionInputOf(version: Version): VersionInput {
  return {
    id: version.id ?? '',
    name: version.name ?? '',
    duration_min: version.duration_min,
    price_fils: version.price_fils,
    price_unit: version.price_unit,
    child_price_fils: version.child_price_fils,
    group_size: version.group_size,
    start_times: [...version.start_times],
    places: version.places,
    max_guests: version.max_guests,
  };
}

/** A new version's id (never shown; bookings name it). */
export function newVersionId(): string {
  return `v${Date.now().toString(36)}${Math.floor(Math.random() * 36 ** 4)
    .toString(36)
    .padStart(4, '0')}`.slice(0, 16);
}

/** The field a version's problem belongs to: the listing's own column for the first, `versions.N.field` for the others. */
export function versionField(index: number, field: keyof VersionInput): string {
  if (index > 0) return `versions.${index - 1}.${field}`;
  return field === 'name' ? 'version_name' : field;
}

/**
 * What a bookable listing's versions still need (Q163, Q194–Q197), each with the field it is fixed in: names once
 * there are several; each one's price and unit (the first's are the category's own checks), its group size or its most
 * in one booking, its start times (at set start times), its places, how long it takes (Q292); no price per night;
 * and the children's ages when a version has a child price.
 */
export function versionProblems(record: Readonly<Record<string, unknown>>): FieldProblem[] {
  const versions = versionsOf(record);
  const problems: FieldProblem[] = [];
  const several = versions.length > 1;
  versions.forEach((v, i) => {
    const at = (field: keyof VersionInput) => versionField(i, field);
    if (several && v.name === null) problems.push({ field: at('name'), message: 'text_required' });
    if (i > 0 && v.price_fils === null) problems.push({ field: at('price_fils'), message: 'price_missing' });
    if (i > 0 && v.price_unit === null) problems.push({ field: at('price_unit'), message: 'choice_required' });
    const count = priceCountOf(v.price_unit);
    if (v.price_unit !== null && count === 'night') {
      problems.push({ field: at('price_unit'), message: 'unit_not_bookable' });
    }
    if (count === 'group' && v.price_unit !== null && v.group_size === null) {
      problems.push({ field: at('group_size'), message: 'number_required' });
    }
    if (count !== 'group' && v.max_guests === null)
      problems.push({ field: at('max_guests'), message: 'number_required' });
    // How long it takes (Q292): trip plans fit it in without overlapping the next stop; a price per hour needs it too.
    if (!v.duration_min) problems.push({ field: at('duration_min'), message: 'number_required' });
    if (record.booking_timing === 'start_times' && v.start_times.length === 0) {
      problems.push({ field: at('start_times'), message: 'times_needed' });
    }
    if (v.places === null) problems.push({ field: at('places'), message: 'number_required' });
  });
  const from = int(record.child_age_from);
  const to = int(record.child_age_to);
  if (from !== null && to !== null && from > to) problems.push({ field: 'child_age_to', message: 'ages_order' });
  else if (asksAgesNeeded(versions) && childAgesOf(record) === null) {
    problems.push({ field: from === null ? 'child_age_from' : 'child_age_to', message: 'number_required' });
  }
  return problems;
}

/** A per-person version has a child price: the listing then needs its children's ages. */
const asksAgesNeeded = (versions: readonly Version[]): boolean =>
  versions.some((v) => priceCountOf(v.price_unit) === 'person' && v.child_price_fils !== null);
