#!/usr/bin/env node
// Builds the Petra City logo options from one geometry source:
// - brand/logo-concepts/<option>/mark-dark.svg, mark-light.svg, icon-1024.svg
// - brand/logo-concepts/preview.html (lockups, app icons at 1024 and 48 px, splash screens)
// Colors come from brand/tokens.json. Marks are drawn on a 512 x 512 grid.
//
// History: round 1 (2026-11-02) offered Gate, Monogram and Strata; Mohamad chose the Monogram,
// asked for no red icon background, and for a Petra element. This is revision round 1 of 2.
// Usage: node brand/scripts/build-logos.mjs

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const brandDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(brandDir, 'logo-concepts');
const tokens = JSON.parse(readFileSync(join(brandDir, 'tokens.json'), 'utf8'));
const color = (name) => {
  const c = tokens.color[name];
  if (!c) throw new Error(`Unknown color "${name}" in tokens.json`);
  return c.value;
};

// Color sets a mark can use, per theme.
const ink = {
  dark: {
    main: color('sand'),
    alt: color('white'),
    bg: color('black'),
    text: color('white'),
    muted: color('gray-400'),
  },
  light: {
    main: color('red'),
    alt: color('dark'),
    bg: color('gray-50'),
    text: color('dark'),
    muted: color('gray-500'),
  },
};
const ICON_BG = color('dark'); // Mohamad: no red icon background.

// ---------- Shared geometry ----------

/**
 * The P C monogram, centred on (256.5, 257) in the 512 grid.
 * P and C as Roman capitals echoing Cinzel; the C opens to the right.
 */
function monogram({ c: cColor, p: pColor, stroke = 30 }) {
  const r = 58 - (stroke - 30) / 2;
  return `
    <g transform="translate(-19 0)">
      <path fill="none" stroke="${cColor}" stroke-width="${stroke}" d="M399.6 178.7A104 104 0 1 0 399.6 333.3"/>
      <path fill="none" stroke="${pColor}" stroke-width="${stroke}" d="M168 132V380M168 ${132 + stroke / 2}h52a${r} ${r} 0 0 1 0 ${2 * r}h-52"/>
      <path fill="${pColor}" d="M136 366h64v16h-64zM140 132h28v16h-28z"/>
    </g>`;
}

/** Fit the monogram into a box: centre (cx, cy), uniform scale. */
const placeMonogram = (inner, cx, cy, scale) =>
  `<g transform="translate(${cx} ${cy}) scale(${scale}) translate(-256.5 -257)">${inner}</g>`;

/**
 * A solid, simplified silhouette of the upper storey of Al-Khazneh (the Treasury):
 * the tholos with its conical roof and urn, between two halves of a broken pediment.
 * Solid shapes, not line art, so it stays distinct from the PDTRA logo. Drawn in a 300 x 170 box.
 */
function treasury(fill, cut) {
  return `
    <rect x="0" y="150" width="300" height="20" fill="${fill}"/>
    <path fill="${fill}" d="M10 150V88L82 60V150Z"/>
    <path fill="${fill}" d="M290 150V88L218 60V150Z"/>
    <rect x="110" y="72" width="80" height="78" fill="${fill}"/>
    <path fill="${fill}" d="M102 72H198L150 32Z"/>
    <rect x="142" y="6" width="16" height="28" rx="7" fill="${fill}"/>
    <rect x="127" y="86" width="7" height="56" fill="${cut}"/>
    <rect x="166" y="86" width="7" height="56" fill="${cut}"/>`;
}

// ---------- Options ----------

const options = [
  {
    id: 'concept-2-monogram',
    name: '2 · Monogram',
    idea: 'The round 1 monogram on a dark icon background instead of red. Shown for comparison: it has no Petra element yet.',
    mark: (c) => monogram({ c: c.main, p: c.alt }),
  },
  {
    id: 'concept-2a-treasury',
    name: '2A · Treasury',
    idea: 'The monogram under a solid silhouette of the Treasury (Al-Khazneh) upper storey: tholos, urn and broken pediment. The most recognisable Petra symbol, drawn as solid shapes in sand, not red line art.',
    mark: (c) => `
      <g transform="translate(121 62) scale(0.9)">${treasury(c.main, c.bg)}</g>
      ${placeMonogram(monogram({ c: c.main, p: c.alt }), 256, 340, 0.74)}`,
  },
  {
    id: 'concept-2b-facade',
    name: '2B · Facade',
    idea: 'The monogram carved into a rock-cut facade with a stepped crow-step crown, like the tombs along the Street of Facades. Letters are cut out of the stone, so the mark is one solid shape.',
    mark: (c) => `
      <path fill="${c.main}" d="M104 438V184h30v-30h30v-30h36V94h112v30h36v30h30v30h30v254Z"/>
      ${placeMonogram(monogram({ c: c.bg, p: c.bg, stroke: 40 }), 256, 312, 0.72)}`,
  },
];

