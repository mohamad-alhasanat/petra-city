import type { Knex } from 'knex';
import { googleVerifier } from './accounts/google.ts';
import { createApp } from './app.ts';
import type { Config } from './config.ts';
import { databaseCheck } from './db.ts';
import { loadElevation } from './elevation.ts';
import type { Mailer } from './mail.ts';
import { sendmailMailer } from './mail.ts';
import { schemaKeeper } from './migrate.ts';
import { createLocalStorage, createStorage } from './storage/index.ts';

/** Migrates the database, then starts answering requests. */
export async function startServer({
  config,
  db,
  version,
  describe,
  mailer = config.mail.from ? sendmailMailer({ from: config.mail.from }) : null,
  serveLocalContent = false,
  bookingsOpen = config.bookings.open,
  bookingTesters = config.bookings.testers,
  payoutKey = config.payouts.key,
}: {
  config: Config;
  db: Knex | null;
  version: string;
  /** Added to the "listening" log line. */
  describe: string;
  /** Visitor account emails: the server's mail program with MAIL_FROM; local development prints them instead. */
  mailer?: Mailer | null;
  /** Local development: serve the local content pack at /content (the host's web server does it on the server). */
  serveLocalContent?: boolean;
  /** Booking switched on for everyone (C2.1); off on the server until the real payment company (Q102, Q109). */
  bookingsOpen?: boolean;
  /** The accounts that can book and pay in the sandbox while booking is off (BOOKING_TESTERS, Q153 A). */
  bookingTesters?: readonly string[];
  /** Seals the providers' payout details (PAYOUT_KEY; local development makes its own). */
  payoutKey?: Buffer | null;
}): Promise<void> {
  // The schema is brought up to date before the API answers (a deploy applies new migrations this way).
  const schema = schemaKeeper(db);
  await schema.start();
  // Trail ascent and descent (Q57); without the file they stay empty.
  const elevation = loadElevation();
  // Draft photos and audio: a private folder, never the public web root (docs/HOSTING.md → Server layout).
  const uploads = createLocalStorage({ root: config.storage.uploadsDir, baseUrl: 'http://localhost/uploads' });
  const app = createApp({
    checkDatabase: databaseCheck(db),
    version,
    schemaStatus: schema.status,
    db,
    auth: config.auth,
    elevation,
    uploads,
    // The content pack goes to the public store: on the server, the subdomain's web root (docs/HOSTING.md).
    content: createStorage(config.storage),
    monitoring: { config: config.monitoring, quotaBytes: config.storage.quotaBytes },
    mailer,
    localContentRoot: serveLocalContent && config.storage.driver === 'local' ? config.storage.localRoot : null,
    bookingsOpen,
    bookingTesters,
    payoutKey,
    // Google sign-in (M1.4) checks tokens against Google's public keys, for the client IDs in GOOGLE_CLIENT_IDS.
    google: config.google.clientIds.length > 0 ? googleVerifier(config.google.clientIds) : null,
  });

  // cPanel's Node.js hosting (Phusion Passenger) provides the port; locally it defaults to 3000.
  app.listen(config.port, () => {
    console.log(
      `Petra City API listening on ${config.port}; ${describe}; elevation ${elevation ? 'loaded' : 'file missing'}`,
    );
  });
}
