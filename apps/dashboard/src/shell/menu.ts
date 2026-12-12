// The dashboard's menu (E1, from the redesign Mohamad approved on 2026-11-13, canvas "Petra City Dashboard Redesign"):
// similar pages under six groups, each with its own icon. Home · Marketplace · App content · Map & safety · Change log ·
// Settings. App content lists the app's nine categories in the app's order (router.ts PAGES, from categories.ts), with
// the icons of the app's Explore cards (apps/mobile/src/ui/categories.tsx). Built from what the signed-in role may
// open and what waits for the owner (the counts). Pure: no React here, so it is unit-tested.
import { can } from '@petra-city/shared';
import type { Role } from '@petra-city/shared';
import type { Waiting } from '../marketplace.ts';
import type { Page, Route } from '../router.ts';
import { PAGES, listPath } from '../router.ts';

/** Lucide icons, by their names (shell/icons.tsx draws them). */
export type IconName =
  | 'house'
  | 'store'
  | 'clipboard-check'
  | 'users'
  | 'calendar-check'
  | 'wallet'
  | 'star'
  | 'megaphone'
  | 'compass'
  | 'landmark'
  | 'ticket'
  | 'flag'
  | 'utensils'
  | 'bed-double'
  | 'binoculars'
  | 'bus'
  | 'badge-percent'
  | 'life-buoy'
  | 'map'
  | 'footprints'
  | 'map-pin'
  | 'triangle-alert'
  | 'route'
  | 'mountain'
  | 'scroll-text'
  | 'settings'
  | 'hard-drive'
  | 'list-checks'
  | 'image'
  | 'user-cog'
  | 'book-open'
  | 'calendar-range';

export type GroupKey = 'market' | 'content' | 'map' | 'settings';

/** One page in the menu. `label` is a words key; `count` is what waits there (0: nothing shown). */
export interface MenuItem {
  readonly key: string;
  readonly href: string;
  readonly label: string;
  readonly icon: IconName;
  readonly count: number;
}

export interface MenuGroup {
  readonly key: GroupKey;
  readonly label: string;
  readonly icon: IconName;
  readonly items: readonly MenuItem[];
}

export type MenuEntry =
  { readonly kind: 'item'; readonly item: MenuItem } | { readonly kind: 'group'; readonly group: MenuGroup };

/** The app's category pages and the map pages, with the same icons as the app (page slug → icon). */
export const PAGE_ICONS: Readonly<Record<string, IconName>> = {
  'archaeological-sites': 'landmark',
  'things-to-do': 'ticket',
  'tour-guides': 'flag',
  restaurants: 'utensils',
  accommodation: 'bed-double',
  viewpoints: 'binoculars',
  transportation: 'bus',
  offers: 'badge-percent',
  services: 'life-buoy',
  trails: 'footprints',
  villages: 'map-pin',
  alerts: 'triangle-alert',
};

const item = (key: string, href: string, label: string, icon: IconName, count = 0): MenuItem => ({
  key,
  href,
  label,
  icon,
  count: count > 0 ? count : 0,
});

const pageItem = (page: Page): MenuItem =>
  item(page.slug, `#${listPath(page)}`, `pages.${page.slug}.title`, PAGE_ICONS[page.slug] ?? 'compass');

/** The map pages in the menu's order: Trails, Villages & other places, Safety alerts (then the route test). */
const MAP_ORDER = ['trails', 'villages', 'alerts'];

