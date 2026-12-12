// Screen addresses: every screen has its own link (…/admin/#/places/ID), so the browser's Back button works and a
// record can be sent to an editor. Invitation links (#invite=TOKEN) are handled separately, in App.tsx.
//
// The menu (Mohamad, 2026-11-06) has one page per app category, built from the same rules as the app
// (@petra-city/shared categories.ts), so the two always match; then Map & navigation. The tables stay as they are: a
// page lists one or more tables, filtered on a place's category or a service's type. A record keeps one address per
// table (#/places/ID), whichever page lists it.
import { useEffect, useState } from 'react';
import type {
  BookingDays,
  BookingFlag,
  BookingStatus,
  CategoryPart,
  ContentStatus,
  ContentType,
  GroupField,
  ListingType,
  MoneyFilters,
  MoneyRowState,
  OptionList,
  ProviderStatus,
  ReviewList,
} from '@petra-city/shared';
import {
  APP_CATEGORIES,
  BOOKING_DAYS,
  BOOKING_FLAGS,
  BOOKING_STATUSES,
  CATEGORY_PARTS,
  CONTENT_STATUSES,
  MAP_ONLY_PLACES,
  MAX_STARS,
  MONEY_ROW_STATES,
  PROVIDER_STATUSES,
  isListingType,
  isOptionList,
} from '@petra-city/shared';

/** The record addresses, one per table. The slug is the address; the type is the API's (table) name. */
export const SECTIONS = [
  { slug: 'trails', type: 'trails' },
  { slug: 'places', type: 'places' },
  { slug: 'events', type: 'events' },
  { slug: 'experiences', type: 'activities' },
  { slug: 'services', type: 'amenities' },
  { slug: 'alerts', type: 'alerts' },
  { slug: 'offers', type: 'offers' },
  // Edited on their own page, Map & safety → Safe points (Q139): a point's address opens that page on it.
  { slug: 'safe-points', type: 'safe_points' },
] as const satisfies readonly { slug: string; type: ContentType }[];

export type Section = (typeof SECTIONS)[number];
export type SectionSlug = Section['slug'];

export const sectionBySlug = (slug: string): Section | undefined => SECTIONS.find((s) => s.slug === slug);
export const sectionByType = (type: string): Section | undefined => SECTIONS.find((s) => s.type === type);

/** One list of a menu page: a table, or the records of a table whose `field` holds one of `values`. */
export interface PageTab {
  /** In the address (?tab=…) and the labels: the section's slug. */
  readonly slug: string;
  readonly section: Section;
  readonly field?: GroupField;
  readonly values?: readonly string[];
  /** Every value but these (Things To Do: every experience kind but guided tours, Q82, Q88). */
  readonly except?: readonly string[];
}

/** A menu page: a list with one tab, or several (Things To Do: experiences and events). */
export interface Page {
  readonly slug: string;
  readonly group: 'categories' | 'map';
  readonly tabs: readonly PageTab[];
}

function tabOf(part: CategoryPart): PageTab {
  const section = sectionByType(part.type);
  if (!section) throw new Error(`No section for ${part.type}`);
  return part.field === undefined
    ? { slug: section.slug, section }
    : 'except' in part
      ? { slug: section.slug, section, field: part.field, except: part.except }
      : { slug: section.slug, section, field: part.field, values: part.values };
}

const only = (type: ContentType): PageTab[] => [tabOf({ type } as CategoryPart)];

/** The menu's list pages, in order: the app's categories, then Map & navigation (Q74: villages and other places). */
export const PAGES: readonly Page[] = [
  ...APP_CATEGORIES.map((category): Page => ({
    slug: category.replaceAll('_', '-'),
    group: 'categories',
    tabs: CATEGORY_PARTS[category].map(tabOf),
  })).filter((page) => page.tabs.length > 0),
  { slug: 'trails', group: 'map', tabs: only('trails') },
  { slug: 'alerts', group: 'map', tabs: only('alerts') },
  {
    slug: 'villages',
    group: 'map',
    tabs: [{ ...tabOf({ type: 'places' }), field: 'category', values: MAP_ONLY_PLACES }],
  },
];

