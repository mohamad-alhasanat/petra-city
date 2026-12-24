// Paste a place (Part 3; Mohamad's point 7 after testing the app, 2026-11-14): a Plus Code, coordinates or a map link
// with the numbers in it, read into a spot in Petra District. Read on the device, offline: nothing is looked up on the
// internet, so a short link (maps.app.goo.gl/…), which holds no numbers, cannot be read. Used by the dashboard's
// Location card and Safe points page, and by the app's "Choose the spot". A driver's meeting and drop-off points (Stage
// H) may be anywhere in Jordan: read with `within`, and a short Plus Code near where the map is (`near`).
import { boundingBox, containsPosition } from './boundary.ts';
import { PETRA_DISTRICT } from './district.ts';
import type { Position } from './geo.ts';

/** Why a pasted text gave no spot. */
export type PlaceProblem = 'unreadable' | 'link_without_numbers' | 'outside';

export type PlaceReading =
  | { readonly ok: true; readonly position: Position; readonly from: 'plus_code' | 'coordinates' | 'link' }
  | { readonly ok: false; readonly problem: PlaceProblem };

/** Map points are kept to 6 decimals (about 10 cm), as the dashboard's Location card does. */
const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

// ---- Plus Codes (Open Location Code; the specification: github.com/google/open-location-code) ----

const ALPHABET = '23456789CFGHJMPQRVWX';
/** A full code has 8 characters before its "+". */
const SEPARATOR_AT = 8;
/** Each pair of characters (latitude, longitude) narrows the area: 20°, 1°, 0.05°, 0.0025°, then 0.000125°. */
const PAIR_SIZES = [20, 1, 0.05, 0.0025, 0.000125] as const;
/** After the five pairs, each character splits the area into 5 rows and 4 columns. */
const GRID_ROWS = 5;
const GRID_COLUMNS = 4;
/** The longest code read: 15 characters (a few centimetres); more add nothing. */
const MAX_DIGITS = 15;

export interface PlusCodeArea {
  readonly south: number;
  readonly west: number;
  readonly north: number;
  readonly east: number;
}

/** A full Plus Code's area (8 characters, "+", then none or 2 and more), or null when it is not one. */
export function plusCodeArea(code: string): PlusCodeArea | null {
  const text = code.trim().toUpperCase();
  if (text.indexOf('+') !== SEPARATOR_AT || text.lastIndexOf('+') !== SEPARATOR_AT) return null;
  const after = text.length - SEPARATOR_AT - 1;
  if (after === 1) return null;
  const values: number[] = [];
  for (const char of text.slice(0, SEPARATOR_AT) + text.slice(SEPARATOR_AT + 1)) {
    const value = ALPHABET.indexOf(char);
    if (value < 0) return null;
    values.push(value);
  }
  // The first latitude character stops at 180° (9 of 20 values), the first longitude one at 360° (18 of 20).
  if ((values[0] ?? 0) > 8 || (values[1] ?? 0) > 17) return null;

  let south = -90;
  let west = -180;
  let height = 0;
  let width = 0;
  const pairs = Math.min(values.length, 2 * PAIR_SIZES.length) / 2;
  for (let i = 0; i < pairs; i++) {
    const size = PAIR_SIZES[i] ?? 0;
    south += (values[2 * i] ?? 0) * size;
    west += (values[2 * i + 1] ?? 0) * size;
    height = size;
    width = size;
  }
  for (let i = 2 * PAIR_SIZES.length; i < Math.min(values.length, MAX_DIGITS); i++) {
    const value = values[i] ?? 0;
    height /= GRID_ROWS;
    width /= GRID_COLUMNS;
    south += Math.floor(value / GRID_COLUMNS) * height;
    west += (value % GRID_COLUMNS) * width;
  }
  return { south, west, north: south + height, east: west + width };
}

/** The first characters of a spot's full Plus Code. */
function codeStart(lat: number, lng: number, length: number): string {
  let latLeft = lat + 90;
  let lngLeft = lng + 180;
  let start = '';
  for (let i = 0; i < length / 2; i++) {
    const size = PAIR_SIZES[i] ?? 1;
    const latDigit = Math.floor(latLeft / size);
    const lngDigit = Math.floor(lngLeft / size);
    start += (ALPHABET[latDigit] ?? '') + (ALPHABET[lngDigit] ?? '');
    latLeft -= latDigit * size;
    lngLeft -= lngDigit * size;
  }
  return start;
}

