import { join } from 'node:path';
import { googleClientIds } from './accounts/google.ts';
import { payoutKeyOf } from './payouts/seal.ts';
/** Runtime configuration, read from environment variables (on the server: the app's .env file). */
export interface DatabaseConfig {
  readonly host: string;
  readonly port: number;
  /**
   * DATABASE_SOCKET: MySQL's Unix socket. On cPanel the database users exist only for "localhost",
   * which MySQL matches for socket connections; a TCP connection arrives as ::1 or 127.0.0.1 and is refused.
   * When set, host and port are ignored.
   */
  readonly socketPath?: string;
  readonly database: string;
  readonly user: string;
  readonly password: string;
}

export interface StorageConfig {
  /** STORAGE_DRIVER: "local" (default, a folder on the account) or "s3" (R2 or any S3-compatible store). */
  readonly driver: 'local' | 's3';
  /** STORAGE_LOCAL_ROOT: folder for the local driver. */
  readonly localRoot: string;
  /** CONTENT_BASE_URL: every public file URL is built from this; never a hard-coded hostname. */
  readonly contentBaseUrl: string;
  readonly s3: {
    readonly endpoint: string;
    readonly bucket: string;
    readonly region: string;
    readonly accessKeyId: string;
    readonly secretAccessKey: string;
  } | null;
  /** STORAGE_QUOTA_BYTES: the account's disk quota, for the storage report (null when unset). */
  readonly quotaBytes: number | null;
  /**
   * UPLOADS_DIR: private folder for draft photos and audio (never public; the API serves them to signed-in editors).
   * Default ~/petra-uploads (docs/HOSTING.md → Server layout).
   */
  readonly uploadsDir: string;
}

export interface AuthConfig {
  /**
   * SETUP_CODE: Mohamad types a code of his choice into the server's .env (at least 12 characters) and enters it
   * on the one-time setup page to create the owner account. Setup closes for good once an account exists.
   */
  readonly setupCode: string | null;
  /** COOKIE_SECURE: the session cookie's Secure flag (HTTPS only). Default true; local development turns it off. */
  readonly cookieSecure: boolean;
  /** BCRYPT_COST: bcryptjs work factor (default 12). */
  readonly bcryptCost: number;
}

/** Storage monitoring (task 1.10; docs/HOSTING.md → Storage monitoring). Paths are on the hosting account. */
export interface MonitoringConfig {
  /** The account's home folder: its size plus the database is the account total. ACCOUNT_HOME, default HOME. */
  readonly home: string;
  /** Database dumps (~/backups). */
  readonly backupsDir: string;
  /** The API's own logs (~/petra-api/logs). */
  readonly appLogsDir: string;
  /** cPanel's monthly raw access log archives (~/logs), read for 503 and 508 counts. */
  readonly rawLogsDir: string;
  /** The subdomain whose raw logs are ours (from CONTENT_BASE_URL), e.g. petracity.siqexperiance.com. */
  readonly siteName: string | null;
  /** ALERT_EMAIL (Q47): where the 85% warning goes. Kept only in the server's .env. */
  readonly alertEmail: string | null;
}

/** Email the API sends: visitor account codes (step M1.1). The storage alert has its own address (ALERT_EMAIL). */
export interface MailConfig {
  /**
   * MAIL_FROM: the sender, e.g. `Petra City <no-reply@siqexperiance.com>` (an address on siqexperiance.com, so the
   * server's SPF and DKIM cover it). Without it the API sends no account email, and sign-up answers mail_unavailable.
   */
  readonly from: string | null;
}

export const SETUP_CODE_MIN_LENGTH = 12;

export interface Config {
  readonly port: number;
  /** null when the database variables are not set (local development without MySQL). */
  readonly database: DatabaseConfig | null;
  readonly storage: StorageConfig;
  readonly auth: AuthConfig;
  readonly monitoring: MonitoringConfig;
  readonly mail: MailConfig;
  /**
   * Booking (C2.1) and paying (Part 6). Payments stay the sandbox until the real payment company is chosen (Q102, Q109).
   * BOOKINGS_OPEN=true opens booking to every account (Mohamad, 2026-12-27, Q347: while only he has the app); it must be
   * off before anyone else gets the app, unless the real payment company is connected. Without it, BOOKING_TESTERS names
   * the accounts (their emails, separated by commas) that can book and pay in the sandbox (Q153 A). Local development
   * switches booking on for every account.
   */
  readonly bookings: { readonly open: boolean; readonly testers: readonly string[] };
  /**
   * Payouts (C4): PAYOUT_KEY seals the providers' payout details (32 random bytes in base64, made on the server and
   * kept only in its .env). Without it, payout details cannot be saved or read.
   */
  readonly payouts: { readonly key: Buffer | null };
  /**
   * Google sign-in (M1.4): GOOGLE_CLIENT_IDS names the Google OAuth client IDs whose ID tokens the API accepts (the Web
   * client the app names; separated by commas). Not secret. Empty: "Continue with Google" answers google_unavailable.
   */
  readonly google: { readonly clientIds: readonly string[] };
}

