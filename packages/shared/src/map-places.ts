// The places around a ride's points (Mohamad, 2026-12-25, Q342 A): on the ride maps only (the driver's point screen,
// the visitor's maps of a ride's meeting and drop-off points, and the dashboard's points map), every named place in our
// OpenStreetMap map file shows with a small grey icon and its name: hotels and other places to stay, sights and ruins,
// transport, services, food and shops. The Map tab and Go keep the approved look (Q56): a few kinds, names only.
// The icons are our own map pin glyphs (scripts/map/pins.ts), tinted with the theme's greys at run time.
import { themes } from './design-tokens.ts';
import type { ThemeName } from './design-tokens.ts';

/** Each icon (a glyph of `pnpm map:pins`) and the OpenStreetMap kinds it marks (Protomaps' `pois` layer, `kind`). */
export const PLACE_ICON_KINDS = {
  accommodation: [
    'hotel',
    'hostel',
    'guest_house',
    'motel',
    'camp_site',
    'caravan_site',
    'apartment',
    'chalet',
    'resort',
    'beach_resort',
    'alpine_hut',
    'wilderness_hut',
  ],
  airport: ['aerodrome', 'terminal'],
  transport: ['bus_station', 'bus_stop', 'station', 'halt', 'ferry_terminal', 'bicycle_rental'],
  car: ['car_rental', 'taxi'],
  landmark: [
    'attraction',
    'museum',
    'ruins',
    'archaeological_site',
    'monument',
    'memorial',
    'castle',
    'fort',
    'tomb',
    'city_gate',
    'arch',
    'archway',
    'artwork',
    'theatre',
    'gallery',
    'arts_centre',
    'theme_park',
    'water_park',
    'zoo',
  ],
  viewpoint: ['viewpoint'],
  info: ['information'],
  pharmacy: ['pharmacy', 'chemist'],
  first_aid: ['hospital', 'clinic', 'doctors', 'dentist'],
  atm: ['atm', 'bank', 'bureau_de_change', 'money_transfer'],
  police: ['police'],
  fuel: ['fuel', 'charging_station'],
  parking: ['parking'],
  toilet: ['toilets'],
  water: ['drinking_water', 'water_point'],
  restaurant: [
    'restaurant',
    'cafe',
    'cafe;restaurant',
    'coffee',
    'fast_food',
    'food',
    'food_court',
    'bar',
    'pub',
    'biergarten',
    'bakery',
    'pastry',
    'confectionery',
    'chocolate',
    'ice_cream',
    'deli',
  ],
  shop: [
    'supermarket',
    'convenience',
    'general',
    'variety_store',
    'department_store',
    'mall',
    'marketplace',
    'kiosk',
    'greengrocer',
    'butcher',
    'gift',
    'souvenir',
    'handicraft',
    'carpet',
    'pottery',
    'clothes',
    'shoes',
    'boutique',
    'jewelry',
    'books',
    'stationery',
    'beauty',
    'cosmetics',
    'perfumery',
    'hairdresser',
    'mobile_phone',
    'electronics',
    'computer',
    'hardware',
    'houseware',
    'furniture',
    'florist',
    'optician',
    'toys',
    'travel_agency',
    'laundry',
    'dry_cleaning',
  ],
} as const;

export type PlaceIcon = keyof typeof PLACE_ICON_KINDS | 'other';

/**
 * Named areas and nature keep their name only, without an icon, as on every map: towns' parts, land, peaks and
 * valleys, water, and road names.
 */
export const PLACE_NAME_ONLY_KINDS = [
  'administrative',
  'residential',
  'industrial',
  'commercial',
  'retail',
  'military',
  'farm',
  'farmland',
  'farmyard',
  'orchard',
  'allotments',
  'cemetery',
  'grave_yard',
  'park',
  'garden',
  'village_green',
  'recreation_ground',
  'wood',
  'forest',
  'nature_reserve',
  'national_park',
  'protected_area',
  'conservation',
  'grassland',
  'grass',
  'meadow',
  'scrub',
  'wetland',
  'beach',
  'peak',
  'hill',
  'volcano',
  'mountain_range',
  'cliff',
  'valley',
  'gorge',
  'bare_rock',
  'rock',
  'stone',
  'cave_entrance',
  'spring',
  'hot_spring',
  'geyser',
  'mud',
  'lava',
  'water',
  'basin',
  'reservoir',
  'salt_pond',
  'tree',
  'shrub',
  'quarry',
  'landfill',
  'vacant',
  'greenfield',
  'construction',
  'refugee_site',
  'apron',
  'pitch',
  'primary',
  'secondary',
  'tertiary',
  'trunk',
  'track',
  'path',
  'footway',
  'pedestrian',
  'motorway_junction',
  'crossing',
  'traffic_signals',
  'mini_roundabout',
  'gate',
  'boundary_stone',
  'place',
  'city',
  'common',
  'other',
  'yes',
] as const;

