// Local development: `pnpm --filter @petra-city/api dev` (with the dashboard: `pnpm --filter @petra-city/dashboard dev`).
// Uses MySQL when apps/api/.env configures it; otherwise a local SQLite file, apps/api/.data/dev.sqlite
// (git-ignored; delete it to start again). Never used on the server.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { readConfig } from './config.ts';
import { createDatabase } from './db.ts';
import { loadEnvFile } from './env.ts';
import { consoleMailer } from './mail.ts';
import { newPayoutKey, payoutKeyOf } from './payouts/seal.ts';
import { startServer } from './start.ts';
import { createSqliteDatabase } from './testing/sqlite.ts';

const envFile = loadEnvFile();
const base = readConfig();

let db;
if (base.database) {
  db = createDatabase(base.database);
} else {
  mkdirSync('.data', { recursive: true });
  db = createSqliteDatabase('.data/dev.sqlite');
  // Only this process uses the local file. A run stopped in the middle of its migrations (Ctrl+C, a crash, a restart)
  // leaves Knex's lock set, and every later start then fails with "Migration table is already locked": free it. A
  // migration that runs outside a transaction may have been left half done, so say what to do if migrating still fails.
  if ((await db.schema.hasTable('knex_migrations_lock')) === true) {
    const freed = await db('knex_migrations_lock').where({ is_locked: 1 }).update({ is_locked: 0 });
    if (freed > 0) {
      console.log(
        'An earlier run stopped while migrating the local database; its lock is freed. If migrating fails now, the ' +
          'database was left half changed: move apps/api/.data/dev.sqlite aside (local test data only) and start again.',
      );
    }
  }
}

// A local setup code is made up when none is set, and shown here, so the setup page can be tried locally.
const setupCode = base.auth.setupCode ?? randomBytes(12).toString('base64url');
if (!base.auth.setupCode) console.log(`Local setup code (this run only): ${setupCode}`);

// Payout details (C4) are sealed with PAYOUT_KEY; locally a key of its own is made once, in the git-ignored .data folder.
const localKeyFile = '.data/payout-key';
if (!base.payouts.key && !existsSync(localKeyFile)) {
  mkdirSync('.data', { recursive: true });
  writeFileSync(localKeyFile, newPayoutKey(), { mode: 0o600 });
}
const payoutKey = base.payouts.key ?? payoutKeyOf(readFileSync(localKeyFile, 'utf8'));

void startServer({
  // http://localhost has no HTTPS, so the session cookie cannot be Secure here.
  config: {
    ...base,
    auth: { ...base.auth, setupCode, cookieSecure: false, bcryptCost: Math.min(base.auth.bcryptCost, 10) },
    // Draft photos and audio stay in the git-ignored local folder unless UPLOADS_DIR says otherwise.
    // The content pack goes to .data/public unless STORAGE_LOCAL_ROOT says otherwise (both git-ignored).
    storage: {
      ...base.storage,
      uploadsDir: process.env.UPLOADS_DIR || '.data/uploads',
      localRoot: process.env.STORAGE_LOCAL_ROOT || '.data/public',
    },
    // Storage monitoring measures the git-ignored .data folder, never this computer's home folder.
    monitoring: {
      ...base.monitoring,
      home: '.data',
      backupsDir: '.data/backups',
      appLogsDir: '.data/logs',
      rawLogsDir: '.data/raw-logs',
      alertEmail: null,
    },
  },
  db,
  // Booking is on locally, so test bookings can be tried (Q109), unless .env sets BOOKINGS_OPEN=false.
  bookingsOpen: process.env.BOOKINGS_OPEN !== 'false',
  // Account emails (codes) are printed in this terminal, never sent, unless .env sets MAIL_FROM.
  mailer: process.env.MAIL_FROM ? undefined : consoleMailer,
  // The content pack it publishes, at http://localhost:3000/content/manifest.json, as the host's web server serves it.
  serveLocalContent: true,
  payoutKey,
  version: 'dev',
  describe: `development; settings ${envFile ? 'from .env' : 'defaults'}; database ${base.database ? 'MySQL' : 'local SQLite (.data/dev.sqlite)'}`,
});
