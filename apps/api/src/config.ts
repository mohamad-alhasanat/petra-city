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
}

export interface Config {
  readonly port: number;
  /** null when the database variables are not set (local development without MySQL). */
  readonly database: DatabaseConfig | null;
  readonly storage: StorageConfig;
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

  return {
    port: Number(env.PORT || 3000),
    database,
    storage: {
      driver,
      localRoot: env.STORAGE_LOCAL_ROOT || 'storage',
      contentBaseUrl: env.CONTENT_BASE_URL || 'http://localhost:3000/content',
      s3,
      quotaBytes: Number.isFinite(quota) && quota > 0 ? quota : null,
    },
  };
}
