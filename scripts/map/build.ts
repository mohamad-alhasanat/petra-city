// Builds our own base map of Petra District (Q54, task 1.4): data/map/petra-district.pmtiles, the label fonts it
// needs (data/map/fonts/), and data/map/map.json with its provenance. The dashboard serves these files from our
// hosting, and the app will carry the same map inside it (Phase 2).
//
// Source: the Protomaps daily build of OpenStreetMap (an ODbL Produced Work; credit "© OpenStreetMap contributors").
// Only the district's tiles are downloaded (HTTP range requests), never the whole planet file.
// Label fonts: Noto Sans glyphs from github.com/protomaps/basemaps-assets (OFL), only the ranges the labels use.
//
// Needs the pmtiles tool (github.com/protomaps/go-pmtiles): PMTILES_BIN, or %LOCALAPPDATA%\petra-city\tools\go-pmtiles\
// pmtiles.exe, or `pmtiles` on PATH.
//
// Usage: node scripts/map/build.ts [--build=YYYYMMDD]

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { PMTiles } from 'pmtiles';
import type { RangeResponse, Source } from 'pmtiles';
import { DISTRICT_MAP, districtMapBounds } from '../../packages/shared/src/district-map.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = join(root, 'data', 'map');
const mapFile = join(outDir, 'petra-district.pmtiles');
const fontsDir = join(outDir, 'fonts');

const BUILDS_URL = 'https://build-metadata.protomaps.dev/builds.json';
const BUILD_BASE = 'https://build.protomaps.com/';
const FONTS_BASE = 'https://raw.githubusercontent.com/protomaps/basemaps-assets/main/fonts/';
/** The fonts the Protomaps style uses for labels. */
const FONTS = ['Noto Sans Regular', 'Noto Sans Medium', 'Noto Sans Italic'];
const { maxZoom: MAX_ZOOM, minViewZoom: MIN_VIEW_ZOOM } = DISTRICT_MAP;
/** The feature fields the English style shows as text (from @protomaps/basemaps, lang en). */
const TEXT_FIELDS = ['name', 'name:en', 'name2', 'name3', 'ref', 'ref:en', 'shield_text', 'addr_housenumber'];

interface Build {
  key: string;
  size: number;
  b3sum: string;
  uploaded: string;
  version: string;
}

function pmtilesBin(): string {
  if (process.env.PMTILES_BIN) return process.env.PMTILES_BIN;
  const local = join(process.env.LOCALAPPDATA ?? '', 'petra-city', 'tools', 'go-pmtiles', 'pmtiles.exe');
  return existsSync(local) ? local : 'pmtiles';
}

/** Reads the local map file for the pmtiles library. */
class FileSource implements Source {
  readonly path: string;
  constructor(path: string) {
    this.path = path;
  }
  getKey() {
    return this.path;
  }
  async getBytes(offset: number, length: number): Promise<RangeResponse> {
    const file = await open(this.path, 'r');
    try {
      const buffer = Buffer.alloc(length);
      const { bytesRead } = await file.read(buffer, 0, length, offset);
      const bytes = buffer.subarray(0, bytesRead);
      return { data: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
    } finally {
      await file.close();
    }
  }
}

const lngToX = (lng: number, z: number) => Math.floor(((lng + 180) / 360) * 2 ** z);
const latToY = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};

