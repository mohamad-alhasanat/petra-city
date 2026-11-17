// The provider's listing form as typed (B1, 2026-11-09), shared by Add a listing (5 steps) and Change a listing: the
// boxes' values, filled from a saved listing, and the listing as the API takes it. A bookable listing's booking rules
// (C1, 2026-11-10) are asked with its price, in step 4. Pure, so it is tested without a phone.
import { LISTING_RULES, formatJod, parseJod, sortTimes } from '@petra-city/shared';
import type { BookingTiming, ListingInput, Position, ProviderCategory } from '@petra-city/shared';
import { emptyWeek, hoursFromWeek, weekFromHours } from '../content/week';
import type { WeekDraft } from '../content/week';

/** Who can join: yes, no, or not said (stored as null). */
export type YesNo = 'yes' | 'no' | 'unsaid';

export interface ListingDraft {
  readonly name: string;
  readonly kind: string | null;
  /** A restaurant's, a place to stay's or a transport's types (Part 5, up to 3); the first is also its kind. */
  readonly kinds: readonly string[];
  readonly description: string;
  readonly included: readonly string[];
  readonly notIncluded: readonly string[];
  readonly languages: readonly string[];
  readonly wheelchair: YesNo;
  readonly stroller: YesNo;
  readonly duration: string;
  readonly pin: Position | null;
  readonly price: string;
  readonly unit: string | null;
  readonly priceInfo: string;
  readonly hoursOn: boolean;
  readonly week: WeekDraft;
  readonly hoursNote: string;
  readonly phone: string;
  readonly whatsapp: string;
  readonly website: string;
  /** How visitors book it (C1): set start times or any time in the opening hours, and the rules. */
  readonly timing: BookingTiming | null;
  readonly startTimes: readonly string[];
  readonly bookUntil: string;
  readonly maxGuests: string;
  readonly instantConfirm: boolean;
  readonly meetingPoint: string;
  /** Places at each start time (or per day, for any time in opening hours), C2.1. */
  readonly places: string;
}

/** Sets one box of the form. */
export type SetDraft = <K extends keyof ListingDraft>(key: K, value: ListingDraft[K]) => void;

const yesNo = (value: boolean | null): YesNo => (value === null ? 'unsaid' : value ? 'yes' : 'no');
const fromYesNo = (value: YesNo): boolean | null => (value === 'unsaid' ? null : value === 'yes');

/** A new listing's form: empty, with the phone numbers the provider gave when applying. */
export function emptyDraft(contact: { phone?: string | null; whatsapp?: string | null } | null): ListingDraft {
  return {
    name: '',
    kind: null,
    kinds: [],
    description: '',
    included: [],
    notIncluded: [],
    languages: [],
    wheelchair: 'unsaid',
    stroller: 'unsaid',
    duration: '',
    pin: null,
    price: '',
    unit: null,
    priceInfo: '',
    hoursOn: false,
    week: emptyWeek(),
    hoursNote: '',
    phone: contact?.phone ?? '',
    whatsapp: contact?.whatsapp ?? '',
    website: '',
    timing: null,
    startTimes: [],
    bookUntil: '',
    maxGuests: '',
    instantConfirm: false,
    meetingPoint: '',
    places: '',
  };
}

/** The form filled from a saved listing. */
export function draftFromListing(l: ListingInput): ListingDraft {
  const hours = weekFromHours(l.hours);
  return {
    name: l.name,
    kind: l.kind,
    kinds: l.kinds ?? (l.kind ? [l.kind] : []),
    description: l.description,
    included: l.included,
    notIncluded: l.not_included,
    languages: l.languages,
    wheelchair: yesNo(l.wheelchair),
    stroller: yesNo(l.stroller),
    duration: l.duration_min !== null ? String(l.duration_min) : '',
    pin: l.lng !== null && l.lat !== null ? [l.lng, l.lat] : null,
    price: l.price_fils !== null ? formatJod(l.price_fils) : '',
    unit: l.price_unit,
    priceInfo: l.price_info ?? '',
    hoursOn: hours.on,
    week: hours.week,
    hoursNote: hours.note,
    phone: l.phone,
    whatsapp: l.whatsapp ?? '',
    website: l.website ?? '',
    timing: l.booking_timing,
    startTimes: l.start_times,
    bookUntil: l.book_until_hours !== null ? String(l.book_until_hours) : '',
    maxGuests: l.max_guests !== null ? String(l.max_guests) : '',
    instantConfirm: l.instant_confirm,
    meetingPoint: l.meeting_point ?? '',
    places: l.places !== null ? String(l.places) : '',
  };
}

