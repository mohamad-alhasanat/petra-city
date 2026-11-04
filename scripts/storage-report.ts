// The daily storage report (task 1.10; docs/HOSTING.md → Storage monitoring): measures the account's disk use and
// saves one row to storage_usage, counts the week's 503 and 508 answers from the subdomain's access logs, and at 85% or
// more emails ALERT_EMAIL (at most once a week, sooner if it reaches 95%). It deletes nothing.
//
// On the server, by cPanel → Cron Jobs (daily, after the 03:15 backup):
//   /home/siqexper/nodevenv/petra-api/20/bin/node /home/siqexper/petra-api/storage-report.cjs >> /home/siqexper/petra-api/logs/storage-report.log 2>&1
// Bundled by apps/api/build.mjs. Needs the settings in ~/petra-api/.env.

import { readConfig } from '../apps/api/src/config.ts';
import { createDatabase } from '../apps/api/src/db.ts';
import { loadEnvFile } from '../apps/api/src/env.ts';
import {
  alertIfNeeded,
  measureUsage,
  saveUsage,
  sendmailMailer,
  updateErrorCounts,
} from '../apps/api/src/monitoring/storage.ts';
import { createLocalStorage, createStorage } from '../apps/api/src/storage/index.ts';

const mb = (bytes: number) => `${Math.round(bytes / 1024 / 1024)} MB`;

async function main(): Promise<number> {
  const envFile = loadEnvFile();
  const config = readConfig();
  if (!config.database) {
    console.error(`No database settings found${envFile ? ` in ${envFile}` : ' (.env not found)'}.`);
    return 1;
  }
  const db = createDatabase(config.database);
  try {
    const now = new Date();
    const started = Date.now();
    const deps = {
      db,
      content: createStorage(config.storage),
      uploads: createLocalStorage({ root: config.storage.uploadsDir, baseUrl: 'http://localhost/uploads' }),
      monitoring: config.monitoring,
      quotaBytes: config.storage.quotaBytes,
    };
    const usage = await measureUsage(deps);
    await saveUsage(db, usage, now);
    await updateErrorCounts(db, config.monitoring, now);
    const percent = usage.quota ? `${Math.round((usage.total / usage.quota) * 100)}%` : 'no quota set';
    console.log(
      `${now.toISOString()} ${mb(usage.total)} used (${percent}) in ${Math.round((Date.now() - started) / 1000)} s: ` +
        `content ${mb(usage.content)}, images ${mb(usage.images)}, audio ${mb(usage.audio)}, database ${mb(usage.database)}, ` +
        `logs ${mb(usage.logs)}, backups ${mb(usage.backups)}, other ${mb(usage.other)}.`,
    );
    const dashboard = `${config.storage.contentBaseUrl.replace(/\/+$/, '')}/admin/#/storage`;
    const alert = await alertIfNeeded(db, config.monitoring, usage, sendmailMailer(), now, dashboard);
    if (alert !== 'not_needed') console.log(`  Storage warning: ${alert.replace('_', ' ')}.`);
    return 0;
  } finally {
    await db.destroy();
  }
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