/**
 * Which places win the room when names would overlap: places to stay and arrivals first, where riders meet; then
 * sights and transport, services, food, shops, any other place, and named nature last.
 */
const PLACE_ORDER: Readonly<Record<PlaceIcon | 'name_only', number>> = {
  accommodation: 1,
  airport: 1,
  transport: 2,
  car: 2,
  landmark: 2,
  viewpoint: 3,
  info: 3,
  pharmacy: 4,
  first_aid: 4,
  atm: 4,
  police: 4,
  fuel: 4,
  parking: 4,
  toilet: 4,
  water: 4,
  restaurant: 5,
  shop: 6,
  other: 7,
  name_only: 8,
};

/** The icon's size: 0.75 of a pin glyph (16 pt), a small mark beside the name. */
export const PLACE_ICON_SIZE = 0.75;

/** The icons the ride maps use: each must be one of the map's pin glyphs. */
export const PLACE_ICONS: readonly PlaceIcon[] = [
  ...(Object.keys(PLACE_ICON_KINDS) as (keyof typeof PLACE_ICON_KINDS)[]),
  'other',
];

type Expression = readonly unknown[];

const GROUPS = Object.entries(PLACE_ICON_KINDS) as [keyof typeof PLACE_ICON_KINDS, readonly string[]][];

/** A map expression giving each place's kind a value: by its icon, named nature, or any other place. */
function byKind<T>(value: (icon: PlaceIcon | 'name_only') => T): Expression {
  return [
    'match',
    ['get', 'kind'],
    ...GROUPS.flatMap(([icon, kinds]) => [kinds, value(icon)]),
    PLACE_NAME_ONLY_KINDS,
    value('name_only'),
    value('other'),
  ];
}

/** The map's places colours: grey names and icons, with the halo the map's other names have (Q56). */
export function placeColours(theme: ThemeName): {
  readonly text: string;
  readonly icon: string;
  readonly halo: string;
} {
  const t = themes[theme];
  return { text: t.textBody, icon: t.textMuted, halo: theme === 'dark' ? themes.dark.surface : themes.light.bg };
}

interface LayerLike {
  readonly id: string;
  readonly layout?: object;
  readonly paint?: object;
}

/**
 * The places layer of a ride map: the map's own `pois` layer, showing every named place, a zoom level before the base
 * map would, each with its icon.
 */
function placesLayer<L extends LayerLike>(layer: L, theme: ThemeName): L {
  const colours = placeColours(theme);
  const placed = {
    ...layer,
    filter: [
      'all',
      ['any', ['has', 'name'], ['has', 'name:en'], ['has', 'pgf:name']],
      ['>=', ['zoom'], ['-', ['get', 'min_zoom'], 1]],
    ],
    layout: {
      ...layer.layout,
      'icon-image': byKind((icon) => (icon === 'name_only' ? '' : icon)),
      'icon-size': PLACE_ICON_SIZE,
      'symbol-sort-key': byKind((icon) => PLACE_ORDER[icon]),
    },
    paint: {
      ...layer.paint,
      'text-color': colours.text,
      'text-halo-color': colours.halo,
      'text-halo-width': 1,
      'icon-color': colours.icon,
      'icon-halo-color': colours.halo,
      'icon-halo-width': 1,
    },
  };
  return placed as unknown as L;
}

/**
 * A ride map's style (Q342 A): the district map or the map of Jordan, with every named place and its icon. Only the
 * `pois` layer changes; the map needs the pin glyphs as SDF images (the app's PIN_IMAGES, the dashboard's map pins).
 */
export function withRidePlaces<S extends { readonly layers: readonly LayerLike[] }>(style: S, theme: ThemeName): S {
  const layers = style.layers.map((layer) => (layer.id === 'pois' ? placesLayer(layer, theme) : layer));
  return { ...style, layers } as S;
}
