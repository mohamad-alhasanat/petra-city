// Where the dashboard serves the map files (copied from data/map by vite.config.ts). Kept apart from ./style.ts,
// which also builds the app's map style outside a browser (scripts/map/app-style.ts).
export const mapBase = () => `${window.location.origin}${import.meta.env.BASE_URL}map/`;
