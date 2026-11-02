import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createApp } from './app.ts';
import { readConfig } from './config.ts';
import { createDatabase, databaseCheck } from './db.ts';

// On the server, secrets live in .env next to the app (never in the repo). Node 20.12+ reads it natively.
const envFile = join(process.cwd(), '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const config = readConfig();
const db = config.database ? createDatabase(config.database) : null;
const app = createApp({ checkDatabase: databaseCheck(db), version: process.env.APP_VERSION ?? 'dev' });

// cPanel's Node.js hosting (Phusion Passenger) provides the port; locally it defaults to 3000.
app.listen(config.port, () => {
  console.log(
    `Petra City API listening on ${config.port} (database: ${config.database ? 'configured' : 'not configured'})`,
  );
});
