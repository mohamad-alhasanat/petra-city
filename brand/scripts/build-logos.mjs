#!/usr/bin/env node
// Builds the Petra City logo concepts from one geometry source:
// - brand/logo-concepts/<concept>/mark-dark.svg, mark-light.svg, icon-1024.svg
// - brand/logo-concepts/preview.html (lockups, app icons at 1024 and 48 px, splash screens)
// Colors come from brand/tokens.json. Marks are drawn on a 512 x 512 grid.
// Usage: node brand/scripts/build-logos.mjs

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
const strata = [color('sand'), color('ember'), color('red'), color('dark')];
// Deterministic ids, so rebuilding produces identical files and inline SVGs never share an id.
let clipCounter = 0;

const concepts = [
  {
    id: 'concept-1-gate',
    name: 'Gate',
    direction: 'Abstract architectural mark',
    idea: 'A tall rock-cut facade with a stepped crown and an open doorway, after the crow-step tombs carved in Petra. One solid shape, so it stays crisp at 48 px.',
    iconBg: color('dark'),
    iconInk: { ...ink.dark, main: color('sand') },
    mark: (c) =>
      `<path fill="${c.main}" d="M136 416V192h30v-32h30v-32h30V96h60v32h30v32h30v32h30v224h-84V256h-72v160Z"/>`,
  },
  {
    id: 'concept-2-monogram',
    name: 'Monogram',
    direction: 'Monogram',
    idea: 'The initials P and C as Roman capitals that echo Cinzel, interlocked: the C passes under the bowl of the P and opens to the right, like a path leading on.',
    iconBg: color('red'),
    iconInk: { ...ink.dark, main: color('sand'), alt: color('white') },
    // P and C side by side; the C's back passes under the P's bowl. Not enclosed in a ring (that reads as the ℗ symbol).
    mark: (c) => `
      <g transform="translate(-19 0)">
        <path fill="none" stroke="${c.main}" stroke-width="30" d="M399.6 178.7A104 104 0 1 0 399.6 333.3"/>
        <path fill="none" stroke="${c.alt}" stroke-width="30" d="M168 132V380M168 147h52a58 58 0 0 1 0 116h-52"/>
        <path fill="${c.alt}" d="M136 366h64v16h-64zM140 132h28v16h-28z"/>
      </g>`,
  },
  {
    id: 'concept-3-strata',
    name: 'Strata',
    direction: 'Rock strata',
    idea: 'Four layers of sandstone in the four brand colors, from sunlit sand to deep night, held in a circle. A circle, not an arch, so it stays distinct from the SIQ mark.',
    iconBg: color('black'),
    iconInk: { ...ink.dark },
    mark: (c) => {
      const boundaries = [
        'M60 214C150 178 230 246 320 210S430 180 460 200',
        'M60 282C140 258 220 312 310 278S420 252 460 272',
        'M60 348C160 326 240 372 330 342S430 322 460 338',
      ];
      const below = (d) => `${d}L460 470L60 470Z`;
      const id = `strata-clip-${++clipCounter}`;
      return `
      <defs><clipPath id="${id}"><circle cx="256" cy="256" r="176"/></clipPath></defs>
      <g clip-path="url(#${id})">
        <rect x="60" y="60" width="400" height="410" fill="${strata[0]}"/>
        <path fill="${strata[1]}" d="${below(boundaries[0])}"/>
        <path fill="${strata[2]}" d="${below(boundaries[1])}"/>
        <path fill="${strata[3]}" d="${below(boundaries[2])}"/>
        ${boundaries.map((d) => `<path fill="none" stroke="${c.bg}" stroke-width="10" d="${d}"/>`).join('')}
      </g>`;
    },
  },
];

const svg = (inner, size = 512, extra = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"${extra}>${inner}</svg>`;

// App icon: full-bleed square; the mark fills the central 60% so it survives Android's adaptive-icon mask.
const icon = (concept) =>
  svg(
    `<rect width="1024" height="1024" fill="${concept.iconBg}"/><g transform="translate(204.8 204.8) scale(1.2)">${concept.mark({ ...concept.iconInk, bg: concept.iconBg })}</g>`,
    1024,
  );

for (const concept of concepts) {
  const dir = join(outDir, concept.id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'mark-dark.svg'), `${svg(concept.mark(ink.dark))}\n`);
  writeFileSync(join(dir, 'mark-light.svg'), `${svg(concept.mark(ink.light))}\n`);
  writeFileSync(join(dir, 'icon-1024.svg'), `${icon(concept)}\n`);
}

// ---------- Preview page ----------
const inline = (inner, px, label) =>
  `<svg viewBox="0 0 512 512" width="${px}" height="${px}" role="img" aria-label="${label}">${inner}</svg>`;
