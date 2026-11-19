// A listing on one of the five provider pages, one step at a time (Stage F2; Mohamad, 2026-11-18, Q178, Q179): which of
// today's fields each step holds. Every field of the form is in exactly one step (steps.test.ts checks it), so nothing
// is added or removed and every field keeps its words. The steps of later parts (F3 to F10) are added here.
import type { ContentType, RankedCategory } from '@petra-city/shared';
import { categoryOf, isRankedCategory } from '@petra-city/shared';

export type StepId = 'basics' | 'details' | 'price' | 'booking' | 'location' | 'photos' | 'publish';

/** The tables whose records can be listings on the five pages: experiences, places, services. */
export type StepType = 'activities' | 'places' | 'amenities';

export interface Step {
  readonly id: StepId;
  /** The form's fields in this step, in this order. */
  readonly fields: readonly string[];
}

/** Where today's fields go (canvas screen 6, approved 2026-11-18). Contact stays for Petra City only (Q89). */
export const STEPS: Readonly<Record<StepType, readonly Step[]>> = {
  activities: [
    { id: 'basics', fields: ['title', 'kind', 'provider', 'description', 'website', 'phone', 'whatsapp'] },
    { id: 'details', fields: ['duration_min', 'included', 'not_included', 'languages', 'wheelchair', 'stroller'] },
    { id: 'price', fields: ['price_fils', 'price_unit', 'price_info', 'hours'] },
    {
      id: 'booking',
      fields: [
        'booking_timing',
        'start_times',
        'book_until_hours',
        'max_guests',
        'places',
        'instant_confirm',
        'meeting_point',
        'booking_url',
      ],
    },
    { id: 'location', fields: ['place_id'] },
    { id: 'photos', fields: [] },
    { id: 'publish', fields: ['recommended'] },
  ],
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

export const stepsOf = (type: StepType): readonly Step[] => STEPS[type];

/** The step's name in the words: experiences have times, places and services opening hours. */
export const stepWords = (type: StepType, id: StepId): string =>
  id === 'price' ? (type === 'activities' ? 'priceTimes' : 'priceHours') : id;

/** The provider's calendar (read only) sits with the times: Booking for experiences, else Price and hours. */
export const calendarStep = (type: StepType): StepId => (type === 'activities' ? 'booking' : 'price');

/** The step that holds a field, or where a problem with it is fixed ("name.en" → name; location; photos). */
export function stepOfField(type: StepType, field: string): StepId | null {
  const key = field.split('.')[0] ?? field;
  if (key === 'lng' || key === 'lat') return 'location';
  if (key === 'gallery') return 'photos';
  return STEPS[type].find((step) => step.fields.includes(key))?.id ?? null;
}

/** A step from the address, or the first one. */
export function stepFrom(type: StepType, value: string | null): StepId {
  return STEPS[type].find((step) => step.id === value)?.id ?? 'basics';
}
