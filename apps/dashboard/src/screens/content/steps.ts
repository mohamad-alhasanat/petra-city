// A listing on one of the five provider pages, one step at a time (Stage F2; Mohamad, 2026-11-18, Q178, Q179): which of
// today's fields each step holds. Every field of the form is in exactly one step (steps.test.ts checks it), so nothing
// is added or removed and every field keeps its words. Each category's own questions get a step of their own (Stage
// F3: a tour's, The tour, on Tour Guides; F4: a Things To Do listing's, The experience).
import type { ContentType, RankedCategory } from '@petra-city/shared';
import { categoryOf, isRankedCategory } from '@petra-city/shared';

export type StepId =
  'basics' | 'details' | 'tour' | 'experience' | 'price' | 'booking' | 'location' | 'photos' | 'publish';

/** The tables whose records can be listings on the five pages: experiences, places, services. */
export type StepType = 'activities' | 'places' | 'amenities';

export interface Step {
  readonly id: StepId;
  /** The form's fields in this step, in this order. */
  readonly fields: readonly string[];
}

const ACTIVITY_BASICS: Step = {
  id: 'basics',
  fields: ['title', 'kind', 'provider', 'description', 'website', 'phone', 'whatsapp'],
};
const ACTIVITY_DETAILS: Step = {
  id: 'details',
  fields: ['included', 'not_included', 'languages', 'wheelchair', 'stroller'],
};
const ACTIVITY_REST: readonly Step[] = [
  // Stage F5 (canvas screen 9, approved 2026-11-19): up to 3 versions, each with its own length, price, start times,
  // places and most per booking, then the children's ages and the cancellation rule; the opening hours stay here.
  {
    id: 'price',
    fields: [
      'version_name',
      'duration_min',
      'price_fils',
      'price_unit',
      'child_price_fils',
      'group_size',
      'start_times',
      'places',
      'max_guests',
      'versions',
      'child_age_from',
      'child_age_to',
      'cancellation',
      'price_info',
      'hours',
    ],
  },
  {
    id: 'booking',
    fields: ['booking_timing', 'book_until_hours', 'instant_confirm', 'meeting_point', 'booking_url'],
  },
  { id: 'location', fields: ['place_id'] },
  { id: 'photos', fields: [] },
  { id: 'publish', fields: ['recommended'] },
];

/** Where today's fields go (canvas screen 6, approved 2026-11-18). Contact stays for Petra City only (Q89). */
export const STEPS: Readonly<Record<StepType, readonly Step[]>> = {
  activities: [ACTIVITY_BASICS, ACTIVITY_DETAILS, ...ACTIVITY_REST],
  places: [
    {
      id: 'basics',
      fields: ['name', 'category', 'kinds', 'summary', 'description', 'official_url', 'phone', 'whatsapp'],
    },
    { id: 'details', fields: ['included', 'not_included', 'languages', 'wheelchair', 'stroller'] },
    { id: 'price', fields: ['price_fils', 'price_unit', 'price_info', 'ticket_info', 'hours'] },
    { id: 'location', fields: [] },
    { id: 'photos', fields: [] },
    { id: 'publish', fields: ['recommended'] },
  ],
  amenities: [
    { id: 'basics', fields: ['type', 'kinds', 'name', 'notes', 'website', 'phone', 'whatsapp'] },
    { id: 'details', fields: ['included', 'not_included', 'languages', 'wheelchair', 'stroller'] },
    { id: 'price', fields: ['price_fils', 'price_unit', 'hours'] },
    { id: 'location', fields: [] },
    { id: 'photos', fields: [] },
    { id: 'publish', fields: ['recommended'] },
  ],
};

/** A tour guide's tour (Stage F3, canvas approved 2026-11-19): its own questions after Details, 8 steps. */
export const TOUR_STEPS: readonly Step[] = [
  ACTIVITY_BASICS,
  ACTIVITY_DETAILS,
  { id: 'tour', fields: ['details'] },
  ...ACTIVITY_REST,
];

const isStepType = (type: ContentType): type is StepType => Object.hasOwn(STEPS, type);

/**
 * The page a listing is on, when it is one of the five provider pages (Q178); null for every other record, which keeps
 * today's one page. Decided by the saved record (or, for a new one, the page it was added on), so changing a place's
 * category does not change the layout while typing.
 */
export function stepPageOf(type: ContentType, record: Readonly<Record<string, unknown>>): RankedCategory | null {
  if (!isStepType(type)) return null;
  const page = categoryOf(type, record);
  return isRankedCategory(page) ? page : null;
}

/** A Things To Do listing (Stage F4, canvas approved 2026-11-19): its own questions after Details, 8 steps. */
export const EXPERIENCE_STEPS: readonly Step[] = [
  ACTIVITY_BASICS,
  ACTIVITY_DETAILS,
  { id: 'experience', fields: ['details'] },
  ...ACTIVITY_REST,
];

/** A listing's steps: its table's, with its category's own questions (a tour's, a Things To Do listing's). */
export function stepsOf(type: StepType, page: RankedCategory): readonly Step[] {
  if (type !== 'activities') return STEPS[type];
  return page === 'tour_guides' ? TOUR_STEPS : page === 'things_to_do' ? EXPERIENCE_STEPS : STEPS.activities;
}

/** The step's name in the words: experiences have times, places and services opening hours. */
export const stepWords = (type: StepType, id: StepId): string =>
  id === 'price' ? (type === 'activities' ? 'priceTimes' : 'priceHours') : id;

/** The provider's calendar (read only) sits with the times: Booking for experiences, else Price and hours. */
export const calendarStep = (type: StepType): StepId => (type === 'activities' ? 'booking' : 'price');

/** The step that holds a field, or where a problem with it is fixed ("name.en" → name; location; photos). */
export function stepOfField(type: StepType, page: RankedCategory, field: string): StepId | null {
  const key = field.split('.')[0] ?? field;
  if (key === 'lng' || key === 'lat') return 'location';
  if (key === 'gallery') return 'photos';
  return stepsOf(type, page).find((step) => step.fields.includes(key))?.id ?? null;
}

/** A step from the address, or the first one. */
export function stepFrom(type: StepType, page: RankedCategory, value: string | null): StepId {
  return stepsOf(type, page).find((step) => step.id === value)?.id ?? 'basics';
}