export const pageBySlug = (slug: string): Page | undefined => PAGES.find((p) => p.slug === slug);

/** Whether a tab lists a record (its category or type is one of the tab's). */
export const tabHolds = (tab: PageTab, section: Section, record: Readonly<Record<string, unknown>>): boolean =>
  tab.section === section &&
  (!tab.field ||
    (tab.except
      ? !tab.except.includes(String(record[tab.field] ?? ''))
      : (tab.values ?? []).includes(String(record[tab.field] ?? ''))));

/** The page and tab that list a record (or a new record with these values), if one does. */
export function pageOf(
  section: Section,
  record: Readonly<Record<string, unknown>>,
): { page: Page; tab: PageTab } | null {
  for (const page of PAGES) {
    const tab = page.tabs.find((t) => tabHolds(t, section, record));
    if (tab) return { page, tab };
  }
  return null;
}

/** A value a new record starts with, from the page it was added on ("Add" on Restaurants: category Food). */
export interface Preset {
  readonly field: GroupField;
  readonly value: string;
}

export type Route =
  | { page: 'home' }
  | { page: 'list'; view: Page; tab: PageTab; status: ContentStatus | null }
  /** `step`: a listing's step (Stage F2), kept in the address so a reload stays on it. */
  | { page: 'record'; section: Section; id: string; preset: Preset | null; step: string | null }
  | { page: 'changes' }
  | { page: 'storage' }
  | { page: 'guide' }
  | { page: 'routes' }
  | { page: 'editors' }
  | { page: 'account' }
  /** MARKETPLACE → Service Providers (step M1.2): the applications in one status, and one application. */
  | { page: 'providers'; status: ProviderStatus }
  | { page: 'provider'; id: string; tab: ProviderTab }
  /** MARKETPLACE → Listings to review (step M2.2). */
  | { page: 'listings' }
  /** MARKETPLACE → Provider updates (B4, Q100). */
  | { page: 'updates' }
  /** MARKETPLACE → Bookings (C2.3): the list, by days, status, provider and search; and one booking. */
  | { page: 'bookings'; filters: BookingFilters }
  | { page: 'booking'; id: string }
  /** MARKETPLACE → Money (C4.2): the page by state, provider, month and search; a booking's money; Mark paid. */
  | { page: 'money'; filters: MoneyFilters }
  | { page: 'moneyBooking'; id: string }
  | { page: 'payout'; providerId: string }
  /** MARKETPLACE → Reviews (D3): the reported ones, or all by stars, listing, provider and search; and one review. */
  | { page: 'reviews'; filters: ReviewFilters }
  | { page: 'review'; id: string }
  /** SYSTEM → Choice lists (Q88), on one list. */
  | { page: 'options'; list: OptionList | 'suggested' | 'distances' }
  /** SYSTEM → App visuals. */
  | { page: 'visuals' }
  /** SYSTEM → Trip planner (Stage G1): the planner's numbers and the listings plans leave out. */
  | { page: 'planner' }
  /** MAP & SAFETY → Safe points (Q139, Q22): the page, on one point when the address names it. */
  | { page: 'safePoints'; id: string | null }
  /** The search box at the top (E1, Q135): what was searched for. */
  | { page: 'search'; q: string }
  | { page: 'notFound' };

const SIMPLE_PAGES = [
  'changes',
  'storage',
  'guide',
  'routes',
  'editors',
  'account',
  'listings',
  'updates',
  'visuals',
] as const;

/** A preset from a new record's address, if a page could have made it (…/places/new?category=food). */
function presetOf(section: Section, params: URLSearchParams): Preset | null {
  for (const page of PAGES) {
    for (const tab of page.tabs) {
      if (tab.section !== section || !tab.field) continue;
      const value = params.get(tab.field);
      if (value !== null && (tab.values ?? []).includes(value)) return { field: tab.field, value };
    }
  }
  return null;
}

/** A service provider's page (E4): its tabs, in order; the tab is kept in the address. */
export const PROVIDER_TABS = [
  'overview',
  'listings',
  'profile',
  'calendar',
  'bookings',
  'reviews',
  'activity',
] as const;
export type ProviderTab = (typeof PROVIDER_TABS)[number];

