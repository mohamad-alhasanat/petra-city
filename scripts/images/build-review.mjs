#!/usr/bin/env node
// Syncs images/review.html with images/manifest.json and the dark theme from brand/tokens.json.
// Only slots that have generated images are shown. Run after every generation batch.
// Usage: node scripts/images/build-review.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const manifest = JSON.parse(readFileSync(join(root, 'images', 'manifest.json'), 'utf8'));
const tokens = JSON.parse(readFileSync(join(root, 'brand', 'tokens.json'), 'utf8'));
const reviewPath = join(root, 'images', 'review.html');
// The app's own English texts, so each preview shows the screen as the app has it.
const en = JSON.parse(readFileSync(join(root, 'apps', 'mobile', 'src', 'i18n', 'en.json'), 'utf8'));
const copy = {
  onboarding: en.onboarding,
  home: en.home,
  search: en.search.placeholder,
  categories: en.categories,
  all: en.explore.all,
  // Card pictures (experience moods, empty/offline/download screens, alerts): the texts shown with them.
  cards: {
    kinds: en.experiences.kinds,
    experience: en.experiences.eyebrow,
    empty: en.explore.empty,
    offline: en.content.needsInternet,
    downloading: en.content.downloading,
  },
  // The screen each section cover sits on, by the slot's section in the manifest.
  screens: {
    explore: { eyebrow: en.explore.eyebrow, title: en.tabs.explore },
    trails: { eyebrow: en.trails.eyebrow, title: en.tabs.trails },
    experiences: { eyebrow: '', title: en.home.links.experiences.title },
    services: { eyebrow: '', title: en.home.links.services.title },
    'my-trip': { eyebrow: en.trip.eyebrow, title: en.tabs.trip },
  },
};

const theme = Object.fromEntries(
  Object.entries(tokens.theme.dark).map(([role, ref]) => {
    const color = tokens.color[ref];
    if (!color) throw new Error(`tokens.json: theme role "${role}" references unknown color "${ref}"`);
    return [role, color.value];
  }),
);

// Paths in the manifest are repo-relative; review.html lives in images/, so strip that prefix.
const slots = manifest.slots
  .filter((slot) => slot.images.length > 0)
  .map((slot) => ({
    ...slot,
    images: slot.images.map((image) => ({ ...image, src: image.file.replace(/^images\//, '') })),
  }));

const data = {
  generatedFrom: ['images/manifest.json', 'brand/tokens.json', 'apps/mobile/src/i18n/en.json'],
  theme,
  fonts: tokens.font,
  copy,
  slots,
};
const json = JSON.stringify(data, null, 2).replace(/</g, '\\u003c');
const html = readFileSync(reviewPath, 'utf8');
const block = /<!-- review:start -->[\s\S]*?<!-- review:end -->/;
if (!block.test(html)) throw new Error('review.html is missing the review:start / review:end markers');
writeFileSync(
  reviewPath,
  html.replace(
    block,
    () =>
      `<!-- review:start -->\n<script id="review-data" type="application/json">\n${json}\n</script>\n<!-- review:end -->`,
  ),
);
console.log(
  `Synced images/review.html: ${slots.map((s) => `${s.slot} (${s.images.length})`).join(', ') || 'no images yet'}`,
);
