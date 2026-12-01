// The daily money check (C4.2, suggestions c and d; cPanel → Cron Jobs, every day at 07:00, set up at deploy): emails
// Mohamad 2 days before payout day and while refunds wait for him, and asks providers the payout pays for their payout
// details when they have none (once per payout).
//   ~/nodevenv/petra-api/20/bin/node ~/petra-api/money-check.cjs >> ~/petra-api/logs/money-check.log 2>&1
// Bundled by apps/api/build.mjs. Needs the database settings and MAIL_FROM in ~/petra-api/.env.

import { readConfig } from '../apps/api/src/config.ts';
import { createDatabase } from '../apps/api/src/db.ts';
import { loadEnvFile } from '../apps/api/src/env.ts';
import { sendmailMailer } from '../apps/api/src/mail.ts';
import { runMoneyCheck } from '../apps/api/src/payouts/check.ts';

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
    const mailer = config.mail.from ? sendmailMailer({ from: config.mail.from }) : null;
    const { owner_emails, asked } = await runMoneyCheck({ db, mailer }, now);
    console.log(
      `${now.toISOString()} money check: ${owner_emails} email(s) to the owner, ${asked} provider(s) asked for payout details${mailer ? '' : ' (no MAIL_FROM: no emails)'}.`,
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