/** BOOKING_TESTERS, read: the emails as accounts keep them (lower case); anything that is not an email is left out. */
export function testerEmails(value: string | undefined): string[] {
  return (value ?? '')
    .split(/[\s,;]+/)
    .map((email) => email.trim().toLowerCase())
    .filter((email) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email));
}

/** MAIL_FROM, checked: one line, with an email address (alone or as `Name <address>`). */
function mailFrom(value: string | undefined): string | null {
  const from = value?.trim();
  if (!from) return null;
  if (/[\r\n]/.test(from) || !/^([^<>]*<[^<>\s]+@[^<>\s]+>|[^<>\s]+@[^<>\s]+)$/.test(from)) {
    throw new Error(`MAIL_FROM must be an address such as "Petra City <no-reply@siqexperiance.com>", got "${from}"`);
  }
  return from;
}

/** The host name of a URL, or null. */
function hostOf(url: string | undefined): string | null {
  try {
    return url ? new URL(url).hostname : null;
  } catch {
    return null;
  }
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const { DATABASE_HOST, DATABASE_PORT, DATABASE_SOCKET, DATABASE_NAME, DATABASE_USER, DATABASE_PASSWORD } = env;
  const database =
    DATABASE_NAME && DATABASE_USER && DATABASE_PASSWORD
      ? {
          host: DATABASE_HOST || 'localhost',
          port: Number(DATABASE_PORT || 3306),
          ...(DATABASE_SOCKET ? { socketPath: DATABASE_SOCKET } : {}),
          database: DATABASE_NAME,
          user: DATABASE_USER,
          password: DATABASE_PASSWORD,
        }
      : null;

  const driver = env.STORAGE_DRIVER === 's3' ? 's3' : 'local';
  if (env.STORAGE_DRIVER && env.STORAGE_DRIVER !== 'local' && env.STORAGE_DRIVER !== 's3') {
    throw new Error(`STORAGE_DRIVER must be "local" or "s3", got "${env.STORAGE_DRIVER}"`);
  }
  const { S3_ENDPOINT, S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = env;
  const s3 =
    S3_ENDPOINT && S3_BUCKET && S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY
      ? {
          endpoint: S3_ENDPOINT,
          bucket: S3_BUCKET,
          region: S3_REGION || 'auto',
          accessKeyId: S3_ACCESS_KEY_ID,
          secretAccessKey: S3_SECRET_ACCESS_KEY,
        }
      : null;
  const quota = Number(env.STORAGE_QUOTA_BYTES);
  const bcryptCost = Number(env.BCRYPT_COST || 12);
  if (!Number.isInteger(bcryptCost) || bcryptCost < 4 || bcryptCost > 15) {
    throw new Error(`BCRYPT_COST must be a whole number from 4 to 15, got "${env.BCRYPT_COST}"`);
  }

  const home = env.ACCOUNT_HOME || env.HOME || env.USERPROFILE || '.';
  return {
    port: Number(env.PORT || 3000),
    database,
    storage: {
      driver,
      localRoot: env.STORAGE_LOCAL_ROOT || 'storage',
      // Keys start with content/ (the pack, task 1.7), so the base is the site's root: …/content/manifest.json.
      contentBaseUrl: env.CONTENT_BASE_URL || 'http://localhost:3000',
      s3,
      quotaBytes: Number.isFinite(quota) && quota > 0 ? quota : null,
      uploadsDir: env.UPLOADS_DIR || join(env.HOME || env.USERPROFILE || '.', 'petra-uploads'),
    },
    monitoring: {
      home,
      backupsDir: join(home, 'backups'),
      appLogsDir: join(home, 'petra-api', 'logs'),
      rawLogsDir: join(home, 'logs'),
      siteName: hostOf(env.CONTENT_BASE_URL),
      alertEmail: env.ALERT_EMAIL?.trim() || null,
    },
    auth: {
      setupCode: env.SETUP_CODE?.trim() || null,
      cookieSecure: env.COOKIE_SECURE !== 'false',
      bcryptCost,
    },
    mail: { from: mailFrom(env.MAIL_FROM) },
    // Booking for every account only with BOOKINGS_OPEN=true (Q347); otherwise only the named accounts book (Q153 A).
    bookings: { open: env.BOOKINGS_OPEN?.trim().toLowerCase() === 'true', testers: testerEmails(env.BOOKING_TESTERS) },
    payouts: { key: payoutKeyOf(env.PAYOUT_KEY) },
    google: { clientIds: googleClientIds(env.GOOGLE_CLIENT_IDS) },
  };
}
