# @petra-city/mobile

The Petra City visitor app: Expo SDK 58, Expo Router, TypeScript strict, i18next (English only for now).

- Run: `pnpm --filter @petra-city/mobile start`, then scan the QR code with Expo Go (SDK 58).
  From Phase 2 the MapLibre map needs a development build instead of Expo Go.
- Icons, splash image and fonts in `assets/` are copied from `brand/` by `pnpm brand`. Do not edit them here.
- Colors and spacing come from `@petra-city/shared` (generated from `brand/tokens.json`).
