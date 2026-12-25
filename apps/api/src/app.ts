import { join } from 'node:path';
import express from 'express';
import type { Express, NextFunction, Request, Response } from 'express';
import type { Knex } from 'knex';
import type { ElevationGrid } from '@petra-city/shared';
import type { GoogleVerifier } from './accounts/google.ts';
import { accountRoutes } from './accounts/routes.ts';
import { adminBookingRoutes } from './bookings/admin.ts';
import { providerBookingRoutes } from './bookings/provider.ts';
import { adminMoneyRoutes } from './payouts/admin.ts';
import { payoutRoutes } from './payouts/routes.ts';
import { bookingRoutes, minuteExpiry } from './bookings/routes.ts';
import { sandboxPayRoutes } from './payments/sandbox.ts';
import { adminReviewRoutes } from './reviews/admin.ts';
import { searchRoutes } from './search/routes.ts';
import { reviewReplyRoutes } from './reviews/provider.ts';
import { reviewRoutes } from './reviews/routes.ts';
import { documentRoutes, hourlyDocumentsCheck } from './providers/documents.ts';
import { hourlyPurge } from './providers/purge.ts';
import { availabilityRoutes } from './providers/availability.ts';
import { departureRoutes } from './providers/departures.ts';
import { profileRoutes } from './providers/profile.ts';
import { providerUpdateRoutes } from './providers/updates.ts';
import { notificationRoutes } from './accounts/notifications.ts';
import { providerListingRoutes } from './providers/listings.ts';
import { providerReviewRoutes } from './providers/routes.ts';
import { loadAccount } from './accounts/sessions.ts';
import { loadSession } from './auth/guard.ts';
import { accessRoutes } from './auth/routes.ts';
import type { AuthConfig } from './config.ts';
import { contentRoutes } from './content/routes.ts';
import { optionRoutes } from './content/options.ts';
import { visualRoutes } from './content/visuals.ts';
import { plannerRoutes } from './content/planner.ts';
import { stayRoutes } from './content/stays.ts';
import { mediaRoutes } from './content/media.ts';
import { createPackBuilder } from './content/pack.ts';
import { packRoutes } from './content/pack-routes.ts';
import { previewRoutes } from './content/preview.ts';
import type { MonitoringConfig } from './config.ts';
import { storageRoutes } from './monitoring/routes.ts';
import { trailPartRoutes } from './content/trail-parts.ts';
import { safePointRoutes } from './content/safe-points.ts';
import type { Storage } from './storage/index.ts';
import { sameSiteJsonOnly, sendError } from './http.ts';
import type { Mailer } from './mail.ts';
import type { MigrationReport } from './migrate.ts';
import { NOT_CONFIGURED } from './migrate.ts';

export type DatabaseStatus = 'ok' | 'not_configured' | 'error';

export interface AppDependencies {
  /** Checks the database connection; resolves to its status. */
  readonly checkDatabase: () => Promise<DatabaseStatus>;
  readonly version: string;
  /** The database schema's migration status (see migrate.ts). */
  readonly schemaStatus?: () => Promise<MigrationReport>;
  /** The database, for the login and content routes; null when it is not configured. */
  readonly db?: Knex | null;
  readonly auth?: AuthConfig;
  /** The clock (tests move it forward). */
  readonly now?: () => Date;
  /** The district elevation file (Q57) for trail ascent and descent. */
  readonly elevation?: ElevationGrid | null;
  /** The private folder for draft photos and audio (UPLOADS_DIR); without it the media routes are off. */
  readonly uploads?: Storage | null;
  /** The public content store (STORAGE_DRIVER, CONTENT_BASE_URL), where publishing writes the content pack. */
  readonly content?: Storage | null;
  /** Storage monitoring (task 1.10): the account's folders and the quota; without it the storage routes are off. */
  readonly monitoring?: { readonly config: MonitoringConfig; readonly quotaBytes: number | null } | null;
  /** Sends visitor account emails (codes); null when MAIL_FROM is not set (step M1.1). */
  readonly mailer?: Mailer | null;
  /**
   * Local development only: the local content store's folder, whose content pack is served at /content as the host's
   * web server serves it (docs/DEV_SETUP.md), so a phone can read what the local dashboard publishes. Never on the
   * server.
   */
  readonly localContentRoot?: string | null;
  /** Booking is switched on for everyone (C2.1): off for real visitors until the real payment company (Q102, Q109). */
  readonly bookingsOpen?: boolean;
  /** The accounts (emails) that can book and pay in the sandbox while booking is off (BOOKING_TESTERS, Q153 A). */
  readonly bookingTesters?: readonly string[];
  /** Seals the providers' payout details (C4, PAYOUT_KEY); without it they cannot be saved or read. */
  readonly payoutKey?: Buffer | null;
  /** Checks Google's ID tokens (M1.4, GOOGLE_CLIENT_IDS); without it "Continue with Google" is unavailable. */
  readonly google?: GoogleVerifier | null;
}

