// A restaurant's menu in Provider Mode (Stage F10; Mohamad, 2026-11-27, Q238, Q239, Q243; canvas boards 5 and 6,
// approved 2026-11-27): each section is written on its own screen, with its dishes, and handed back to Menu and hours,
// as a room type is (rooms.ts). Pure helpers, tested without a phone.
import { formatJod, parseJod } from '@petra-city/shared';
import type { TFunction } from 'i18next';
import type { DishDraft, SectionDraft } from './draft';

/** A section screen's result: the section at `index` written (added at the end when new), or removed (null). */
interface SectionResult {
  readonly index: number;
  readonly section: SectionDraft | null;
}

let sectionResult: SectionResult | null = null;

export function saveSection(index: number, section: SectionDraft | null) {
  sectionResult = { index, section };
}

/** The section written or removed since the last call, once. */
export function takeSectionResult(): SectionResult | null {
  const result = sectionResult;
  sectionResult = null;
  return result;
}

/** The API's field for a section's box (`restaurant.menu.N.name`), or one of its dishes' (`….dishes.M.price_fils`). */
export const sectionField = (index: number, box: 'name' | 'dishes'): string => `restaurant.menu.${index}.${box}`;
export const dishField = (section: number, dish: number, box: 'name' | 'description' | 'price_fils' | 'dietary') =>
  `restaurant.menu.${section}.dishes.${dish}.${box}`;

/** A choice of a list the section screen offers (the dietary options), handed to it as words. */
export interface MenuChoice {
  readonly value: string;
  readonly label: string;
}

/** A dish with nothing typed yet. */
export const newDishDraft = (): DishDraft => ({ name: '', description: '', price: '', dietary: [] });

/** The list with the item at `from` moved to `to` (both inside the list). */
export function movedItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
}

/** A dish's price as its card shows it ("9.5 JOD"), "No price" when none, or as typed when it is not a number. */
export function dishPriceWords(t: TFunction, price: string): string {
  if (price.trim() === '') return t('provider.menu.noPrice');
  const fils = parseJod(price);
  return fils === null ? price : t('provider.menu.priceJod', { price: formatJod(fils) });
}

/** A dish's card line under its name: its description and its tags, each in words. */
export function dishLine(dish: DishDraft, tagWords: (value: string) => string): string {
  return [dish.description.trim(), ...dish.dietary.map(tagWords)].filter(Boolean).join(' · ');
}

/** A section's card line (canvas board 5): how many dishes it has. */
export const sectionLine = (t: TFunction, section: SectionDraft): string =>
  t('provider.menu.dishCount', { count: section.dishes.length });
