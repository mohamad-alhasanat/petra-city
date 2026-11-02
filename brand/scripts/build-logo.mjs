#!/usr/bin/env node
// Builds the final Petra City logo (Concept 2A "Treasury", chosen by Mohamad on 2026-11-02):
// - brand/logo/*.svg            marks, lockups (wordmark outlined from Cinzel Bold), icon sources
// - brand/logo/export/**.png     iOS, Android and Expo icon sizes
// - brand/logo/preview.html      everything on one page
// Colors come from brand/tokens.json. The mark is drawn on a 512 x 512 grid.
// Usage: node brand/scripts/build-logo.mjs

import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import opentype from 'opentype.js';
import { PNG } from 'pngjs';

const brandDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(brandDir, 'logo');
const tokens = JSON.parse(readFileSync(join(brandDir, 'tokens.json'), 'utf8'));
const color = (name) => {
  const c = tokens.color[name];
  if (!c) throw new Error(`Unknown color "${name}" in tokens.json`);
  return c.value;
};

const COLORS = {
  sand: color('sand'),
  red: color('red'),
  dark: color('dark'),
  white: color('white'),
  black: color('black'),
  light: color('gray-50'),
};
/** Icon background. Mohamad: never red. */
const ICON_BG = COLORS.dark;

// ---------- Mark geometry ----------

/** P and C as Roman capitals echoing Cinzel, centred on (256.5, 257). The C opens to the right. */
function monogram(cColor, pColor) {
  return `<g transform="translate(-19 0)">
    <path fill="none" stroke="${cColor}" stroke-width="30" d="M399.6 178.7A104 104 0 1 0 399.6 333.3"/>
    <path fill="none" stroke="${pColor}" stroke-width="30" d="M168 132V380M168 147h52a58 58 0 0 1 0 116h-52"/>
    <path fill="${pColor}" d="M136 366h64v16h-64zM140 132h28v16h-28z"/>
  </g>`;
}

/**
 * Solid silhouette of the upper storey of Al-Khazneh (the Treasury): the tholos with its conical roof
 * and urn, between two halves of a broken pediment. The column gaps are real holes (even-odd), so the
 * mark also works as a single-colour silhouette. Drawn in a 300 x 170 box.
 */
function treasury(fill) {
  return `<g fill="${fill}">
    <rect x="0" y="150" width="300" height="20"/>
    <path d="M10 150V88L82 60V150Z"/>
    <path d="M290 150V88L218 60V150Z"/>
    <path fill-rule="evenodd" d="M110 72H190V150H110ZM127 86V142H134V86ZM166 86V142H173V86Z"/>
    <path d="M102 72H198L150 32Z"/>
    <rect x="142" y="6" width="16" height="28" rx="7"/>
  </g>`;
}

/** The full mark (Treasury above the monogram) in the 512 grid. */
function mark({ main, alt }) {
  return `<g transform="translate(121 62) scale(0.9)">${treasury(main)}</g>
  <g transform="translate(256 340) scale(0.74) translate(-256.5 -257)">${monogram(main, alt)}</g>`;
}

const INKS = {
  dark: { main: COLORS.sand, alt: COLORS.white, text: COLORS.white }, // on black / #1b1d26
  light: { main: COLORS.red, alt: COLORS.dark, text: COLORS.dark }, // on white / gray-50
  monoWhite: { main: COLORS.white, alt: COLORS.white, text: COLORS.white },
  monoBlack: { main: COLORS.black, alt: COLORS.black, text: COLORS.black },
};

// ---------- Helpers ----------

const svgDoc = (inner, w, h, viewBox = `0 0 ${w} ${h}`) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${w}" height="${h}">${inner}</svg>\n`;

/** Tight bounding box of rendered SVG content, measured by resvg. */
function bbox(svg) {
  const box = new Resvg(svg).getBBox();
  if (!box) throw new Error('Empty SVG');
  return { x: box.x, y: box.y, width: box.width, height: box.height };
}

