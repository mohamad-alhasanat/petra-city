// Describing a trail (task 1.5b): the details of its points and segments, points added on a segment or removed again,
// temporary closures (owner only, Q52), and the places a trail links to.
//
//   GET  /trail-nodes/:id                    a point, and the trails that use it
//   POST /trail-nodes/:id                    save its type, name, notes and source
//   POST /trail-nodes/:id/remove             remove a point between two segments (they become one)
//   GET  /trail-edges/:id                    a segment, the trails that use it, its closures
//   POST /trail-edges/:id                    save its details (steps, difficulty, shade, stroller, climb, notes, source)
//   POST /trail-edges/:id/split              add a point where the editor clicked on the segment
//   POST /trail-edges/:id/close              owner: close it for now, with a reason
//   POST /segment-closures/:id/reopen        owner: open it again
//   GET  /trails/:id/places                  the places a trail links to
//   POST /trails/:id/places                  link a place (start, along, end)
//   POST /trails/:id/places/:placeId/remove  unlink it
import express from 'express';
import type { Response, Router } from 'express';
import type { PackBuilder } from './pack.ts';
import type { Knex } from 'knex';
import {
  CloseSegmentRequestSchema,
  EdgeInputSchema,
  NodeInputSchema,
  PartSaveRequestSchema,
  RevisionRequestSchema,
  SplitEdgeRequestSchema,
  TrailPlaceRequestSchema,
  heightAt,
  isUlid,
  lineLengthM,
  nearestOnLine,
  newId,
  replaceSplitSegments,
  splitLine,
} from '@petra-city/shared';
import type {
  ClosureView,
  ElevationGrid,
  LocalizedText,
  Position,
  SegmentClosure,
  TrailEdge,
  TrailNode,
  TrailPartDetail,
  TrailPlaceLink,
} from '@petra-city/shared';
import { writeAudit } from '../audit.ts';
import { me, requirePermission, requireUser } from '../auth/guard.ts';
import { readBody, sendError, validate } from '../http.ts';
import { toDbTime } from '../time.ts';
import {
  afterNetworkChange,
  lineString,
  measured,
  round1,
  round7,
  segmentRefs,
  trailsUsingEdges,
  writeSegments,
} from './network-store.ts';
import { canonical, fromRow, parseJson, toRow } from './rows.ts';

type Values = Record<string, unknown>;

export interface TrailPartDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  readonly elevation?: ElevationGrid | null;
  /** Builds the content pack after a closure changes (task 1.7). */
  readonly pack?: PackBuilder | null;
}

/** Points closer than this to a segment's end are its end point, not a new point (m). */
const MIN_PART_M = 1;

const textOf = (value: unknown) => (parseJson(value) as LocalizedText | null)?.en ?? '';

