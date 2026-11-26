import { describe, expect, it } from 'vitest';
import { AMENITY_TYPES, APP_CATEGORIES, PLACE_CATEGORIES } from '@petra-city/shared';
import {
  PAGES,
  PROVIDER_TABS,
  newPath,
  pageOf,
  parseRoute,
  providerPath,
  reviewsPath,
  searchPath,
  sectionByType,
} from './router.ts';

const places = sectionByType('places')!;
const services = sectionByType('amenities')!;

describe('the dashboard menu (Mohamad, 2026-11-06)', () => {
  it('has one page per app category, in the app order, then Map & navigation', () => {
    const categories = PAGES.filter((page) => page.group === 'categories').map((page) => page.slug);
    expect(categories).toEqual(
      APP_CATEGORIES.map((c) => c.replaceAll('_', '-')).filter((slug) => categories.includes(slug)),
    );
    expect(PAGES.filter((page) => page.group === 'map').map((page) => page.slug)).toEqual([
      'trails',
      'alerts',
      'villages',
    ]);
  });

  it('lists every place and every service on exactly one page', () => {
    for (const category of PLACE_CATEGORIES) {
      const pages = PAGES.filter((page) =>
        page.tabs.some((tab) => tab.section === places && pageOf(places, { category })?.tab === tab),
      );
      expect(pages, category).toHaveLength(1);
    }
    for (const type of AMENITY_TYPES) expect(pageOf(services, { type }), type).not.toBeNull();
    expect(pageOf(places, { category: 'food' })?.page.slug).toBe('restaurants');
    expect(pageOf(places, { category: 'visitor_center' })?.page.slug).toBe('services');
    expect(pageOf(places, { category: 'village' })?.page.slug).toBe('villages');
    expect(pageOf(services, { type: 'transport' })?.page.slug).toBe('transportation');
  });

  it('reads a page, its tab and its status from the address', () => {
    const list = parseRoute('#/things-to-do?tab=events&status=draft');
    expect(list).toMatchObject({
      page: 'list',
      view: { slug: 'things-to-do' },
      tab: { slug: 'events' },
      status: 'draft',
    });
    expect(parseRoute('#/things-to-do')).toMatchObject({ tab: { slug: 'experiences' }, status: null });
    expect(parseRoute('#/restaurants')).toMatchObject({ tab: { field: 'category', values: ['food'] } });
  });

  it('starts a new record in the category of the page it was added on', () => {
    const restaurants = PAGES.find((page) => page.slug === 'restaurants')!.tabs[0]!;
    expect(newPath(restaurants)).toBe('/places/new?category=food');
    expect(parseRoute(`#${newPath(restaurants)}`)).toMatchObject({
      page: 'record',
      id: 'new',
      preset: { field: 'category', value: 'food' },
    });
    // Services holds several types: the type is chosen in the form.
    expect(newPath(PAGES.find((page) => page.slug === 'services')!.tabs[0]!)).toBe('/services/new');
    expect(parseRoute('#/places/new?category=nonsense')).toMatchObject({ preset: null });
    expect(parseRoute('#/places/01JABC')).toMatchObject({ page: 'record', id: '01JABC', preset: null });
  });
});

describe('the Reviews screen (D3)', () => {
  const ID = '01KTEST0000000000000000001';

  it('opens on the reported reviews, and keeps its filters in its address', () => {
    expect(reviewsPath()).toBe('/reviews');
    expect(parseRoute('#/reviews')).toEqual({
      page: 'reviews',
      filters: { list: 'reported', stars: null, provider: null, listing: null, q: '' },
    });
    const filters = {
      list: 'all' as const,
      stars: 2,
      provider: ID,
      listing: { type: 'places' as const, id: ID },
      q: 'slow',
    };
    expect(reviewsPath(filters)).toBe(`/reviews?list=all&stars=2&provider=${ID}&listing=places%3A${ID}&q=slow`);
    expect(parseRoute(`#${reviewsPath(filters)}`)).toEqual({ page: 'reviews', filters });
    // Values that mean nothing are left out.
    expect(parseRoute('#/reviews?list=all&stars=9&listing=trails:x')).toMatchObject({
      filters: { list: 'all', stars: null, listing: null },
    });
  });

  it('gives each review its own address', () => {
    expect(parseRoute(`#/reviews/${ID}`)).toEqual({ page: 'review', id: ID });
  });
});

describe('the Safe points page (Q139)', () => {
  const POINT = '01JD0000000000000000000000';
  it('opens on its own, or on one point (a safe point’s record address)', () => {
    expect(parseRoute('#/safe-points')).toEqual({ page: 'safePoints', id: null });
    expect(parseRoute(`#/safe-points/${POINT}`)).toEqual({ page: 'safePoints', id: POINT });
  });
});

describe('Choice lists (Q88; Part 4)', () => {
  it('opens one list, or the providers’ own options waiting for review', () => {
    expect(parseRoute('#/options?list=language')).toEqual({ page: 'options', list: 'language' });
    expect(parseRoute('#/options?list=suggested')).toEqual({ page: 'options', list: 'suggested' });
    // Distances on Accommodation (Stage F8): a setting shown where a list would be.
    expect(parseRoute('#/options?list=distances')).toEqual({ page: 'options', list: 'distances' });
    expect(parseRoute('#/options?list=nonsense')).toEqual({ page: 'options', list: 'activity_kind' });
  });
});

describe('the search box (E1, Q135)', () => {
  it('keeps the words in the address, and opens the search screen without any', () => {
    expect(searchPath('  Test Kitchen ')).toBe('/search?q=Test+Kitchen');
    expect(parseRoute(`#${searchPath('PC-7K2Q & co')}`)).toEqual({ page: 'search', q: 'PC-7K2Q & co' });
    expect(searchPath('  ')).toBe('/search');
    expect(parseRoute('#/search')).toEqual({ page: 'search', q: '' });
  });
});

describe("a provider's page (E4)", () => {
  it('keeps its tab in the address; Overview, or a tab that does not exist, has none', () => {
    const id = '01M75XYCRYWH4NQ7M1CPZSV4KS';
    expect(providerPath(id)).toBe(`/providers/${id}`);
    expect(parseRoute(`#${providerPath(id)}`)).toEqual({ page: 'provider', id, tab: 'overview' });
    for (const tab of PROVIDER_TABS)
      expect(parseRoute(`#${providerPath(id, tab)}`)).toEqual({ page: 'provider', id, tab });
    expect(providerPath(id, 'calendar')).toBe(`/providers/${id}?tab=calendar`);
    expect(parseRoute(`#/providers/${id}?tab=payments`)).toEqual({ page: 'provider', id, tab: 'overview' });
  });
});