/** A whole number typed in a box, or null when none or not a whole number. */
export function wholeNumber(text: string): number | null {
  const value = Number(text.trim());
  return text.trim() !== '' && Number.isInteger(value) ? value : null;
}

/** The minutes typed, or null when none or not a whole number. */
export const durationOf = (d: ListingDraft): number | null => wholeNumber(d.duration);

/** The booking rules' numbers are typed as whole numbers, or not at all. */
export const bookingTyped = (d: ListingDraft): boolean =>
  [d.bookUntil, d.maxGuests, d.places].every((text) => text.trim() === '' || wholeNumber(text) !== null);

/** A start time added to the list (typed as 18:30; 9:30 becomes 09:30), in the order of the day. */
export function withTime(times: readonly string[], typed: string): string[] | null {
  const match = /^(\d{1,2})[:.](\d{2})$/.exec(typed.trim());
  if (!match) return null;
  const time = `${match[1]!.padStart(2, '0')}:${match[2]}`;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? sortTimes([...times, time]) : null;
}

/** The listing as the API takes it; boxes that do not apply to the category are left empty. */
export function inputFromDraft(category: ProviderCategory, d: ListingDraft): ListingInput {
  const rule = LISTING_RULES[category];
  return {
    name: d.name.trim(),
    description: d.description.trim(),
    // Several types (Part 5): the first is sent as the kind too, as an app made before did.
    kind: rule.kindList ? (rule.manyKinds ? (d.kinds[0] ?? null) : d.kind) : null,
    kinds: rule.kindList && rule.manyKinds ? [...d.kinds] : null,
    lng: d.pin ? d.pin[0] : null,
    lat: d.pin ? d.pin[1] : null,
    phone: d.phone.trim(),
    whatsapp: d.whatsapp.trim() || null,
    website: d.website.trim() || null,
    hours: hoursFromWeek(d.hoursOn, d.week, d.hoursNote),
    price_fils: rule.priceInWords ? null : parseJod(d.price),
    price_unit: rule.priceInWords ? null : d.unit,
    price_info: rule.priceInWords ? d.priceInfo.trim() || null : null,
    duration_min: rule.duration ? durationOf(d) : null,
    included: [...d.included],
    not_included: [...d.notIncluded],
    languages: [...d.languages],
    wheelchair: fromYesNo(d.wheelchair),
    stroller: fromYesNo(d.stroller),
    booking_timing: rule.bookable ? d.timing : null,
    start_times: rule.bookable && d.timing === 'start_times' ? sortTimes(d.startTimes) : [],
    book_until_hours: rule.bookable ? wholeNumber(d.bookUntil) : null,
    max_guests: rule.bookable ? wholeNumber(d.maxGuests) : null,
    instant_confirm: rule.bookable && d.instantConfirm,
    meeting_point: rule.bookable ? d.meetingPoint.trim() || null : null,
    places: rule.bookable ? wholeNumber(d.places) : null,
  };
}

/** A price is typed as a number, or not at all. */
export const priceTyped = (d: ListingDraft): boolean => d.price.trim() === '' || parseJod(d.price) !== null;

/** The steps of Add a listing (Q94: photos second, as on Viator), and the boxes each one asks. */
export const ADD_STEPS = ['basics', 'photos', 'details', 'price', 'check'] as const;
export type AddStep = (typeof ADD_STEPS)[number];

const STEP_OF_FIELD: Readonly<Record<string, AddStep>> = {
  name: 'basics',
  kind: 'basics',
  kinds: 'basics',
  photos: 'photos',
  description: 'details',
  included: 'details',
  not_included: 'details',
  languages: 'details',
  wheelchair: 'details',
  stroller: 'details',
  duration_min: 'details',
  lng: 'details',
  lat: 'details',
  price_fils: 'price',
  price_unit: 'price',
  price_info: 'price',
  hours: 'price',
  phone: 'price',
  whatsapp: 'price',
  website: 'price',
  booking_timing: 'price',
  start_times: 'price',
  book_until_hours: 'price',
  max_guests: 'price',
  instant_confirm: 'price',
  meeting_point: 'price',
  places: 'price',
};

/**
 * The step (1 to 5) that asks a field; a nested field (`hours.periods.0…`) goes by its first part. A bookable listing's
 * pin is its meeting point, asked with the booking rules in step 4 (C1).
 */
export function stepOfField(field: string, category?: ProviderCategory): number | null {
  const first = field.split('.')[0] ?? '';
  if (category && LISTING_RULES[category].bookable && (first === 'lng' || first === 'lat')) {
    return ADD_STEPS.indexOf('price') + 1;
  }
  const step = STEP_OF_FIELD[field] ?? STEP_OF_FIELD[first];
  return step ? ADD_STEPS.indexOf(step) + 1 : null;
}
