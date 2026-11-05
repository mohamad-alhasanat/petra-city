// Walking a trail's route in order (the dashboard's Go test, task 1.8, and the app's trail page, task 2.3). Everything here comes from the
// route itself: distances are measured along the line; nothing is estimated (no walking times: CLAUDE.md).
import { distanceM, pointAlong } from './geo-math.ts';
import type { Position } from './geo.ts';
import type { PackEdge, PackNode, PackRoute } from './pack.ts';

export interface WalkSegment {
  readonly edge: PackEdge;
  /** Where the segment starts and ends along the walk (m). */
  readonly fromM: number;
  readonly toM: number;
}

export interface WalkPoint {
  readonly node: PackNode;
  readonly atM: number;
}

export interface Walk {
  readonly line: Position[];
  readonly lengthM: number;
  readonly segments: WalkSegment[];
  /** The points where segments meet or end, in walking order, with their distance from the start. */
  readonly points: WalkPoint[];
}

const lengthOf = (line: readonly Position[]) =>
  line.reduce((sum, p, i) => (i === 0 ? 0 : sum + distanceM(line[i - 1] as Position, p)), 0);

/** The route in walking order, measured. */
export function walkOf(route: PackRoute): Walk {
  const edges = new Map(route.edges.map((e) => [e.id, e]));
  const nodes = new Map(route.nodes.map((n) => [n.id, n]));
  const line: Position[] = [];
  const segments: WalkSegment[] = [];
  const points: WalkPoint[] = [];
  let at = 0;
  for (const [i, ref] of route.segments.entries()) {
    const edge = edges.get(ref.edge_id);
    if (!edge) continue;
    const coords = [...edge.geometry.coordinates];
    if (ref.direction === 'reverse') coords.reverse();
    const startNode = nodes.get(ref.direction === 'forward' ? edge.from_node_id : edge.to_node_id);
    const endNode = nodes.get(ref.direction === 'forward' ? edge.to_node_id : edge.from_node_id);
    if (i === 0 && startNode) points.push({ node: startNode, atM: 0 });
    const length = lengthOf(coords);
    segments.push({ edge, fromM: at, toM: at + length });
    line.push(...(line.length > 0 ? coords.slice(1) : coords));
    at += length;
    if (endNode) points.push({ node: endNode, atM: at });
  }
  return { line, lengthM: at, segments, points };
}

/** Where the walker is after `m` metres. */
export const positionAt = (walk: Walk, m: number): Position =>
  walk.line.length < 2 ? (walk.line[0] ?? [0, 0]) : pointAlong(walk.line, Math.max(0, Math.min(m, walk.lengthM)));

/** The segment being walked at `m` metres. */
export const segmentAt = (walk: Walk, m: number): WalkSegment | undefined =>
  walk.segments.find((s) => m >= s.fromM && m < s.toM) ?? walk.segments.at(-1);

/** The next point worth telling the walker about (not a plain junction), ahead of `m` metres. */
export const nextPointAfter = (walk: Walk, m: number): WalkPoint | undefined =>
  walk.points.find((p) => p.atM > m + 0.5 && p.node.type !== 'junction');

/** "120 m" or "1.4 km". */
export const formatDistance = (m: number): string =>
  m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
