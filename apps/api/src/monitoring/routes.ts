// Storage in the dashboard (task 1.10):
//
//   GET  /storage            the latest measurement, its level, 503/508 answers this week, and cleanup suggestions
//   POST /storage/measure    measure now (the owner; the daily cron job does it otherwise)
//   POST /storage/cleanup    delete suggested items the owner confirmed
import express from 'express';
import type { Router } from 'express';
import { CleanupRequestSchema } from '@petra-city/shared';
import type { CleanupResult } from '@petra-city/shared';
import { me, requirePermission, requireUser } from '../auth/guard.ts';
import { readBody, sendError } from '../http.ts';
import type { MonitoringDependencies } from './storage.ts';
import { MeasureTimeout, cleanUp, measureUsage, saveUsage, storageStatus, updateErrorCounts } from './storage.ts';

export function storageRoutes(deps: MonitoringDependencies & { now: () => Date }): Router {
  const router = express.Router();

  router.get('/storage', requireUser, async (_req, res) => {
    res.json(await storageStatus(deps, deps.now()));
  });

  router.post('/storage/measure', requirePermission('storage.manage'), async (_req, res) => {
    const at = deps.now();
    try {
      await saveUsage(deps.db, await measureUsage(deps), at);
    } catch (error) {
      if (error instanceof MeasureTimeout) return sendError(res, 503, 'measure_too_slow');
      throw error;
    }
    await updateErrorCounts(deps.db, deps.monitoring, at);
    res.json(await storageStatus(deps, at));
  });

  router.post('/storage/cleanup', requirePermission('storage.manage'), async (req, res) => {
    const body = readBody(CleanupRequestSchema, req, res);
    if (!body) return;
    const { user } = me(res);
    const at = deps.now();
    const done = await cleanUp(deps, body.kind, body.items, user.id, at);
    const result: CleanupResult = { ...done, status: await storageStatus(deps, at) };
    res.json(result);
  });

  return router;
}
