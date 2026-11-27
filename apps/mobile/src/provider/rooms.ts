// A place to stay's room types in Provider Mode (Stage F8; canvas boards 2 and 3, approved 2026-11-25): each room type
// is written on its own screen and handed back to Rooms and prices, as a vehicle is (vehicles.ts). Pure helpers, tested
// without a phone.
import { parseJod } from '@petra-city/shared';
import type { RoomDraft } from './draft';
import { wholeNumber } from './draft';

/** A room type screen's result: the room type at `index` written (added at the end when new), or removed (null). */
interface RoomResult {
  readonly index: number;
  readonly room: RoomDraft | null;
}

let roomResult: RoomResult | null = null;

export function saveRoom(index: number, room: RoomDraft | null) {
  roomResult = { index, room };
}

/** The room type written or removed since the last call, once. */
export function takeRoomResult(): RoomResult | null {
  const result = roomResult;
  roomResult = null;
  return result;
}

/** The boxes of a room type screen, by the field the API names inside `stay.rooms.N`. */
export const ROOM_FIELDS = {
  name: 'name',
  count: 'count',
  wholePlace: 'whole_place',
  bedrooms: 'bedrooms',
  beds: 'beds',
  sleeps: 'sleeps',
  maxAdults: 'max_adults',
  size: 'size_m2',
  features: 'features',
  breakfast: 'breakfast',
  extraBeds: 'extra_beds',
  extraBedPrice: 'extra_bed_fils',
  cribs: 'cribs',
  photos: 'photos',
  price: 'price_fils',
  minNights: 'min_nights',
  seasons: 'seasons',
} as const satisfies Record<Exclude<keyof RoomDraft, 'id'>, string>;
export type RoomBox = keyof typeof ROOM_FIELDS;

/** The API's field for a box of the room type at `index`. */
export const roomField = (index: number, box: RoomBox): string => `stay.rooms.${index}.${ROOM_FIELDS[box]}`;

/** The numbers a room type's card shows (canvas board 2), as typed. */
export function roomNumbers(r: RoomDraft): {
  count: number | null;
  sleeps: number | null;
  maxAdults: number | null;
  bedrooms: number | null;
  extraBeds: number | null;
  price: number | null;
} {
  return {
    count: wholeNumber(r.count),
    sleeps: wholeNumber(r.sleeps),
    maxAdults: wholeNumber(r.maxAdults),
    bedrooms: r.wholePlace ? wholeNumber(r.bedrooms) : null,
    extraBeds: wholeNumber(r.extraBeds),
    price: parseJod(r.price),
  };
}

/** The choices a room type screen offers (a list's options), handed to it as words. */
export interface RoomChoice {
  readonly value: string;
  readonly label: string;
}

/** One of the listing's photos a room type can pick (Q226). */
export interface RoomPhoto {
  readonly id: string;
  readonly url: string;
}