function renderPng(svg, size, { opaque = false } = {}) {
  const rendered = new Resvg(svg, { fitTo: { mode: 'width', value: size }, background: opaque ? ICON_BG : undefined })
    .render()
    .asPng();
  if (!opaque) return rendered;
  // Opaque icons (iOS, store) are re-encoded as RGB: the App Store rejects icons with an alpha channel.
  const decoded = PNG.sync.read(rendered);
  return PNG.sync.write(decoded, { colorType: 2, inputHasAlpha: true });
}

// Wordmark: "Petra City" in Cinzel Bold (its lowercase are small capitals), converted to outlines.
const fontBuffer = readFileSync(join(brandDir, 'fonts', 'Cinzel-Bold.ttf'));
const font = opentype.parse(
  fontBuffer.buffer.slice(fontBuffer.byteOffset, fontBuffer.byteOffset + fontBuffer.byteLength),
);
function wordmark(fill, fontSize) {
  const path = font.getPath('Petra City', 0, 0, fontSize, { letterSpacing: 0.08 });
  const box = path.getBoundingBox();
  return {
    d: path.toPathData(2),
    box: { x: box.x1, y: box.y1, width: box.x2 - box.x1, height: box.y2 - box.y1 },
    fill,
  };
}

// ---------- Build ----------

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const write = (rel, content) => {
  const file = join(outDir, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  return file;
};

// 1. Marks, cropped to their content with a small margin.
const markSvg = (ink) => svgDoc(mark(ink), 512, 512);
const markBox = bbox(markSvg(INKS.dark));
const pad = 8;
const markView = `${markBox.x - pad} ${markBox.y - pad} ${markBox.width + 2 * pad} ${markBox.height + 2 * pad}`;
const markW = Math.round(markBox.width + 2 * pad);
const markH = Math.round(markBox.height + 2 * pad);
for (const [name, ink] of Object.entries({
  'mark-dark.svg': INKS.dark,
  'mark-light.svg': INKS.light,
  'mark-mono-white.svg': INKS.monoWhite,
  'mark-mono-black.svg': INKS.monoBlack,
})) {
  write(name, svgDoc(mark(ink), markW, markH, markView));
}

// 2. Lockups. Horizontal: wordmark cap height about 30% of the mark height. Stacked: centred under the mark.
function horizontalLockup(ink) {
  const fontSize = markBox.height * 0.5;
  const word = wordmark(ink.text, fontSize);
  const gap = markBox.height * 0.22;
  const height = markBox.height;
  const wordX = markBox.width + gap - word.box.x;
  const wordY = height / 2 - (word.box.y + word.box.height / 2);
  const width = markBox.width + gap + word.box.width;
  const inner = `<g transform="translate(${-markBox.x} ${-markBox.y})">${mark(ink)}</g>
  <path fill="${ink.text}" transform="translate(${wordX.toFixed(2)} ${wordY.toFixed(2)})" d="${word.d}"/>`;
  return svgDoc(inner, Math.round(width), Math.round(height), `0 0 ${width.toFixed(2)} ${height.toFixed(2)}`);
}
function stackedLockup(ink) {
  const fontSize = markBox.height * 0.26;
  const word = wordmark(ink.text, fontSize);
  const gap = markBox.height * 0.12;
  const width = Math.max(markBox.width, word.box.width);
  const height = markBox.height + gap + word.box.height;
  const markX = (width - markBox.width) / 2 - markBox.x;
  const wordX = (width - word.box.width) / 2 - word.box.x;
  const wordY = markBox.height + gap - word.box.y;
  const inner = `<g transform="translate(${markX.toFixed(2)} ${-markBox.y})">${mark(ink)}</g>
  <path fill="${ink.text}" transform="translate(${wordX.toFixed(2)} ${wordY.toFixed(2)})" d="${word.d}"/>`;
  return svgDoc(inner, Math.round(width), Math.round(height), `0 0 ${width.toFixed(2)} ${height.toFixed(2)}`);
}
write('lockup-horizontal-dark.svg', horizontalLockup(INKS.dark));
write('lockup-horizontal-light.svg', horizontalLockup(INKS.light));
write('lockup-stacked-dark.svg', stackedLockup(INKS.dark));
write('lockup-stacked-light.svg', stackedLockup(INKS.light));

// 3. Icon sources (1024 x 1024).
// iOS and store icons: full-bleed dark square, mark at 70% (the OS rounds the corners).
// Android adaptive foreground/monochrome: transparent, mark at 60% so it stays inside the 66% safe circle.
const placed = (ink, scale) => {
  const s = (1024 * scale) / 512;
  const offset = (1024 - 1024 * scale) / 2;
  return `<g transform="translate(${offset} ${offset}) scale(${s})">${mark(ink)}</g>`;
};
const iconSvg = svgDoc(`<rect width="1024" height="1024" fill="${ICON_BG}"/>${placed(INKS.dark, 0.7)}`, 1024, 1024);
const foregroundSvg = svgDoc(placed(INKS.dark, 0.6), 1024, 1024);
const monochromeSvg = svgDoc(placed(INKS.monoWhite, 0.6), 1024, 1024);
const splashIconSvg = svgDoc(placed(INKS.dark, 0.9), 1024, 1024);
write('icon.svg', iconSvg);
write('icon-android-foreground.svg', foregroundSvg);
write('icon-android-monochrome.svg', monochromeSvg);
write('splash-icon.svg', splashIconSvg);

// 4. PNG exports.
const exported = [];
const png = (rel, svg, size, opts) => {
  write(`export/${rel}`, renderPng(svg, size, opts));
  exported.push({ file: `export/${rel}`, size });
};
// iOS (all icon sizes Xcode uses; the 1024 App Store icon must be opaque).
for (const size of [20, 29, 40, 58, 60, 76, 80, 87, 120, 152, 167, 180, 1024]) {
  png(`ios/icon-${size}.png`, iconSvg, size, { opaque: true });
}
// Android legacy launcher icons (pre-API 26): rounded square and round versions.
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const roundedSquare = svgDoc(
  `<defs><clipPath id="r"><rect width="1024" height="1024" rx="180"/></clipPath></defs><g clip-path="url(#r)"><rect width="1024" height="1024" fill="${ICON_BG}"/>${placed(INKS.dark, 0.66)}</g>`,
  1024,
  1024,
);
const roundIcon = svgDoc(`<circle cx="512" cy="512" r="512" fill="${ICON_BG}"/>${placed(INKS.dark, 0.62)}`, 1024, 1024);
for (const [density, factor] of Object.entries(densities)) {
  png(`android/mipmap-${density}/ic_launcher.png`, roundedSquare, 48 * factor);
  png(`android/mipmap-${density}/ic_launcher_round.png`, roundIcon, 48 * factor);
  png(`android/mipmap-${density}/ic_launcher_foreground.png`, foregroundSvg, 108 * factor);
  png(`android/mipmap-${density}/ic_launcher_monochrome.png`, monochromeSvg, 108 * factor);
}
png('android/play-store-512.png', iconSvg, 512, { opaque: true });
// Expo sources (app.json): icon, adaptive icon foreground + monochrome, splash icon.
png('expo/icon.png', iconSvg, 1024, { opaque: true });
png('expo/adaptive-icon.png', foregroundSvg, 1024);
png('expo/monochrome-icon.png', monochromeSvg, 1024);
png('expo/splash-icon.png', splashIconSvg, 1024);

write(
  'export/README.md',
  `# Petra City icon exports

Generated by \`node brand/scripts/build-logo.mjs\` from the final logo (Concept 2A, chosen 2026-11-02). Do not edit by hand.

- \`ios/\`: icon-20 … icon-1024 (opaque, background ${ICON_BG}).
- \`android/mipmap-*/\`: ic_launcher (rounded square), ic_launcher_round, ic_launcher_foreground and
  ic_launcher_monochrome (adaptive icon layers, 108 dp). Adaptive icon background colour: ${ICON_BG}.
- \`android/play-store-512.png\`: Google Play listing icon.
- \`expo/\`: sources for app.json (\`icon\`, \`android.adaptiveIcon.foregroundImage\` with
  \`backgroundColor: "${ICON_BG}"\`, \`android.adaptiveIcon.monochromeImage\`, and the splash screen image).
`,
);

// 5. Preview page.
const img = (rel, w, extra = '') => `<img src="${rel}" width="${w}" alt="" ${extra}>`;
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Petra City Logo</title>
<style>
  /* Generated by brand/scripts/build-logo.mjs. Do not edit by hand. */
  * { box-sizing: border-box; }
  body { margin: 0; background: #0d0d0e; color: #f2f2f2; font: 400 15px/1.6 system-ui, sans-serif; }
  main { max-width: 1120px; margin: 0 auto; padding: 48px 16px 96px; }
  h1 { font-size: 30px; margin: 0 0 8px; } h2 { font-size: 18px; margin: 40px 0 12px; }
  p { color: #a6a6a6; max-width: 760px; }
  .row { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; }
  .tile { border-radius: 16px; padding: 28px; border: 1px solid rgba(255,255,255,0.1); display: flex; align-items: center; justify-content: center; }
  .dark { background: ${COLORS.black}; } .light { background: ${COLORS.light}; } .panel { background: #161618; }
  .ios { border-radius: 22.4%; } .round { border-radius: 50%; }
  code { font-size: 13px; }
</style>
</head>
<body>
<main>
  <h1>Petra City logo · final (2A · Treasury)</h1>
  <p>Chosen by Mohamad on 2026-11-02. The wordmark is outlined from Cinzel Bold, so the files do not need the font. Icon background ${ICON_BG}, never red. No "by SIQ".</p>
  <h2>Lockups</h2>
  <div class="row">
    <div class="tile dark">${img('lockup-horizontal-dark.svg', 380)}</div>
    <div class="tile light">${img('lockup-horizontal-light.svg', 380)}</div>
    <div class="tile dark">${img('lockup-stacked-dark.svg', 200)}</div>
    <div class="tile light">${img('lockup-stacked-light.svg', 200)}</div>
  </div>
  <h2>Marks</h2>
  <div class="row">
    <div class="tile dark">${img('mark-dark.svg', 96)}</div>
    <div class="tile light">${img('mark-light.svg', 96)}</div>
    <div class="tile panel">${img('mark-mono-white.svg', 96)}</div>
    <div class="tile light">${img('mark-mono-black.svg', 96)}</div>
  </div>
  <h2>App icons (rendered PNGs)</h2>
  <div class="row">
    <div class="tile panel">${img('export/ios/icon-1024.png', 220, 'class="ios"')}</div>
    <div class="tile panel">${img('export/ios/icon-180.png', 90, 'class="ios"')}${img('export/ios/icon-120.png', 60, 'class="ios" style="margin-left:16px"')}${img('export/android/mipmap-mdpi/ic_launcher.png', 48, 'style="margin-left:16px"')}${img('export/android/mipmap-mdpi/ic_launcher_round.png', 48, 'style="margin-left:16px"')}</div>
    <div class="tile light">${img('export/android/mipmap-mdpi/ic_launcher.png', 48)}${img('export/ios/icon-60.png', 48, 'class="ios" style="margin-left:16px"')}</div>
    <div class="tile panel" style="background:${ICON_BG}">${img('export/expo/adaptive-icon.png', 160, 'class="round"')}</div>
    <div class="tile panel">${img('export/expo/monochrome-icon.png', 160, 'class="round" style="background:#3a3d4a"')}</div>
  </div>
  <p>${exported.length} PNG files in <code>brand/logo/export/</code> (see its README).</p>
</main>
</body>
</html>
`;
write('preview.html', html);

// 6. The mobile app uses these files from its own assets folder (referenced by app.json).
const mobileAssets = join(brandDir, '..', 'apps', 'mobile', 'assets');
mkdirSync(join(mobileAssets, 'fonts'), { recursive: true });
for (const file of ['icon.png', 'adaptive-icon.png', 'monochrome-icon.png', 'splash-icon.png']) {
  copyFileSync(join(outDir, 'export', 'expo', file), join(mobileAssets, file));
}
for (const file of ['Cinzel-Bold.ttf', 'Arimo-Regular.ttf', 'Arimo-SemiBold.ttf']) {
  copyFileSync(join(brandDir, 'fonts', file), join(mobileAssets, 'fonts', file));
}
console.log(`Final logo: ${exported.length} PNGs, SVG marks, lockups and icons in brand/logo/`);
