// A place to stay in plain words and numbers (Stage F8; canvas boards 4 and 5, approved 2026-11-25): the prices its
// room types have (the price filter and the "From" price per night: a stay matches when one of its room types fits), the
// pin its distance is measured from (Q228, from the content pack's settings), its straight-line distance, and its
// official rating. Plain data, so it is tested without a phone.
import { distanceM, distanceParts, readyRooms, starsOf, stayOf } from '@petra-city/shared';
import type { LocalizedText, Position, StayAnswers } from '@petra-city/shared';
import type { TFunction } from 'i18next';

type Values = Readonly<Record<string, unknown>>;

/** A place to stay's answers, when it has a room type ready to show. */
export const stayWithRooms = (record: Values): StayAnswers | null => {
  const stay = stayOf(record);
  return stay && readyRooms(stay).length > 0 ? stay : null;
};

/**
 * The prices a place to stay's room types have, per night, in fils (Q225). Null for a stay without a room type ready
 * (it keeps its own price) and for every other listing.
 */
export function stayPrices(record: Values): { readonly unit: string; readonly fils: number }[] | null {
  const stay = stayWithRooms(record);
  if (!stay) return null;
  return readyRooms(stay).map((r) => ({ unit: 'night', fils: r.price_fils as number }));
}

/** The pin stays' distances are measured from (Q228): its name and position, when Petra City set one. */
export interface StayOrigin {
  readonly name: string;
  readonly position: Position;
}

/** The pin from the content pack's `settings` file, or null when none is set. */
export function stayOriginOf(settings: readonly Values[]): StayOrigin | null {
  const found = settings.find((r) => r.id === 'stay_distance');
  if (!found || typeof found.lng !== 'number' || typeof found.lat !== 'number') return null;
  const name = (found.name as LocalizedText | null | undefined)?.en ?? '';
  return { name, position: [found.lng, found.lat] };
}

/** A record's own pin, as the content pack gives it. */
const pinOf = (record: Values): Position | null => {
  const at = record.location as Position | null | undefined;
  return Array.isArray(at) && at.length === 2 && at.every((n) => typeof n === 'number') ? at : null;
};

/** A stay's straight-line distance from the pin, in metres; null without either pin. */
export function stayDistance(record: Values, origin: StayOrigin | null): number | null {
  const pin = pinOf(record);
  return origin && pin ? distanceM(origin.position, pin) : null;
}

/** "600 m", "1.2 km" (canvas boards 4 and 5). */
export function distanceWords(metres: number, t: TFunction): string {
  const { amount, unit } = distanceParts(metres);
  return t(unit === 'm' ? 'pages.stay.metres' : 'pages.stay.kilometres', { amount });
}

/** "600 m to the Visitor Centre" on a card; "600 m from the Petra Visitor Centre, in a straight line" on a page. */
export function distanceLine(metres: number, origin: StayOrigin, t: TFunction, onPage = false): string {
  return t(onPage ? 'pages.stay.distanceFrom' : 'pages.stay.distanceTo', {
    distance: distanceWords(metres, t),
    place: origin.name,
  });
}

/** An official rating's stars (4 → "★★★★"), or null for "not rated" and Petra City's own classes. */
export const starsText = (value: unknown): string | null => {
  const stars = typeof value === 'string' ? starsOf(value) : null;
  return stars === null ? null : '★'.repeat(stars);
};
