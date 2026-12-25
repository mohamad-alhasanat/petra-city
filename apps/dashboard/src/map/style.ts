// The map's look: Protomaps' OpenStreetMap layers, coloured with our tokens only (the five brand colours, white and
// greys, sometimes see-through), in a dark and a light version. Approved by Mohamad on 2026-11-05 (Q56).
//
// Everything loads from our own hosting: the map file, the label fonts, and the district line. No icon sheet is used,
// so OpenStreetMap points of interest show as names only. The ride maps alone (Q342 A) show every named place with our
// own grey pin glyphs: withRidePlaces (packages/shared/src/map-places.ts), in the app and on the dashboard's points map.
import type { Flavor } from '@protomaps/basemaps';
import { layers } from '@protomaps/basemaps';
import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import type { AreaGeometry, ThemeName } from '@petra-city/shared';
import { JORDAN, JORDAN_MAP, PETRA_DISTRICT, themes } from '@petra-city/shared';

/** The brand colours by name (brand/tokens.json), from the theme tokens. */
const C = {
  black: themes.dark.bg,
  dark: themes.dark.surface,
  red: themes.dark.primary,
  ember: themes.dark.attention,
  sand: themes.dark.highlightFill,
  white: themes.dark.text,
  gray50: themes.light.bg,
  gray300: themes.dark.textBody,
  gray400: themes.dark.textMuted,
  gray500: themes.light.textMuted,
  gray700: themes.light.textBody,
} as const;

/** A token colour made see-through: "#rrggbb" → "rgba(r,g,b,a)". */
function alpha(hex: string, a: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function flavor(theme: ThemeName): Flavor {
  const dark = theme === 'dark';
  const ink = dark ? C.white : C.dark;
  const paper = dark ? C.black : C.white;
  const land = dark ? C.dark : C.gray50;
  const tint = (a: number) => alpha(ink, dark ? a : a * 1.4);
  const green = alpha(C.sand, dark ? 0.07 : 0.22);
  const road = (a: number) => (dark ? alpha(C.white, a) : C.white);
  // Footpaths and tracks matter most for walkers: they stay visible on both maps.
  const path = dark ? alpha(C.white, 0.3) : C.gray400;
  const casing = (a: number) => (dark ? C.black : alpha(C.dark, a));
  const labels = {
    strong: ink,
    body: dark ? C.gray300 : C.gray700,
    muted: dark ? C.gray400 : C.gray500,
    halo: dark ? C.black : C.white,
    haloSoft: dark ? C.dark : C.white,
  };
  return {
    background: paper,
    earth: land,
    park_a: green,
    park_b: green,
    hospital: tint(0.03),
    industrial: tint(0.03),
    school: tint(0.03),
    wood_a: green,
    wood_b: green,
    pedestrian: tint(0.04),
    scrub_a: alpha(C.sand, dark ? 0.04 : 0.12),
    scrub_b: alpha(C.sand, dark ? 0.04 : 0.12),
    glacier: tint(0.05),
    sand: alpha(C.sand, dark ? 0.05 : 0.16),
    beach: alpha(C.sand, dark ? 0.05 : 0.16),
    aerodrome: tint(0.04),
    runway: tint(0.1),
    water: alpha(C.gray400, dark ? 0.22 : 0.45),
    zoo: tint(0.03),
    military: tint(0.03),
    tunnel_other_casing: casing(0.1),
    tunnel_minor_casing: casing(0.1),
    tunnel_link_casing: casing(0.1),
    tunnel_major_casing: casing(0.12),
    tunnel_highway_casing: casing(0.12),
    tunnel_other: road(0.06),
    tunnel_minor: road(0.08),
    tunnel_link: road(0.1),
    tunnel_major: road(0.12),
    tunnel_highway: road(0.14),
    pier: tint(0.08),
    buildings: tint(0.07),
    minor_service_casing: casing(0.12),
    minor_casing: casing(0.16),
    link_casing: casing(0.18),
    major_casing_late: casing(0.22),
    highway_casing_late: casing(0.26),
    other: path,
    minor_service: road(0.16),
    minor_a: road(0.2),
    minor_b: road(0.2),
    link: road(0.24),
    major_casing_early: casing(0.22),
    major: road(0.3),
    highway_casing_early: casing(0.26),
    highway: dark ? alpha(C.white, 0.34) : C.white,
    railway: dark ? C.gray500 : C.gray400,
    boundaries: dark ? alpha(C.gray400, 0.5) : C.gray400,
    bridges_other_casing: casing(0.12),
    bridges_minor_casing: casing(0.16),
    bridges_link_casing: casing(0.18),
    bridges_major_casing: casing(0.22),
    bridges_highway_casing: casing(0.26),
    bridges_other: path,
    bridges_minor: road(0.2),
    bridges_link: road(0.24),
    bridges_major: road(0.3),
    bridges_highway: dark ? alpha(C.white, 0.34) : C.white,
    roads_label_minor: labels.muted,
    roads_label_minor_halo: labels.haloSoft,
    roads_label_major: labels.body,
    roads_label_major_halo: labels.haloSoft,
    ocean_label: labels.muted,
    subplace_label: labels.body,
    subplace_label_halo: labels.halo,
    city_label: labels.strong,
    city_label_halo: labels.halo,
    state_label: labels.muted,
    state_label_halo: labels.halo,
    country_label: labels.muted,
    address_label: labels.muted,
    address_label_halo: labels.haloSoft,
    pois: {
      blue: labels.body,
      green: labels.body,
      lapis: labels.body,
      pink: labels.body,
      red: labels.body,
      slategray: labels.muted,
      tangerine: labels.body,
      turquoise: labels.body,
    },
    landcover: {
      barren: alpha(C.sand, dark ? 0.04 : 0.12),
      farmland: green,
      forest: green,
      glacier: tint(0.05),
      grassland: green,
      scrub: alpha(C.sand, dark ? 0.04 : 0.12),
      urban_area: tint(0.04),
    },
  };
}

/** The base map's layers without icons (we serve no icon sheet): icon-only layers go, labels stay. */
function baseLayers(theme: ThemeName): LayerSpecification[] {
  return (layers('protomaps', flavor(theme), { lang: 'en' }) as LayerSpecification[])
    .filter((layer) => layer.id !== 'roads_oneway')
    .map((layer) => {
      if (!('layout' in layer) || !layer.layout) return layer;
      const layout = Object.fromEntries(Object.entries(layer.layout).filter(([key]) => !key.startsWith('icon-')));
      return { ...layer, layout } as LayerSpecification;
    });
}

interface PolygonFeature {
  type: 'Feature';
  properties: Record<string, never>;
  geometry: { type: 'Polygon'; coordinates: number[][][] };
}

/** A frame around the area with the area cut out: it dims everything outside the line. */
function outsideMask(area: AreaGeometry = PETRA_DISTRICT): PolygonFeature {
  const world: number[][] = [
    [-180, -85],
    [180, -85],
    [180, 85],
    [-180, 85],
    [-180, -85],
  ];
  const holes = area.type === 'Polygon' ? [area.coordinates[0]] : area.coordinates.map((p) => p[0]);
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [world, ...holes.map((ring) => (ring ?? []).map((p) => [p[0], p[1]]))] },
  };
}

