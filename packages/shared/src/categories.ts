// The app's categories (Mohamad, 2026-11-06, Q65–Q75): the app's Explore cards, map filter pills and "Recommended for
// You" row, and the dashboard's APP CATEGORIES menu all sort records with these rules, so the two always match. The
// tables stay as they are: a category is one or more content tables, filtered on one field where a table is shared.
//
// - Archaeological Sites: places marked landmark. Restaurants: food. Accommodation: accommodation.
// - Viewpoints: places marked "nature and viewpoints" (Q68); on the map also the trail points marked viewpoint.
// - Things To Do: experiences and events. Tour Guides (Q82): a tour guide's tours, marked TOUR_GUIDE_KIND (Q149).
// - Transportation: services marked transport (drivers stay here).
// - Offers: deals from restaurants, hotels and experiences (Q66, Q75).
// - Services: every other service, and places marked visitor centre (Q69, Q74).
// - Villages and other places belong to none: they stay on the map and in search (Q69, Q74).
import { AMENITY_TYPES, TOUR_GUIDE_KIND } from './model.ts';
import type { PLACE_CATEGORIES } from './model.ts';

/** In the order of the Explore cards and the dashboard menu. */
export const APP_CATEGORIES = [
  'archaeological_sites',
  'things_to_do',
  'tour_guides',
  'restaurants',
  'accommodation',
  'viewpoints',
  'transportation',
  'offers',
  'services',
] as const;
export type AppCategory = (typeof APP_CATEGORIES)[number];

/** The content tables a category draws from. */
export type CategoryTable = 'places' | 'activities' | 'events' | 'amenities' | 'offers';

/**
 * The field that shares a table between categories: places by their category, services by their type, experiences by
 * their kind (guided tours are Tour Guides).
 */
export const GROUP_FIELDS = { places: 'category', amenities: 'type', activities: 'kind' } as const;
export type GroupField = (typeof GROUP_FIELDS)[keyof typeof GROUP_FIELDS];

/** The group field of a table, if it is shared between categories. */
export const groupFieldOf = (type: string): GroupField | null =>
  Object.hasOwn(GROUP_FIELDS, type) ? GROUP_FIELDS[type as keyof typeof GROUP_FIELDS] : null;

/**
 * One table of a category: all of it, the records whose `field` holds one of `values`, or (`except`) every value but
 * these: experience kinds are an open list (Q88), so a new kind lands in Things To Do.
 */
export type CategoryPart =
  | { readonly type: CategoryTable; readonly field?: undefined }
  | { readonly type: CategoryTable; readonly field: GroupField; readonly values: readonly string[] }
  | { readonly type: CategoryTable; readonly field: GroupField; readonly except: readonly string[] };

export const CATEGORY_PARTS: Readonly<Record<AppCategory, readonly CategoryPart[]>> = {
  archaeological_sites: [{ type: 'places', field: 'category', values: ['landmark'] }],
  things_to_do: [{ type: 'activities', field: 'kind', except: [TOUR_GUIDE_KIND] }, { type: 'events' }],
  tour_guides: [{ type: 'activities', field: 'kind', values: [TOUR_GUIDE_KIND] }],
  restaurants: [{ type: 'places', field: 'category', values: ['food'] }],
  accommodation: [{ type: 'places', field: 'category', values: ['accommodation'] }],
  viewpoints: [{ type: 'places', field: 'category', values: ['nature_viewpoint'] }],
  transportation: [{ type: 'amenities', field: 'type', values: ['transport'] }],
  offers: [{ type: 'offers' }],
  services: [
    { type: 'amenities', field: 'type', values: AMENITY_TYPES.filter((type) => type !== 'transport') },
    { type: 'places', field: 'category', values: ['visitor_center'] },
  ],
};

/** Places in no category: on the map and in search only (Q69, Q74). */
export const MAP_ONLY_PLACES = ['village', 'other'] as const satisfies readonly (typeof PLACE_CATEGORIES)[number][];

/** Whether a record of a table is in one part of a category. */
export function inPart(part: CategoryPart, type: string, record: Readonly<Record<string, unknown>>): boolean {
  if (part.type !== type) return false;
  if (part.field === undefined) return true;
  const value = String(record[part.field]);
  return 'except' in part ? !part.except.includes(value) : part.values.includes(value);
}

/** The category a record belongs to, or null (villages, other places, and the tables that are not in the app's lists). */
export function categoryOf(type: string, record: Readonly<Record<string, unknown>>): AppCategory | null {
  return APP_CATEGORIES.find((category) => CATEGORY_PARTS[category].some((part) => inPart(part, type, record))) ?? null;
}
