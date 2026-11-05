// The shared path network in the database (trail_nodes, trail_edges, trail_segments), and saving an imported walk as a
// trail's route (task 1.5a). The joining rules are in packages/shared/src/network.ts; this file only stores the result.
import type { Knex } from 'knex';
import {
  PETRA_DISTRICT,
  applyPlan,
  containsPosition,
  heightAt,
  lineClimb,
  lineLengthM,
  newId,
  planRoute,
  replaceSplitSegments,
} from '@petra-city/shared';
import type {
  ElevationGrid,
  NetEdge,
  Network,
  NetworkView,
  Position,
  RouteNode,
  RouteSaveSummary,
  RouteSegment,
  SegmentRef,
  Trail,
  TrailEdge,
  TrailNode,
  TrailRoute,
} from '@petra-city/shared';
import { toDbTime } from '../time.ts';
import { fromRow, toRow } from './rows.ts';

type Values = Record<string, unknown>;

export class RouteError extends Error {}

/** Coordinates are kept to 7 decimals (about 1 cm), as in the lng/lat columns. */
export const round7 = (n: number) => Math.round(n * 1e7) / 1e7;
const roundLine = (line: readonly Position[]): Position[] => line.map(([x, y]) => [round7(x), round7(y)]);
export const round1 = (n: number) => Math.round(n * 10) / 10;

async function liveNodes(db: Knex): Promise<TrailNode[]> {
  const rows = (await db('trail_nodes').whereNot({ status: 'archived' })) as Values[];
  return rows.map((row) => fromRow<TrailNode>('trail_nodes', row));
}

async function liveEdges(db: Knex): Promise<TrailEdge[]> {
  const rows = (await db('trail_edges').whereNot({ status: 'archived' })) as Values[];
  return rows.map((row) => fromRow<TrailEdge>('trail_edges', row));
}

const toRouteNode = (n: TrailNode): RouteNode => ({
  id: n.id,
  type: n.type,
  name: n.name?.en ?? null,
  lng: n.lng,
  lat: n.lat,
  elevation_m: n.elevation_m,
});

/** Every point and segment in use (not archived), for the editor's maps and the route test, with closures active at `at`. */
export async function networkView(db: Knex, at: Date = new Date()): Promise<NetworkView> {
  const [nodes, edges, closureRows] = await Promise.all([
    liveNodes(db),
    liveEdges(db),
    db('segment_closures').whereNull('reopened_at').select('edge_id', 'starts_at', 'ends_at') as Promise<Values[]>,
  ]);
  const t = at.toISOString();
  const closed = new Set(
    closureRows
      .map((row) => fromRow<{ edge_id: string; starts_at: string; ends_at: string | null }>('segment_closures', row))
      .filter((c) => c.starts_at <= t && (c.ends_at === null || c.ends_at > t))
      .map((c) => c.edge_id),
  );
  return {
    nodes: nodes.map(toRouteNode),
    edges: edges.map((e) => ({
      id: e.id,
      from: e.from_node_id,
      to: e.to_node_id,
      coordinates: e.geometry.coordinates,
      length_m: e.length_m,
      ascent_m: e.ascent_m,
      descent_m: e.descent_m,
      steps_count: e.steps_count,
      stroller_ok: e.stroller_ok,
      closed: closed.has(e.id),
    })),
  };
}

export async function segmentRefs(db: Knex, trailId: string): Promise<SegmentRef[]> {
  const rows = (await db('trail_segments').where({ trail_id: trailId }).orderBy('position')) as {
    edge_id: string;
    direction: 'forward' | 'reverse';
  }[];
  return rows.map((r) => ({ edgeId: r.edge_id, direction: r.direction }));
}

export async function writeSegments(db: Knex, trailId: string, segments: readonly SegmentRef[]) {
  await db('trail_segments').where({ trail_id: trailId }).delete();
  if (segments.length === 0) return;
  await db('trail_segments').insert(
    segments.map((s, position) => ({ trail_id: trailId, edge_id: s.edgeId, position, direction: s.direction })),
  );
}

/** A trail's route: its segments in walking order, with the points they join. */
export async function trailRoute(db: Knex, trailId: string): Promise<TrailRoute> {
  const refs = await segmentRefs(db, trailId);
  if (refs.length === 0) return { segments: [], nodes: [] };
  const edgeRows = (await db('trail_edges').whereIn(
    'id',
    refs.map((r) => r.edgeId),
  )) as Values[];
  const edges = new Map(edgeRows.map((row) => [String(row.id), fromRow<TrailEdge>('trail_edges', row)]));
  const segments: RouteSegment[] = refs.map((ref) => {
    const edge = edges.get(ref.edgeId) as TrailEdge;
    const forward = ref.direction === 'forward';
    return {
      edge_id: edge.id,
      direction: ref.direction,
      coordinates: forward ? edge.geometry.coordinates : [...edge.geometry.coordinates].reverse(),
      length_m: edge.length_m,
      ascent_m: forward ? edge.ascent_m : edge.descent_m,
      descent_m: forward ? edge.descent_m : edge.ascent_m,
      steps_count: edge.steps_count,
      open: edge.open,
    };
  });
  const nodeIds = [...new Set([...edges.values()].flatMap((e) => [e.from_node_id, e.to_node_id]))];
  const nodeRows = (await db('trail_nodes').whereIn('id', nodeIds)) as Values[];
  return { segments, nodes: nodeRows.map((row) => toRouteNode(fromRow<TrailNode>('trail_nodes', row))) };
}

