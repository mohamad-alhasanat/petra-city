// Preview in app (task 1.8): a record's current saved version exactly as the app would get it if it were published now
// (the same transform and checks as the content pack), with its draft photos and, for a trail, its route, points,
// closures and linked places.
//
//   GET /content/:type/:id/preview
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import { CONTENT_TYPES, isContentType, isUlid } from '@petra-city/shared';
import type { LocalizedText, PackClosure, PackPreview, PackRecord, SegmentClosure } from '@petra-city/shared';
import { requireUser } from '../auth/guard.ts';
import { sendError } from '../http.ts';
import { prepareRecord, snapshotFor } from './pack.ts';
import { fromRow } from './rows.ts';

type Values = Record<string, unknown>;

export function previewRoutes({ db, now }: { db: Knex; now: () => Date }): Router {
  const router = express.Router();

  router.get('/content/:type/:id/preview', requireUser, async (req, res) => {
    const type = String(req.params.type);
    const id = String(req.params.id);
    if (!isContentType(type) || !isUlid(id)) return sendError(res, 404, 'not_found');
    const row = (await db(type).where({ id }).first()) as Values | undefined;
    if (!row) return sendError(res, 404, 'not_found');
    const { published_data: _published, ...current } = fromRow<Values>(type, row);
    const pd = { ...current, ...(await snapshotFor(db, type, id)) };
    const sourceRow =
      typeof pd.source_id === 'string'
        ? ((await db('sources').where({ id: pd.source_id }).first('name', 'type')) as
            { name: string; type: string } | undefined)
        : undefined;
    const prepared = prepareRecord(type, id, pd, sourceRow ?? null);

    const edgeIds = prepared.route?.edges.map((e) => e.id) ?? [];
    const closures: PackClosure[] = edgeIds.length
      ? ((await db('segment_closures').whereIn('edge_id', edgeIds).whereNull('reopened_at')) as Values[])
          .map((r) => fromRow<SegmentClosure>('segment_closures', r))
          .filter((c) => c.ends_at === null || Date.parse(c.ends_at) > now().getTime())
          .map((c) => ({ id: c.id, edge_id: c.edge_id, reason: c.reason, starts_at: c.starts_at, ends_at: c.ends_at }))
      : [];

    const links = (pd.linked_places as { place_id: string; role: string }[] | undefined) ?? [];
    const titles = links.length
      ? ((await db('places')
          .whereIn(
            'id',
            links.map((l) => l.place_id),
          )
          .select('id', CONTENT_TYPES.places.title)) as Values[])
      : [];
    const titleOf = (placeId: string) => {
      const found = titles.find((t) => t.id === placeId);
      const name = found ? fromRow<{ name: LocalizedText }>('places', { ...found, id: placeId }).name : null;
      return name?.en ?? '';
    };

    const preview: PackPreview = {
      record: { ...prepared.record, published_at: (current.published_at as string | null) ?? null } as PackRecord,
      issues: prepared.issues,
      media: prepared.media.map((m) => ({
        id: m.id,
        kind: m.kind,
        width: m.width,
        height: m.height,
        duration_s: m.duration_s,
        alt: m.alt,
        credit: m.credit,
        origin: m.origin,
        artistic_label: m.artistic_label,
        url: `/api/media/${m.id}/file`,
      })),
      route: prepared.route,
      closures,
      places: links.map((l) => ({ id: l.place_id, title: titleOf(l.place_id), role: l.role })),
    };
    res.json(preview);
  });

  return router;
}
