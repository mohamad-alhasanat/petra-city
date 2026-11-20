// The live preview's record (Stage F2; Mohamad, 2026-11-18, Q180): the form as typed, read the way the app reads a
// published record, over the saved version's photos. What is only half typed (a time such as 19.00, a number with
// letters in it) is left out until it is right: the app could never get it, and the step shows why beside the field.
import type { ContentType } from '@petra-city/shared';
import { dataFromForm } from '../screens/content/fields.ts';
import type { FormValues } from '../screens/content/fields.ts';

type Values = Record<string, unknown>;

/** A time of day as the API takes it (24-hour, HH:MM). */
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Number fields: a value the API would refuse arrives as the typed text. */
const NUMBERS = [
  'price_fils',
  'duration_min',
  'book_until_hours',
  'max_guests',
  'places',
  'child_price_fils',
  'group_size',
  'child_age_from',
  'child_age_to',
] as const;

/** The longitude and latitude boxes as the app's position, when both are numbers. */
function positionOf(values: FormValues): [number, number] | null {
  const lng = Number(values.lng);
  const lat = Number(values.lat);
  if ((values.lng ?? '').trim() === '' || (values.lat ?? '').trim() === '') return null;
  return Number.isFinite(lng) && Number.isFinite(lat) ? [lng, lat] : null;
}

/**
 * What the preview shows: the saved version as the content pack prepares it (its photos in order), with the form's
 * values over it. Never throws: a value that cannot be read is left out.
 */
export function liveRecord(
  type: ContentType,
  values: FormValues,
  record: Readonly<Values> | null,
  saved: Readonly<Values> | null,
): Values {
  let data: Values;
  try {
    data = dataFromForm(type, values, record);
  } catch {
    return { ...(saved ?? {}) };
  }
  if (Array.isArray(data.start_times)) {
    data.start_times = (data.start_times as unknown[]).filter(
      (t): t is string => typeof t === 'string' && TIME.test(t),
    );
  }
  for (const key of NUMBERS) if (typeof data[key] === 'string') data[key] = null;
  const { lng: _lng, lat: _lat, ...rest } = data;
  return { ...(saved ?? {}), ...rest, location: positionOf(values) };
}
