// pnpm map:jordan — cuts our street map of Jordan (Stage H; Mohamad, 2026-12-24, Q330 A): for drivers' meeting and
// drop-off points outside the district, on the driver's point picker and on a listing's or booking's own maps, read
// online from our hosting. Inside the district the app keeps its own map, offline (CLAUDE.md → Architecture).
//
// Writes data/map-jordan/:
// - jordan-<build>.pmtiles: the tiles of Jordan only (clipped to data/boundary/jordan.geojson), from the same Protomaps
//   build family as the district map (data/map/map.json: same basemap version, so the same look);
// - fonts/<font>/<range>.pbf: the label fonts its labels use, named as the app names them ("noto-sans-medium");
// - .htaccess: the files never change (a new build gets a new name);
// - map.json: its provenance, and packages/shared/src/jordan-map.generated.ts: its file name and zoom levels.
// The map and fonts stay out of main (about 51 MB, and made again by this script): pnpm deploy:prepare puts them in the
// deploy build, which copies them to our hosting next to the content, in <content>/map/ (docs/HOSTING.md → The street
// map of Jordan). --local copies them into the local API's content folder (apps/api/.data/public/content/map/), for
// testing on the emulator and the local dashboard.
//
// Source: the Protomaps daily build of OpenStreetMap (an ODbL Produced Work; credit "© OpenStreetMap contributors"),
// downloaded by range requests, never the whole planet file. Label fonts: Noto Sans from protomaps/basemaps-assets (OFL).
// Needs the pmtiles tool, as pnpm map:build.
//
// Usage: node scripts/map/jordan.ts [--build=YYYYMMDD] [--maxzoom=15] [--local]

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import type { FileHandle } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { PMTiles } from 'pmtiles';
import type { RangeResponse, Source } from 'pmtiles';
import { JORDAN_BOUNDS } from '../../packages/shared/src/jordan-check.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = join(root, 'data', 'map-jordan');
const fontsDir = join(outDir, 'fonts');
const regionFile = join(root, 'data', 'boundary', 'jordan.geojson');
const localContent = join(root, 'apps', 'api', '.data', 'public', 'content', 'map');

const BUILDS_URL = 'https://build-metadata.protomaps.dev/builds.json';
const BUILD_BASE = 'https://build.protomaps.com/';
const FONTS_BASE = 'https://raw.githubusercontent.com/protomaps/basemaps-assets/main/fonts/';
const USER_AGENT = 'PetraCity/0.1 (map build)';
/** The fonts the Protomaps style uses for labels. */
const FONTS = ['Noto Sans Regular', 'Noto Sans Medium', 'Noto Sans Italic'];
/** The farthest out the map of Jordan is shown: the whole country on a phone. */
const MIN_VIEW_ZOOM = 6;
/** The feature fields the English style shows as text (from @protomaps/basemaps, lang en), as scripts/map/build.ts. */
const TEXT_FIELDS = ['name', 'name:en', 'name2', 'name3', 'ref', 'ref:en', 'shield_text', 'addr_housenumber'];
const HTACCESS = `# Written by scripts/map/jordan.ts. These files never change: a new build gets a new name.
Options -Indexes
<IfModule mod_headers.c>
  Header set Cache-Control "public, max-age=31536000, immutable"
</IfModule>
`;

interface Build {
  key: string;
  size: number;
  b3sum: string;
  uploaded: string;
  version: string;
}

/** As the app names a font on the phone ("Noto Sans Medium" → "noto-sans-medium"), so no address needs escaping. */
const slug = (font: string) => font.toLowerCase().replace(/[^a-z0-9]+/g, '-');

function pmtilesBin(): string {
  if (process.env.PMTILES_BIN) return process.env.PMTILES_BIN;
  const local = join(process.env.LOCALAPPDATA ?? '', 'petra-city', 'tools', 'go-pmtiles', 'pmtiles.exe');
  return existsSync(local) ? local : 'pmtiles';
}

/** Reads the local map file for the pmtiles library, through one open handle. */
class FileSource implements Source {
  readonly path: string;
  private handle: Promise<FileHandle> | null = null;
  constructor(path: string) {
    this.path = path;
  }
  getKey() {
    return this.path;
  }
  async getBytes(offset: number, length: number): Promise<RangeResponse> {
    this.handle ??= open(this.path, 'r');
    const file = await this.handle;
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await file.read(buffer, 0, length, offset);
    const bytes = buffer.subarray(0, bytesRead);
    return { data: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  }
  async close() {
    if (this.handle) await (await this.handle).close();
  }
}

const lngToX = (lng: number, z: number) => Math.floor(((lng + 180) / 360) * 2 ** z);
const latToY = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};

