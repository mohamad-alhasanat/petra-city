// A listing's versions in Provider Mode (Stage F5; canvas screens 1–3): each version is written on its own screen and
// handed back to Price and booking, as a tour's stop is (tour.ts). Pure helpers, tested without a phone.
import type { VersionDraft } from './draft';

/** The boxes of a version screen, by the field the API names for the first version and for the others. */
export const VERSION_BOXES = {
  name: ['version_name', 'name'],
  duration: ['duration_min', 'duration_min'],
  unit: ['price_unit', 'price_unit'],
  price: ['price_fils', 'price_fils'],
  childPrice: ['child_price_fils', 'child_price_fils'],
  groupSize: ['group_size', 'group_size'],
  startTimes: ['start_times', 'start_times'],
  places: ['places', 'places'],
  maxGuests: ['max_guests', 'max_guests'],
} as const satisfies Record<Exclude<keyof VersionDraft, 'id'>, readonly [string, string]>;
export type VersionBox = keyof typeof VERSION_BOXES;

/** The API's field for a box of the version at `index`: the listing's own for the first, `versions.N.…` for the others. */
export const versionField = (index: number, box: VersionBox): string =>
  index === 0 ? VERSION_BOXES[box][0] : `versions.${index - 1}.${VERSION_BOXES[box][1]}`;

/** A version screen's result: the version at `index` written (added at the end when new), or removed (null). */
interface VersionResult {
  readonly index: number;
  readonly version: VersionDraft | null;
}

let versionResult: VersionResult | null = null;

export function saveVersion(index: number, version: VersionDraft | null) {
  versionResult = { index, version };
}

/** The version written or removed since the last call, once. */
export function takeVersionResult(): VersionResult | null {
  const result = versionResult;
  versionResult = null;
  return result;
}

/** Hours and minutes typed as one length in minutes ('' when both are empty, null when either is not a whole number). */
export function minutesOf(hours: string, minutes: string): string | null {
  const h = hours.trim();
  const m = minutes.trim();
  if (h === '' && m === '') return '';
  const hn = h === '' ? 0 : Number(h);
  const mn = m === '' ? 0 : Number(m);
  if (!Number.isInteger(hn) || !Number.isInteger(mn) || hn < 0 || mn < 0) return null;
  return String(hn * 60 + mn);
}

/** A length in minutes as its hours and minutes boxes. */
export function hoursAndMinutes(duration: string): { hours: string; minutes: string } {
  const total = Number(duration.trim());
  if (duration.trim() === '' || !Number.isInteger(total) || total < 0) return { hours: '', minutes: duration };
  const h = Math.floor(total / 60);
  const m = total % 60;
  return { hours: h > 0 ? String(h) : '', minutes: m > 0 || h === 0 ? String(m) : '' };
}