/** How many segments a trail has, and whether any point of its route lies outside Petra District. */
export async function routeFacts(db: Knex, trailId: string): Promise<{ segmentCount: number; routeOutside: boolean }> {
  const route = await trailRoute(db, trailId);
  const outside = route.segments.some((s) => s.coordinates.some((p) => !containsPosition(PETRA_DISTRICT, p)));
  return { segmentCount: route.segments.length, routeOutside: outside };
}

/** The trail's totals from its segments: lengths add up; ascent and descent follow the walking direction. */
export async function trailTotals(db: Knex, trailId: string) {
  const route = await trailRoute(db, trailId);
  const sum = (values: (number | null)[]) =>
    values.length > 0 && values.every((v) => v !== null)
      ? round1(values.reduce<number>((a, v) => a + (v as number), 0))
      : null;
  return {
    length_m: sum(route.segments.map((s) => s.length_m)),
    ascent_m: sum(route.segments.map((s) => s.ascent_m)),
    descent_m: sum(route.segments.map((s) => s.descent_m)),
    // A step count is a fact from the field: the total is known only when every segment has one.
    steps_count: sum(route.segments.map((s) => s.steps_count)),
  };
}

export function measured(line: readonly Position[], elevation: ElevationGrid | null) {
  const climb = lineClimb(elevation, line);
  return { length_m: round1(lineLengthM(line)), ascent_m: climb?.ascentM ?? null, descent_m: climb?.descentM ?? null };
}

export const lineString = (coordinates: readonly Position[]) => ({
  type: 'LineString' as const,
  coordinates: roundLine(coordinates),
});

export interface SaveRouteInput {
  readonly trail: Trail;
  readonly revision: number;
  readonly line: readonly Position[];
  readonly joinM: number;
  readonly userId: string;
  readonly now: Date;
  readonly elevation: ElevationGrid | null;
}

/**
 * Saves a walk as the trail's route, in one transaction: new points and segments, cuts in existing segments (other
 * trails keep their way, through the new parts), the trail's segment list and totals. Segments and points that no
 * trail uses any more are archived, never deleted. A published trail returns to draft (Q55: the live copy stays).
 */