const inlineIcon = (concept, px, radius) =>
  `<div class="icon" style="width:${px}px;height:${px}px;border-radius:${radius}">${icon(concept).replace('<svg ', `<svg role="img" aria-label="${concept.name} app icon" style="width:100%;height:100%;display:block" `)}</div>`;
const lockup = (concept, theme, stacked = false) => {
  const c = ink[theme];
  return `<div class="lockup ${stacked ? 'stacked' : ''}">${inline(concept.mark(c), stacked ? 112 : 64, `${concept.name} mark`)}<span class="word" style="color:${c.text}">Petra City</span></div>`;
};

const sections = concepts
  .map(
    (concept, i) => `
  <section>
    <div class="eyebrow">Concept ${i + 1} · ${concept.direction}</div>
    <h2>${concept.name}</h2>
    <p class="idea">${concept.idea}</p>

    <div class="grid two">
      <div class="tile" style="background:${ink.dark.bg}"><div class="tile-label" style="color:${ink.dark.muted}">On dark</div>${lockup(concept, 'dark')}</div>
      <div class="tile" style="background:${ink.light.bg}"><div class="tile-label" style="color:${ink.light.muted}">On light</div>${lockup(concept, 'light')}</div>
    </div>

    <div class="grid three">
      <div class="tile neutral"><div class="tile-label">App icon · 1024 px (shown at 220)</div>${inlineIcon(concept, 220, '22.4%')}</div>
      <div class="tile neutral"><div class="tile-label">App icon · 48 px</div>
        <div class="row48">
          <div class="pad" style="background:${ink.dark.bg}">${inlineIcon(concept, 48, '22.4%')}</div>
          <div class="pad" style="background:${ink.light.bg}">${inlineIcon(concept, 48, '22.4%')}</div>
          <div class="pad" style="background:${ink.dark.bg}">${inlineIcon(concept, 48, '50%')}<small>Android round</small></div>
        </div>
      </div>
      <div class="tile neutral"><div class="tile-label">Mark alone · 48 and 24 px</div>
        <div class="row48">
          <div class="pad" style="background:${ink.dark.bg}">${inline(concept.mark(ink.dark), 48, '')}${inline(concept.mark(ink.dark), 24, '')}</div>
          <div class="pad" style="background:${ink.light.bg}">${inline(concept.mark(ink.light), 48, '')}${inline(concept.mark(ink.light), 24, '')}</div>
        </div>
      </div>
    </div>

    <div class="grid three phones">
      <div><div class="tile-label">Splash · dark</div><div class="phone"><div class="screen splash" style="background-image:url('../../images/approved/splash/splash@2x.webp')"><div class="scrim"></div>${lockup(concept, 'dark', true)}</div></div></div>
      <div><div class="tile-label">System splash (Android 12+) · dark</div><div class="phone"><div class="screen plain" style="background:${ink.dark.bg}">${inline(concept.mark(ink.dark), 120, '')}</div></div></div>
      <div><div class="tile-label">System splash · light</div><div class="phone"><div class="screen plain" style="background:${ink.light.bg}">${inline(concept.mark(ink.light), 120, '')}</div></div></div>
    </div>
  </section>`,
  )
  .join('');

const compare = concepts
  .map(
    (concept, i) => `
  <div class="cmp"><div class="pad" style="background:${ink.dark.bg}">${inlineIcon(concept, 48, '22.4%')}</div><span>${i + 1} · ${concept.name}</span></div>`,
  )
  .join('');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Petra City Logo Concepts</title>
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
  .screen.splash { background-size: cover; background-position: center; align-items: flex-start; padding-top: 30%; }
  .screen.splash .lockup { position: relative; z-index: 1; }
  .scrim { position: absolute; inset: 0; background: linear-gradient(to bottom, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0.15) 55%, rgba(0,0,0,0.5) 100%); }
  .compare { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 16px; }
  .cmp { display: flex; align-items: center; gap: 10px; color: var(--page-muted); }
</style>
</head>
<body>
<main>
  <div class="eyebrow">Petra City · Logo concepts · Round 1 · 2026-11-02</div>
  <h1>Three directions for the Petra City logo</h1>
  <p class="lede">One concept per direction, all in the approved colors. Each is shown on dark and light, as an app icon at 1024 and 48 px, and on the splash screens. No "by SIQ". Pick one, or ask for changes (at most 2 revision rounds). After that I export every Android and iOS size.</p>
  <p class="lede">The wordmark here is live Cinzel text; the final logo will have it converted to outlines. The splash photo is the approved splash image.</p>
  <div class="compare">${compare}</div>
  ${sections}
</main>
</body>
</html>
`;
writeFileSync(join(outDir, 'preview.html'), html);
console.log(`Wrote ${concepts.length} concepts and brand/logo-concepts/preview.html`);
