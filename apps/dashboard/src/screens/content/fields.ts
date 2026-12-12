// The fields of each content form, and the conversion between a record and the form's text boxes.
// Every value in a form is a string; empty boxes are sent as empty and stored as null by the API.
import type { ContentType, LocalizedText, OptionList } from '@petra-city/shared';
import {
  ALERT_SEVERITIES,
  ALERT_TYPES,
  AMENITY_TYPES,
  BOOKING_TIMINGS,
  CONTENT_TYPES,
  DIFFICULTIES,
  OFFER_PLACE_CATEGORIES,
  PLACE_CATEGORIES,
  TOUR_GUIDE_KIND,
  editableFields,
  MAX_KINDS,
  kindListOf,
} from '@petra-city/shared';
import { versionsData, versionsFormText } from './versionForm.ts';

export type FieldSpec =
  | {
      readonly key: string;
      readonly kind: 'text';
      readonly required?: boolean;
      readonly lines?: number;
      /** Words of its own on one page (a restaurant's price range, Stage F10). */
      readonly label?: string;
    }
  | { readonly key: string; readonly kind: 'plain' }
  | { readonly key: string; readonly kind: 'url' }
  /** `label` names the field's words when they differ from the key's (a transport trip's, Stage F7). */
  | { readonly key: string; readonly kind: 'number'; readonly label?: string }
  /** An amount in JOD, typed as 12.5 and stored in fils (12500; Q83). */
  | { readonly key: string; readonly kind: 'price' }
  | { readonly key: string; readonly kind: 'datetime' }
  /** A calendar date (an offer's first and last day). */
  | { readonly key: string; readonly kind: 'date'; readonly required?: boolean }
  | { readonly key: string; readonly kind: 'yesno' }
  /**
   * Several values of an editable choice list (Q88; a listing's details, B1), kept in the form as JSON text. `list` may
   * depend on the form (a place's types follow its category; no list: the field is not shown); `max` caps how many
   * (Part 5: up to 3 types).
   */
  | {
      readonly key: string;
      readonly kind: 'options';
      readonly list: OptionList | ((values: FormValues) => OptionList | null);
      readonly max?: number;
      readonly label?: string;
    }
  /** Start times, typed as "10:00, 18:30" (a listing's booking rules, C1). */
  | { readonly key: string; readonly kind: 'times'; readonly label?: string }
  /** A tick box: yes or no, never "not known" (Recommended, Q67). */
  | { readonly key: string; readonly kind: 'check' }
  /**
   * A place to link to (a select of the places), only of these categories when given. `label` names the field's words
   * (field.<label>, fieldHint.<label>) when they differ from the key's (an offer's place).
   */
  | { readonly key: string; readonly kind: 'place'; readonly categories?: readonly string[]; readonly label?: string }
  /** An experience to link to (a select of the experiences). */
  | { readonly key: string; readonly kind: 'experience' }
  /** Structured values with their own editors (task 1.6), kept in the form as JSON text. */
  | { readonly key: string; readonly kind: 'hours' }
  | { readonly key: string; readonly kind: 'recurrence' }
  | { readonly key: string; readonly kind: 'scope' }
  /** A tour's answers (Stage F3), kept in the form as the JSON text of the listing's `details`: their own editor. */
  | { readonly key: string; readonly kind: 'tour' }
  /** A transport trip's answers and vehicles (Stage F7), the JSON text of its `details`: their own editor. */
  | { readonly key: string; readonly kind: 'transport' }
  /** A place to stay's answers (Stage F8): edited on its steps The stay and Rooms and prices (StayEditor.tsx). */
  | { readonly key: string; readonly kind: 'stay' }
  /** A listing's second and third versions (Stage F5), kept as their typed boxes (versionForm.ts): their own editor. */
  | { readonly key: string; readonly kind: 'versions' }
  /**
   * A value of an editable choice list (Q88), in the list's order and words. `list` may depend on the form (a place's
   * type list follows its category); no list: the field is not shown.
   */
  | {
      readonly key: string;
      readonly kind: 'option';
      readonly list: OptionList | ((values: FormValues) => OptionList | null);
      readonly optional?: boolean;
      readonly label?: string;
      /** A value set automatically, not from the list: shown in words instead of the list (Q149: a tour guide's tour). */
      readonly fixed?: {
        readonly value: string;
        readonly label: string;
        readonly words: string;
        readonly hint: string;
      };
    }
  | {
      readonly key: string;
      readonly kind: 'choice';
      /** The i18n group of the option labels (options.<group>.<value>). */
      readonly group: string;
      readonly options: readonly string[];
      /** May stay empty ("Not set"). */
      readonly optional?: boolean;
      /** Names the field's words when they differ from the key's (a transport trip's, Stage F7). */
      readonly label?: string;
    };

