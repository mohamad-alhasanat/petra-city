import type { Knex } from 'knex';
import type { Migration } from './migrations/index.ts';
import { MIGRATIONS } from './migrations/index.ts';

export interface MigrationReport {
  /** "ok": the schema is up to date; "error": a migration failed (the API still answers /health). */
  readonly status: 'ok' | 'error' | 'not_configured';
  /** The newest migration applied, e.g. "003_operations". */
  readonly latest: string | null;
  /** Migrations applied by this run. */
  readonly applied: readonly string[];
  readonly error?: string;
}

export const NOT_CONFIGURED: MigrationReport = { status: 'not_configured', latest: null, applied: [] };

const source = (migrations: readonly Migration[]): Knex.MigrationSource<Migration> => ({
  getMigrations: async () => [...migrations],
  getMigrationName: (migration) => migration.name,
  getMigration: async (migration) => migration,
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Brings the database schema up to date. Runs when the API starts, so a deploy applies new migrations by itself
 * (deploy.sh takes a database backup first). cPanel may start several API processes at once: Knex's lock lets
 * one of them migrate while the others wait and retry.
 */
export async function runMigrations(
  db: Knex,
  { migrations = MIGRATIONS, retries = 15, retryDelayMs = 2000 } = {},
): Promise<MigrationReport> {
  const config = { migrationSource: source(migrations), tableName: 'knex_migrations' };
  const latest = migrations.at(-1)?.name ?? null;
  for (let attempt = 1; ; attempt++) {
    try {
      const [, applied] = (await db.migrate.latest(config)) as [number, string[]];
      if (applied.length > 0) console.log(`Database migrations applied: ${applied.join(', ')}`);
      return { status: 'ok', latest, applied };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/already locked/i.test(message) && attempt < retries) {
        await sleep(retryDelayMs);
        continue;
      }
      console.error('Database migration failed:', message);
      return { status: 'error', latest: null, applied: [], error: message };
    }
  }
}

/**
 * Keeps the schema status for /health. If migrating failed (for example MySQL was briefly down when the API
 * started), it tries again at most once a minute when the status is read.
 */
export function schemaKeeper(db: Knex | null, retryAfterMs = 60_000) {
  let report: MigrationReport = NOT_CONFIGURED;
  let lastRun = 0;
  let running: Promise<MigrationReport> | null = null;

  const run = (): Promise<MigrationReport> => {
    if (!db) return Promise.resolve(NOT_CONFIGURED);
    running ??= runMigrations(db).then((result) => {
      report = result;
      lastRun = Date.now();
      running = null;
      return result;
    });
    return running;
  };

  return {
    /** Migrates now (called once at startup). */
    start: run,
    /** The current status, retrying a failed migration when it is due. */
    async status(): Promise<MigrationReport> {
      if (report.status === 'error' && Date.now() - lastRun >= retryAfterMs) return run();
      return report;
    },
  };
}