const DEFAULT_AUTH: AuthConfig = { setupCode: null, cookieSecure: true, bcryptCost: 12 };

/**
 * The Petra City API. It serves the dashboard, and the visitor accounts (step M1.1: sign-in, and later bookings and
 * reviews). Browsing never calls it: the app tours offline from the content pack.
 * Routes answer both with and without the /api prefix, because the cPanel app is mounted at /api.
 */
export function createApp({
  checkDatabase,
  version,
  schemaStatus = async () => NOT_CONFIGURED,
  db = null,
  auth = DEFAULT_AUTH,
  now = () => new Date(),
  elevation = null,
  uploads = null,
  content = null,
  monitoring = null,
  mailer = null,
  localContentRoot = null,
  bookingsOpen = false,
  bookingTesters = [],
  payoutKey = null,
  google = null,
}: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.use(sameSiteJsonOnly);
  // Nothing the API answers may be stored by a browser or by Cloudflare.
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  const router = express.Router();

  router.get('/health', async (_req: Request, res: Response) => {
    const database = await checkDatabase();
    const schema = database === 'ok' ? await schemaStatus() : NOT_CONFIGURED;
    const degraded = database === 'error' || schema.status === 'error';
    res.status(degraded ? 503 : 200).json({
      status: degraded ? 'degraded' : 'ok',
      service: 'petra-city-api',
      version,
      database,
      // "ok" once every migration has run; "migration" names the newest one.
      schema: schema.status,
      migration: schema.latest,
      // Whether visitor account emails can go out (MAIL_FROM set).
      mail: mailer ? 'ok' : 'not_configured',
      // Whether "Continue with Google" can check Google's tokens (GOOGLE_CLIENT_IDS set; M1.4).
      google: google ? 'ok' : 'not_configured',
      time: new Date().toISOString(),
    });
  });

  // Everything except /health needs the database with an up-to-date schema, and knows who is signed in.
  const withDatabase = [
    '/auth',
    '/users',
    '/content',
    '/sources',
    '/audit',
    '/network',
    '/trails',
    '/trail-nodes',
    '/trail-edges',
    '/segment-closures',
    '/media',
    '/places',
    '/activities',
    '/amenities',
    '/content-pack',
    '/export',
    '/storage',
    '/providers',
    '/provider-updates',
    '/bookings',
    '/marketplace',
    '/options',
    '/visuals',
    // Petra City's settings (Stage F8): the pin stays' distances are measured from.
    '/settings',
    '/search',
    '/safe-points',
    // The sandbox's payment page (Part 6), opened in the phone's browser.
    '/pay',
  ];
  // Visitor accounts: their own sessions (a bearer token), never the dashboard's cookie.
  const accountPaths = ['/account'];
  router.use([...withDatabase, ...accountPaths], async (_req: Request, res: Response, next: NextFunction) => {
    if (!db || (await schemaStatus()).status !== 'ok') return sendError(res, 503, 'database_unavailable');
    next();
  });
  if (db) {
    // Rejected provider applications are deleted 14 days after the rejection (Privacy Policy), checked hourly.
    const purge = hourlyPurge(db, now, uploads);
    // Publishing builds the content pack the app downloads (task 1.7).
    const pack = content ? createPackBuilder({ db, now, uploads, content }) : null;
    // Bookings the provider did not answer in time expire (Q107), checked at most once a minute (C2.1); they count in
    // the Petra City order, so the ranking file follows (Stage F1).
    const expiry = minuteExpiry(db, now, mailer, pack ? () => pack.refreshRanking() : undefined);
    // Licence documents (Stage F6): the reminders and, after 30 days without a checked document, the listings leaving
    // the app (Q173, Q208), checked hourly; the daily server job does the same (scripts/documents-check.ts).
    const documentsCheck = hourlyDocumentsCheck({ db, mailer, pack }, now);
    router.use([...withDatabase, ...accountPaths], async (_req: Request, _res: Response, next: NextFunction) => {
      await purge();
      await expiry();
      await documentsCheck();
      next();
    });
    router.use(withDatabase, loadSession(db, now, { secure: auth.cookieSecure }));
    router.use(accessRoutes({ db, config: auth, now }));
    // Booking's own paths know the visitor too, when the app says who it is: booking may be open for them (Q153 A).
    router.use([...accountPaths, '/bookings'], loadAccount(db, now));
    router.use(accountRoutes({ db, config: auth, mailer, now, pack, uploads, google }));
    router.use(providerListingRoutes({ db, now, uploads }));
    router.use(availabilityRoutes({ db, now, pack }));
    // The new Driver's shared departures (Stage H3): added and cancelled at once (Q332 A).
    router.use(departureRoutes({ db, now, mailer, pack }));
    router.use(profileRoutes({ db, now, uploads }));
    router.use(notificationRoutes({ db, now }));
    router.use(bookingRoutes({ db, now, mailer, open: bookingsOpen, testers: bookingTesters, pack }));
    router.use(sandboxPayRoutes({ db, now, mailer, pack }));
    router.use(providerBookingRoutes({ db, now, mailer, pack }));
    router.use(payoutRoutes({ db, now, mailer, payoutKey }));
    router.use(reviewRoutes({ db, now, pack, mailer }));
    router.use(reviewReplyRoutes({ db, now, pack, mailer }));
    router.use(providerUpdateRoutes({ db, now, mailer }));
    router.use(documentRoutes({ db, now, uploads, mailer, pack }));
    router.use(providerReviewRoutes({ db, mailer, now, pack, uploads }));
    router.use(adminBookingRoutes({ db, now, mailer }));
    router.use(adminMoneyRoutes({ db, now, mailer, pack, payoutKey }));
    router.use(adminReviewRoutes({ db, now, pack, mailer }));
    router.use(previewRoutes({ db, now }));
    router.use(optionRoutes({ db, now, pack }));
    router.use(visualRoutes({ db, now, uploads, pack }));
    // Before contentRoutes: its /content/:type/:id/:action would answer this stay's official rating otherwise.
    router.use(stayRoutes({ db, now, pack }));
    router.use(plannerRoutes({ db, now, pack }));
    // The dashboard's search box (E1, Q135).
    router.use(searchRoutes({ db }));
    router.use(contentRoutes({ db, now, elevation, pack, mailer, uploads }));
    router.use(safePointRoutes({ db }));
    router.use(trailPartRoutes({ db, now, elevation, pack, uploads }));
    if (uploads) router.use(mediaRoutes({ db, now, uploads }));
    if (content && pack) router.use(packRoutes({ db, content, pack }));
    if (monitoring) {
      router.use(
        storageRoutes({ db, content, uploads, monitoring: monitoring.config, quotaBytes: monitoring.quotaBytes, now }),
      );
    }
  }

  // A file that is not there falls through to the API's own routes.
  if (localContentRoot) app.use('/content', express.static(join(localContentRoot, 'content'), { index: false }));
  app.use('/api', router);
  app.use('/', router);

  app.use((_req: Request, res: Response) => {
    sendError(res, 404, 'not_found');
  });

  // Never leak internals (stack traces, SQL) to the client.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    // A body that is not valid JSON is the client's mistake, not ours.
    if ((err as { type?: string }).type === 'entity.parse.failed') return sendError(res, 400, 'invalid_request');
    console.error(err);
    sendError(res, 500, 'internal_error');
  });

  return app;
}