/** The middle of the district: a short code is read as the nearest one to it, unless another spot is given. */
const [WEST, SOUTH, EAST, NORTH] = boundingBox(PETRA_DISTRICT);
const DISTRICT_MIDDLE: Position = [(WEST + EAST) / 2, (SOUTH + NORTH) / 2];

/**
 * A short Plus Code as Google Maps shows it ("8F9J+QH Wadi Musa"): the first characters are left out, so it is read as
 * the nearest code to the district's middle that ends this way (the specification's "recover nearest"). The town's
 * name is not used. Only 4 or 6 characters before the "+": the same 2 characters repeat every 0.05° (about 5 km),
 * which is less than the district's size, so a code that short could be read in the wrong place.
 */
function shortCodeSpot(code: string, near: Position): Position | null {
  const REFERENCE = { lat: near[1], lng: near[0] };
  const plus = code.indexOf('+');
  if (plus !== 4 && plus !== 6) return null;
  const missing = SEPARATOR_AT - plus;
  const resolution = PAIR_SIZES[missing / 2 - 1] ?? 1;
  const area = plusCodeArea(codeStart(REFERENCE.lat, REFERENCE.lng, missing) + code);
  if (!area) return null;
  let lat = (area.south + area.north) / 2;
  let lng = (area.west + area.east) / 2;
  const half = resolution / 2;
  if (REFERENCE.lat + half < lat && lat - resolution >= -90) lat -= resolution;
  else if (REFERENCE.lat - half > lat && lat + resolution <= 90) lat += resolution;
  if (REFERENCE.lng + half < lng) lng -= resolution;
  else if (REFERENCE.lng - half > lng) lng += resolution;
  return [lng, lat];
}

const C = '[23456789CFGHJMPQRVWX]';
/** A Plus Code in a text: a full one (8 characters, "+", none or 2 to 7), or a short one (4 or 6, "+", 2 to 7). */
const PLUS_CODE = new RegExp(
  `(?:^|[^0-9A-Z])(${C}{8}\\+(?:${C}{2,7})?|${C}{6}\\+${C}{2,7}|${C}{4}\\+${C}{2,7})(?=$|[^0-9A-Z])`,
);

function plusCodeSpot(text: string, near: Position): Position | null {
  const code = PLUS_CODE.exec(text.toUpperCase())?.[1];
  if (!code) return null;
  if (code.indexOf('+') === SEPARATOR_AT) {
    const area = plusCodeArea(code);
    return area ? [(area.west + area.east) / 2, (area.south + area.north) / 2] : null;
  }
  return shortCodeSpot(code, near);
}

// ---- Coordinates and links ----

const DECIMAL = '[-+]?\\d{1,3}\\.\\d+';
/** Google Maps: the place itself (!3d latitude, !4d longitude), or in a map shown on another site (!2d, !3d). */
const PLACE_IN_LINK = new RegExp(`!3d(${DECIMAL})!4d(${DECIMAL})`);
const EMBED_LINK = new RegExp(`!2d(${DECIMAL})!3d(${DECIMAL})`);
/** Other links with "latitude,longitude": the map's middle (@), a search (?q=, query=, ll=…), a geo: link. */
const LINK_NUMBERS: readonly RegExp[] = [
  new RegExp(`@(${DECIMAL}),\\s*(${DECIMAL})`),
  new RegExp(`[?&](?:q|query|ll|sll|center|destination|daddr)=(?:loc:)?(${DECIMAL}),\\s*(${DECIMAL})`, 'i'),
  new RegExp(`\\bgeo:(${DECIMAL}),\\s*(${DECIMAL})`, 'i'),
];
/** 30°19'10.0"N 35°28'53.2"E, as Google Maps writes a spot's coordinates. */
const DEGREES_MINUTES_SECONDS = /(\d{1,3})\s*°\s*(\d{1,2})\s*['′’]\s*(\d{1,2}(?:\.\d+)?)\s*(?:"|″|”|'')\s*([NSEW])/gi;
/** 30.3194° N, 35.4814° E */
const DEGREES_AND_SIDE = /(\d{1,3}(?:\.\d+)?)\s*°?\s*([NSEW])\b/gi;
/** "30.3194, 35.4814" or "30.3194 35.4814", in either order. */
const PAIR = new RegExp(`(${DECIMAL})\\s*[,;\\s]\\s*(${DECIMAL})`);
const ANY_DECIMAL = new RegExp(DECIMAL, 'g');
const LOOKS_LIKE_LINK = /:\/\/|\bwww\.|goo\.gl|g\.co\//i;

/** Arabic digits, decimal sign and comma as their plain forms; a link's escaped characters (%2C, %2B…) as themselves. */
function plain(text: string): string {
  let out = text;
  try {
    out = decodeURIComponent(out);
  } catch {
    // Not escaped, or a stray "%": read it as it is.
  }
  return out
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, '.')
    .replace(/،/g, ',');
}

