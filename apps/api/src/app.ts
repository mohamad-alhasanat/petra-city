import express from 'express';
import type { Express, NextFunction, Request, Response } from 'express';
import type { MigrationReport } from './migrate.ts';
import { NOT_CONFIGURED } from './migrate.ts';

export type DatabaseStatus = 'ok' | 'not_configured' | 'error';

export interface AppDependencies {
  /** Checks the database connection; resolves to its status. */
  readonly checkDatabase: () => Promise<DatabaseStatus>;
  readonly version: string;
  /** The database schema's migration status (see migrate.ts). */
  readonly schemaStatus?: () => Promise<MigrationReport>;
}

/**
 * The Petra City API. It serves the dashboard only; the visitor app never calls it while touring.
 * Routes answer both with and without the /api prefix, because the cPanel app is mounted at /api.
 */
export function createApp({
  checkDatabase,
  version,
  schemaStatus = async () => NOT_CONFIGURED,
}: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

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
      time: new Date().toISOString(),
    });
  });

  app.use('/api', router);
  app.use('/', router);

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'not_found' });
  });

  // Never leak internals (stack traces, SQL) to the client.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: 'internal_error' });
  });

  return app;
}
