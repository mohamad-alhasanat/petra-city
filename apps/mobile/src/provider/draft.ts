// The provider's listing form as typed (B1, 2026-11-09), shared by Add a listing (5 steps) and Change a listing: the
// boxes' values, filled from a saved listing, and the listing as the API takes it. A bookable listing's booking rules
// (C1, 2026-11-10) are asked with its price, in step 4. A tour guide's tour also answers the tour's own questions in a
// step of its own, The tour (Stage F3), and a Things To Do listing its own in The experience (Stage F4): 6 steps. A
// bookable listing has up to 3 versions, its children's ages and its cancellation rule (Stage F5): the first version is
// the listing's own boxes, the others are written on their own screen. Pure, so it is tested without a phone.
import {
  LISTING_RULES,
  NO_EXPERIENCE_INPUT,
  NO_TOUR_INPUT,
  formatJod,
  newVersionId,
  parseJod,
  sortTimes,
} from '@petra-city/shared';
import type {
  BookingTiming,
  Cancellation,
  ExperienceInput,
  ListingInput,
  Position,
  ProviderCategory,
  TourInput,
  VersionInput,
} from '@petra-city/shared';
import { emptyWeek, hoursFromWeek, weekFromHours } from '../content/week';
import type { WeekDraft } from '../content/week';

/** Who can join: yes, no, or not said (stored as null). */
export type YesNo = 'yes' | 'no' | 'unsaid';

/**
 * A version as typed (Stage F5, Q194): its name, length, price and how it counts, child price (per person) or group size
 * (one price for the party), start times, places, and most in one booking. The first is the listing's own boxes (id '').
 */
export interface VersionDraft {
  readonly id: string;
  readonly name: string;
  readonly duration: string;
  readonly unit: string | null;
  readonly price: string;
  readonly childPrice: string;
  readonly groupSize: string;
  readonly startTimes: readonly string[];
  readonly places: string;
  readonly maxGuests: string;
}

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
  /** A tour guide's answers to the tour's questions (Stage F3, Q182: every one optional). */
  readonly tour: TourInput;
  /** A Things To Do listing's answers: its own questions and the tour's (Stage F4, Q185–Q191: every one optional). */
  readonly experience: ExperienceInput;
  /** The first version's name, child price and group size (Stage F5); its other boxes are the listing's above. */
  readonly versionName: string;
  readonly childPrice: string;
  readonly groupSize: string;
  /** The second and third versions. */
  readonly versions: readonly VersionDraft[];
  /** The children's ages a child price is for (Q157), set once for the listing. */
  readonly childAgeFrom: string;
  readonly childAgeTo: string;
  /** Free cancellation until 24 hours before, or non-refundable (Q156). */
  readonly cancellation: Cancellation;
}

/**
 * Which experience answers a category's listings keep: a tour's, a Things To Do listing's, or none (a transport trip's
 * answers have boxes of their own, Stage F7).
 */
export const answersOf = (category?: ProviderCategory): 'tour' | 'experience' | null => {
  const questions = category ? LISTING_RULES[category].questions : null;
  return questions === 'tour' || questions === 'experience' ? questions : null;
};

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
    tour: NO_TOUR_INPUT,
    experience: NO_EXPERIENCE_INPUT,
    versionName: '',
    childPrice: '',
    groupSize: '',
    versions: [],
    childAgeFrom: '',
    childAgeTo: '',
    cancellation: 'free_24h',
  };
}

const numberText = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));
const priceText = (n: number | null | undefined) => (n === null || n === undefined ? '' : formatJod(n));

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
    tour: l.tour ?? NO_TOUR_INPUT,
    experience: l.experience ?? NO_EXPERIENCE_INPUT,
    versionName: l.version_name ?? '',
    childPrice: priceText(l.child_price_fils),
    groupSize: numberText(l.group_size),
    versions: (l.versions ?? []).map((v) => ({
      id: v.id,
      name: v.name,
      duration: numberText(v.duration_min),
      unit: v.price_unit,
      price: priceText(v.price_fils),
      childPrice: priceText(v.child_price_fils),
      groupSize: numberText(v.group_size),
      startTimes: v.start_times,
      places: numberText(v.places),
      maxGuests: numberText(v.max_guests),
    })),
    childAgeFrom: numberText(l.child_age_from),
    childAgeTo: numberText(l.child_age_to),
    cancellation: l.cancellation ?? 'free_24h',
  };
}

/** The version at `index` as typed: the first from the listing's own boxes. */
export function versionAt(d: ListingDraft, index: number): VersionDraft | null {
  if (index === 0) {
    return {
      id: '',
      name: d.versionName,
      duration: d.duration,
      unit: d.unit,
      price: d.price,
      childPrice: d.childPrice,
      groupSize: d.groupSize,
      startTimes: d.startTimes,
      places: d.places,
      maxGuests: d.maxGuests,
    };
  }
  return d.versions[index - 1] ?? null;
}

/** Every version as typed, the first first. */
export const versionsAt = (d: ListingDraft): VersionDraft[] => [versionAt(d, 0) as VersionDraft, ...d.versions];

/** The form with the version at `index` written (added at the end when new), or removed (`version` null). */
export function withVersion(d: ListingDraft, index: number, version: VersionDraft | null): ListingDraft {
  if (index === 0) {
    if (!version) return d;
    return {
      ...d,
      versionName: version.name,
      duration: version.duration,
      unit: version.unit,
      price: version.price,
      childPrice: version.childPrice,
      groupSize: version.groupSize,
      startTimes: version.startTimes,
      places: version.places,
      maxGuests: version.maxGuests,
    };
  }
  const versions = [...d.versions];
  if (!version) versions.splice(index - 1, 1);
  else if (index - 1 >= versions.length) versions.push(version);
  else versions[index - 1] = version;
  return { ...d, versions };
}

