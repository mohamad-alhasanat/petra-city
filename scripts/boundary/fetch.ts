// Downloads the Petra District boundary and the OSM place points for the district's areas,
// and writes them with provenance to data/boundary/.
//
// Source: OpenStreetMap (ODbL, "© OpenStreetMap contributors"), via the Nominatim lookup API.
// Usage: node scripts/boundary/fetch.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = join(root, 'data', 'boundary');
const USER_AGENT = 'PetraCity/0.1 (boundary import for the Petra City app)';
const RELATION_ID = 13376070;

// OSM place nodes for the areas listed in docs/SCOPE.md, found inside the relation on 2026-11-02.
// Dlagha is out of scope (Mohamad, 2026-11-02). The Petra Archaeological Park has no boundary in OpenStreetMap.
const AREAS = [
  { area: 'Wadi Musa', osm: 'N411050499' },
  { area: 'Umm Sayhoun', osm: 'N802551597' },
  { area: 'Al-Baidha', osm: 'N3429663472' },
  { area: 'Al-Taybeh', osm: 'N802605547' },
  { area: 'Al-Rajif', osm: 'N802605697' },
] as const;
const NOT_IN_OSM = ['Petra Archaeological Park (boundary)'];

interface NominatimFeature {
  properties: { osm_type: string; osm_id: number; name?: string; display_name?: string; [key: string]: unknown };
  geometry: { type: string; coordinates: unknown };
}

async function nominatimLookup(ids: string[], polygon: boolean): Promise<NominatimFeature[]> {
  const url = new URL('https://nominatim.openstreetmap.org/lookup');
  url.searchParams.set('osm_ids', ids.join(','));
  url.searchParams.set('format', 'geojson');
  url.searchParams.set('namedetails', '1');
  if (polygon) url.searchParams.set('polygon_geojson', '1');
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok) throw new Error(`Nominatim ${response.status} for ${ids.join(',')}`);
  const body = (await response.json()) as { features: NominatimFeature[] };
  return body.features;
}

// 6 decimal places is about 0.1 m, far below the accuracy of the source.
const round = (value: unknown): unknown =>
  Array.isArray(value) ? value.map(round) : typeof value === 'number' ? Math.round(value * 1e6) / 1e6 : value;

const retrievedAt = new Date().toISOString();
const provenance = {
  source: 'OpenStreetMap',
  license: 'ODbL 1.0, © OpenStreetMap contributors',
  verified_by: null,
  last_verified: null,
  confidence: 'needs_check',
  retrieved_at: retrievedAt,
  retrieved_via: 'Nominatim lookup API',
};

const [district] = await nominatimLookup([`R${RELATION_ID}`], true);
if (!district) throw new Error(`OSM relation ${RELATION_ID} not found`);
if (district.geometry.type !== 'Polygon' && district.geometry.type !== 'MultiPolygon') {
  throw new Error(`Expected a polygon for relation ${RELATION_ID}, got ${district.geometry.type}`);
}

mkdirSync(outDir, { recursive: true });
const boundary = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        name: 'Petra District',
        name_ar: 'لواء البتراء',
        osm_relation: RELATION_ID,
        admin_level: 5,
        parent: "Ma'an Governorate",
        source_url: `https://www.openstreetmap.org/relation/${RELATION_ID}`,
        ...provenance,
        note: 'Candidate boundary. Mohamad confirms it on the map (Phase 0, task 0.3) or draws the official one in the dashboard.',
      },
      geometry: { type: district.geometry.type, coordinates: round(district.geometry.coordinates) },
    },
  ],
};
writeFileSync(join(outDir, 'petra-district.geojson'), `${JSON.stringify(boundary)}\n`);

// Nominatim asks for at most one request per second.
await new Promise((resolve) => setTimeout(resolve, 1100));
const placeFeatures = await nominatimLookup(
  AREAS.map((a) => a.osm),
  false,
);
const places = {
  type: 'FeatureCollection',
  features: AREAS.map(({ area, osm }) => {
    const feature = placeFeatures.find(
      (f) => `${f.properties.osm_type[0]?.toUpperCase()}${f.properties.osm_id}` === osm,
    );
    if (!feature) throw new Error(`OSM place ${osm} (${area}) not found`);
    const names = (feature.properties.namedetails ?? {}) as Record<string, string>;
    return {
      type: 'Feature',
      properties: {
        area,
        osm_name: names.name ?? feature.properties.name ?? null,
        osm_name_en: names['name:en'] ?? null,
        osm_id: osm,
        source_url: `https://www.openstreetmap.org/node/${osm.slice(1)}`,
        ...provenance,
      },
      geometry: { type: 'Point', coordinates: round(feature.geometry.coordinates) },
    };
  }),
  not_in_osm: NOT_IN_OSM,
};
writeFileSync(join(outDir, 'osm-places.geojson'), `${JSON.stringify(places, null, 2)}\n`);

const ring = district.geometry.type === 'Polygon' ? (district.geometry.coordinates as unknown[][])[0] : [];
console.log(
  `Wrote data/boundary/petra-district.geojson (${district.geometry.type}, outer ring ${ring?.length ?? '?'} points)`,
);
console.log(
  `Wrote data/boundary/osm-places.geojson (${places.features.length} places; not in OSM: ${NOT_IN_OSM.join(', ')})`,
);
