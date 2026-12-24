import { cpSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import sirv from 'sirv';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

/** Our own district map (Q54, task 1.4), built by `pnpm map:build`. The app will carry the same files. */
const MAP_DIR = fileURLToPath(new URL('../../data/map', import.meta.url));

/**
 * Serves data/map at /admin/map/ during development (with range requests, which the map file needs) and copies it
 * into the build, so the map comes from our own hosting and nothing loads from third parties.
 */
function districtMap(): Plugin {
  let outDir = '';
  return {
    name: 'petra-district-map',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    configureServer(server) {
      server.middlewares.use('/admin/map', sirv(MAP_DIR, { dev: true }));
    },
    closeBundle() {
      if (!existsSync(MAP_DIR)) throw new Error('data/map is missing: run pnpm map:build');
      cpSync(MAP_DIR, `${outDir}/map`, { recursive: true });
    },
  };
}

// Deployed as static files to petracity.siqexperiance.com/admin (see docs/HOSTING.md).
export default defineConfig({
  base: '/admin/',
  plugins: [react(), districtMap()],
  // The map code (MapLibre, about 1.1 MB) is its own file, loaded only on screens with a map.
  build: { chunkSizeWarningLimit: 1200 },
  server: {
    port: 5173,
    // In development the API runs locally (pnpm --filter @petra-city/api dev). The Host header is kept, as on
    // the server, so the API's same-site check sees one site (the shorthand form would rewrite it).
    // The local API's content too: the street map of Jordan (Stage H) is read from there, as on the server.
    proxy: {
      '/api': { target: 'http://127.0.0.1:3000', changeOrigin: false },
      '/content': { target: 'http://127.0.0.1:3000', changeOrigin: false },
    },
  },
});