/** A provider's page, on one of its tabs (Overview has no tab in the address). */
export const providerPath = (id: string, tab: ProviderTab = 'overview'): string =>
  tab === 'overview' ? `/providers/${id}` : `/providers/${id}?tab=${tab}`;

/** The Bookings list's filters, kept in its address so a link can open it filtered (Home, a provider's page). */
export interface BookingFilters {
  readonly days: BookingDays;
  readonly status: BookingStatus | null;
  readonly provider: string | null;
  readonly q: string;
  /** Only the bookings the provider cancelled after contact details were shared (C4.2, Q265). */
  readonly flag?: BookingFlag | null;
}

/** The Bookings list's address for some filters (only the ones set). */
export function bookingsPath(filters: Partial<BookingFilters> = {}): string {
  const params = new URLSearchParams();
  if (filters.days && filters.days !== 'all') params.set('days', filters.days);
  if (filters.status) params.set('status', filters.status);
  if (filters.provider) params.set('provider', filters.provider);
  if (filters.q) params.set('q', filters.q);
  if (filters.flag) params.set('flag', filters.flag);
  const query = params.toString();
  return query ? `/bookings?${query}` : '/bookings';
}

/** The Money page's address for some filters (C4.2; only the ones set). */
export function moneyPath(filters: Partial<MoneyFilters> = {}): string {
  const params = new URLSearchParams();
  if (filters.state) params.set('state', filters.state);
  if (filters.provider) params.set('provider', filters.provider);
  if (filters.month) params.set('month', filters.month);
  if (filters.q) params.set('q', filters.q);
  const query = params.toString();
  return query ? `/money?${query}` : '/money';
}

/**
 * The Reviews screen's filters (D3), kept in its address so a link can open it filtered (Home, a provider's page): the
 * reported reviews, or all of them by stars, one listing ("places:ID"), one provider and a search.
 */
export interface ReviewFilters {
  readonly list: ReviewList;
  readonly stars: number | null;
  readonly provider: string | null;
  readonly listing: { readonly type: ListingType; readonly id: string } | null;
  readonly q: string;
}

/** The Reviews screen's address for some filters (only the ones set; the reported ones without any). */
export function reviewsPath(filters: Partial<ReviewFilters> = {}): string {
  const params = new URLSearchParams();
  if (filters.list === 'all') params.set('list', 'all');
  if (filters.stars) params.set('stars', String(filters.stars));
  if (filters.provider) params.set('provider', filters.provider);
  if (filters.listing) params.set('listing', `${filters.listing.type}:${filters.listing.id}`);
  if (filters.q) params.set('q', filters.q);
  const query = params.toString();
  return query ? `/reviews?${query}` : '/reviews';
}

function reviewFilters(params: URLSearchParams): ReviewFilters {
  const stars = Number(params.get('stars'));
  const [type = '', id = ''] = (params.get('listing') ?? '').split(':');
  return {
    list: params.get('list') === 'all' ? 'all' : 'reported',
    stars: Number.isInteger(stars) && stars >= 1 && stars <= MAX_STARS ? stars : null,
    provider: params.get('provider') || null,
    listing: isListingType(type) && id ? { type, id } : null,
    q: params.get('q') ?? '',
  };
}

