import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createApp } from './app.ts';
import { readConfig } from './config.ts';
import { createDatabase, databaseCheck } from './db.ts';

/**
 * Where to look for .env, first match wins:
 * 1. PETRA_ENV_FILE, if set;
 * 2. next to the running file (the bundled server.cjs in ~/petra-api). Under cPanel's Passenger the
 *    working directory is not the app folder, so process.cwd() alone does not find it;
 * 3. the working directory (local development: apps/api/.env).
 */
function envFileCandidates(): string[] {
  const candidates: (string | undefined)[] = [process.env.PETRA_ENV_FILE];
  if (typeof __dirname !== 'undefined') candidates.push(join(__dirname, '.env'));
  candidates.push(join(process.cwd(), '.env'));
  return candidates.filter((c): c is string => Boolean(c));
}

// Secrets live in .env on the server (never in the repo). Node 20.12+ reads it natively.
const envFile = envFileCandidates().find((file) => existsSync(file));
if (envFile) process.loadEnvFile(envFile);

const config = readConfig();
const db = config.database ? createDatabase(config.database) : null;
const app = createApp({ checkDatabase: databaseCheck(db), version: process.env.APP_VERSION ?? 'dev' });

// cPanel's Node.js hosting (Phusion Passenger) provides the port; locally it defaults to 3000.
app.listen(config.port, () => {
  console.log(
    `Petra City API listening on ${config.port}; settings ${envFile ? 'loaded from .env' : 'from the environment only'}; database ${config.database ? 'configured' : 'not configured'}`,
  );
});
