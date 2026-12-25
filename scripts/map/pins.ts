// pnpm map:pins — draws the district map's pin glyphs from the Lucide icons the app already uses (outline, 2 px:
// BRAND.md), as signed-distance-field (SDF) PNGs at 1x, 2x and 3x in apps/mobile/assets/map-pins/. MapLibre tints an
// SDF image with any colour, so the pins take the theme's token colours at run time and no colour is baked in. Then it
// writes apps/mobile/src/map/pins.generated.ts. Run it after changing PIN_GLYPHS.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { Resvg } from '@resvg/resvg-js';
import { PNG } from 'pngjs';

/** Each pin glyph (used by apps/mobile/src/map/pins.ts) and the Lucide icon it is drawn from. */
const PIN_GLYPHS = {
  landmark: 'landmark',
  village: 'house',
  viewpoint: 'binoculars',
  restaurant: 'utensils',
  accommodation: 'bed-double',
  other: 'map-pin',
  experience: 'ticket',
  guide: 'flag',
  event: 'calendar',
  toilet: 'toilet',
  water: 'droplets',
  first_aid: 'cross',
  atm: 'banknote',
  pharmacy: 'pill',
  transport: 'bus',
  info: 'info',
  sos: 'siren',
  safe: 'mountain',
  // The places around a ride's points (Q342 A, packages/shared/src/map-places.ts), with the glyphs above.
  shop: 'shopping-bag',
  fuel: 'fuel',
  parking: 'square-parking',
  police: 'shield',
  airport: 'plane',
  car: 'car',
} as const;

/** The glyph's size on the map at icon-size 1, in points (the round pin around it is drawn by the map). */
const PIN_GLYPH_PT = 16;

const root = fileURLToPath(new URL('../../', import.meta.url));
const out = join(root, 'apps/mobile/assets/map-pins');

// The Lucide icons of the app's own lucide-react-native, so the map's icons are the same drawings as the app's.
const main = createRequire(join(root, 'apps/mobile/package.json')).resolve('lucide-react-native');
const packageDir = main.slice(0, main.lastIndexOf(`${sep}lucide-react-native${sep}`) + '/lucide-react-native'.length);
const lucideIcons = join(packageDir, 'dist/esm/icons');

type IconNode = [string, Record<string, string>][];

/** An icon's drawing ([tag, attributes] pairs), read from its module without running React Native. */
function iconNode(name: string): IconNode {
  const source = readFileSync(join(lucideIcons, `${name}.mjs`), 'utf8');
  const match = /const __iconData = (\{[\s\S]*?\n\});/.exec(source);
  if (!match?.[1]) throw new Error(`Lucide icon ${name}: no drawing found`);
  // A plain object literal of strings and arrays (Lucide's build output), read in an empty context.
  const data = runInNewContext(`(${match[1]})`, {}, { timeout: 1000 }) as { node?: IconNode };
  if (!Array.isArray(data.node)) throw new Error(`Lucide icon ${name}: no drawing found`);
  return data.node;
}

const escapeAttr = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/**
 * Lucide's 24-unit drawing, white on transparent, with a margin around it. The stroke is 3 units so that at
 * PIN_GLYPH_PT (16 pt) it is 2 pt wide, the brand's 2 px stroke.
 */
