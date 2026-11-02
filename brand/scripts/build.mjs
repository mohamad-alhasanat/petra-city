#!/usr/bin/env node
// Validates brand/tokens.json and syncs the resolved token data into brand/preview.html.
//
// - Resolves every theme role to a concrete color value.
// - Checks every contrast rule (WCAG 2.x) for every theme mode.
// - Rewrites the data block between the `tokens:start` / `tokens:end` markers in preview.html.
//
// Exits with code 1 if any reference is unknown or any contrast rule fails.
// Usage: node brand/scripts/build.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const brandDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const tokensPath = join(brandDir, 'tokens.json');
const previewPath = join(brandDir, 'preview.html');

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

function resolveThemes(tokens, errors) {
  const resolved = {};
  for (const [mode, roleRefs] of Object.entries(tokens.theme)) {
    const roles = {};
    for (const [role, ref] of Object.entries(roleRefs)) {
      const color = tokens.color[ref];
      if (!color) {
        errors.push(`Theme ${mode}: role "${role}" references unknown color "${ref}"`);
        continue;
      }
      roles[role] = { ref, value: color.value, source: color.source };
    }
    const checks = tokens.contrastRules.map(({ fg, bg, min: minByMode }) => {
      // `min` is either a number or a per-theme object such as { "dark": 4.5, "light": 3.0 }.
      const min = typeof minByMode === 'number' ? minByMode : minByMode[mode];
      if (typeof min !== 'number') {
        errors.push(`Theme ${mode}: contrast rule ${fg}/${bg} has no minimum for this theme`);
        return { fg, bg, min: 0, ratio: 0, pass: false };
      }
      if (!roles[fg] || !roles[bg]) {
        errors.push(`Theme ${mode}: contrast rule ${fg}/${bg} has a missing role`);
        return { fg, bg, min, ratio: 0, pass: false };
      }
      const ratio = contrastRatio(roles[fg].value, roles[bg].value);
      const pass = ratio >= min;
      if (!pass) errors.push(`Theme ${mode}: ${fg} on ${bg} = ${ratio.toFixed(2)}:1 (needs ${min}:1)`);
      return { fg, bg, min, ratio: Math.round(ratio * 100) / 100, pass };
    });
    resolved[mode] = { roles, checks };
  }
  return resolved;
}

function syncPreviewPage(data) {
  const html = readFileSync(previewPath, 'utf8');
  const block = /<!-- tokens:start -->[\s\S]*?<!-- tokens:end -->/;
  if (!block.test(html)) throw new Error('preview.html is missing the tokens:start / tokens:end markers');
  // Escape "<" so the JSON can never close the surrounding <script> tag.
  const json = JSON.stringify(data, null, 2).replace(/</g, '\\u003c');
  const replacement = `<!-- tokens:start -->\n<script id="tokens-data" type="application/json">\n${json}\n</script>\n<!-- tokens:end -->`;
  writeFileSync(
    previewPath,
    html.replace(block, () => replacement),
  );
}

const tokens = JSON.parse(readFileSync(tokensPath, 'utf8'));
const errors = [];
const themes = resolveThemes(tokens, errors);

for (const [mode, { checks }] of Object.entries(themes)) {
  const worst = Math.min(...checks.map((c) => c.ratio));
  const failed = checks.filter((c) => !c.pass).length;
  console.log(
    `${mode.padEnd(6)} ${failed === 0 ? 'AA pass' : `${failed} FAIL`}  (${checks.length} pairs, lowest ${worst.toFixed(2)}:1)`,
  );
}

syncPreviewPage({
  generatedFrom: 'brand/tokens.json',
  status: tokens.meta.status,
  colors: tokens.color,
  themes,
  defaultTheme: tokens.defaultTheme,
  usage: tokens.usage,
  font: tokens.font,
});
console.log('Synced brand/preview.html');

if (errors.length > 0) {
  console.error(`\n${errors.length} problem(s):\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
