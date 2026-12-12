import { describe, expect, it } from 'vitest';
import { parseRoute } from '../router.ts';
import type { Waiting } from '../marketplace.ts';
import { PAGE_ICONS, crumbsOf, groupCount, groupOf, menuKeyOf, menuOf } from './menu.ts';
import type { MenuEntry, MenuGroup } from './menu.ts';

const WAITING: Waiting = {
  listings: 3,
  applications: 1,
  profiles: 1,
  bookings: 0,
  month: null,
  reviews: 1,
  options: 2,
  money: 2,
};
const group = (entries: MenuEntry[], key: string): MenuGroup => {
  const found = entries.find((e) => e.kind === 'group' && e.group.key === key);
  if (!found || found.kind !== 'group') throw new Error(`no group ${key}`);
  return found.group;
};
const keys = (entries: MenuEntry[]) => entries.map((e) => (e.kind === 'item' ? e.item.key : `[${e.group.key}]`));

describe('the menu (E1, the redesign approved 2026-11-13)', () => {
  it('has six groups for the owner: Home, Marketplace, App content, Map & safety, Change log, Settings', () => {
    const entries = menuOf('owner', WAITING);
    expect(keys(entries)).toEqual(['home', '[market]', '[content]', '[map]', 'changes', '[settings]']);
    expect(group(entries, 'market').items.map((i) => i.key)).toEqual([
      'listings',
      'providers',
      'bookings',
      'money',
      'reviews',
      'updates',
    ]);
    expect(group(entries, 'map').items.map((i) => i.key)).toEqual([
      'trails',
      'safePoints',
      'villages',
      'alerts',
      'routes',
    ]);
    expect(group(entries, 'settings').items.map((i) => i.key)).toEqual([
      'storage',
      'options',
      'visuals',
      'planner',
      'editors',
      'guide',
    ]);
  });

  it("lists the app's nine categories in the app's order, each with the app's icon", () => {
    const content = group(menuOf('owner', null), 'content');
    expect(content.items.map((i) => i.key)).toEqual([
      'archaeological-sites',
      'things-to-do',
      'tour-guides',
      'restaurants',
      'accommodation',
      'viewpoints',
      'transportation',
      'offers',
      'services',
    ]);
    for (const i of content.items) expect(i.icon).toBe(PAGE_ICONS[i.key]);
  });

  it('counts what waits: applications and profiles on Service providers, nothing for zero', () => {
    const market = group(menuOf('owner', WAITING), 'market');
    expect(Object.fromEntries(market.items.map((i) => [i.key, i.count]))).toEqual({
      listings: 3,
      providers: 2,
      bookings: 0,
      money: 2,
      reviews: 1,
      updates: 0,
    });
    expect(groupCount(market)).toBe(8);
    // The providers' own options waiting in Choice lists (Part 4), which then opens on them.
    const options = group(menuOf('owner', WAITING), 'settings').items.find((i) => i.key === 'options')!;
    expect(options).toMatchObject({ count: 2, href: '#/options?list=suggested' });
    expect(group(menuOf('owner', null), 'settings').items.find((i) => i.key === 'options')?.href).toBe('#/options');
  });

  it("leaves an editor's menu without the Marketplace and the owner's settings", () => {
    const entries = menuOf('editor', WAITING);
    expect(keys(entries)).toEqual(['home', '[content]', '[map]', 'changes', '[settings]']);
    expect(group(entries, 'settings').items.map((i) => i.key)).toEqual(['storage', 'guide']);
  });

  it('knows the group of a screen, and where you are', () => {
    const entries = menuOf('owner', WAITING);
    expect(groupOf(entries, menuKeyOf(parseRoute('#/restaurants'), null))).toBe('content');
    expect(groupOf(entries, 'changes')).toBeNull();
    expect(crumbsOf(parseRoute('#/'), null, entries)).toEqual([{ label: 'nav.home' }]);
    expect(crumbsOf(parseRoute('#/restaurants'), null, entries)).toEqual([
      { label: 'nav.groups.content' },
      { label: 'pages.restaurants.title' },
    ]);
    expect(crumbsOf(parseRoute('#/providers/01M75XYCRYWH4NQ7M1CPZSV4KS'), null, entries)).toEqual([
      { label: 'nav.groups.market' },
      { label: 'providers.title', href: '#/providers' },
    ]);
    expect(crumbsOf(parseRoute('#/search?q=kitchen'), null, entries)).toEqual([{ label: 'search.title' }]);
    expect(crumbsOf(parseRoute('#/nowhere/at/all'), null, entries)).toEqual([]);
  });
});
