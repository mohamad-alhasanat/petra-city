// Bundles the API into one CommonJS file for the cPanel Node.js host (Node 20, Phusion Passenger).
// One file keeps the server's node_modules (and inode use) small: only mysql2's runtime is bundled too.
// Usage: pnpm --filter @petra-city/api build  →  dist/server.cjs

import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

await build({
  entryPoints: ['src/server.ts'],
  outfile: 'dist/server.cjs',
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  minify: false,
  sourcemap: true,
  legalComments: 'external',
  define: { 'process.env.APP_VERSION': JSON.stringify(version) },
  // Knex can load many database drivers; we only use mysql2, so the others stay out of the bundle.
  external: [
    'better-sqlite3',
    'mariadb',
    'mariadb/*',
    'mysql',
    'oracledb',
    'pg',
    'pg-native',
    'pg-query-stream',
    'sqlite3',
    'tedious',
  ],
  logLevel: 'info',
});