export function parseRoute(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?');
  const params = new URLSearchParams(query);
  const parts = path.split('/').filter(Boolean);
  const [first, second, ...rest] = parts;
  if (!first) return { page: 'home' };
  if (rest.length > 0) return { page: 'notFound' };
  if (first === 'search' && !second) return { page: 'search', q: params.get('q') ?? '' };
  if (first === 'reviews') {
    return second ? { page: 'review', id: second } : { page: 'reviews', filters: reviewFilters(params) };
  }
  if (first === 'safe-points') return { page: 'safePoints', id: second ?? null };
  if (first === 'options' && !second) {
    const list = params.get('list') ?? '';
    // "Suggested by providers" (Part 4), Distances on Accommodation (Stage F8), or one list.
    return {
      page: 'options',
      list: list === 'suggested' || list === 'distances' ? list : isOptionList(list) ? list : 'activity_kind',
    };
  }
  if (first === 'bookings') {
    if (second) return { page: 'booking', id: second };
    const days = params.get('days') ?? 'all';
    const status = params.get('status') ?? '';
    const flag = params.get('flag') ?? '';
    return {
      page: 'bookings',
      filters: {
        days: (BOOKING_DAYS as readonly string[]).includes(days) ? (days as BookingDays) : 'all',
        status: (BOOKING_STATUSES as readonly string[]).includes(status) ? (status as BookingStatus) : null,
        provider: params.get('provider') || null,
        q: params.get('q') ?? '',
        flag: (BOOKING_FLAGS as readonly string[]).includes(flag) ? (flag as BookingFlag) : null,
      },
    };
  }
  if (first === 'money') {
    if (second) return { page: 'moneyBooking', id: second };
    const state = params.get('state') ?? '';
    const month = params.get('month') ?? '';
    return {
      page: 'money',
      filters: {
        state: (MONEY_ROW_STATES as readonly string[]).includes(state) ? (state as MoneyRowState) : null,
        provider: params.get('provider') || null,
        month: /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : null,
        q: params.get('q') ?? '',
      },
    };
  }
  if (first === 'payout') return second ? { page: 'payout', providerId: second } : { page: 'notFound' };
  if (first === 'trip-planner') return second ? { page: 'notFound' } : { page: 'planner' };
  if (first === 'providers') {
    if (second) {
      const tab = params.get('tab') ?? '';
      return {
        page: 'provider',
        id: second,
        tab: (PROVIDER_TABS as readonly string[]).includes(tab) ? (tab as ProviderTab) : 'overview',
      };
    }
    const status = params.get('status');
    return {
      page: 'providers',
      status:
        status && (PROVIDER_STATUSES as readonly string[]).includes(status) ? (status as ProviderStatus) : 'pending',
    };
  }
  if (second) {
    const section = sectionBySlug(first);
    if (section)
      return {
        page: 'record',
        section,
        id: second,
        preset: second === 'new' ? presetOf(section, params) : null,
        step: params.get('step'),
      };
    return { page: 'notFound' };
  }
  const view = pageBySlug(first);
  if (view) {
    const tab = view.tabs.find((t) => t.slug === params.get('tab')) ?? view.tabs[0];
    if (!tab) return { page: 'notFound' };
    const status = params.get('status');
    return {
      page: 'list',
      view,
      tab,
      status: status && (CONTENT_STATUSES as readonly string[]).includes(status) ? (status as ContentStatus) : null,
    };
  }
  if ((SIMPLE_PAGES as readonly string[]).includes(first)) {
    return { page: first as (typeof SIMPLE_PAGES)[number] };
  }
  return { page: 'notFound' };
}

/** The current screen; follows the address bar. */
export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

/** Opens a screen. `replace` swaps the current history entry (after creating a record, for example). */
export function go(path: string, { replace = false } = {}) {
  const hash = `#${path}`;
  if (replace) {
    window.history.replaceState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = hash;
  }
}

/** A record's address; a listing's step (Stage F2) in the query. */
export const recordPath = (section: Section, id: string, step?: string) =>
  `/${section.slug}/${id}${step ? `?step=${encodeURIComponent(step)}` : ''}`;

/** The search screen's address for some words (E1, Q135). */
export function searchPath(q: string): string {
  const words = q.trim();
  return words ? `/search?${new URLSearchParams({ q: words }).toString()}` : '/search';
}

/** A page's list (a tab other than the first, and a status filter, in the query). */
export function listPath(view: Page, tab?: PageTab, status?: ContentStatus): string {
  const params = new URLSearchParams();
  if (tab && tab !== view.tabs[0]) params.set('tab', tab.slug);
  if (status) params.set('status', status);
  const query = params.toString();
  return `/${view.slug}${query ? `?${query}` : ''}`;
}

/** "Add" on a tab: a new record of its table, starting in the tab's category or type when it has just one. */
export function newPath(tab: PageTab): string {
  const value = tab.values?.length === 1 ? tab.values[0] : undefined;
  return `${recordPath(tab.section, 'new')}${tab.field && value ? `?${tab.field}=${value}` : ''}`;
}