/** Every glyph range (256 code points each) that the labels shown use. */
async function glyphRanges(box: [number, number, number, number]): Promise<number[]> {
  const archive = new PMTiles(new FileSource(mapFile));
  const ranges = new Set<number>([0]); // Basic Latin, digits and punctuation are always needed.
  let tiles = 0;
  for (let z = MIN_VIEW_ZOOM; z <= MAX_ZOOM; z++) {
    for (let x = lngToX(box[0], z); x <= lngToX(box[2], z); x++) {
      for (let y = latToY(box[3], z); y <= latToY(box[1], z); y++) {
        const tile = await archive.getZxy(z, x, y);
        if (!tile) continue;
        tiles++;
        const vt = new VectorTile(new PbfReader(new Uint8Array(tile.data)));
        for (const layer of Object.values(vt.layers)) {
          for (let i = 0; i < layer.length; i++) {
            const properties = layer.feature(i).properties;
            for (const field of TEXT_FIELDS) {
              const value = properties[field];
              if (typeof value !== 'string') continue;
              for (const char of value) ranges.add(Math.floor((char.codePointAt(0) ?? 0) / 256));
            }
          }
        }
      }
    }
  }
  // Arabic is drawn in its joined letter forms (Arabic Presentation Forms A and B), so those ranges are needed too.
  if (ranges.has(0x06) || ranges.has(0x07)) for (const r of [0xfb, 0xfc, 0xfd, 0xfe]) ranges.add(r);
  console.log(`Read ${tiles} tiles for their label text.`);
  return [...ranges].sort((a, b) => a - b);
}

async function download(url: string): Promise<Buffer | null> {
  const response = await fetch(url, { headers: { 'User-Agent': 'PetraCity/0.1 (map build)' } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

async function main() {
  const wanted = process.argv.find((a) => a.startsWith('--build='))?.slice('--build='.length);
  const builds = (await (await fetch(BUILDS_URL)).json()) as Build[];
  const build = wanted ? builds.find((b) => b.key === `${wanted}.pmtiles`) : builds.at(-1);
  if (!build) throw new Error(`No build ${wanted ?? '(latest)'} in ${BUILDS_URL}`);
  const box = districtMapBounds();
  mkdirSync(outDir, { recursive: true });

  // 1. The map: only the district's tiles, straight from the build (range requests).
  const partial = `${mapFile}.part`;
  rmSync(partial, { force: true });
  console.log(`Extracting ${build.key} (basemap ${build.version}) for bbox ${box.join(',')}…`);
  execFileSync(
    pmtilesBin(),
    ['extract', `${BUILD_BASE}${build.key}`, partial, `--bbox=${box.join(',')}`, `--maxzoom=${MAX_ZOOM}`],
    { stdio: 'inherit' },
  );
  renameSync(partial, mapFile);
  const bytes = statSync(mapFile).size;
  const sha256 = createHash('sha256').update(readFileSync(mapFile)).digest('hex');

  // 2. Label fonts: only the glyph ranges the labels use.
  const ranges = await glyphRanges(box);
  const nextFonts = `${fontsDir}.part`;
  rmSync(nextFonts, { recursive: true, force: true });
  const files: string[] = [];
  for (const font of FONTS) {
    mkdirSync(join(nextFonts, font), { recursive: true });
    for (const r of ranges) {
      const name = `${r * 256}-${r * 256 + 255}.pbf`;
      const data = await download(`${FONTS_BASE}${encodeURIComponent(font)}/${name}`);
      if (!data) continue; // The font has no letters in this range.
      writeFileSync(join(nextFonts, font, name), data);
      files.push(`${font}/${name}`);
    }
  }
  rmSync(fontsDir, { recursive: true, force: true });
  renameSync(nextFonts, fontsDir);

  writeFileSync(
    join(outDir, 'map.json'),
    `${JSON.stringify(
      {
        file: 'petra-district.pmtiles',
        bytes,
        sha256,
        bbox: box,
        maxzoom: MAX_ZOOM,
        min_view_zoom: MIN_VIEW_ZOOM,
        source: 'Protomaps basemap daily build (OpenStreetMap data)',
        source_url: `${BUILD_BASE}${build.key}`,
        build: build.key,
        build_uploaded: build.uploaded,
        build_b3sum: build.b3sum,
        basemap_version: build.version,
        license: 'ODbL 1.0 (Produced Work)',
        attribution: '© OpenStreetMap contributors',
        fonts: { source: FONTS_BASE, license: 'SIL Open Font License 1.1 (Noto Sans)', files },
        retrieved_at: new Date().toISOString(),
      },
      null,
      2,
    )}\n`,
  );
  console.log(`Map: ${(bytes / 1e6).toFixed(1)} MB, ${files.length} font files (${ranges.length} ranges).`);
}

await main();