export const ATTRIBUTION =
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> · <a href="https://protomaps.com" target="_blank" rel="noopener">Protomaps</a>';

/**
 * The whole style: base map, the dimmed outside, and the district line on top. `base` is where the map file and fonts
 * are: the dashboard's folder (`mapBase()`, ./where.ts) or, for the app, its folder on the phone (task 2.8).
 */
export function mapStyle(theme: ThemeName, base: string): StyleSpecification {
  const dark = theme === 'dark';
  return {
    version: 8,
    glyphs: `${base}fonts/{fontstack}/{range}.pbf`,
    sources: {
      protomaps: {
        type: 'vector',
        url: `pmtiles://${base}petra-district.pmtiles`,
        attribution: ATTRIBUTION,
      },
      district: {
        type: 'geojson',
        data: { type: 'Feature', properties: {}, geometry: PETRA_DISTRICT } as unknown as PolygonFeature,
      },
      outside: { type: 'geojson', data: outsideMask() },
    },
    layers: [
      ...baseLayers(theme),
      {
        id: 'district-outside',
        type: 'fill',
        source: 'outside',
        paint: { 'fill-color': dark ? C.black : C.gray500, 'fill-opacity': dark ? 0.5 : 0.2 },
      },
      {
        id: 'district-line',
        type: 'line',
        source: 'district',
        paint: { 'line-color': dark ? C.sand : C.red, 'line-width': 2.5 },
      },
    ],
  };
}

/** As the app names a font on the phone and our hosting keeps it ("Noto Sans Medium" → "noto-sans-medium"). */
export const fontSlug = (font: string): string => font.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/**
 * Our street map of Jordan (Stage H, Q330 A), for drivers' meeting and drop-off points anywhere in Jordan: the district
 * map's look on the map of Jordan (pnpm map:jordan), with the outside of Jordan dimmed and the district line kept.
 * `base` is where the map and its fonts are on our hosting (<content>/map/), read online; the fonts are named as there.
 */
export function jordanStyle(theme: ThemeName, base: string): StyleSpecification {
  const district = mapStyle(theme, base);
  const style: StyleSpecification = {
    ...district,
    sources: {
      ...district.sources,
      protomaps: { type: 'vector', url: `pmtiles://${base}${JORDAN_MAP.file}`, attribution: ATTRIBUTION },
      outside: { type: 'geojson', data: outsideMask(JORDAN) },
    },
    // Labels only from the zoom the map of Jordan is shown at: its fonts are read for those levels (scripts/map/jordan.ts).
    layers: district.layers.map((layer) =>
      layer.type === 'symbol' ? { ...layer, minzoom: Math.max(layer.minzoom ?? 0, JORDAN_MAP.minViewZoom) } : layer,
    ),
  };
  // Every label font (the Protomaps style's Noto Sans), by its name on our hosting.
  const text = JSON.stringify(style).replace(/"(Noto Sans [A-Za-z ]+)"/g, (_, font: string) =>
    JSON.stringify(fontSlug(font)),
  );
  return JSON.parse(text) as StyleSpecification;
}
