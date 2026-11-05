// Screen addresses: every screen has its own link (…/admin/#/places/ID), so the browser's Back button works and a
// record can be sent to an editor. Invitation links (#invite=TOKEN) are handled separately, in App.tsx.
import { useEffect, useState } from 'react';
import type { ContentStatus, ContentType } from '@petra-city/shared';
import { CONTENT_STATUSES } from '@petra-city/shared';

/** The menu's content sections, in order. The slug is the address; the type is the API's (table) name. */
export const SECTIONS = [
  { slug: 'trails', type: 'trails' },
  { slug: 'places', type: 'places' },
  { slug: 'events', type: 'events' },
  { slug: 'experiences', type: 'activities' },
  { slug: 'services', type: 'amenities' },
  { slug: 'alerts', type: 'alerts' },
] as const satisfies readonly { slug: string; type: ContentType }[];

export type Section = (typeof SECTIONS)[number];
export type SectionSlug = Section['slug'];

export const sectionBySlug = (slug: string): Section | undefined => SECTIONS.find((s) => s.slug === slug);
export const sectionByType = (type: string): Section | undefined => SECTIONS.find((s) => s.type === type);

export type Route =
  | { page: 'home' }
  | { page: 'list'; section: Section; status: ContentStatus | null }
  | { page: 'record'; section: Section; id: string }
  | { page: 'sources' }
  | { page: 'source'; id: string }
  | { page: 'changes' }
  | { page: 'storage' }
  | { page: 'guide' }
  | { page: 'routes' }
  | { page: 'editors' }
  | { page: 'account' }
  | { page: 'notFound' };

const SIMPLE_PAGES = ['sources', 'changes', 'storage', 'guide', 'routes', 'editors', 'account'] as const;

export function parseRoute(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?');
  const parts = path.split('/').filter(Boolean);
  const [first, second, ...rest] = parts;
  if (!first) return { page: 'home' };
  if (rest.length > 0) return { page: 'notFound' };
  const section = sectionBySlug(first);
  if (section) {
    if (second) return { page: 'record', section, id: second };
    const status = new URLSearchParams(query).get('status');
    return {
      page: 'list',
      section,
      status: status && (CONTENT_STATUSES as readonly string[]).includes(status) ? (status as ContentStatus) : null,
    };
  }
  if (first === 'sources' && second) return { page: 'source', id: second };
  if (!second && (SIMPLE_PAGES as readonly string[]).includes(first)) {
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

export const recordPath = (section: Section, id: string) => `/${section.slug}/${id}`;
export const listPath = (section: Section, status?: ContentStatus) =>
  `/${section.slug}${status ? `?status=${status}` : ''}`;