export function trailPartRoutes({ db, now, elevation = null, pack = null }: TrailPartDependencies): Router {
  const router = express.Router();

  async function node(id: string, trx: Knex = db): Promise<TrailNode | null> {
    if (!isUlid(id)) return null;
    const row = (await trx('trail_nodes').where({ id }).first()) as Values | undefined;
    return row ? fromRow<TrailNode>('trail_nodes', row) : null;
  }

  async function edge(id: string, trx: Knex = db): Promise<TrailEdge | null> {
    if (!isUlid(id)) return null;
    const row = (await trx('trail_edges').where({ id }).first()) as Values | undefined;
    return row ? fromRow<TrailEdge>('trail_edges', row) : null;
  }

  async function trailTitles(ids: readonly string[]) {
    if (ids.length === 0) return [];
    const rows = (await db('trails')
      .whereIn('id', [...new Set(ids)])
      .select('id', 'name')) as Values[];
    return rows.map((r) => ({ id: String(r.id), title: textOf(r.name) }));
  }

  async function edgesAtNode(nodeId: string, trx: Knex = db): Promise<TrailEdge[]> {
    const rows = (await trx('trail_edges')
      .whereNot({ status: 'archived' })
      .andWhere((q) => q.where({ from_node_id: nodeId }).orWhere({ to_node_id: nodeId }))) as Values[];
    return rows.map((r) => fromRow<TrailEdge>('trail_edges', r));
  }

  async function trailsAtNode(nodeId: string, trx: Knex = db): Promise<string[]> {
    const viaEdges = await trailsUsingEdges(
      trx,
      (await edgesAtNode(nodeId, trx)).map((e) => e.id),
    );
    const ends = (await trx('trails')
      .where({ start_node_id: nodeId })
      .orWhere({ end_node_id: nodeId })
      .select('id')) as { id: string }[];
    return [...new Set([...viaEdges, ...ends.map((r) => r.id)])];
  }

  async function sourceKnown(sourceId: unknown, res: Response): Promise<boolean> {
    if (sourceId === null || sourceId === undefined) return true;
    if (await db('sources').where({ id: sourceId }).first('id')) return true;
    sendError(res, 400, 'invalid_request', { fields: [{ field: 'source_id', message: 'source_unknown' }] });
    return false;
  }

  async function closures(edgeId: string): Promise<ClosureView[]> {
    const rows = (await db('segment_closures')
      .leftJoin('users', 'users.id', 'segment_closures.created_by')
      .where({ edge_id: edgeId })
      .orderBy('segment_closures.created_at', 'desc')
      .select('segment_closures.*', 'users.name as user_name')) as Values[];
    const t = now().toISOString();
    return rows.map((row) => {
      const c = fromRow<SegmentClosure>('segment_closures', row);
      return {
        id: c.id,
        reason: c.reason.en,
        starts_at: c.starts_at,
        ends_at: c.ends_at,
        reopened_at: c.reopened_at,
        created_by_name: (row.user_name as string | null) ?? null,
        active: c.reopened_at === null && c.starts_at <= t && (c.ends_at === null || c.ends_at > t),
      };
    });
  }

  /** Writes changed fields of a point or segment, checking the version the editor saw. */
  async function saveDetails(
    table: 'trail_nodes' | 'trail_edges',
    current: Values & { id: string; revision: number },
    data: Values,
    revision: number,
    userId: string,
  ): Promise<string[] | null> {
    const changed = Object.keys(data).filter((key) => canonical(data[key]) !== canonical(current[key]));
    if (changed.length === 0) return [];
    const updated = await db(table)
      .where({ id: current.id, revision })
      .update({
        ...toRow(table, Object.fromEntries(changed.map((k) => [k, data[k]]))),
        updated_by: userId,
        updated_at: toDbTime(now()),
        revision: revision + 1,
      });
    return updated === 1 ? changed : null;
  }

  // ── Points ──────────────────────────────────────────────────────────────────────────────────

  router.get('/trail-nodes/:id', requireUser, async (req, res) => {
    const found = await node(String(req.params.id));
    if (!found) return sendError(res, 404, 'not_found');
    const detail: TrailPartDetail<TrailNode> = {
      record: found,
      trails: await trailTitles(await trailsAtNode(found.id)),
    };
    res.json(detail);
  });

  router.post('/trail-nodes/:id', requirePermission('content.edit'), async (req, res) => {
    const body = readBody(PartSaveRequestSchema, req, res);
    if (!body) return;
    const data = validate(NodeInputSchema, body.data, res);
    if (!data || !(await sourceKnown(data.source_id, res))) return;
    // A point's photo is an uploaded image (task 1.6).
    if (data.photo_media_id) {
      const photo = (await db('media').where({ id: data.photo_media_id }).first('kind')) as
        { kind: string } | undefined;
      if (!photo) {
        return sendError(res, 400, 'invalid_request', {
          fields: [{ field: 'photo_media_id', message: 'media_unknown' }],
        });
      }
      if (photo.kind !== 'image') {
        return sendError(res, 400, 'invalid_request', {
          fields: [{ field: 'photo_media_id', message: 'media_wrong_kind' }],
        });
      }
    }
    const current = await node(String(req.params.id));
    if (!current) return sendError(res, 404, 'not_found');
    if (current.status === 'archived') return sendError(res, 409, 'record_archived');
    if (current.revision !== body.revision) return sendError(res, 409, 'revision_conflict');
    const { user } = me(res);
    const changed = await saveDetails(
      'trail_nodes',
      current as unknown as Values & { id: string; revision: number },
      data,
      body.revision,
      user.id,
    );
    if (changed === null) return sendError(res, 409, 'revision_conflict');
    if (changed.length > 0) {
      const t = now();
      await afterNetworkChange(db, await trailsAtNode(current.id), user.id, toDbTime(t));
      const before = current as unknown as Values;
      await writeAudit(
        db,
        {
          userId: user.id,
          action: 'trail_node.update',
          entityType: 'trail_nodes',
          entityId: current.id,
          before: Object.fromEntries(changed.map((k) => [k, before[k]])),
          after: Object.fromEntries(changed.map((k) => [k, (data as Values)[k]])),
        },
        t,
      );
    }
    const saved = (await node(current.id)) as TrailNode;
    res.json({ record: saved, trails: await trailTitles(await trailsAtNode(saved.id)) });
  });

  router.post('/trail-nodes/:id/remove', requirePermission('content.edit'), async (req, res) => {
    const body = readBody(RevisionRequestSchema, req, res);
    if (!body) return;
    const { user } = me(res);
    const t = now();
    const at = toDbTime(t);
    const result = await db.transaction(async (trx) => {
      const n = await node(String(req.params.id), trx);
      if (!n) return 'not_found' as const;
      if (n.revision !== body.revision) return 'revision_conflict' as const;
      const touching = await edgesAtNode(n.id, trx);
      const isEnd = await trx('trails').where({ start_node_id: n.id }).orWhere({ end_node_id: n.id }).first('id');
      // Only a point in the middle of a path (exactly two segments, not where a trail starts or ends) can go.
      // The refusal names the reason, so the editor knows why.
      if (isEnd) return { refused: 'point_trail_end' } as const;
      if (touching.length > 2) return { refused: 'point_junction' } as const;
      if (touching.length < 2) return { refused: 'point_path_end' } as const;
      const [first, second] = touching as [TrailEdge, TrailEdge];
      // The first segment, turned to end at the point, then the second, turned to start there.
      const a = first.to_node_id === n.id ? first.geometry.coordinates : [...first.geometry.coordinates].reverse();
      const b = second.from_node_id === n.id ? second.geometry.coordinates : [...second.geometry.coordinates].reverse();
      const startNode = first.to_node_id === n.id ? first.from_node_id : first.to_node_id;
      const endNode = second.from_node_id === n.id ? second.to_node_id : second.from_node_id;
      const merged: Position[] = [...a, ...b.slice(1)];
      const steps =
        first.steps_count !== null && second.steps_count !== null ? first.steps_count + second.steps_count : null;
      await trx('trail_edges')
        .where({ id: first.id })
        .update({
          from_node_id: startNode,
          to_node_id: endNode,
          ...toRow('trail_edges', { geometry: lineString(merged) }),
          ...measured(merged, elevation),
          steps_count: steps,
          open: first.open && second.open,
          updated_by: user.id,
          updated_at: at,
          revision: first.revision + 1,
        });
      await trx('trail_edges')
        .where({ id: second.id })
        .update({ status: 'archived', updated_by: user.id, updated_at: at });
      await trx('trail_nodes').where({ id: n.id }).update({ status: 'archived', updated_by: user.id, updated_at: at });
      // Closures of the second segment now apply to the joined one.
      await trx('segment_closures').where({ edge_id: second.id }).update({ edge_id: first.id });
      // Every trail that walked the two segments (one after the other) now walks the joined one.
      const trailIds = await trailsUsingEdges(trx, [first.id, second.id]);
      for (const trailId of trailIds) {
        const refs = await segmentRefs(trx, trailId);
        const next: typeof refs = [];
        for (let i = 0; i < refs.length; i++) {
          const here = refs[i] as (typeof refs)[number];
          const after = refs[i + 1];
          const pair = after && [here.edgeId, after.edgeId].sort().join() === [first.id, second.id].sort().join();
          if (pair) {
            next.push({ edgeId: first.id, direction: here.edgeId === first.id ? 'forward' : 'reverse' });
            i++;
          } else {
            next.push(here);
          }
        }
        await writeSegments(trx, trailId, next);
      }
      await afterNetworkChange(trx, trailIds, user.id, at);
      return { removed: n.id, kept: first.id };
    });
    if (result === 'not_found') return sendError(res, 404, 'not_found');
    if (result === 'revision_conflict') return sendError(res, 409, 'revision_conflict');
    if ('refused' in result) {
      return sendError(res, 409, 'point_in_use', { fields: [{ field: 'point', message: result.refused }] });
    }
    await writeAudit(
      db,
      {
        userId: user.id,
        action: 'trail_node.remove',
        entityType: 'trail_nodes',
        entityId: result.removed,
        after: result,
      },
      t,
    );
    res.json(result);
  });

  // ── Segments ────────────────────────────────────────────────────────────────────────────────

  async function edgeDetail(found: TrailEdge): Promise<TrailPartDetail<TrailEdge>> {
    return {
      record: found,
      trails: await trailTitles(await trailsUsingEdges(db, [found.id])),
      closures: await closures(found.id),
    };
  }

  router.get('/trail-edges/:id', requireUser, async (req, res) => {
    const found = await edge(String(req.params.id));
    if (!found) return sendError(res, 404, 'not_found');
    res.json(await edgeDetail(found));
  });

  router.post('/trail-edges/:id', requirePermission('content.edit'), async (req, res) => {
    const body = readBody(PartSaveRequestSchema, req, res);
    if (!body) return;
    const data = validate(EdgeInputSchema, body.data, res);
    if (!data || !(await sourceKnown(data.source_id, res))) return;
    const current = await edge(String(req.params.id));
    if (!current) return sendError(res, 404, 'not_found');
    if (current.status === 'archived') return sendError(res, 409, 'record_archived');
    if (current.revision !== body.revision) return sendError(res, 409, 'revision_conflict');
    const { user } = me(res);
    const changed = await saveDetails(
      'trail_edges',
      current as unknown as Values & { id: string; revision: number },
      data,
      body.revision,
      user.id,
    );
    if (changed === null) return sendError(res, 409, 'revision_conflict');
    if (changed.length > 0) {
      const t = now();
      await afterNetworkChange(db, await trailsUsingEdges(db, [current.id]), user.id, toDbTime(t));
      const before = current as unknown as Values;
      await writeAudit(
        db,
        {
          userId: user.id,
          action: 'trail_edge.update',
          entityType: 'trail_edges',
          entityId: current.id,
          before: Object.fromEntries(changed.map((k) => [k, before[k]])),
          after: Object.fromEntries(changed.map((k) => [k, (data as Values)[k]])),
        },
        t,
      );
    }
    res.json(await edgeDetail((await edge(current.id)) as TrailEdge));
  });

  router.post('/trail-edges/:id/split', requirePermission('content.edit'), async (req, res) => {
    const body = readBody(SplitEdgeRequestSchema, req, res);
    if (!body) return;
    const { user } = me(res);
    const t = now();
    const at = toDbTime(t);
    const result = await db.transaction(async (trx) => {
      const e = await edge(String(req.params.id), trx);
      if (!e) return 'not_found' as const;
      if (e.status === 'archived') return 'record_archived' as const;
      if (e.revision !== body.revision) return 'revision_conflict' as const;
      const line = e.geometry.coordinates;
      const near = nearestOnLine(body.at as Position, line);
      const length = lineLengthM(line);
      if (near.alongM < MIN_PART_M || length - near.alongM < MIN_PART_M) return 'too_close' as const;
      const [firstPart, secondPart] = splitLine(line, [near.alongM]) as [Position[], Position[]];
      const nodeId = newId(t.getTime());
      const height = elevation ? heightAt(elevation, near.point) : null;
      await trx('trail_nodes').insert({
        id: nodeId,
        type: body.type,
        lng: round7(near.point[0]),
        lat: round7(near.point[1]),
        elevation_m: height === null ? null : round1(height),
        name: null,
        photo_media_id: null,
        notes: null,
        source_id: e.source_id,
        source_url: e.source_url,
        verified_by: e.verified_by,
        last_verified: e.last_verified,
        confidence: 'needs_check',
        status: 'draft',
        created_by: user.id,
        updated_by: user.id,
        created_at: at,
        updated_at: at,
        published_at: null,
        revision: 1,
        published_data: null,
      });
      // The segment keeps its id for the first part; the second part copies its details. A step count cannot be
      // divided between the parts, so it is cleared and has to be entered again.
      await trx('trail_edges')
        .where({ id: e.id })
        .update({
          to_node_id: nodeId,
          ...toRow('trail_edges', { geometry: lineString(firstPart) }),
          ...measured(firstPart, elevation),
          steps_count: null,
          updated_by: user.id,
          updated_at: at,
          revision: e.revision + 1,
        });
      const secondId = newId(t.getTime());
      await trx('trail_edges').insert({
        id: secondId,
        from_node_id: nodeId,
        to_node_id: e.to_node_id,
        ...toRow('trail_edges', { geometry: lineString(secondPart), notes: e.notes }),
        ...measured(secondPart, elevation),
        steps_count: null,
        difficulty: e.difficulty,
        shade: e.shade,
        stroller_ok: e.stroller_ok,
        open: e.open,
        source_id: e.source_id,
        source_url: e.source_url,
        verified_by: e.verified_by,
        last_verified: e.last_verified,
        confidence: e.confidence,
        status: e.status,
        created_by: user.id,
        updated_by: user.id,
        created_at: at,
        updated_at: at,
        published_at: null,
        revision: 1,
        published_data: null,
      });
      // A closure of the whole segment closes both parts.
      const active = (await trx('segment_closures').where({ edge_id: e.id }).whereNull('reopened_at')) as Values[];
      for (const row of active) {
        const c = fromRow<SegmentClosure>('segment_closures', row);
        await trx('segment_closures').insert({
          ...toRow('segment_closures', c),
          id: newId(t.getTime()),
          edge_id: secondId,
        });
      }
      const trailIds = await trailsUsingEdges(trx, [e.id]);
      for (const trailId of trailIds) {
        await writeSegments(
          trx,
          trailId,
          replaceSplitSegments(await segmentRefs(trx, trailId), e.id, [e.id, secondId]),
        );
      }
      await afterNetworkChange(trx, trailIds, user.id, at);
      return { node_id: nodeId, edge_ids: [e.id, secondId], steps_cleared: e.steps_count !== null };
    });
    if (result === 'not_found') return sendError(res, 404, 'not_found');
    if (result === 'record_archived') return sendError(res, 409, 'record_archived');
    if (result === 'revision_conflict') return sendError(res, 409, 'revision_conflict');
    if (result === 'too_close') {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'at', message: 'too_close_to_end' }] });
    }
    await writeAudit(
      db,
      {
        userId: user.id,
        action: 'trail_edge.split',
        entityType: 'trail_edges',
        entityId: result.edge_ids[0],
        after: result,
      },
      t,
    );
    res.status(201).json(result);
  });

  // ── Closures (owner only, Q52) ──────────────────────────────────────────────────────────────

  router.post('/trail-edges/:id/close', requirePermission('segment.close'), async (req, res) => {
    const body = readBody(CloseSegmentRequestSchema, req, res);
    if (!body) return;
    const found = await edge(String(req.params.id));
    if (!found) return sendError(res, 404, 'not_found');
    if (found.status === 'archived') return sendError(res, 409, 'record_archived');
    const { user } = me(res);
    const t = now();
    if (body.ends_at && Date.parse(body.ends_at) <= t.getTime()) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'ends_at', message: 'ends_before_start' }] });
    }
    const id = newId(t.getTime());
    await db('segment_closures').insert({
      id,
      edge_id: found.id,
      ...toRow('segment_closures', { reason: body.reason, starts_at: t.toISOString(), ends_at: body.ends_at }),
      created_by: user.id,
      created_at: toDbTime(t),
      reopened_at: null,
    });
    // A closure takes effect at once; it does not wait for review (safety).
    await db('trail_edges')
      .where({ id: found.id })
      .update({ open: false, updated_by: user.id, updated_at: toDbTime(t) });
    await writeAudit(
      db,
      {
        userId: user.id,
        action: 'segment.close',
        entityType: 'trail_edges',
        entityId: found.id,
        after: { closure: id, ends_at: body.ends_at },
        note: body.reason.en,
      },
      t,
    );
    // A closure applies at once: the app hears of it with the next content pack, built now (task 1.7).
    const packResult = pack ? await pack.build(user.id, 'segment.close') : null;
    res.status(201).json({ ...(await edgeDetail((await edge(found.id)) as TrailEdge)), pack: packResult });
  });

  router.post('/segment-closures/:id/reopen', requirePermission('segment.close'), async (req, res) => {
    const id = String(req.params.id);
    const row = isUlid(id) ? ((await db('segment_closures').where({ id }).first()) as Values | undefined) : undefined;
    if (!row) return sendError(res, 404, 'not_found');
    const closure = fromRow<SegmentClosure>('segment_closures', row);
    if (closure.reopened_at) return sendError(res, 409, 'not_allowed_now');
    const { user } = me(res);
    const t = now();
    await db('segment_closures')
      .where({ id })
      .update({ reopened_at: toDbTime(t) });
    const stillClosed = (await closures(closure.edge_id)).some((c) => c.active);
    await db('trail_edges')
      .where({ id: closure.edge_id })
      .update({ open: !stillClosed, updated_by: user.id, updated_at: toDbTime(t) });
    await writeAudit(
      db,
      {
        userId: user.id,
        action: 'segment.reopen',
        entityType: 'trail_edges',
        entityId: closure.edge_id,
        after: { closure: id },
      },
      t,
    );
    const packResult = pack ? await pack.build(user.id, 'segment.reopen') : null;
    res.json({ ...(await edgeDetail((await edge(closure.edge_id)) as TrailEdge)), pack: packResult });
  });

  // ── Places a trail links to ─────────────────────────────────────────────────────────────────

  async function links(trailId: string): Promise<TrailPlaceLink[]> {
    const rows = (await db('trail_places')
      .join('places', 'places.id', 'trail_places.place_id')
      .where({ trail_id: trailId })
      .select('trail_places.place_id', 'trail_places.role', 'places.name', 'places.status')) as Values[];
    const order = { start: 0, along: 1, end: 2 } as Record<string, number>;
    return rows
      .map((r) => ({
        place_id: String(r.place_id),
        role: r.role as TrailPlaceLink['role'],
        title: textOf(r.name),
        status: r.status as TrailPlaceLink['status'],
      }))
      .sort((a, b) => (order[a.role] ?? 0) - (order[b.role] ?? 0) || a.title.localeCompare(b.title));
  }

  async function trailExists(id: string) {
    return isUlid(id)
      ? ((await db('trails').where({ id }).first('id', 'status')) as { id: string; status: string } | undefined)
      : undefined;
  }

  router.get('/trails/:id/places', requireUser, async (req, res) => {
    const trail = await trailExists(String(req.params.id));
    if (!trail) return sendError(res, 404, 'not_found');
    res.json({ places: await links(trail.id) });
  });

  router.post('/trails/:id/places', requirePermission('content.edit'), async (req, res) => {
    const body = readBody(TrailPlaceRequestSchema, req, res);
    if (!body) return;
    const trail = await trailExists(String(req.params.id));
    if (!trail) return sendError(res, 404, 'not_found');
    if (trail.status === 'archived') return sendError(res, 409, 'record_archived');
    const place = (await db('places').where({ id: body.place_id }).whereNot({ status: 'archived' }).first('id')) as
      { id: string } | undefined;
    if (!place)
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'place_id', message: 'choice_required' }] });
    const { user } = me(res);
    const t = now();
    const existing = await db('trail_places').where({ trail_id: trail.id, place_id: place.id }).first('role');
    if (existing)
      await db('trail_places').where({ trail_id: trail.id, place_id: place.id }).update({ role: body.role });
    else await db('trail_places').insert({ trail_id: trail.id, place_id: place.id, role: body.role });
    await afterNetworkChange(db, [trail.id], user.id, toDbTime(t));
    await writeAudit(
      db,
      { userId: user.id, action: 'trail.place_link', entityType: 'trails', entityId: trail.id, after: body },
      t,
    );
    res.json({ places: await links(trail.id) });
  });

  router.post('/trails/:id/places/:placeId/remove', requirePermission('content.edit'), async (req, res) => {
    const trail = await trailExists(String(req.params.id));
    if (!trail) return sendError(res, 404, 'not_found');
    if (trail.status === 'archived') return sendError(res, 409, 'record_archived');
    const placeId = String(req.params.placeId);
    const { user } = me(res);
    const t = now();
    // Unlinking removes only the link between the two records; both records stay.
    const removed = await db('trail_places').where({ trail_id: trail.id, place_id: placeId }).delete();
    if (removed === 0) return sendError(res, 404, 'not_found');
    await afterNetworkChange(db, [trail.id], user.id, toDbTime(t));
    await writeAudit(
      db,
      {
        userId: user.id,
        action: 'trail.place_unlink',
        entityType: 'trails',
        entityId: trail.id,
        before: { place_id: placeId },
      },
      t,
    );
    res.json({ places: await links(trail.id) });
  });

  return router;
}
