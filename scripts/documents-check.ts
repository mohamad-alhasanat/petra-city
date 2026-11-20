// The daily server job for licence documents (Stage F6, Q173, Q208; cPanel → Cron Jobs, every day at 06:00):
// sends the reminders that are due (the first notice, 7 days left, the day the listings leave) and, when a business's
// 30 days are over without a checked document, builds the app's content again without its listings. The API does the
// same hourly while it is in use; this job makes sure it happens on a quiet day too. Each reminder is sent once.
//   ~/nodevenv/petra-api/20/bin/node ~/petra-api/documents-check.cjs >> ~/petra-api/logs/documents-check.log 2>&1
// Bundled by apps/api/build.mjs. Needs the database settings (and MAIL_FROM for the emails) in ~/petra-api/.env.

import { readConfig } from '../apps/api/src/config.ts';
import { createPackBuilder } from '../apps/api/src/content/pack.ts';
import { createDatabase } from '../apps/api/src/db.ts';
import { loadEnvFile } from '../apps/api/src/env.ts';
import { sendmailMailer } from '../apps/api/src/mail.ts';
import { runDocumentsCheck } from '../apps/api/src/providers/documents.ts';
import { createLocalStorage, createStorage } from '../apps/api/src/storage/index.ts';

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
    const uploads = createLocalStorage({ root: config.storage.uploadsDir, baseUrl: 'http://localhost/uploads' });
    const pack = createPackBuilder({ db, now: () => new Date(), uploads, content: createStorage(config.storage) });
    const mailer = config.mail.from ? sendmailMailer({ from: config.mail.from }) : null;
    const { reminded, paused } = await runDocumentsCheck({ db, mailer, pack }, now);
    console.log(
      `${now.toISOString()} documents check: ${reminded} reminder(s) sent, ${paused} business(es) whose listings left the app${mailer ? '' : ' (no MAIL_FROM: no emails)'}.`,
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
