// A place to stay's answers as the live preview reads them (Stage F8; canvas boards 5 and 7, approved 2026-11-25): the
// form as typed, read the way the app shows a published listing. A number not typed as one yet is left out, and a room
// type shows once it has a name or a price, so the preview follows the typing without ever showing raw words.
import type { BreakfastChoice, LocalizedText } from '@petra-city/shared';
import { BREAKFAST_CHOICES } from '@petra-city/shared';

export interface PreviewRoom {
  readonly id: string;
  readonly name: string;
  readonly wholePlace: boolean;
  readonly bedrooms: number | null;
  readonly beds: readonly { readonly type: string; readonly count: number }[];
  readonly sleeps: number | null;
  readonly maxAdults: number | null;
  readonly size: number | null;
  readonly features: readonly string[];
  readonly breakfast: BreakfastChoice | null;
  readonly extraBeds: number;
  readonly extraBedPrice: number | null;
  readonly cribs: boolean;
  readonly photos: readonly string[];
  readonly price: number | null;
  /** Booking (Stage F9): the fewest nights when more than 1 (Q235), and its prices for chosen dates (Q233). */
  readonly minNights: number | null;
  readonly seasons: readonly { readonly from: string; readonly to: string; readonly price: number }[];
}

export interface PreviewStay {
  readonly checkInFrom: string | null;
  readonly checkInUntil: string | null;
  readonly checkOutUntil: string | null;
  readonly facilities: readonly string[];
  readonly children: string | null;
  readonly childrenFromAge: number | null;
  readonly pets: string | null;
  readonly smoking: string | null;
  readonly parties: string | null;
  readonly quietFrom: string | null;
  readonly quietUntil: string | null;
  readonly rooms: readonly PreviewRoom[];
}

type Values = Readonly<Record<string, unknown>>;

const words = (value: unknown): string => ((value as LocalizedText | null | undefined)?.en ?? '').trim();
const whole = (value: unknown, min: number): number | null =>
  typeof value === 'number' && Number.isInteger(value) && value >= min ? value : null;
const time = (value: unknown): string | null =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null;
const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
const day = (value: unknown): string | null =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

/** The stay in a listing's details (as typed), or null when it says nothing. */
export function previewStayOf(record: Values): PreviewStay | null {
  const details = record.details as { stay?: Values | null } | null | undefined;
  const stay = details?.stay;
  if (!stay || typeof stay !== 'object') return null;
  const rooms = (Array.isArray(stay.rooms) ? (stay.rooms as Values[]) : [])
    .map((r, i) => ({
      id: typeof r.id === 'string' ? r.id : String(i),
      name: words(r.name),
      wholePlace: r.whole_place === true,
      bedrooms: whole(r.bedrooms, 1),
      beds: (Array.isArray(r.beds) ? (r.beds as Values[]) : []).flatMap((b) => {
        const count = whole(b.count, 1);
        return typeof b.type === 'string' && count !== null ? [{ type: b.type, count }] : [];
      }),
      sleeps: whole(r.sleeps, 1),
      maxAdults: whole(r.max_adults, 1),
      size: whole(r.size_m2, 1),
      features: strings(r.features),
      breakfast: (BREAKFAST_CHOICES as readonly unknown[]).includes(r.breakfast)
        ? (r.breakfast as BreakfastChoice)
        : null,
      extraBeds: whole(r.extra_beds, 0) ?? 0,
      extraBedPrice: whole(r.extra_bed_fils, 0),
      cribs: r.cribs === true,
      photos: strings(r.photos),
      price: whole(r.price_fils, 0),
      minNights: whole(r.min_nights, 2),
      seasons: (Array.isArray(r.seasons) ? (r.seasons as Values[]) : []).flatMap((s) => {
        const from = day(s.from);
        const to = day(s.to);
        const price = whole(s.price_fils, 0);
        return from && to && price !== null && from <= to ? [{ from, to, price }] : [];
      }),
    }))
    .filter((r) => r.name !== '' || r.price !== null);
  return {
    checkInFrom: time(stay.check_in_from),
    checkInUntil: time(stay.check_in_until),
    checkOutUntil: time(stay.check_out_until),
    facilities: strings(stay.facilities),
    children: text(stay.children),
    childrenFromAge: whole(stay.children_from_age, 1),
    pets: text(stay.pets),
    smoking: text(stay.smoking),
    parties: text(stay.parties),
    quietFrom: time(stay.quiet_from),
    quietUntil: time(stay.quiet_until),
    rooms,
  };
}

/** The cheapest room type's price: the "From" price per night of a place to stay (as the card's, Q201, Q225). */
export const lowestRoomPrice = (stay: PreviewStay): number | null => {
  const prices = stay.rooms.map((r) => r.price).filter((p): p is number => p !== null);
  return prices.length > 0 ? Math.min(...prices) : null;
};
