// A restaurant's own questions and its menu (Stage F10; Mohamad, 2026-11-27, Q238–Q245, canvas and plan approved
// 2026-11-27): the meals it serves (the built-in `meal` list, Q241), its price level (Q240), its seating and features
// (the `restaurant_feature` list, Q242), the dietary needs its kitchen meets (the `dietary` list, Q243), alcohol (Q244),
// reservations (Q245), and its menu: sections of dishes, each with its name, a short description, an optional price as
// on the restaurant's menu and optional dietary tags (Q238), with one line for the menu's prices: tax and service
// included, or added to the bill (Q239). Every answer is optional: visitors see only what is answered. Restaurants are
// never booked or paid in the app. Kept in the listing's `details.restaurant` (model.ts). The words carry no phone
// numbers, links or emails (Q89).
import { z } from 'zod';
import { MAX_PRICE_FILS } from '../booking.ts';
import { contactInText } from '../contact.ts';
import type { FieldProblem } from '../content.ts';
import {
  ALCOHOL_CHOICES,
  DISH_DESCRIPTION_MAX,
  DISH_NAME_MAX,
  MAX_MENU_DISHES,
  MAX_MENU_SECTIONS,
  MAX_RESTAURANT_OPTIONS,
  MENU_SECTION_NAME_MAX,
  MENU_TAX_CHOICES,
  PRICE_LEVELS,
  RESERVATION_CHOICES,
  RestaurantAnswersSchema,
} from '../model.ts';
import type { Dish, LocalizedText, MenuSection, PriceLevel, RestaurantAnswers } from '../model.ts';

const trimmedOrNull = (value: unknown) => {
  if (value === undefined) return null;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};
const optional = <T extends z.ZodType>(schema: T) => z.preprocess(trimmedOrNull, schema.nullable());
/** Values of a choice list (checked by the API, Q88), in the order chosen. */
const optionValues = z
  .array(z.string().trim().min(1, 'choice_required').max(64, 'choice_required'))
  .max(MAX_RESTAURANT_OPTIONS, 'choice_required')
  .default([]);
/** Words that may be empty while the owner writes; sending checks the ones a menu needs. */
const words = (max: number) => z.preprocess((value) => value ?? '', z.string().trim().max(max, 'text_too_long'));

/** How many dishes a menu has in all, ready or not. */
export const dishCount = (sections: readonly { readonly dishes: readonly unknown[] }[]): number =>
  sections.reduce((n, s) => n + s.dishes.length, 0);

// ── What the provider sends ─────────────────────────────────────────────────────────────────────

/** One dish as the provider gives it (canvas board 6): a draft may leave its name out; sending needs it. */
export const DishInputSchema = z.strictObject({
  name: words(DISH_NAME_MAX),
  description: words(DISH_DESCRIPTION_MAX),
  price_fils: optional(
    z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(MAX_PRICE_FILS, 'number_invalid'),
  ),
  dietary: optionValues,
});
export type DishInput = z.infer<typeof DishInputSchema>;

/** A menu section as the provider gives it (canvas boards 5 and 6): its name and its dishes, in the owner's order. */
export const MenuSectionInputSchema = z.strictObject({
  name: words(MENU_SECTION_NAME_MAX),
  dishes: z.array(DishInputSchema).max(MAX_MENU_DISHES, 'too_many_dishes').default([]),
});
export type MenuSectionInput = z.infer<typeof MenuSectionInputSchema>;

/** A restaurant's answers as Provider Mode and the dashboard send them (canvas boards 4–8), in plain words. */
export const RestaurantInputSchema = z.strictObject({
  meals: optionValues,
  price_level: optional(z.enum(PRICE_LEVELS, { error: 'choice_required' })),
  features: optionValues,
  dietary: optionValues,
  alcohol: optional(z.enum(ALCOHOL_CHOICES, { error: 'choice_required' })),
  reservations: optional(z.enum(RESERVATION_CHOICES, { error: 'choice_required' })),
  menu_tax: optional(z.enum(MENU_TAX_CHOICES, { error: 'choice_required' })),
  menu: z
    .array(MenuSectionInputSchema)
    .max(MAX_MENU_SECTIONS, 'too_many_sections')
    .default([])
    .refine((sections) => dishCount(sections) <= MAX_MENU_DISHES, 'too_many_dishes'),
});
export type RestaurantInput = z.infer<typeof RestaurantInputSchema>;