/** How a provider is reached, and one price with its unit (M2: filled by the provider for their listing, or here). */
const CONTACT: readonly FieldSpec[] = [
  { key: 'phone', kind: 'plain' },
  { key: 'whatsapp', kind: 'plain' },
];
const PRICE: readonly FieldSpec[] = [
  { key: 'price_fils', kind: 'price' },
  { key: 'price_unit', kind: 'option', list: 'price_unit', optional: true },
];
/** What a listing includes and leaves out, its languages, and who can join (B1, Q96: filled by the provider, or here). */
const DETAILS: readonly FieldSpec[] = [
  { key: 'included', kind: 'options', list: 'included_item' },
  { key: 'not_included', kind: 'options', list: 'included_item' },
  { key: 'languages', kind: 'options', list: 'language' },
  { key: 'wheelchair', kind: 'yesno' },
  { key: 'stroller', kind: 'yesno' },
];
/**
 * How visitors book an experience or a tour (C1, 2026-11-10): filled by the provider in the app, or here. Its pin
 * (Location) is the meeting point.
 */
const BOOKING: readonly FieldSpec[] = [
  { key: 'booking_timing', kind: 'choice', group: 'booking_timing', options: BOOKING_TIMINGS, optional: true },
  { key: 'start_times', kind: 'times' },
  { key: 'book_until_hours', kind: 'number' },
  { key: 'max_guests', kind: 'number' },
  { key: 'places', kind: 'number' },
  { key: 'instant_confirm', kind: 'check' },
  { key: 'meeting_point', kind: 'text', lines: 2 },
];
/**
 * A bookable listing's versions, children's ages and cancellation (Stage F5, Q156, Q157, Q194): with the first version's
 * length, price, start times, places and most per booking above, edited together in the Versions editor.
 */
const VERSIONS: readonly FieldSpec[] = [
  { key: 'version_name', kind: 'text' },
  { key: 'child_price_fils', kind: 'price' },
  { key: 'group_size', kind: 'number' },
  { key: 'versions', kind: 'versions' },
  { key: 'child_age_from', kind: 'number' },
  { key: 'child_age_to', kind: 'number' },
  { key: 'cancellation', kind: 'plain' },
];