export async function saveRoute(trx: Knex, input: SaveRouteInput): Promise<RouteSaveSummary> {
  const { trail, line, joinM, userId, now, elevation } = input;
  const t = toDbTime(now);
  const [nodes, edges] = await Promise.all([liveNodes(trx), liveEdges(trx)]);
  const network: Network = {
    nodes: nodes.map((n) => ({ id: n.id, lng: n.lng, lat: n.lat })),
    edges: edges.map((e) => ({
      id: e.id,
      from: e.from_node_id,
      to: e.to_node_id,
      coordinates: e.geometry.coordinates,
    })),
  };
  const plan = planRoute(line, network, joinM);
  const applied = applyPlan(network, plan, () => newId(now.getTime()));
  if (applied.segments.length === 0) throw new RouteError('route_too_short');

  // New points and segments take the trail's source; their heights come from the elevation model (needs check).
  const provenance = {
    source_id: trail.source_id,
    source_url: trail.source_url,
    verified_by: trail.verified_by,
    last_verified: trail.last_verified,
    confidence: 'needs_check',
  };
  const bookkeeping = {
    status: 'draft',
    created_by: userId,
    updated_by: userId,
    created_at: t,
    updated_at: t,
    published_at: null,
    revision: 1,
    published_data: null,
  };

  for (const node of applied.newNodes) {
    const height = elevation ? heightAt(elevation, [node.lng, node.lat]) : null;
    await trx('trail_nodes').insert({
      id: node.id,
      type: 'junction',
      lng: round7(node.lng),
      lat: round7(node.lat),
      elevation_m: height === null ? null : round1(height),
      name: null,
      photo_media_id: null,
      notes: null,
      ...provenance,
      ...bookkeeping,
    });
  }

  // Cut segments: the first part keeps the segment (and its id); the others copy its details. A step count cannot be
  // divided, so it is cleared and has to be entered again for each part.
  const edgeById = new Map(edges.map((e) => [e.id, e]));
  for (const split of applied.splits) {
    const original = edgeById.get(split.edgeId) as TrailEdge;
    const [first, ...rest] = split.parts as [NetEdge, ...NetEdge[]];
    await trx('trail_edges')
      .where({ id: first.id })
      .update({
        ...toRow('trail_edges', { to_node_id: first.to, geometry: lineString(first.coordinates) }),
        ...measured(first.coordinates, elevation),
        steps_count: null,
        updated_by: userId,
        updated_at: t,
        revision: original.revision + 1,
      });
    for (const part of rest) {
      await trx('trail_edges').insert({
        id: part.id,
        from_node_id: part.from,
        to_node_id: part.to,
        ...toRow('trail_edges', { geometry: lineString(part.coordinates), notes: original.notes }),
        ...measured(part.coordinates, elevation),
        steps_count: null,
        difficulty: original.difficulty,
        shade: original.shade,
        stroller_ok: original.stroller_ok,
        open: original.open,
        source_id: original.source_id,
        source_url: original.source_url,
        verified_by: original.verified_by,
        last_verified: original.last_verified,
        confidence: original.confidence,
        ...bookkeeping,
        status: original.status,
      });
    }
    // Every trail that used the cut segment now walks its parts.
    const trailIds = (await trx('trail_segments').where({ edge_id: split.edgeId }).distinct('trail_id')) as {
      trail_id: string;
    }[];
    for (const { trail_id } of trailIds) {
      const refs = await segmentRefs(trx, trail_id);
      await writeSegments(
        trx,
        trail_id,
        replaceSplitSegments(
          refs,
          split.edgeId,
          split.parts.map((p) => p.id),
        ),
      );
    }
  }

  for (const edge of applied.newEdges) {
    await trx('trail_edges').insert({
      id: edge.id,
      from_node_id: edge.from,
      to_node_id: edge.to,
      ...toRow('trail_edges', { geometry: lineString(edge.coordinates), notes: null }),
      ...measured(edge.coordinates, elevation),
      steps_count: null,
      difficulty: null,
      shade: null,
      stroller_ok: null,
      open: true,
      ...provenance,
      ...bookkeeping,
    });
  }

  // The trail's own segment list; what it no longer uses, and no other trail uses, is archived.
  const before = new Set((await segmentRefs(trx, trail.id)).map((s) => s.edgeId));
  await writeSegments(trx, trail.id, applied.segments);
  const stillUsed = new Set(
    (
      (await trx('trail_segments')
        .whereIn('edge_id', [...before])
        .distinct('edge_id')) as { edge_id: string }[]
    ).map((r) => r.edge_id),
  );
  const unused = [...before].filter((id) => !stillUsed.has(id));
  if (unused.length > 0) {
    await trx('trail_edges').whereIn('id', unused).update({ status: 'archived', updated_by: userId, updated_at: t });
    const endpoints = unused.flatMap((id) => {
      const e = edgeById.get(id);
      return e ? [e.from_node_id, e.to_node_id] : [];
    });
    for (const nodeId of new Set(endpoints)) {
      const inUse = await trx('trail_edges')
        .whereNot({ status: 'archived' })
        .andWhere((q) => q.where({ from_node_id: nodeId }).orWhere({ to_node_id: nodeId }))
        .first('id');
      if (!inUse)
        await trx('trail_nodes')
          .where({ id: nodeId })
          .update({ status: 'archived', updated_by: userId, updated_at: t });
    }
  }

  const totals = await trailTotals(trx, trail.id);
  const updated = await trx('trails')
    .where({ id: trail.id, revision: input.revision })
    .update({
      ...totals,
      start_node_id: applied.startNodeId,
      end_node_id: applied.endNodeId,
      status: trail.status === 'published' ? 'draft' : trail.status,
      updated_by: userId,
      updated_at: t,
      revision: input.revision + 1,
    });
  if (updated !== 1) throw new RouteError('revision_conflict');

  const newEdgeIds = new Set(applied.newEdges.map((e) => e.id));
  return {
    segments: applied.segments.length,
    new_segments: applied.newEdges.length,
    reused_segments: applied.segments.filter((s) => !newEdgeIds.has(s.edgeId)).length,
    split_segments: applied.splits.length,
    new_points: applied.newNodes.length,
  };
}

/** Writes a trail's totals again after its segments changed (computed values: the trail's revision stays). */
export async function refreshTrailTotals(db: Knex, trailId: string): Promise<void> {
  await db('trails')
    .where({ id: trailId })
    .update(await trailTotals(db, trailId));
}

/** The trails that walk any of these segments. */
export async function trailsUsingEdges(db: Knex, edgeIds: readonly string[]): Promise<string[]> {
  if (edgeIds.length === 0) return [];
  const rows = (await db('trail_segments')
    .whereIn('edge_id', [...edgeIds])
    .distinct('trail_id')) as { trail_id: string }[];
  return rows.map((r) => r.trail_id);
}

/**
 * After a change to points or segments: the trails that use them get their totals again, and a published one returns
 * to draft (Q55: the change waits for the owner; the published copy stays in the app).
 */
export async function afterNetworkChange(db: Knex, trailIds: readonly string[], userId: string, at: string) {
  for (const id of new Set(trailIds)) {
    await refreshTrailTotals(db, id);
    await db('trails')
      .where({ id, status: 'published' })
      .update({ status: 'draft', updated_by: userId, updated_at: at });
  }
}