function svgOf(node: IconNode, margin: number): string {
  const body = node
    .map(([tag, attrs]) => {
      const list = Object.entries(attrs)
        .filter(([key]) => key !== 'key')
        .map(([key, value]) => `${key}="${escapeAttr(value)}"`)
        .join(' ');
      return `<${tag} ${list}/>`;
    })
    .join('');
  const size = 24 + margin * 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-margin} ${-margin} ${size} ${size}" fill="none" ` +
    `stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
  );
}

/** One-dimensional squared Euclidean distance transform (Felzenszwalb and Huttenlocher), in place. */
function edt1d(f: Float64Array, n: number, d: Float64Array, v: Uint16Array, z: Float64Array) {
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  let k = 0;
  for (let q = 1; q < n; q++) {
    let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    while (s <= z[k]!) {
      k--;
      s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1]! < q) k++;
    d[q] = (q - v[k]!) * (q - v[k]!) + f[v[k]!]!;
  }
}

/** Two-dimensional squared distance transform of a grid, in place. */
function edt(grid: Float64Array, width: number, height: number) {
  const n = Math.max(width, height);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Uint16Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) f[y] = grid[y * width + x]!;
    edt1d(f, height, d, v, z);
    for (let y = 0; y < height; y++) grid[y * width + x] = d[y]!;
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) f[x] = grid[y * width + x]!;
    edt1d(f, width, d, v, z);
    for (let x = 0; x < width; x++) grid[y * width + x] = d[x]!;
  }
}

/** Distance falloff in image pixels, and where the edge sits: MapLibre reads an SDF image's edge at 192/255. */
const RADIUS = 8;
const CUTOFF = 0.25;
/** "Very far" for the distance transform: a large finite number, because Infinity minus Infinity is not a number. */
const FAR = 1e20;

/** The SDF of a coverage mask (0–1 per pixel, anti-aliased), as alpha 0–255 (the TinySDF method). */
function sdfOf(alpha: Float64Array, width: number, height: number): Uint8Array {
  const outer = new Float64Array(width * height);
  const inner = new Float64Array(width * height);
  for (let i = 0; i < alpha.length; i++) {
    const a = alpha[i]!;
    if (a >= 1) {
      outer[i] = 0;
      inner[i] = FAR;
    } else if (a <= 0) {
      outer[i] = FAR;
      inner[i] = 0;
    } else {
      const d = 0.5 - a;
      outer[i] = d > 0 ? d * d : 0;
      inner[i] = d < 0 ? d * d : 0;
    }
  }
  edt(outer, width, height);
  edt(inner, width, height);
  const result = new Uint8Array(width * height);
  for (let i = 0; i < result.length; i++) {
    const distance = Math.sqrt(outer[i]!) - Math.sqrt(inner[i]!);
    result[i] = Math.max(0, Math.min(255, Math.round(255 - 255 * (distance / RADIUS + CUTOFF))));
  }
  return result;
}

/** The glyph at a pixel density: PIN_GLYPH_PT points plus a 2-point margin on each side for the edge's smoothing. */
function drawGlyph(name: string, scale: number): Buffer {
  const marginPt = 2;
  const size = (PIN_GLYPH_PT + marginPt * 2) * scale;
  const margin = (marginPt * 24) / PIN_GLYPH_PT;
  const rendered = new Resvg(svgOf(iconNode(name), margin), { fitTo: { mode: 'width', value: size } }).render();
  const { width, height, pixels } = rendered;
  const alpha = new Float64Array(width * height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = pixels[i * 4 + 3]! / 255;
  const field = sdfOf(alpha, width, height);
  const png = new PNG({ width, height });
  for (let i = 0; i < field.length; i++) {
    png.data[i * 4] = 255;
    png.data[i * 4 + 1] = 255;
    png.data[i * 4 + 2] = 255;
    png.data[i * 4 + 3] = field[i]!;
  }
  return PNG.sync.write(png);
}

mkdirSync(out, { recursive: true });
for (const file of readdirSync(out)) if (file.endsWith('.png')) rmSync(join(out, file));

const imports: string[] = [];
const entries: string[] = [];
for (const [glyph, icon] of Object.entries(PIN_GLYPHS)) {
  const file = glyph.replace(/_/g, '-');
  writeFileSync(join(out, `${file}.png`), drawGlyph(icon, 1));
  writeFileSync(join(out, `${file}@2x.png`), drawGlyph(icon, 2));
  writeFileSync(join(out, `${file}@3x.png`), drawGlyph(icon, 3));
  const id = `pin${glyph.replace(/(^|_)([a-z])/g, (_m, _s, c: string) => c.toUpperCase())}`;
  imports.push(`import ${id} from '../../assets/map-pins/${file}.png';`);
  entries.push(`  ${glyph}: { source: ${id}, sdf: true },`);
}

writeFileSync(
  join(root, 'apps/mobile/src/map/pins.generated.ts'),
  `// Generated by scripts/map/pins.ts (pnpm map:pins). Do not edit.
${imports.join('\n')}

export type PinGlyph = ${Object.keys(PIN_GLYPHS)
    .map((g) => `'${g}'`)
    .join(' | ')};

/** Each pin glyph as an SDF image: the map tints it with the theme's colours. */
export const PIN_IMAGES: Record<PinGlyph, { source: number; sdf: true }> = {
${entries.join('\n')}
};
`,
);
console.log(`Drew ${entries.length} pin glyphs into ${out}`);