/** A new version: it starts with the first one's length and how its price counts. */
export const newVersion = (d: ListingDraft): VersionDraft => ({
  id: newVersionId(),
  name: '',
  duration: d.duration,
  unit: d.unit,
  price: '',
  childPrice: '',
  groupSize: '',
  startTimes: [],
  places: '',
  maxGuests: '',
});

/** A whole number typed in a box, or null when none or not a whole number. */
export function wholeNumber(text: string): number | null {
  const value = Number(text.trim());
  return text.trim() !== '' && Number.isInteger(value) ? value : null;
}

/** The minutes typed, or null when none or not a whole number. */
export const durationOf = (d: ListingDraft): number | null => wholeNumber(d.duration);

/** The booking rules' and the versions' numbers are typed as whole numbers, or not at all. */
export const bookingTyped = (d: ListingDraft): boolean =>
  [
    d.bookUntil,
    d.childAgeFrom,
    d.childAgeTo,
    ...versionsAt(d).flatMap((v) => [v.duration, v.places, v.maxGuests, v.groupSize]),
  ].every((text) => text.trim() === '' || wholeNumber(text) !== null);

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
    tour: rule.questions === 'tour' ? answersFromDraft(d.tour) : null,
    experience:
      rule.questions === 'experience'
        ? { ...answersFromDraft(d.experience), venue_info: words(d.experience.venue_info) }
        : null,
    transport: null,
    // Versions, children and cancellation (Stage F5): a bookable listing only.
    ...(rule.bookable
      ? {
          version_name: d.versionName.trim() || null,
          child_price_fils: parseJod(d.childPrice),
          group_size: wholeNumber(d.groupSize),
          child_age_from: wholeNumber(d.childAgeFrom),
          child_age_to: wholeNumber(d.childAgeTo),
          versions: d.versions.length > 0 ? d.versions.map(versionInput) : null,
          cancellation: d.cancellation,
        }
      : {}),
  };
}

/** A further version as the API takes it. */
function versionInput(v: VersionDraft): VersionInput {
  return {
    id: v.id,
    name: v.name.trim(),
    duration_min: wholeNumber(v.duration),
    price_fils: parseJod(v.price),
    price_unit: v.unit,
    child_price_fils: parseJod(v.childPrice),
    group_size: wholeNumber(v.groupSize),
    start_times: sortTimes(v.startTimes),
    places: wholeNumber(v.places),
    max_guests: wholeNumber(v.maxGuests),
  };
}

const words = (value: string | null) => value?.trim() || null;

/** A tour's or a Things To Do listing's answers as sent: words trimmed, empty words not said. */
function answersFromDraft<T extends TourInput>(answers: T): T {
  return {
    ...answers,
    pickup_info: words(answers.pickup_info),
    end_info: words(answers.end_info),
    menu: words(answers.menu),
    stops: answers.stops.map((stop) => ({ ...stop, name: stop.name.trim() })),
  };
}

/** A price (and each version's and child price, Stage F5) is typed as a number, or not at all. */
export const priceTyped = (d: ListingDraft): boolean =>
  [d.price, ...versionsAt(d).flatMap((v) => [v.price, v.childPrice])].every(
    (text) => text.trim() === '' || parseJod(text) !== null,
  );

/** The steps of Add a listing (Q94: photos second, as on Viator), and the boxes each one asks. */
export const ADD_STEPS = ['basics', 'photos', 'details', 'price', 'check'] as const;
/** A tour guide's tour (Stage F3, canvas screen 1): The tour after Details, 6 steps. */
export const TOUR_ADD_STEPS = ['basics', 'photos', 'details', 'tour', 'price', 'check'] as const;
/** A Things To Do listing (Stage F4, canvas screen 1): The experience after Details, 6 steps. */
export const EXPERIENCE_ADD_STEPS = ['basics', 'photos', 'details', 'experience', 'price', 'check'] as const;
export type AddStep = (typeof TOUR_ADD_STEPS)[number] | (typeof EXPERIENCE_ADD_STEPS)[number];

/** The steps of Add a listing for the provider's category. */
export function addStepsOf(category?: ProviderCategory): readonly AddStep[] {
  const answers = answersOf(category);
  return answers === 'tour' ? TOUR_ADD_STEPS : answers === 'experience' ? EXPERIENCE_ADD_STEPS : ADD_STEPS;
}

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
  // A bookable listing's length is its first version's (Stage F5), asked in Price and booking.
  duration_min: 'price',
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
  version_name: 'price',
  child_price_fils: 'price',
  group_size: 'price',
  versions: 'price',
  child_age_from: 'price',
  child_age_to: 'price',
  cancellation: 'price',
  tour: 'tour',
  experience: 'experience',
};

/**
 * The step (from 1) that asks a field; a nested field (`hours.periods.0…`, `tour.stops.2.location`) goes by its first
 * part. A bookable listing's pin is its meeting point, asked with the booking rules in Price and booking (C1).
 */
export function stepOfField(field: string, category?: ProviderCategory): number | null {
  const steps = addStepsOf(category);
  const first = field.split('.')[0] ?? '';
  if (category && LISTING_RULES[category].bookable && (first === 'lng' || first === 'lat')) {
    return steps.indexOf('price') + 1;
  }
  const step = STEP_OF_FIELD[field] ?? STEP_OF_FIELD[first];
  const at = step ? steps.indexOf(step) : -1;
  return at >= 0 ? at + 1 : null;
}
