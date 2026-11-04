// Our own base map of Petra District (Q54, task 1.4): its extent and zoom levels, shared by the map build
// (scripts/map/build.ts), the dashboard and, in Phase 2, the app.
import { boundingBox } from './boundary.ts';
import { PETRA_DISTRICT } from './district.ts';

export const DISTRICT_MAP = {
  /** The map also covers about 2 km around the district's line, so the line never sits on a blank edge. */
  marginDeg: 0.02,
  /** Street level; maps enlarge the last level for closer views. */
  maxZoom: 15,
  /** The map is never shown farther out than this, so only these levels' labels need fonts. */
  minViewZoom: 9,
} as const;

/** The map's extent, [west, south, east, north]: the district's box plus the margin, rounded to 5 decimals. */
export function districtMapBounds(): [number, number, number, number] {
  const [w, s, e, n] = boundingBox(PETRA_DISTRICT);
  const m = DISTRICT_MAP.marginDeg;
  const round = (value: number) => Math.round(value * 1e5) / 1e5;
  return [round(w - m), round(s - m), round(e + m), round(n + m)];
}
