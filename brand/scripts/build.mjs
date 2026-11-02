#!/usr/bin/env node
// Validates brand/tokens.json and syncs the resolved token data into brand/options.html.
//
// - Resolves every palette role to a concrete color value.
// - Checks every contrast rule (WCAG 2.x) for every palette in dark and light mode.
// - Rewrites the data block between the `tokens:start` / `tokens:end` markers in options.html.
//
// Exits with code 1 if any reference is unknown or any contrast rule fails.
// Usage: node brand/scripts/build.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const brandDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const tokensPath = join(brandDir, 'tokens.json');
const optionsPath = join(brandDir, 'options.html');

const MODES = ['dark', 'light'];

function hexToRgb(hex) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`Contrast checks need an opaque #rrggbb color, got "${hex}"`);
  const n = parseInt(match[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const [lighter, darker] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

function resolvePalettes(tokens, errors) {
  const resolved = {};
  for (const [id, palette] of Object.entries(tokens.palette)) {
    const out = { name: palette.name, idea: palette.idea };
    for (const mode of MODES) {
      const roles = {};
      for (const [role, ref] of Object.entries(palette[mode])) {
        const color = tokens.color[ref];
        if (!color) {
          errors.push(`Palette ${id}/${mode}: role "${role}" references unknown color "${ref}"`);
          continue;
        }
        roles[role] = { ref, value: color.value, source: color.source };
      }
      const checks = tokens.contrastRules.map(({ fg, bg, min }) => {
        if (!roles[fg] || !roles[bg]) {
          errors.push(`Palette ${id}/${mode}: contrast rule ${fg}/${bg} has a missing role`);
          return { fg, bg, min, ratio: 0, pass: false };
        }
        const ratio = contrastRatio(roles[fg].value, roles[bg].value);
        const pass = ratio >= min;
        if (!pass) {
          errors.push(`Palette ${id}/${mode}: ${fg} on ${bg} = ${ratio.toFixed(2)}:1 (needs ${min}:1)`);
        }
        return { fg, bg, min, ratio: Math.round(ratio * 100) / 100, pass };
      });
      out[mode] = { roles, checks };
    }
    resolved[id] = out;
  }
  return resolved;
}

function syncOptionsPage(data) {
  const html = readFileSync(optionsPath, 'utf8');
  const block = /<!-- tokens:start -->[\s\S]*?<!-- tokens:end -->/;
  if (!block.test(html)) throw new Error('options.html is missing the tokens:start / tokens:end markers');
  // Escape "<" so the JSON can never close the surrounding <script> tag.
  const json = JSON.stringify(data, null, 2).replace(/</g, '\\u003c');
  const replacement = `<!-- tokens:start -->\n<script id="tokens-data" type="application/json">\n${json}\n</script>\n<!-- tokens:end -->`;
  writeFileSync(optionsPath, html.replace(block, () => replacement));
}

const tokens = JSON.parse(readFileSync(tokensPath, 'utf8'));
const errors = [];
const palettes = resolvePalettes(tokens, errors);

for (const [id, palette] of Object.entries(palettes)) {
  for (const mode of MODES) {
    const { checks } = palette[mode];
    const worst = Math.min(...checks.map((c) => c.ratio));
    const failed = checks.filter((c) => !c.pass).length;
    console.log(`${id} ${palette.name.padEnd(16)} ${mode.padEnd(5)} ${failed === 0 ? 'AA pass' : `${failed} FAIL`}  (lowest ${worst.toFixed(2)}:1)`);
  }
}

syncOptionsPage({
  generatedFrom: 'brand/tokens.json',
  status: tokens.meta.status,
  sourceLegend: tokens.meta.sourceLegend,
  palettes,
  font: tokens.font,
});
console.log('Synced brand/options.html');

if (errors.length > 0) {
  console.error(`\n${errors.length} problem(s):\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
