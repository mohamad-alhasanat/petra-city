// The API on the server (bundled to server.cjs, run by cPanel's Setup Node.js App). Local development: dev.ts.
import { readConfig } from './config.ts';
import { createDatabase } from './db.ts';
import { loadEnvFile } from './env.ts';
import { startServer } from './start.ts';

const envFile = loadEnvFile();
const config = readConfig();
const db = config.database ? createDatabase(config.database) : null;

void startServer({
  config,
  db,
  version: process.env.APP_VERSION ?? 'dev',
  describe: `settings ${envFile ? 'loaded from .env' : 'from the environment only'}; database ${db ? 'configured' : 'not configured'}; setup ${config.auth.setupCode ? 'code set' : 'code not set'}`,
});