const latLng = (lat: string, lng: string): Position => [Number(lng), Number(lat)];

/** One of each side (N or S, E or W), from a text's matches, as [lng, lat]. */
function sides(matches: readonly { value: number; side: string }[]): Position | null {
  const ns = matches.filter((m) => m.side === 'N' || m.side === 'S');
  const ew = matches.filter((m) => m.side === 'E' || m.side === 'W');
  if (ns.length !== 1 || ew.length !== 1) return null;
  const lat = ns[0]!.side === 'S' ? -ns[0]!.value : ns[0]!.value;
  const lng = ew[0]!.side === 'W' ? -ew[0]!.value : ew[0]!.value;
  return [lng, lat];
}

function dmsSpot(text: string): Position | null {
  const found = [...text.matchAll(DEGREES_MINUTES_SECONDS)].map((m) => ({
    value: Number(m[1]) + Number(m[2]) / 60 + Number(m[3]) / 3600,
    side: (m[4] ?? '').toUpperCase(),
  }));
  return found.length ? sides(found) : null;
}

function sideSpot(text: string): Position | null {
  const found = [...text.matchAll(DEGREES_AND_SIDE)].map((m) => ({
    value: Number(m[1]),
    side: (m[2] ?? '').toUpperCase(),
  }));
  return found.length ? sides(found) : null;
}

const onEarth = ([lng, lat]: Position) =>
  Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/** Each way of reading the text, most exact first; the first that finds numbers decides. */
type Reader = (
  text: string,
  near: Position,
) => { spots: Position[]; from: 'plus_code' | 'coordinates' | 'link' } | null;

const READERS: readonly Reader[] = [
  (text) => {
    const place = PLACE_IN_LINK.exec(text);
    if (place) return { spots: [latLng(place[1]!, place[2]!)], from: 'link' };
    const embed = EMBED_LINK.exec(text);
    return embed ? { spots: [[Number(embed[1]), Number(embed[2])]], from: 'link' } : null;
  },
  (text, near) => {
    const spot = plusCodeSpot(text, near);
    return spot ? { spots: [spot], from: 'plus_code' } : null;
  },
  (text) => {
    for (const pattern of LINK_NUMBERS) {
      const found = pattern.exec(text);
      if (found) return { spots: [latLng(found[1]!, found[2]!)], from: 'link' };
    }
    return null;
  },
  (text) => {
    const spot = dmsSpot(text) ?? sideSpot(text);
    return spot ? { spots: [spot], from: 'coordinates' } : null;
  },
  (text) => {
    // Plain numbers: latitude first, as Google Maps writes them, or longitude first, as the dashboard's boxes are.
    let pair: [string, string] | null = null;
    const found = PAIR.exec(text);
    if (found) pair = [found[1]!, found[2]!];
    else if (!LOOKS_LIKE_LINK.test(text)) {
      const numbers = text.match(ANY_DECIMAL) ?? [];
      if (numbers.length === 2) pair = [numbers[0]!, numbers[1]!];
    }
    if (!pair) return null;
    return { spots: [latLng(pair[0], pair[1]), latLng(pair[1], pair[0])], from: 'coordinates' };
  },
];

/** Where a pasted place may be: inside Petra District unless said (`within`), a short Plus Code read `near` a spot. */
export interface PlaceArea {
  readonly within?: (spot: Position) => boolean;
  readonly near?: Position;
}

/** Reads a pasted Plus Code, coordinates or map link into a spot inside Petra District (or the area given). */
export function readPlace(pasted: string, area: PlaceArea = {}): PlaceReading {
  const within = area.within ?? ((spot: Position) => containsPosition(PETRA_DISTRICT, spot));
  const near = area.near ?? DISTRICT_MIDDLE;
  const text = plain(pasted).trim();
  if (text === '') return { ok: false, problem: 'unreadable' };
  for (const reader of READERS) {
    const reading = reader(text, near);
    if (!reading) continue;
    const spots = reading.spots.filter(onEarth);
    if (spots.length === 0) continue;
    const inside = spots.find(within);
    if (!inside) return { ok: false, problem: 'outside' };
    return { ok: true, position: [round6(inside[0]), round6(inside[1])], from: reading.from };
  }
  return { ok: false, problem: LOOKS_LIKE_LINK.test(text) ? 'link_without_numbers' : 'unreadable' };
}
