// SYSTEM → App visuals (Mohamad, 2026-11-07): a photo for each of the app's visual slots (the Explore category covers,
// Home's photo of the moment, section covers) replaces the image built into the app, through the content pack.
//
//   GET  /visuals               every slot, with its own photo if it has one (signed-in dashboard users)
//   POST /visuals/:slot         the slot shows this uploaded photo from now on (owner; the content pack is built)
//   POST /visuals/:slot/reset   back to the image built into the app (owner; the photo is deleted when unused, Q90)
//
// Photos are uploaded first (POST /media/upload: WebP made in the browser; the server never processes images).
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import { APP_VISUAL_SLOTS, SetVisualRequestSchema, isAppVisualSlot } from '@petra-city/shared';
import type { AppVisualSlot, AppVisualView } from '@petra-city/shared';
import { writeAudit } from '../audit.ts';
import { me, requirePermission, requireUser } from '../auth/guard.ts';
import { readBody, sendError } from '../http.ts';
import type { Storage } from '../storage/types.ts';
import { fromDbTime, toDbTime } from '../time.ts';
import { deleteFiles, dropUnusedMedia } from './delete.ts';
import type { PackBuilder } from './pack.ts';

export interface VisualDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  readonly uploads: Storage | null;
  readonly pack: PackBuilder | null;
}

export async function visualViews(db: Knex): Promise<AppVisualView[]> {
  const rows = (await db('app_visuals')
    .join('media', 'media.id', 'app_visuals.media_id')
    .select('app_visuals.slot', 'app_visuals.updated_at', 'media.id', 'media.width', 'media.height')) as {
    slot: string;
    updated_at: string;
    id: string;
    width: number | null;
    height: number | null;
  }[];
  const bySlot = new Map(rows.map((r) => [r.slot, r]));
  return APP_VISUAL_SLOTS.map((slot) => {
    const row = bySlot.get(slot);
    return {
      slot,
      media: row ? { id: row.id, url: `/api/media/${row.id}/file`, width: row.width, height: row.height } : null,
      updated_at: row ? fromDbTime(row.updated_at) : null,
    };
  });
}

export function visualRoutes({ db, now, uploads, pack }: VisualDependencies): Router {
  const router = express.Router();
  const manage = requirePermission('visuals.manage');

  const slotOf = (value: unknown): AppVisualSlot | null => {
    const slot = String(value ?? '');
    return isAppVisualSlot(slot) ? slot : null;
  };

  router.get('/visuals', requireUser, async (_req, res) => {
    res.json({ visuals: await visualViews(db) });
  });

  router.post('/visuals/:slot', manage, async (req, res) => {
    const slot = slotOf(req.params.slot);
    if (!slot) return sendError(res, 404, 'not_found');
    const body = readBody(SetVisualRequestSchema, req, res);
    if (!body) return;
    const media = (await db('media').where({ id: body.media_id }).first('id', 'kind')) as
      { id: string; kind: string } | undefined;
    if (!media || media.kind !== 'image') {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'media_id', message: 'media_unknown' }] });
    }
    const { user } = me(res);
    const t = now();
    const before = (await db('app_visuals').where({ slot }).first('media_id')) as { media_id: string } | undefined;
    await db.transaction(async (trx) => {
      await trx('app_visuals').where({ slot }).delete();
      await trx('app_visuals').insert({ slot, media_id: media.id, updated_by: user.id, updated_at: toDbTime(t) });
    });
    // The photo it replaces is deleted when nothing else uses it.
    if (before && before.media_id !== media.id) {
      await deleteFiles(uploads, await db.transaction((trx) => dropUnusedMedia(trx, [before.media_id])));
    }
    await writeAudit(
      db,
      {
        userId: user.id,
        action: 'visual.set',
        entityType: 'app_visuals',
        entityId: slot,
        after: { media_id: media.id },
      },
      t,
    );
    const result = pack ? await pack.build(user.id, 'visuals.set') : null;
    res.json({ visuals: await visualViews(db), pack: result });
  });

  router.post('/visuals/:slot/reset', manage, async (req, res) => {
    const slot = slotOf(req.params.slot);
    if (!slot) return sendError(res, 404, 'not_found');
    const row = (await db('app_visuals').where({ slot }).first('media_id')) as { media_id: string } | undefined;
    if (!row) return res.json({ visuals: await visualViews(db), pack: null });
    const { user } = me(res);
    const t = now();
    await db('app_visuals').where({ slot }).delete();
    await deleteFiles(uploads, await db.transaction((trx) => dropUnusedMedia(trx, [row.media_id])));
    await writeAudit(db, { userId: user.id, action: 'visual.reset', entityType: 'app_visuals', entityId: slot }, t);
    const result = pack ? await pack.build(user.id, 'visuals.reset') : null;
    res.json({ visuals: await visualViews(db), pack: result });
  });

  return router;
}
