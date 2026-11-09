// The provider's listing form as typed (B1, 2026-11-09), shared by Add a listing (5 steps) and Change a listing: the
// boxes' values, filled from a saved listing, and the listing as the API takes it. Pure, so it is tested without a
// phone.
import { LISTING_RULES, formatJod, parseJod } from '@petra-city/shared';
import type { ListingInput, Position, ProviderCategory } from '@petra-city/shared';
import { emptyWeek, hoursFromWeek, weekFromHours } from '../content/week';
import type { WeekDraft } from '../content/week';

/** Who can join: yes, no, or not said (stored as null). */
export type YesNo = 'yes' | 'no' | 'unsaid';

export interface ListingDraft {
  readonly name: string;
  readonly kind: string | null;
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
  };
}

/** The form filled from a saved listing. */
export function draftFromListing(l: ListingInput): ListingDraft {
  const hours = weekFromHours(l.hours);
  return {
    name: l.name,
    kind: l.kind,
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
  };
}

/** The minutes typed, or null when none or not a whole number. */
export function durationOf(d: ListingDraft): number | null {
  const text = d.duration.trim();
  const minutes = Number(text);
  return text !== '' && Number.isInteger(minutes) ? minutes : null;
}

/** The listing as the API takes it; boxes that do not apply to the category are left empty. */
export function inputFromDraft(category: ProviderCategory, d: ListingDraft): ListingInput {
  const rule = LISTING_RULES[category];
  return {
    name: d.name.trim(),
    description: d.description.trim(),
    kind: rule.kindList ? d.kind : null,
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
};

/** The step (1 to 5) that asks a field; a nested field (`hours.periods.0…`) goes by its first part. */
export function stepOfField(field: string): number | null {
  const step = STEP_OF_FIELD[field] ?? STEP_OF_FIELD[field.split('.')[0] ?? ''];
  return step ? ADD_STEPS.indexOf(step) + 1 : null;
}
