// Where the dashboard serves the map files (copied from data/map by vite.config.ts). Kept apart from ./style.ts,
// which also builds the app's map style outside a browser (scripts/map/app-style.ts).
import type { PackStatus } from '@petra-city/shared';
import { JORDAN_MAP } from '@petra-city/shared';
import { api } from '../api.ts';

export const mapBase = () => `${window.location.origin}${import.meta.env.BASE_URL}map/`;

let jordan: Promise<string | null> | null = null;

/**
 * Where our street map of Jordan is (Stage H, Q330 A): next to the content pack on our hosting (<content>/map/), read
 * online, as the app reads it; null when it can't be reached (then the district map is shown). In development the
 * local API's content comes through Vite (vite.config.ts), so it is read from the dashboard's own address.
 */
export function jordanMapBase(): Promise<string | null> {
  jordan ??= (async () => {
    try {
      let base: string | null = `${window.location.origin}/content/map/`;
      if (!import.meta.env.DEV) {
        const pack = await api<PackStatus>('/content-pack');
        base = pack.current ? new URL('map/', pack.current.manifest_url).href : null;
      }
      if (!base) return null;
      const res = await fetch(`${base}${JORDAN_MAP.file}`, { method: 'HEAD' });
      return res.ok ? base : null;
    } catch {
      return null;
    }
  })().then((base) => {
    // Not reached now: asked again by the next map.
    if (base === null) jordan = null;
    return base;
  });
  return jordan;
}
