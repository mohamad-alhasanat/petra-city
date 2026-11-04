// Reads a field recording (GPX from OsmAnd, or KML) in the browser: the recorded points in order, with their times.
// The file itself never leaves this computer; only the cleaned line is sent when the route is saved.
import { gpx, kml } from '@tmcw/togeojson';
import type { TrackPoint } from '@petra-city/shared';

type Coordinates = number[][];

interface TrackFeature {
  geometry: { type: string; coordinates: unknown } | null;
  properties: { coordinateProperties?: { times?: unknown } } | null;
}

/** Times as milliseconds, or null where the file has none. */
function timesOf(raw: unknown, count: number): (number | null)[] {
  const list = Array.isArray(raw) ? (raw as unknown[]) : [];
  return Array.from({ length: count }, (_, i) => {
    const value = list[i];
    const ms = typeof value === 'string' || typeof value === 'number' ? Date.parse(String(value)) : NaN;
    return Number.isFinite(ms) ? ms : null;
  });
}

/** The recorded points of every track line in the file, joined in order; null when the file has no track. */
export function parseTrack(text: string, fileName: string, parse: (text: string) => Document): TrackPoint[] | null {
  const doc = parse(text);
  const isKml = /\.kml$/i.test(fileName) || /<kml[\s>]/.test(text);
  const collection = (isKml ? kml(doc) : gpx(doc)) as unknown as { features: TrackFeature[] };
  const points: TrackPoint[] = [];
  for (const feature of collection.features) {
    const geometry = feature.geometry;
    if (!geometry) continue;
    const times = feature.properties?.coordinateProperties?.times;
    const parts: { line: Coordinates; times: unknown }[] =
      geometry.type === 'LineString'
        ? [{ line: geometry.coordinates as Coordinates, times }]
        : geometry.type === 'MultiLineString'
          ? (geometry.coordinates as Coordinates[]).map((line, i) => ({
              line,
              times: Array.isArray(times) ? (times as unknown[])[i] : undefined,
            }))
          : [];
    for (const part of parts) {
      const t = timesOf(part.times, part.line.length);
      part.line.forEach((c, i) => {
        const [lng, lat] = c;
        if (typeof lng === 'number' && typeof lat === 'number') points.push({ lng, lat, time: t[i] ?? null });
      });
    }
  }
  return points.length >= 2 ? points : null;
}

/** Reads a chosen file with the browser's own XML reader. */
export async function readTrackFile(file: File): Promise<TrackPoint[] | null> {
  const text = await file.text();
  return parseTrack(text, file.name, (xml) => new DOMParser().parseFromString(xml, 'application/xml'));
}
