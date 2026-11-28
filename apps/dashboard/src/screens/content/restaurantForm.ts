// A restaurant's answers in the dashboard's form (Stage F10; Mohamad, 2026-11-27, Q238–Q245): kept as the JSON text of
// the listing's `details` (`restaurant`), the way the provider's steps in the app keep them. A dish's price keeps what
// is typed: a price in JOD becomes fils, anything else is sent as typed so the API names the problem under its box
// (transportForm.ts does the same for trips).
import type { AlcoholChoice, MenuTaxChoice, PriceLevel, ReservationChoice } from '@petra-city/shared';
import { ALCOHOL_CHOICES, MENU_TAX_CHOICES, PRICE_LEVELS, RESERVATION_CHOICES } from '@petra-city/shared';
import type { Typed } from './transportForm.ts';

type Words = { en: string; ar?: string } | null;

export interface DishEdit {
  name: Words;
  description: Words;
  price_fils: Typed;
  dietary: string[] | null;
}

export interface SectionEdit {
  name: Words;
  dishes: DishEdit[];
}

export interface RestaurantEdit {
  meals: string[] | null;
  price_level: PriceLevel | null;
  features: string[] | null;
  dietary: string[] | null;
  alcohol: AlcoholChoice | null;
  reservations: ReservationChoice | null;
  menu_tax: MenuTaxChoice | null;
  menu: SectionEdit[] | null;
}

export const NO_RESTAURANT: RestaurantEdit = {
  meals: null,
  price_level: null,
  features: null,
  dietary: null,
  alcohol: null,
  reservations: null,
  menu_tax: null,
  menu: null,
};

const oneOf = <T extends string>(values: readonly T[], value: unknown): T | null =>
  typeof value === 'string' && (values as readonly string[]).includes(value) ? (value as T) : null;
const strings = (value: unknown): string[] | null =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : null;
const words = (value: unknown): Words =>
  value !== null && typeof value === 'object' && typeof (value as { en?: unknown }).en === 'string'
    ? (value as { en: string; ar?: string })
    : null;
const typed = (value: unknown): Typed => (typeof value === 'number' || typeof value === 'string' ? value : null);

/** A new dish: every box empty for Mohamad to fill in. */
export const newDish = (): DishEdit => ({ name: null, description: null, price_fils: null, dietary: null });

/** A new section, with one empty dish to start typing in. */
export const newSection = (): SectionEdit => ({ name: null, dishes: [newDish()] });

/** The restaurant in the form's text; anything that cannot be read is "nothing said". */
export function restaurantEditOf(value: string): RestaurantEdit {
  try {
    const details = JSON.parse(value || 'null') as { restaurant?: Record<string, unknown> | null } | null;
    const r = details?.restaurant;
    if (!r || typeof r !== 'object') return NO_RESTAURANT;
    const menu = Array.isArray(r.menu)
      ? (r.menu as unknown[]).map((raw): SectionEdit => {
          const s = (raw ?? {}) as Record<string, unknown>;
          return {
            name: words(s.name),
            dishes: Array.isArray(s.dishes)
              ? (s.dishes as unknown[]).map((rawDish): DishEdit => {
                  const d = (rawDish ?? {}) as Record<string, unknown>;
                  return {
                    name: words(d.name),
                    description: words(d.description),
                    price_fils: typed(d.price_fils),
                    dietary: strings(d.dietary),
                  };
                })
              : [],
          };
        })
      : null;
    return {
      meals: strings(r.meals),
      price_level: oneOf(PRICE_LEVELS, r.price_level),
      features: strings(r.features),
      dietary: strings(r.dietary),
      alcohol: oneOf(ALCOHOL_CHOICES, r.alcohol),
      reservations: oneOf(RESERVATION_CHOICES, r.reservations),
      menu_tax: oneOf(MENU_TAX_CHOICES, r.menu_tax),
      menu,
    };
  } catch {
    return NO_RESTAURANT;
  }
}

/** The form's text: empty when nothing at all is said, else the details with the restaurant. */
export function restaurantText(restaurant: RestaurantEdit): string {
  const list = (values: string[] | null) => (values && values.length > 0 ? values : null);
  const kept: RestaurantEdit = {
    ...restaurant,
    meals: list(restaurant.meals),
    features: list(restaurant.features),
    dietary: list(restaurant.dietary),
    menu: restaurant.menu && restaurant.menu.length > 0 ? restaurant.menu : null,
  };
  return Object.values(kept).some((v) => v !== null) ? JSON.stringify({ restaurant: kept }) : '';
}

/** How many dishes the menu has in all. */
export const dishesIn = (menu: readonly SectionEdit[] | null): number =>
  (menu ?? []).reduce((n, s) => n + s.dishes.length, 0);

/** The list with the item at `from` moved to `to` (both inside the list). */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
}
