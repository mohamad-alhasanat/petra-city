// Local development: `pnpm --filter @petra-city/api dev` (with the dashboard: `pnpm --filter @petra-city/dashboard dev`).
// Uses MySQL when apps/api/.env configures it; otherwise a local SQLite file, apps/api/.data/dev.sqlite
// (git-ignored; delete it to start again). Never used on the server.
import { mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { readConfig } from './config.ts';
import { createDatabase } from './db.ts';
import { loadEnvFile } from './env.ts';
import { consoleMailer } from './mail.ts';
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
}

// A local setup code is made up when none is set, and shown here, so the setup page can be tried locally.
const setupCode = base.auth.setupCode ?? randomBytes(12).toString('base64url');
if (!base.auth.setupCode) console.log(`Local setup code (this run only): ${setupCode}`);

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
  // Account emails (codes) are printed in this terminal, never sent, unless .env sets MAIL_FROM.
  mailer: process.env.MAIL_FROM ? undefined : consoleMailer,
  version: 'dev',
  describe: `development; settings ${envFile ? 'from .env' : 'defaults'}; database ${base.database ? 'MySQL' : 'local SQLite (.data/dev.sqlite)'}`,
});