const svg = (inner, size = 512) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${inner}</svg>`;

// App icon: full-bleed square; the mark fills the central 60% so it survives Android's adaptive-icon mask.
const icon = (option) =>
  svg(
    `<rect width="1024" height="1024" fill="${ICON_BG}"/><g transform="translate(204.8 204.8) scale(1.2)">${option.mark({ ...ink.dark, bg: ICON_BG })}</g>`,
    1024,
  );

// Round 1 concepts that were not chosen are kept in git history only.
for (const old of ['concept-1-gate', 'concept-3-strata']) rmSync(join(outDir, old), { recursive: true, force: true });

for (const option of options) {
  const dir = join(outDir, option.id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'mark-dark.svg'), `${svg(option.mark(ink.dark))}\n`);
  writeFileSync(join(dir, 'mark-light.svg'), `${svg(option.mark(ink.light))}\n`);
  writeFileSync(join(dir, 'icon-1024.svg'), `${icon(option)}\n`);
}

// ---------- Preview page ----------
const inline = (inner, px, label) =>
  `<svg viewBox="0 0 512 512" width="${px}" height="${px}" role="img" aria-label="${label}">${inner}</svg>`;
const inlineIcon = (option, px, radius) =>
  `<div class="icon" style="width:${px}px;height:${px}px;border-radius:${radius}">${icon(option).replace('<svg ', `<svg role="img" aria-label="${option.name} app icon" style="width:100%;height:100%;display:block" `)}</div>`;
const lockup = (option, theme, stacked = false) => {
  const c = ink[theme];
  return `<div class="lockup ${stacked ? 'stacked' : ''}">${inline(option.mark(c), stacked ? 132 : 80, `${option.name} mark`)}<span class="word" style="color:${c.text}">Petra City</span></div>`;
};

const sections = options
  .map(
    (option) => `
  <section>
    <h2>${option.name}</h2>
    <p class="idea">${option.idea}</p>

    <div class="grid two">
      <div class="tile" style="background:${ink.dark.bg}"><div class="tile-label" style="color:${ink.dark.muted}">On dark</div>${lockup(option, 'dark')}</div>
      <div class="tile" style="background:${ink.light.bg}"><div class="tile-label" style="color:${ink.light.muted}">On light</div>${lockup(option, 'light')}</div>
    </div>

    <div class="grid three">
      <div class="tile neutral"><div class="tile-label">App icon · 1024 px (shown at 220)</div>${inlineIcon(option, 220, '22.4%')}</div>
      <div class="tile neutral"><div class="tile-label">App icon · 48 px</div>
        <div class="row48">
          <div class="pad" style="background:${ink.dark.bg}">${inlineIcon(option, 48, '22.4%')}</div>
          <div class="pad" style="background:${ink.light.bg}">${inlineIcon(option, 48, '22.4%')}</div>
          <div class="pad" style="background:${ink.dark.bg}">${inlineIcon(option, 48, '50%')}<small>Android round</small></div>
        </div>
      </div>
      <div class="tile neutral"><div class="tile-label">Mark alone · 48 and 24 px</div>
        <div class="row48">
          <div class="pad" style="background:${ink.dark.bg}">${inline(option.mark(ink.dark), 48, '')}${inline(option.mark(ink.dark), 24, '')}</div>
          <div class="pad" style="background:${ink.light.bg}">${inline(option.mark(ink.light), 48, '')}${inline(option.mark(ink.light), 24, '')}</div>
        </div>
      </div>
    </div>

    <div class="grid three phones">
      <div><div class="tile-label">Splash · dark</div><div class="phone"><div class="screen splash" style="background-image:url('../../images/approved/splash/splash@2x.webp')"><div class="scrim"></div>${lockup(option, 'dark', true)}</div></div></div>
      <div><div class="tile-label">System splash (Android 12+) · dark</div><div class="phone"><div class="screen plain" style="background:${ink.dark.bg}">${inline(option.mark(ink.dark), 140, '')}</div></div></div>
      <div><div class="tile-label">System splash · light</div><div class="phone"><div class="screen plain" style="background:${ink.light.bg}">${inline(option.mark(ink.light), 140, '')}</div></div></div>
    </div>
  </section>`,
  )
  .join('');

const compare = options
  .map(
    (option) => `
  <div class="cmp"><div class="pad" style="background:${ink.dark.bg}">${inlineIcon(option, 48, '22.4%')}${inlineIcon(option, 96, '22.4%')}</div><span>${option.name}</span></div>`,
  )
  .join('');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Petra City Logo Options</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Arimo:wght@400;600&family=Cinzel:wght@600;700&display=swap">
<style>
  /* Generated by brand/scripts/build-logos.mjs. Do not edit by hand. */
  :root { --page-bg: #0d0d0e; --page-panel: #161618; --page-fg: #f2f2f2; --page-muted: #a6a6a6; --page-line: rgba(255,255,255,0.1); }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--page-bg); color: var(--page-fg); font: 400 15px/1.6 Arimo, system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
  main { max-width: 1180px; margin: 0 auto; padding: 48px 16px 96px; }
  .eyebrow { font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--page-muted); }
  h1 { font: 600 clamp(28px, 4vw, 40px)/1.15 Cinzel, serif; margin: 8px 0 12px; }
  h2 { font: 600 30px/1.2 Cinzel, serif; margin: 4px 0 8px; }
  .lede, .idea { color: var(--page-muted); max-width: 780px; margin: 0 0 16px; }
  section { margin-top: 48px; border: 1px solid var(--page-line); border-radius: 20px; background: var(--page-panel); padding: 24px; }
  .grid { display: grid; gap: 16px; margin-top: 16px; }
  .grid.two { grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); }
  .grid.three { grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }
  .tile { border-radius: 16px; padding: 20px; min-height: 160px; display: flex; flex-direction: column; justify-content: space-between; gap: 16px; border: 1px solid var(--page-line); }
  .tile.neutral { background: #0f0f10; }
  .tile-label { font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--page-muted); margin-bottom: 8px; }
  .lockup { display: flex; align-items: center; gap: 16px; }
  .lockup.stacked { flex-direction: column; gap: 14px; }
  .word { font: 700 30px/1 Cinzel, serif; letter-spacing: 0.08em; white-space: nowrap; }
  .stacked .word { font-size: 26px; }
  .icon { overflow: hidden; flex: none; }
  .row48 { display: flex; flex-wrap: wrap; gap: 12px; }
  .pad { padding: 14px; border-radius: 12px; display: flex; align-items: center; gap: 12px; border: 1px solid var(--page-line); }
  .pad small { font-size: 11px; color: var(--page-muted); }
  .phones .phone { width: 100%; max-width: 240px; border-radius: 30px; padding: 8px; background: #050505; border: 1px solid var(--page-line); }
  .screen { position: relative; border-radius: 23px; overflow: hidden; aspect-ratio: 9 / 19.5; display: flex; align-items: center; justify-content: center; }
  .screen.splash { background-size: cover; background-position: center; align-items: flex-start; padding-top: 26%; }
  .screen.splash .lockup { position: relative; z-index: 1; }
  .scrim { position: absolute; inset: 0; background: linear-gradient(to bottom, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0.15) 55%, rgba(0,0,0,0.5) 100%); }
  .compare { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 16px; }
  .cmp { display: flex; align-items: center; gap: 10px; color: var(--page-muted); }
</style>
</head>
<body>
<main>
  <div class="eyebrow">Petra City · Logo · Concept 2 · Revision round 1 of 2 · 2026-11-02</div>
  <h1>The monogram, with Petra</h1>
  <p class="lede">You chose the Monogram, asked for no red icon background, and for a Petra element. Here are two ways to add Petra (2A, 2B), next to the original on dark (2) for comparison. Pick one, or ask for changes (one revision round left). After that I convert the wordmark to outlines and export every Android and iOS size.</p>
  <div class="compare">${compare}</div>
  ${sections}
</main>
</body>
</html>
`;
writeFileSync(join(outDir, 'preview.html'), html);
console.log(`Wrote ${options.length} logo options and brand/logo-concepts/preview.html`);