/** The menu for a role, with what waits. */
export function menuOf(role: Role, waiting: Waiting | null): MenuEntry[] {
  const entries: MenuEntry[] = [{ kind: 'item', item: item('home', '#/', 'nav.home', 'house') }];
  if (can(role, 'providers.review')) {
    entries.push({
      kind: 'group',
      group: {
        key: 'market',
        label: 'nav.groups.market',
        icon: 'store',
        items: [
          item('listings', '#/listings', 'listingsReview.title', 'clipboard-check', waiting?.listings),
          item(
            'providers',
            '#/providers',
            'providers.title',
            'users',
            waiting ? waiting.applications + waiting.profiles : 0,
          ),
          ...(can(role, 'bookings.manage')
            ? [
                item('bookings', '#/bookings', 'bookingsAdmin.title', 'calendar-check', waiting?.bookings),
                // Money (C4.2, Q260): refunds to send, chargebacks and payouts due.
                item('money', '#/money', 'money.title', 'wallet', waiting?.money),
              ]
            : []),
          ...(can(role, 'reviews.manage')
            ? [item('reviews', '#/reviews', 'reviewsAdmin.title', 'star', waiting?.reviews)]
            : []),
          item('updates', '#/updates', 'providerUpdates.title', 'megaphone'),
        ],
      },
    });
  }
  entries.push({
    kind: 'group',
    group: {
      key: 'content',
      label: 'nav.groups.content',
      icon: 'compass',
      items: PAGES.filter((page) => page.group === 'categories').map(pageItem),
    },
  });
  const mapPages = MAP_ORDER.map((slug) => PAGES.find((page) => page.slug === slug)).filter(
    (page): page is Page => page !== undefined,
  );
  entries.push({
    kind: 'group',
    group: {
      key: 'map',
      label: 'nav.groups.map',
      icon: 'map',
      items: [
        ...mapPages.slice(0, 1).map(pageItem),
        // Safe points (Q139, Q22), after Trails: its own page, not a list.
        item('safePoints', '#/safe-points', 'safePoints.title', 'mountain'),
        ...mapPages.slice(1).map(pageItem),
        item('routes', '#/routes', 'routeTest.title', 'route'),
      ],
    },
  });
  entries.push({ kind: 'item', item: item('changes', '#/changes', 'changes.title', 'scroll-text') });
  entries.push({
    kind: 'group',
    group: {
      key: 'settings',
      label: 'nav.groups.settings',
      icon: 'settings',
      items: [
        item('storage', '#/storage', 'storage.title', 'hard-drive'),
        // Choice lists opens on the providers' own options while any waits (Part 4).
        ...(can(role, 'options.manage')
          ? [
              item(
                'options',
                waiting?.options ? '#/options?list=suggested' : '#/options',
                'choiceLists.title',
                'list-checks',
                waiting?.options,
              ),
            ]
          : []),
        ...(can(role, 'visuals.manage') ? [item('visuals', '#/visuals', 'visuals.title', 'image')] : []),
        // The trip planner's numbers and what plans leave out (Stage G1, Q283, Q290–Q300).
        ...(can(role, 'settings.manage') ? [item('planner', '#/trip-planner', 'planner.title', 'calendar-range')] : []),
        ...(can(role, 'users.manage') ? [item('editors', '#/editors', 'nav.editors', 'user-cog')] : []),
        item('guide', '#/guide', 'guide.title', 'book-open'),
      ],
    },
  });
  return entries;
}

/** What waits in a group altogether (shown on it while it is closed, and on the folded menu). */
export const groupCount = (group: MenuGroup): number => group.items.reduce((sum, i) => sum + i.count, 0);

/** The menu entry a screen belongs to: a record's is the page that lists it (`recordPage`, known once it loads). */
export function menuKeyOf(route: Route, recordPage: Page | null): string | null {
  if (route.page === 'list') return route.view.slug;
  if (route.page === 'record') return recordPage?.slug ?? null;
  if (route.page === 'provider') return 'providers';
  if (route.page === 'booking') return 'bookings';
  if (route.page === 'moneyBooking' || route.page === 'payout') return 'money';
  if (route.page === 'review') return 'reviews';
  return route.page;
}

/** The group that holds a menu entry, or null for Home, the change log and screens outside the menu. */
export function groupOf(entries: readonly MenuEntry[], key: string | null): GroupKey | null {
  if (!key) return null;
  for (const entry of entries) {
    if (entry.kind === 'group' && entry.group.items.some((i) => i.key === key)) return entry.group.key;
  }
  return null;
}

/** One step of "where you are" in the top bar: a words key, and a link when it is not the screen itself. */
export interface Crumb {
  readonly label: string;
  readonly href?: string;
}

/** "Where you are": the group and the page; on a record, a provider, a booking or a review, the page links back. */
export function crumbsOf(route: Route, recordPage: Page | null, entries: readonly MenuEntry[]): Crumb[] {
  if (route.page === 'search') return [{ label: 'search.title' }];
  if (route.page === 'account') return [{ label: 'nav.account' }];
  const key = menuKeyOf(route, recordPage);
  const detail =
    route.page === 'record' ||
    route.page === 'provider' ||
    route.page === 'booking' ||
    route.page === 'review' ||
    route.page === 'moneyBooking' ||
    route.page === 'payout';
  for (const entry of entries) {
    if (entry.kind === 'item' && entry.item.key === key) return [{ label: entry.item.label }];
    if (entry.kind !== 'group') continue;
    const found = entry.group.items.find((i) => i.key === key);
    if (found) {
      return [{ label: entry.group.label }, detail ? { label: found.label, href: found.href } : { label: found.label }];
    }
  }
  return [];
}