/** The type-specific fields, in form order. Location is added by the form. */
export const FIELDS: Record<ContentType, readonly FieldSpec[]> = {
  trails: [
    { key: 'name', kind: 'text', required: true },
    { key: 'summary', kind: 'text', lines: 3 },
    { key: 'difficulty', kind: 'choice', group: 'difficulty', options: DIFFICULTIES, optional: true },
    { key: 'needs_guide', kind: 'yesno' },
    { key: 'needs_extra_ticket', kind: 'yesno' },
  ],
  places: [
    { key: 'name', kind: 'text', required: true },
    { key: 'category', kind: 'choice', group: 'place_category', options: PLACE_CATEGORIES },
    // Restaurants and places to stay: up to 3 types (Part 5, Q144 B); the API keeps the first as the kind.
    {
      key: 'kinds',
      kind: 'options',
      list: (v) => kindListOf('places', v.category),
      max: MAX_KINDS,
      label: 'place_kinds',
    },
    { key: 'summary', kind: 'text', lines: 3 },
    { key: 'description', kind: 'text', lines: 8 },
    { key: 'official_url', kind: 'url' },
    ...CONTACT,
    { key: 'ticket_info', kind: 'text', lines: 3 },
    ...PRICE,
    { key: 'price_info', kind: 'text', lines: 2 },
    { key: 'hours', kind: 'hours' },
    // Time to allow (Stage G1, Q291): how long a trip plan keeps for a visit; sites and viewpoints only (VISIT_TIME_CATEGORIES).
    { key: 'visit_min', kind: 'number' },
    ...DETAILS,
    // A place to stay's answers and room types (Stage F8), a restaurant's answers and menu (Stage F10): on their own
    // steps only.
    { key: 'details', kind: 'stay' },
    // A place to stay's booking (Stage F9): on its Booking step only, in its own card (STAY_BOOKING_KEYS).
    { key: 'instant_confirm', kind: 'check' },
    { key: 'book_until_hours', kind: 'number' },
    { key: 'cancellation', kind: 'plain' },
    { key: 'recommended', kind: 'check' },
  ],
  events: [
    { key: 'title', kind: 'text', required: true },
    { key: 'place_id', kind: 'place' },
    { key: 'starts_at', kind: 'datetime' },
    { key: 'ends_at', kind: 'datetime' },
    { key: 'recurrence', kind: 'recurrence' },
    { key: 'description', kind: 'text', lines: 8 },
    { key: 'booking_url', kind: 'url' },
    { key: 'price_info', kind: 'text', lines: 3 },
    { key: 'recommended', kind: 'check' },
  ],
  activities: [
    { key: 'title', kind: 'text', required: true },
    {
      key: 'kind',
      kind: 'option',
      list: 'activity_kind',
      label: 'activity_kind',
      fixed: {
        value: TOUR_GUIDE_KIND,
        label: 'edit.tourGuideKindLabel',
        words: 'edit.tourGuideKind',
        hint: 'edit.tourGuideKindHint',
      },
    },
    { key: 'provider', kind: 'plain' },
    { key: 'place_id', kind: 'place' },
    { key: 'duration_min', kind: 'number' },
    { key: 'description', kind: 'text', lines: 8 },
    { key: 'booking_url', kind: 'url' },
    { key: 'website', kind: 'url' },
    ...CONTACT,
    ...PRICE,
    { key: 'price_info', kind: 'text', lines: 3 },
    { key: 'hours', kind: 'hours' },
    ...DETAILS,
    ...BOOKING,
    ...VERSIONS,
    // A tour guide's tour only (Stage F3): its own step, The tour.
    { key: 'details', kind: 'tour' },
    { key: 'recommended', kind: 'check' },
  ],
  amenities: [
    { key: 'type', kind: 'choice', group: 'amenity_type', options: AMENITY_TYPES },
    // Transport services: up to 3 types (Part 5, Q144 B).
    {
      key: 'kinds',
      kind: 'options',
      list: (v) => kindListOf('amenities', v.type),
      max: MAX_KINDS,
      label: 'service_kinds',
    },
    { key: 'name', kind: 'text', required: true },
    { key: 'notes', kind: 'text', lines: 3 },
    { key: 'website', kind: 'url' },
    ...CONTACT,
    ...PRICE,
    { key: 'hours', kind: 'hours' },
    ...DETAILS,
    // A transport trip (Stage F7): its trip and vehicles, its cancellation rule and how visitors book it. Shown for
    // transport only (TRANSPORT_KEYS).
    { key: 'details', kind: 'transport' },
    {
      key: 'booking_timing',
      kind: 'choice',
      group: 'booking_timing',
      options: BOOKING_TIMINGS,
      optional: true,
      label: 'pickup_timing',
    },
    { key: 'start_times', kind: 'times', label: 'pickup_times' },
    { key: 'book_until_hours', kind: 'number', label: 'book_until_pickup' },
    { key: 'instant_confirm', kind: 'check' },
    { key: 'cancellation', kind: 'plain' },
    { key: 'recommended', kind: 'check' },
  ],
  alerts: [
    { key: 'type', kind: 'choice', group: 'alert_type', options: ALERT_TYPES },
    { key: 'severity', kind: 'choice', group: 'alert_severity', options: ALERT_SEVERITIES },
    { key: 'title', kind: 'text', required: true },
    { key: 'message', kind: 'text', required: true, lines: 5 },
    { key: 'scope', kind: 'scope' },
    { key: 'starts_at', kind: 'datetime' },
    { key: 'ends_at', kind: 'datetime' },
  ],
  // Q75: from one restaurant or place to stay, or one experience; shown from the first day to the last day.
  offers: [
    { key: 'title', kind: 'text', required: true },
    { key: 'place_id', kind: 'place', categories: OFFER_PLACE_CATEGORIES, label: 'offer_place_id' },
    { key: 'activity_id', kind: 'experience' },
    { key: 'starts_on', kind: 'date' },
    { key: 'ends_on', kind: 'date', required: true },
    { key: 'details', kind: 'text', lines: 5 },
  ],
  // Edited on the Safe points page (Q139); these serve any other form that opens one.
  safe_points: [
    { key: 'name', kind: 'text', required: true },
    { key: 'notes', kind: 'text', lines: 4 },
  ],
};

const JSON_KINDS = new Set(['hours', 'recurrence', 'scope', 'options', 'tour', 'transport', 'stay']);

