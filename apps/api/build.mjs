// Bundles the API into one CommonJS file for the cPanel Node.js host (Node 20, Phusion Passenger).
// One file keeps the server's node_modules (and inode use) small: only mysql2's runtime is bundled too.
// Usage: pnpm --filter @petra-city/api build  →  dist/server.cjs, migrate-storage.cjs, reset-password.cjs, stale-check.cjs, storage-report.cjs, documents-check.cjs, money-check.cjs

import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

const shared = {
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
};

await build({ ...shared, entryPoints: ['src/server.ts'], outfile: 'dist/server.cjs' });
// Storage migration tool (scripts/migrate-storage.ts), run on the server only when moving files to S3/R2.
await build({ ...shared, entryPoints: ['../../scripts/migrate-storage.ts'], outfile: 'dist/migrate-storage.cjs' });
// Password reset for a forgotten dashboard password (scripts/reset-password.ts), run in cPanel → Terminal.
await build({ ...shared, entryPoints: ['../../scripts/reset-password.ts'], outfile: 'dist/reset-password.cjs' });
// The weekly check for records to check again (scripts/stale-check.ts), run by cPanel cron (task 1.9).
await build({ ...shared, entryPoints: ['../../scripts/stale-check.ts'], outfile: 'dist/stale-check.cjs' });
// The daily storage report (scripts/storage-report.ts), run by cPanel cron (task 1.10).
await build({ ...shared, entryPoints: ['../../scripts/storage-report.ts'], outfile: 'dist/storage-report.cjs' });
// The daily licence documents check (scripts/documents-check.ts), run by cPanel cron (Stage F6, Q208).
await build({ ...shared, entryPoints: ['../../scripts/documents-check.ts'], outfile: 'dist/documents-check.cjs' });
// The daily money check (scripts/money-check.ts), run by cPanel cron (C4.2, suggestions c and d).
await build({ ...shared, entryPoints: ['../../scripts/money-check.ts'], outfile: 'dist/money-check.cjs' });
