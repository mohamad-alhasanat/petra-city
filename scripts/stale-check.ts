// The weekly check for records to check again (task 1.9; DATA_SOURCES.md → Staleness). It writes the result to the
// change log, so the dashboard's Home shows when it last ran; the list itself is always computed fresh there.
//
// On the server, by cPanel → Cron Jobs (weekly):
//   ~/nodevenv/petra-api/20/bin/node ~/petra-api/stale-check.cjs >> ~/petra-api/logs/stale-check.log 2>&1
// Bundled by apps/api/build.mjs. Needs the database settings in ~/petra-api/.env. Changes no content record; it also
// deletes provider applications rejected more than 14 days ago (Privacy Policy), as the API does hourly.

import { readConfig } from '../apps/api/src/config.ts';
import { recordWeeklyCheck } from '../apps/api/src/content/stale.ts';
import { createDatabase } from '../apps/api/src/db.ts';
import { purgeRejectedApplications } from '../apps/api/src/providers/purge.ts';
import { loadEnvFile } from '../apps/api/src/env.ts';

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
    const items = await recordWeeklyCheck(db, now);
    const purged = await purgeRejectedApplications(db, now);
    if (purged > 0)
      console.log(`${now.toISOString()} deleted ${purged} provider application(s) rejected over 14 days ago.`);
    console.log(`${now.toISOString()} weekly check: ${items.length} record(s) to check again.`);
    for (const item of items) {
      console.log(
        `  ${item.type}/${item.id} last verified ${item.last_verified ?? 'never'} (limit ${item.limit} days)`,
      );
    }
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