/** A service's fields that only a transport trip has (Stage F7): left out of the other services' form. */
export const TRANSPORT_KEYS: ReadonlySet<string> = new Set([
  'details',
  'cancellation',
  'booking_timing',
  'start_times',
  'book_until_hours',
  'instant_confirm',
]);

/** The place categories with a Time to allow (Stage G1, Q291): archaeological sites and viewpoints. */
export const VISIT_TIME_CATEGORIES: ReadonlySet<string> = new Set(['landmark', 'nature_viewpoint']);

/** A place to stay's booking settings (Stage F9): on its Booking step, in their own card; never asked of a restaurant. */
export const STAY_BOOKING_KEYS: ReadonlySet<string> = new Set(['instant_confirm', 'book_until_hours', 'cancellation']);

export const PROVENANCE_KEYS = ['source_id', 'source_url', 'verified_by', 'last_verified', 'confidence'] as const;
export const LOCATION_KEYS = ['lng', 'lat'] as const;

export type FormValues = Record<string, string>;

/** The kind of every editable field of a type, including location and provenance. */
function kinds(type: ContentType): Map<string, FieldSpec['kind'] | 'date' | 'raw'> {
  const map = new Map<string, FieldSpec['kind'] | 'date' | 'raw'>(FIELDS[type].map((f) => [f.key, f.kind]));
  if (CONTENT_TYPES[type].location) for (const key of LOCATION_KEYS) map.set(key, 'number');
  map.set('source_id', 'raw');
  map.set('source_url', 'url');
  map.set('verified_by', 'plain');
  map.set('last_verified', 'date');
  map.set('confidence', 'raw');
  return map;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** An ISO time as the value of a datetime-local box (this computer's time zone). */
function toLocalInput(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The form's starting values: a record's, or empty for a new one. */
export function formFromRecord(type: ContentType, record: Readonly<Record<string, unknown>> | null): FormValues {
  const values: FormValues = {};
  for (const [key, kind] of kinds(type)) {
    const value = record?.[key] ?? null;
    if (value === null) {
      values[key] =
        kind === 'raw' && key === 'confidence'
          ? 'needs_check'
          : kind === 'scope'
            ? JSON.stringify({ district: true })
            : '';
    } else if (kind === 'text') values[key] = (value as LocalizedText).en;
    else if (kind === 'yesno' || kind === 'check') values[key] = value ? 'yes' : 'no';
    else if (kind === 'datetime') values[key] = toLocalInput(String(value));
    else if (kind === 'price') values[key] = String(Number(value) / 1000);
    else if (kind === 'times') values[key] = (value as string[]).join(', ');
    else if (kind === 'versions') values[key] = versionsFormText(record);
    else if (JSON_KINDS.has(kind)) values[key] = JSON.stringify(value);
    else values[key] = String(value);
  }
  return values;
}

/** The form's values as the API expects them. Keeps text in other languages (`ar`) that the form does not show. */
export function dataFromForm(
  type: ContentType,
  values: FormValues,
  record: Readonly<Record<string, unknown>> | null,
): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const key of editableFields(type)) {
    const kind = kinds(type).get(key) ?? 'raw';
    const value = values[key] ?? '';
    const blank = value.trim() === '';
    if (kind === 'text') {
      const before = (record?.[key] as LocalizedText | null | undefined) ?? null;
      data[key] = { ...(before ?? {}), en: value };
    } else if (kind === 'yesno') {
      data[key] = blank ? null : value === 'yes';
    } else if (kind === 'check') {
      data[key] = value === 'yes';
    } else if (kind === 'number') {
      // Not a number: sent as typed, so the API names the problem.
      data[key] = blank ? null : Number.isFinite(Number(value)) ? Number(value) : value;
    } else if (kind === 'price') {
      // JOD with up to 3 decimals, sent in fils. Not a number: sent as typed, so the API names the problem.
      const jod = Number(value.trim().replace(',', '.'));
      data[key] = blank ? null : Number.isFinite(jod) ? Math.round(jod * 1000) : value;
    } else if (kind === 'times') {
      // "10:00, 18:30" or "10:00 18:30": the API checks each time.
      data[key] = blank ? null : value.split(/[\s,]+/).filter(Boolean);
    } else if (kind === 'datetime') {
      const time = new Date(value);
      data[key] = blank ? null : Number.isNaN(time.getTime()) ? value : time.toISOString();
    } else if (kind === 'versions') {
      data[key] = versionsData(value);
    } else if (JSON_KINDS.has(kind)) {
      data[key] = blank ? null : JSON.parse(value);
    } else {
      data[key] = blank ? null : value;
    }
  }
  return data;
}
