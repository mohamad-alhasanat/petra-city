// A restaurant's answers as the live preview reads them (Stage F10; canvas boards 2 and 7, approved 2026-11-27): the
// form as typed, read the way the app shows a published listing. A section shows once it has a name and a dish with
// its name, a price once typed as a number, so the preview follows the typing without ever showing raw words.
import type { AlcoholChoice, LocalizedText, MenuTaxChoice, PriceLevel, ReservationChoice } from '@petra-city/shared';
import {
  ALCOHOL_CHOICES,
  MENU_IN_FULL,
  MENU_TAX_CHOICES,
  PREVIEW_DISHES,
  PREVIEW_SECTIONS,
  PRICE_LEVELS,
  RESERVATION_CHOICES,
} from '@petra-city/shared';

export interface PreviewDish {
  readonly name: string;
  readonly description: string;
  readonly price: number | null;
  readonly dietary: readonly string[];
}

export interface PreviewSection {
  readonly name: string;
  readonly dishes: readonly PreviewDish[];
}

export interface PreviewRestaurant {
  readonly meals: readonly string[];
  readonly priceLevel: PriceLevel | null;
  readonly features: readonly string[];
  readonly dietary: readonly string[];
  readonly alcohol: AlcoholChoice | null;
  readonly reservations: ReservationChoice | null;
  readonly tax: MenuTaxChoice | null;
  readonly menu: readonly PreviewSection[];
}

type Values = Readonly<Record<string, unknown>>;

const words = (value: unknown): string => ((value as LocalizedText | null | undefined)?.en ?? '').trim();
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
const oneOf = <T extends string>(values: readonly T[], value: unknown): T | null =>
  typeof value === 'string' && (values as readonly string[]).includes(value) ? (value as T) : null;

/** The restaurant in a listing's details (as typed), or null when it says nothing. */
export function previewRestaurantOf(record: Values): PreviewRestaurant | null {
  const details = record.details as { restaurant?: Values | null } | null | undefined;
  const r = details?.restaurant;
  if (!r || typeof r !== 'object') return null;
  const menu = (Array.isArray(r.menu) ? (r.menu as Values[]) : []).flatMap((s): PreviewSection[] => {
    const dishes = (Array.isArray(s?.dishes) ? (s.dishes as Values[]) : []).flatMap((d): PreviewDish[] =>
      words(d?.name)
        ? [
            {
              name: words(d.name),
              description: words(d.description),
              price: typeof d.price_fils === 'number' && d.price_fils >= 0 ? d.price_fils : null,
              dietary: strings(d.dietary),
            },
          ]
        : [],
    );
    return words(s?.name) && dishes.length > 0 ? [{ name: words(s.name), dishes }] : [];
  });
  return {
    meals: strings(r.meals),
    priceLevel: oneOf(PRICE_LEVELS, r.price_level),
    features: strings(r.features),
    dietary: strings(r.dietary),
    alcohol: oneOf(ALCOHOL_CHOICES, r.alcohol),
    reservations: oneOf(RESERVATION_CHOICES, r.reservations),
    tax: oneOf(MENU_TAX_CHOICES, r.menu_tax),
    menu,
  };
}

/** The menu on the restaurant's page, as the app shows it (canvas board 2): in full when short, else a preview. */
export function previewMenu(restaurant: PreviewRestaurant): {
  readonly sections: readonly PreviewSection[];
  readonly total: number;
  readonly more: boolean;
} {
  const total = restaurant.menu.reduce((n, s) => n + s.dishes.length, 0);
  if (total <= MENU_IN_FULL) return { sections: restaurant.menu, total, more: false };
  return {
    sections: restaurant.menu
      .slice(0, PREVIEW_SECTIONS)
      .map((s) => ({ ...s, dishes: s.dishes.slice(0, PREVIEW_DISHES) })),
    total,
    more: true,
  };
}
