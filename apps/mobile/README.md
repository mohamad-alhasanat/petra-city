# @petra-city/mobile

The Petra City visitor app: Expo SDK 58, Expo Router, TypeScript strict, i18next (English only for now).

- Run: `pnpm --filter @petra-city/mobile start`, then open it in the development build on the phone (EAS profile `development`).
  Expo Go no longer works: the MapLibre map needs native code. See `docs/DEV_SETUP.md` → Run.
- Icons, splash image and fonts in `assets/` are copied from `brand/` by `pnpm brand`. Do not edit them here.
- Colors and spacing come from `@petra-city/shared` (generated from `brand/tokens.json`).
