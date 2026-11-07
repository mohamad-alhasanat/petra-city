// The app's categories: the rules are in @petra-city/shared (categories.ts), shared with the dashboard's menu so the two
// always match (Mohamad, 2026-11-06). Here: the map's pills, the "Recommended for You" row, and lists by category.
// Plain data, so it is tested without a phone.
import { APP_CATEGORIES, categoryOf as sharedCategoryOf } from '@petra-city/shared';
import type { AppCategory } from '@petra-city/shared';
import type { ContentKind, ContentRecord } from './db';

/** The Explore cards, in order: Archaeological Sites, Things To Do, Tour Guides (Q82) … Offers, Services. */
export const CATEGORIES = APP_CATEGORIES;
export type Category = AppCategory;

/** The map's filter pills, in order (Q69, Q82); transport shows under Services on the map. */
export const MAP_FILTERS = [
  'archaeological_sites',
  'things_to_do',
  'tour_guides',
  'restaurants',
  'accommodation',
  'viewpoints',
  'services',
] as const satisfies readonly Category[];
export type MapFilter = (typeof MAP_FILTERS)[number];

/** The six categories of Explore's "Recommended for You" row, one card each. */
export const RECOMMENDED_CATEGORIES = [
  'archaeological_sites',
  'things_to_do',
  'restaurants',
  'accommodation',
  'viewpoints',
  'transportation',
] as const satisfies readonly Category[];

/** The category a record belongs to, or null (villages and other places). */
export const categoryOf = (kind: ContentKind, record: ContentRecord): Category | null => sharedCategoryOf(kind, record);

/** The map pill that shows a category (transport has no pill of its own: it shows under Services). */
export const mapFilterOf = (category: Category | null): MapFilter | null =>
  category === 'transportation' ? 'services' : category === 'offers' ? null : category;

export interface CategorisedRecord {
  readonly kind: ContentKind;
  readonly record: ContentRecord;
}

/** Every record of the content, with its kind, in one category. */
export function inCategory(
  category: Category,
  content: Partial<Record<ContentKind, readonly ContentRecord[] | undefined>>,
): CategorisedRecord[] {
  const kinds: ContentKind[] = ['places', 'activities', 'events', 'amenities'];
  return kinds.flatMap((kind) =>
    (content[kind] ?? []).filter((record) => categoryOf(kind, record) === category).map((record) => ({ kind, record })),
  );
}

/** Days since 1 January 1970 in Petra (UTC+3 all year), so the choice changes at midnight in Petra. */
const petraDayNumber = (at: Date) => Math.floor((at.getTime() + 3 * 60 * 60 * 1000) / (24 * 60 * 60 * 1000));

/**
 * Explore's "Recommended for You" (Q67): for each of the six categories, one of the records Mohamad ticked "Recommended".
 * When several are ticked in one category they take turns, one a day. A category with none ticked is left out.
 */
export function pickRecommended(
  content: Partial<Record<ContentKind, readonly ContentRecord[] | undefined>>,
  at: Date,
): (CategorisedRecord & { readonly category: Category })[] {
  const day = petraDayNumber(at);
  return RECOMMENDED_CATEGORIES.flatMap((category) => {
    const ticked = inCategory(category, content)
      .filter((item) => item.record.recommended === true)
      .sort((a, b) => (a.record.id < b.record.id ? -1 : a.record.id > b.record.id ? 1 : 0));
    const chosen = ticked[day % Math.max(1, ticked.length)];
    return chosen ? [{ ...chosen, category }] : [];
  });
}
