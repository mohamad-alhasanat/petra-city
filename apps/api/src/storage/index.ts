import type { StorageConfig } from '../config.ts';
import { createLocalStorage } from './local.ts';
import { createS3Storage } from './s3.ts';
import type { Storage } from './types.ts';

export type { Storage } from './types.ts';
export { assertValidKey, joinUrl } from './types.ts';
export { createLocalStorage } from './local.ts';
export { createS3Storage } from './s3.ts';
export { contentTypeFor, migrateStorage } from './migrate.ts';
export type { MigrationResult } from './migrate.ts';

/** The storage chosen by STORAGE_DRIVER in .env. */
export function createStorage(config: StorageConfig): Storage {
  if (config.driver === 's3') {
    if (!config.s3)
      throw new Error('STORAGE_DRIVER=s3 needs S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY');
    return createS3Storage({ ...config.s3, baseUrl: config.contentBaseUrl });
  }
  return createLocalStorage({ root: config.localRoot, baseUrl: config.contentBaseUrl });
}