/** Nothing said yet. */
export const NO_RESTAURANT_INPUT: RestaurantInput = RestaurantInputSchema.parse({});

const text = (value: string | null | undefined): LocalizedText | null =>
  value === null || value === undefined || value.trim() === '' ? null : { en: value.trim() };
const english = (value: LocalizedText | null | undefined): string | null => value?.en ?? null;
/** None chosen is kept as null; each value once. */
const listOrNull = (values: readonly string[]): string[] | null => (values.length === 0 ? null : [...new Set(values)]);

/** A restaurant's answers as the listing keeps them; null when nothing at all is said. */
export function restaurantColumns(input: RestaurantInput): RestaurantAnswers | null {
  const menu: MenuSection[] = input.menu.map((s) => ({
    name: text(s.name),
    dishes: s.dishes.map((d): Dish => ({
      name: text(d.name),
      description: text(d.description),
      price_fils: d.price_fils,
      dietary: listOrNull(d.dietary),
    })),
  }));
  const answers: RestaurantAnswers = {
    meals: listOrNull(input.meals),
    price_level: input.price_level,
    features: listOrNull(input.features),
    dietary: listOrNull(input.dietary),
    alcohol: input.alcohol,
    reservations: input.reservations,
    menu_tax: input.menu_tax,
    menu: menu.length === 0 ? null : menu,
  };
  return Object.values(answers).every((v) => v === null) ? null : answers;
}

/** A listing's kept answers as the provider's form shows them. */
export function restaurantInputOf(answers: RestaurantAnswers | null | undefined): RestaurantInput {
  if (!answers) return { ...NO_RESTAURANT_INPUT, meals: [], features: [], dietary: [], menu: [] };
  return {
    meals: [...(answers.meals ?? [])],
    price_level: answers.price_level,
    features: [...(answers.features ?? [])],
    dietary: [...(answers.dietary ?? [])],
    alcohol: answers.alcohol,
    reservations: answers.reservations,
    menu_tax: answers.menu_tax,
    menu: (answers.menu ?? []).map((s) => ({
      name: english(s.name) ?? '',
      dishes: s.dishes.map((d) => ({
        name: english(d.name) ?? '',
        description: english(d.description) ?? '',
        price_fils: d.price_fils,
        dietary: [...(d.dietary ?? [])],
      })),
    })),
  };
}

/** A record's restaurant answers, read safely (an older or a damaged copy reads as none). */
export function restaurantOf(record: Readonly<Record<string, unknown>> | null | undefined): RestaurantAnswers | null {
  const details = record?.details as { restaurant?: unknown } | null | undefined;
  const parsed = RestaurantAnswersSchema.safeParse(details?.restaurant);
  return parsed.success ? parsed.data : null;
}

// ── What sending and publishing need ────────────────────────────────────────────────────────────

/**
 * What stops a restaurant's answers from being sent or published, beyond their shape (plan approved 2026-11-27): a menu
 * section without its name or without a dish, a dish without its name, more dishes than the menu may hold, and
 * (`contact`: a provider's words, Q89) a phone number, link or email in a section's name or a dish's words. Nothing else
 * is needed: every answer is optional. `at` is the answers' path in the form ("restaurant" in Provider Mode,
 * "details.restaurant" in the dashboard), so each problem names its box.
 */
export function restaurantProblems(
  answers: RestaurantAnswers | null | undefined,
  at: string,
  { contact = true }: { contact?: boolean } = {},
): FieldProblem[] {
  if (!answers) return [];
  const problems: FieldProblem[] = [];
  const sections = answers.menu ?? [];
  if (dishCount(sections) > MAX_MENU_DISHES) problems.push({ field: `${at}.menu`, message: 'too_many_dishes' });
  sections.forEach((s, i) => {
    const section = (key: string) => `${at}.menu.${i}.${key}`;
    if (!s.name) problems.push({ field: section('name'), message: 'text_required' });
    else if (contact && contactInText(s.name.en)) problems.push({ field: section('name'), message: 'contact_in_text' });
    if (s.dishes.length === 0) problems.push({ field: section('dishes'), message: 'dish_needed' });
    s.dishes.forEach((d, j) => {
      const dish = (key: string) => section(`dishes.${j}.${key}`);
      if (!d.name) problems.push({ field: dish('name'), message: 'text_required' });
      else if (contact && contactInText(d.name.en)) problems.push({ field: dish('name'), message: 'contact_in_text' });
      if (contact && contactInText(d.description?.en)) {
        problems.push({ field: dish('description'), message: 'contact_in_text' });
      }
    });
  });
  return problems;
}