/** Every glyph range (256 code points each) that the labels of the map's tiles use, from MIN_VIEW_ZOOM. */
async function glyphRanges(mapFile: string, maxZoom: number): Promise<number[]> {
  const source = new FileSource(mapFile);
  const archive = new PMTiles(source);
  const [w, s, e, n] = JORDAN_BOUNDS;
  const ranges = new Set<number>([0]); // Basic Latin, digits and punctuation are always needed.
  let tiles = 0;
  try {
    for (let z = MIN_VIEW_ZOOM; z <= maxZoom; z++) {
      for (let x = lngToX(w, z); x <= lngToX(e, z); x++) {
        for (let y = latToY(n, z); y <= latToY(s, z); y++) {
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
      console.log(`  zoom ${z}: ${tiles} tiles read so far`);
    }
  } finally {
    await source.close();
  }
  // Arabic is drawn in its joined letter forms (Arabic Presentation Forms A and B), so those ranges are needed too.
  if (ranges.has(0x06) || ranges.has(0x07)) for (const r of [0xfb, 0xfc, 0xfd, 0xfe]) ranges.add(r);
  return [...ranges].sort((a, b) => a - b);
}

async function download(url: string): Promise<Buffer | null> {
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

async function main() {
  const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const maxZoom = Number(arg('maxzoom') ?? 15);
  if (!Number.isInteger(maxZoom) || maxZoom < MIN_VIEW_ZOOM || maxZoom > 15) throw new Error('--maxzoom: 6 to 15');
  const district = JSON.parse(readFileSync(join(root, 'data', 'map', 'map.json'), 'utf8')) as {
    basemap_version: string;
  };
  const builds = (await (await fetch(BUILDS_URL, { headers: { 'User-Agent': USER_AGENT } })).json()) as Build[];
  const wanted = arg('build');
  // The latest build of the district map's basemap version: the same layers, so the district's look applies as it is.
  const build = wanted
    ? builds.find((b) => b.key === `${wanted}.pmtiles`)
    : builds.filter((b) => b.version === district.basemap_version).at(-1);
  if (!build) throw new Error(`No build ${wanted ?? `of basemap ${district.basemap_version}`} in ${BUILDS_URL}`);
  if (build.version !== district.basemap_version) {
    throw new Error(`Build ${build.key} is basemap ${build.version}; the district map is ${district.basemap_version}.`);
  }
  const name = `jordan-${build.key.replace('.pmtiles', '')}.pmtiles`;
  const mapFile = join(outDir, name);
  mkdirSync(outDir, { recursive: true });

  // 1. The map: only Jordan's tiles, straight from the build (range requests).
  if (!existsSync(mapFile)) {
    const partial = `${mapFile}.part`;
    rmSync(partial, { force: true });
    console.log(`Extracting ${build.key} (basemap ${build.version}) for Jordan, up to zoom ${maxZoom}…`);
    execFileSync(
      pmtilesBin(),
      ['extract', `${BUILD_BASE}${build.key}`, partial, `--region=${regionFile}`, `--maxzoom=${maxZoom}`],
      { stdio: 'inherit' },
    );
    renameSync(partial, mapFile);
  } else {
    console.log(`${name} is there already: reading it again for its fonts.`);
  }
  const bytes = statSync(mapFile).size;
  const sha256 = createHash('sha256').update(readFileSync(mapFile)).digest('hex');

  // 2. Label fonts: only the glyph ranges the labels use.
  console.log('Reading the labels for their letters…');
  const ranges = await glyphRanges(mapFile, maxZoom);
  const nextFonts = `${fontsDir}.part`;
  rmSync(nextFonts, { recursive: true, force: true });
  const files: string[] = [];
  for (const font of FONTS) {
    mkdirSync(join(nextFonts, slug(font)), { recursive: true });
    for (const r of ranges) {
      const file = `${r * 256}-${r * 256 + 255}.pbf`;
      const data = await download(`${FONTS_BASE}${encodeURIComponent(font)}/${file}`);
      if (!data) continue; // The font has no letters in this range.
      writeFileSync(join(nextFonts, slug(font), file), data);
      files.push(`${slug(font)}/${file}`);
    }
  }
  rmSync(fontsDir, { recursive: true, force: true });
  renameSync(nextFonts, fontsDir);
  writeFileSync(join(outDir, '.htaccess'), HTACCESS);

  writeFileSync(
    join(outDir, 'map.json'),
    `${JSON.stringify(
      {
        file: name,
        bytes,
        sha256,
        region: 'data/boundary/jordan.geojson',
        bbox: JORDAN_BOUNDS,
        maxzoom: maxZoom,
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
  writeFileSync(
    join(root, 'packages', 'shared', 'src', 'jordan-map.generated.ts'),
    `// Generated by scripts/map/jordan.ts (pnpm map:jordan) from data/map-jordan/map.json. Do not edit.
/**
 * Our street map of Jordan (Stage H, Q330 A), on our hosting next to the content, in <content>/map/ with its label
 * fonts in <content>/map/fonts/. Read online, only by the driver's point picker and a listing's or booking's own maps.
 */
export const JORDAN_MAP = {
  file: '${name}',
  build: '${build.key}',
  minViewZoom: ${MIN_VIEW_ZOOM},
  maxZoom: ${maxZoom},
} as const;
`,
  );
  console.log(`Map: ${name}, ${(bytes / 1e6).toFixed(1)} MB; ${files.length} font files (${ranges.length} ranges).`);

  // 3. For local testing: the local API serves its content folder at /content/.
  if (process.argv.includes('--local')) {
    mkdirSync(localContent, { recursive: true });
    cpSync(mapFile, join(localContent, name));
    cpSync(fontsDir, join(localContent, 'fonts'), { recursive: true });
    console.log(`Copied into ${localContent}`);
  }
}

await main();
