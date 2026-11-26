// A place to stay's answers in the dashboard's form (Stage F8; Mohamad, 2026-11-24/25, Q220–Q227): kept as the JSON
// text of the listing's `details` (`stay`), the way the provider's steps in the app keep them. The boxes keep what is
// typed: a whole number becomes a number, a price in JOD becomes fils, and anything else is sent as typed so the API
// names the problem under its box (transportForm.ts does the same for trips).
import type { BreakfastChoice, ChildrenRule, PartiesRule, PetsRule, SmokingRule } from '@petra-city/shared';
import {
  BREAKFAST_CHOICES,
  CHILDREN_RULES,
  PARTIES_RULES,
  PETS_RULES,
  SMOKING_RULES,
  newVersionId,
} from '@petra-city/shared';
import type { Typed } from './transportForm.ts';

type Words = { en: string } | null;

export interface RoomBedEdit {
  type: string;
  count: Typed;
}

/** A room type's price for chosen dates (Stage F9, Q233): its first and last night, and its price per night. */
export interface SeasonEdit {
  from: string | null;
  to: string | null;
  price_fils: Typed;
}

export interface RoomEdit {
  id: string;
  name: Words;
  count: Typed;
  whole_place: boolean;
  bedrooms: Typed;
  beds: RoomBedEdit[] | null;
  sleeps: Typed;
  max_adults: Typed;
  size_m2: Typed;
  features: string[] | null;
  breakfast: BreakfastChoice | null;
  extra_beds: Typed;
  extra_bed_fils: Typed;
  cribs: boolean;
  photos: string[] | null;
  price_fils: Typed;
  /** Booking (Stage F9): the fewest nights a stay takes (Q235), and prices for chosen dates (Q233). */
  min_nights: Typed;
  seasons: SeasonEdit[] | null;
}

export interface StayEdit {
  check_in_from: string | null;
  check_in_until: string | null;
  check_out_until: string | null;
  facilities: string[] | null;
  children: ChildrenRule | null;
  children_from_age: Typed;
  pets: PetsRule | null;
  smoking: SmokingRule | null;
  parties: PartiesRule | null;
  quiet_from: string | null;
  quiet_until: string | null;
  rooms: RoomEdit[] | null;
}

export const NO_STAY: StayEdit = {
  check_in_from: null,
  check_in_until: null,
  check_out_until: null,
  facilities: null,
  children: null,
  children_from_age: null,
  pets: null,
  smoking: null,
  parties: null,
  quiet_from: null,
  quiet_until: null,
  rooms: null,
};

const oneOf = <T extends string>(values: readonly T[], value: unknown): T | null =>
  typeof value === 'string' && (values as readonly string[]).includes(value) ? (value as T) : null;

/** The stay in the form's text; anything that cannot be read is "nothing said". */
export function stayEditOf(value: string): StayEdit {
  try {
    const details = JSON.parse(value || 'null') as { stay?: Partial<StayEdit> | null } | null;
    const stay = details?.stay;
    if (!stay || typeof stay !== 'object') return NO_STAY;
    return {
      ...NO_STAY,
      ...stay,
      children: oneOf(CHILDREN_RULES, stay.children),
      pets: oneOf(PETS_RULES, stay.pets),
      smoking: oneOf(SMOKING_RULES, stay.smoking),
      parties: oneOf(PARTIES_RULES, stay.parties),
      rooms: Array.isArray(stay.rooms)
        ? stay.rooms.map((r) => ({ ...newRoom(), ...r, breakfast: oneOf(BREAKFAST_CHOICES, r.breakfast) }))
        : null,
    };
  } catch {
    return NO_STAY;
  }
}

/** The form's text: empty when nothing at all is said, else the details with the stay. */
export function stayText(stay: StayEdit): string {
  const kept: StayEdit = {
    ...stay,
    facilities: stay.facilities && stay.facilities.length > 0 ? stay.facilities : null,
    rooms: stay.rooms && stay.rooms.length > 0 ? stay.rooms : null,
  };
  return Object.values(kept).some((v) => v !== null) ? JSON.stringify({ stay: kept }) : '';
}

/** Whether the stay has its room types: then its price is theirs (Q225), and its old price and unit are not asked. */
export const stayHasRooms = (stay: StayEdit): boolean => (stay.rooms ?? []).length > 0;

/** A time box as typed: "14:00", or nothing. */
export const typedTime = (text: string): string | null => (text.trim() === '' ? null : text.trim());

/** A new room type: one room of it, every other box empty for Mohamad or the provider to fill in. */
export function newRoom(): RoomEdit {
  return {
    id: newVersionId(),
    name: null,
    count: 1,
    whole_place: false,
    bedrooms: null,
    beds: null,
    sleeps: null,
    max_adults: null,
    size_m2: null,
    features: null,
    breakfast: null,
    extra_beds: 0,
    extra_bed_fils: null,
    cribs: false,
    photos: null,
    price_fils: null,
    min_nights: null,
    seasons: null,
  };
}

/** A new price for chosen dates: every box empty for Mohamad to fill in. */
export const newSeason = (): SeasonEdit => ({ from: null, to: null, price_fils: null });
