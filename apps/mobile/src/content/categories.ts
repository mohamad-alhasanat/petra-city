// The app's categories (Mohamad, 2026-11-06): the Explore cards, the map's filter pills and the Home "Recommended for
// You" row all read the content through these rules. Plain data, so it is tested without a phone.
//
// - Archaeological Sites: places marked landmark. Restaurants: food. Accommodation: accommodation.
// - Viewpoints: places marked "nature and viewpoints" (Q68), and on the map also the trail points marked viewpoint.
// - Things To Do: experiences and events. Transportation: services marked transport.
// - Services: every other service, and places marked visitor centre (Q69).
// - Offers: none yet; their data comes in a later task (Q66).
// - Villages and other places belong to none: they stay on the map (with no pill chosen) and in search (Q69).
import type { ContentKind, ContentRecord } from './db';

export const CATEGORIES = [
  'archaeological_sites',
  'things_to_do',
  'restaurants',
  'accommodation',
  'viewpoints',
  'transportation',
  'services',
  'offers',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** The map's filter pills, in order (Q69: Services is the sixth; transport shows under Services on the map). */
export const MAP_FILTERS = [
  'archaeological_sites',
  'things_to_do',
  'restaurants',
  'accommodation',
  'viewpoints',
  'services',
] as const satisfies readonly Category[];
export type MapFilter = (typeof MAP_FILTERS)[number];

/** The six categories of Home's "Recommended for You" row, one card each. */
export const RECOMMENDED_CATEGORIES = [
  'archaeological_sites',
  'things_to_do',
  'restaurants',
  'accommodation',
  'viewpoints',
  'transportation',
] as const satisfies readonly Category[];

const PLACE_CATEGORY: Partial<Record<string, Category>> = {
  landmark: 'archaeological_sites',
  food: 'restaurants',
  accommodation: 'accommodation',
  nature_viewpoint: 'viewpoints',
  visitor_center: 'services',
};

/** The category a record belongs to, or null (villages and other places). */
export function categoryOf(kind: ContentKind, record: ContentRecord): Category | null {
  switch (kind) {
    case 'places':
      return PLACE_CATEGORY[String(record.category)] ?? null;
    case 'activities':
    case 'events':
      return 'things_to_do';
    case 'amenities':
      return record.type === 'transport' ? 'transportation' : 'services';
    default:
      return null;
  }
}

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
 * Home's "Recommended for You" (Q67): for each of the six categories, one of the records Mohamad ticked "Recommended".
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
