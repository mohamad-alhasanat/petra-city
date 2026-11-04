// Copies every file from the local storage driver to the s3 driver (e.g. Cloudflare R2),
// then verifies the file count and every file's size before anything is switched.
// It never deletes the originals. Switching STORAGE_DRIVER / CONTENT_BASE_URL is a separate, manual step.
//
// Locally:       node scripts/migrate-storage.ts [--dry-run] [--env path/to/.env]
// On the server: ~/nodevenv/petra-api/20/bin/node ~/petra-api/migrate-storage.cjs [--dry-run]   (bundled by apps/api/build.mjs)
// Needs in .env: STORAGE_LOCAL_ROOT, CONTENT_BASE_URL, S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY.

import { existsSync } from 'node:fs';
import { readConfig } from '../apps/api/src/config.ts';
import { createLocalStorage, createS3Storage, migrateStorage } from '../apps/api/src/storage/index.ts';

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const envIndex = args.indexOf('--env');
  const envFile = envIndex >= 0 ? args[envIndex + 1] : '.env';
  if (envFile && existsSync(envFile)) process.loadEnvFile(envFile);

  const { storage } = readConfig();
  if (!storage.s3) {
    console.error('S3 settings are missing (S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY).');
    return 1;
  }
  const source = createLocalStorage({ root: storage.localRoot, baseUrl: storage.contentBaseUrl });
  const target = createS3Storage({ ...storage.s3, baseUrl: storage.contentBaseUrl });

  const result = await migrateStorage(source, target, { dryRun });
  const megabytes = (result.bytes / 1024 / 1024).toFixed(1);
  console.log(`${result.files} files, ${megabytes} MB in ${storage.localRoot}${dryRun ? ' (dry run)' : ''}`);
  console.log(`${dryRun ? 'Would copy' : 'Copied'} ${result.copied}, already there ${result.skipped}`);
  if (dryRun) return 0;
  if (result.problems.length > 0) {
    console.error(`Verification FAILED for ${result.problems.length} file(s). Do not switch STORAGE_DRIVER.`);
    for (const problem of result.problems.slice(0, 50)) console.error(`  ${problem}`);
    return 1;
  }
  console.log(`Verified: all ${result.files} files are in s3 with matching sizes. Safe to switch STORAGE_DRIVER=s3.`);
  return 0;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
