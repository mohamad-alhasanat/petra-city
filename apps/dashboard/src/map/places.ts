// The places around a ride's points on the dashboard's points map (Mohamad, 2026-12-25, Q342 A), as on the app's ride
// maps: every named place in our map file with a small grey icon and its name. The icons are the app's own map pin
// glyphs (SDF PNGs from `pnpm map:pins`), read from the app's files at 2x and tinted with the theme's greys. The
// dashboard's other maps keep the approved look (Q56): a few kinds of places, names only.
import type { Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';
import type { ThemeName } from '@petra-city/shared';
import { withRidePlaces } from '@petra-city/shared';
import { jordanStyle, mapStyle } from './style.ts';
import { mapBase } from './where.ts';

const FILES = import.meta.glob('../../../mobile/assets/map-pins/*@2x.png', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

/** A glyph's file, by its name on the map: "first_aid" is first-aid@2x.png. */
function fileOf(id: string): string | null {
  const end = `/${id.replace(/_/g, '-')}@2x.png`;
  for (const [path, url] of Object.entries(FILES)) if (path.endsWith(end)) return url;
  return null;
}

/** The points map's style: the map of Jordan from `jordan` (its folder on our hosting), else the district map. */
export const pointsMapStyle = (theme: ThemeName, jordan: string | null): StyleSpecification =>
  withRidePlaces(jordan ? jordanStyle(theme, jordan) : mapStyle(theme, mapBase()), theme);

/** Gives the map each place's icon the first time its style needs it. */
export function placeIcons(map: MapLibreMap): void {
  map.setMissingStyleImageResolver(async (id) => {
    const url = fileOf(id);
    if (!url || map.hasImage(id)) return;
    const image = await map.loadImage(url);
    if (!map.hasImage(id)) map.addImage(id, image.data, { sdf: true, pixelRatio: 2 });
  });
}
