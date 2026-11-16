// The dashboard's Safe points page (Q139 A, Q22; Mohamad 2026-11-14/16): the safe points marked there, and the trails'
// points of type safe_high_ground with the trails that use them (those are changed on their trails). The page saves,
// publishes and deletes its own points through the usual content routes (/content/safe_points…).
//
//   GET /safe-points   both lists (signed-in dashboard users)
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import type { LocalizedText, SafePoint, SafePointsView, TrailNode } from '@petra-city/shared';
import { requireUser } from '../auth/guard.ts';
import { fromRow } from './rows.ts';

type Values = Record<string, unknown>;

const en = (text: LocalizedText | null): string | null => {
  const words = text?.en?.trim() ?? '';
  return words === '' ? null : words;
};

/** The page's two lists. */
export async function safePointsView(db: Knex): Promise<SafePointsView> {
  const rows = (await db('safe_points').orderBy('updated_at', 'desc')) as Values[];
  const points = rows.map((row) => {
    const p = fromRow<SafePoint>('safe_points', row);
    return {
      id: p.id,
      name: en(p.name) ?? '',
      notes: en(p.notes),
      lng: Number(p.lng),
      lat: Number(p.lat),
      photo_media_id: p.photo_media_id,
      status: p.status,
      live: p.published_data !== null,
      revision: p.revision,
      updated_at: p.updated_at,
    };
  });

  const nodes = ((await db('trail_nodes').where({ type: 'safe_high_ground' })) as Values[]).map((row) =>
    fromRow<TrailNode>('trail_nodes', row),
  );
  const ids = nodes.map((n) => n.id);
  // The trails that use each point: through their segments, or as their start or end.
  const edges = ids.length
    ? ((await db('trail_edges')
        .whereIn('from_node_id', ids)
        .orWhereIn('to_node_id', ids)
        .select('id', 'from_node_id', 'to_node_id')) as { id: string; from_node_id: string; to_node_id: string }[])
    : [];
  const segments = edges.length
    ? ((await db('trail_segments')
        .whereIn(
          'edge_id',
          edges.map((e) => e.id),
        )
        .select('trail_id', 'edge_id')) as { trail_id: string; edge_id: string }[])
    : [];
  const ends = ids.length
    ? ((await db('trails')
        .whereIn('start_node_id', ids)
        .orWhereIn('end_node_id', ids)
        .select('id', 'start_node_id', 'end_node_id')) as { id: string; start_node_id: string; end_node_id: string }[])
    : [];
  const trailsOf = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));
  for (const edge of edges) {
    for (const segment of segments.filter((s) => s.edge_id === edge.id)) {
      trailsOf.get(edge.from_node_id)?.add(segment.trail_id);
      trailsOf.get(edge.to_node_id)?.add(segment.trail_id);
    }
  }
  for (const trail of ends) {
    trailsOf.get(trail.start_node_id)?.add(trail.id);
    trailsOf.get(trail.end_node_id)?.add(trail.id);
  }
  const trailIds = [...new Set([...trailsOf.values()].flatMap((s) => [...s]))];
  const names = new Map(
    (trailIds.length ? ((await db('trails').whereIn('id', trailIds).select('id', 'name')) as Values[]) : []).map(
      (row) => {
        const name =
          typeof row.name === 'string' ? (JSON.parse(row.name) as LocalizedText) : (row.name as LocalizedText);
        return [String(row.id), en(name) ?? ''];
      },
    ),
  );
  const onTrails = nodes.map((n) => ({
    id: n.id,
    name: en(n.name),
    lng: Number(n.lng),
    lat: Number(n.lat),
    trails: [...(trailsOf.get(n.id) ?? [])]
      .map((id) => ({ id, name: names.get(id) ?? '' }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  }));
  return { points, on_trails: onTrails };
}

export function safePointRoutes({ db }: { db: Knex }): Router {
  const router = express.Router();
  router.get('/safe-points', requireUser, async (_req, res) => {
    res.json(await safePointsView(db));
  });
  return router;
}
