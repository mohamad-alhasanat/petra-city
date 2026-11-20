// The weekly server job (cPanel → Cron Jobs, Mondays): deletes service-provider applications rejected more than 14 days
// ago, with their licence documents (Privacy Policy; the API does the same hourly while it is in use), each deletion in
// the change log.
// Until 2026-11-07 it also listed records to check again by their verification date; Mohamad removed sources and
// verification (Q84), so that check is gone. The file keeps its name so the cron line stays the same:
//   ~/nodevenv/petra-api/20/bin/node ~/petra-api/stale-check.cjs >> ~/petra-api/logs/stale-check.log 2>&1
// Bundled by apps/api/build.mjs. Needs the database settings in ~/petra-api/.env.

import { readConfig } from '../apps/api/src/config.ts';
import { createDatabase } from '../apps/api/src/db.ts';
import { loadEnvFile } from '../apps/api/src/env.ts';
import { purgeRejectedApplications } from '../apps/api/src/providers/purge.ts';
import { createLocalStorage } from '../apps/api/src/storage/index.ts';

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
    // Their licence documents' files are in the private uploads folder (Stage F6).
    const uploads = createLocalStorage({ root: config.storage.uploadsDir, baseUrl: 'http://localhost/uploads' });
    const purged = await purgeRejectedApplications(db, now, uploads);
    console.log(
      `${now.toISOString()} weekly job: ${purged} provider application(s) rejected over 14 days ago deleted.`,
    );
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