// ── What visitors see ───────────────────────────────────────────────────────────────────────────

/** A dish visitors see: one with its name. */
export const dishReady = (d: Dish): boolean => d.name !== null && d.name.en.trim() !== '';

/** The menu visitors see: sections with their name and at least one dish with its name, in the owner's order. */
export function readyMenu(answers: RestaurantAnswers | null | undefined): MenuSection[] {
  return (answers?.menu ?? []).flatMap((s) => {
    const dishes = s.dishes.filter(dishReady);
    return s.name && s.name.en.trim() !== '' && dishes.length > 0 ? [{ ...s, dishes }] : [];
  });
}

/** A menu this short shows in full on the restaurant's page (canvas board 2). */
export const MENU_IN_FULL = 6;
/** Otherwise the page shows the first dishes of the first sections, and "See the full menu". */
export const PREVIEW_SECTIONS = 2;
export const PREVIEW_DISHES = 2;

/**
 * The menu on the restaurant's page (canvas board 2): a menu of 6 dishes or fewer in full, else the first 2 dishes of
 * its first 2 sections; `total` is every dish, `more` whether the full menu has more than shown.
 */
export function menuPreview(answers: RestaurantAnswers | null | undefined): {
  readonly sections: MenuSection[];
  readonly total: number;
  readonly more: boolean;
} {
  const menu = readyMenu(answers);
  const total = dishCount(menu);
  if (total <= MENU_IN_FULL) return { sections: menu, total, more: false };
  const sections = menu.slice(0, PREVIEW_SECTIONS).map((s) => ({ ...s, dishes: s.dishes.slice(0, PREVIEW_DISHES) }));
  return { sections, total, more: true };
}

/** One of the dishes has a price: only then does the menu's tax line show (Q239). */
export const menuPriced = (sections: readonly MenuSection[]): boolean =>
  sections.some((s) => s.dishes.some((d) => d.price_fils !== null));

/**
 * The dietary needs a restaurant meets for the Dietary filter (canvas board 1): its own answer and every tag of the
 * dishes visitors see, each once.
 */
export function restaurantDietary(answers: RestaurantAnswers | null | undefined): string[] {
  const tags = readyMenu(answers).flatMap((s) => s.dishes.flatMap((d) => d.dietary ?? []));
  return [...new Set([...(answers?.dietary ?? []), ...tags])];
}

/** The menu's dishes for the dietary needs chosen on the full menu (canvas board 3): sections with none drop out. */
export function dishesFor(menu: readonly MenuSection[], dietary: readonly string[]): MenuSection[] {
  if (dietary.length === 0) return [...menu];
  return menu.flatMap((s) => {
    const dishes = s.dishes.filter((d) => dietary.every((need) => (d.dietary ?? []).includes(need)));
    return dishes.length > 0 ? [{ ...s, dishes }] : [];
  });
}

/** The price level's place in the Price sort, Budget first; a restaurant without one comes after them all. */
export const priceLevelRank = (level: PriceLevel | null | undefined): number =>
  level ? PRICE_LEVELS.indexOf(level) : PRICE_LEVELS.length;

// ── The listing quality's part for the category's own questions ─────────────────────────────────

/**
 * The answers the listing quality counts (Stage F10: the plan's 30% part, in place of What's included, which
 * restaurants are no longer asked), each answered or not.
 */
export const RESTAURANT_QUALITY_KEYS = [
  'restaurant_meals',
  'restaurant_features',
  'restaurant_dietary',
  'restaurant_menu',
] as const;
export type RestaurantQualityKey = (typeof RESTAURANT_QUALITY_KEYS)[number];

export function restaurantAnswered(answers: RestaurantAnswers | null, key: RestaurantQualityKey): boolean {
  if (!answers) return false;
  switch (key) {
    case 'restaurant_meals':
      return (answers.meals ?? []).length > 0;
    case 'restaurant_features':
      return (answers.features ?? []).length > 0;
    case 'restaurant_dietary':
      return restaurantDietary(answers).length > 0;
    case 'restaurant_menu':
      return readyMenu(answers).length > 0;
  }
}
