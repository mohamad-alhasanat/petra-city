// The shared path network (docs/DATA_MODEL.md → trail_edges): trails that use the same path share the same segment, which
// the route finder needs in Phase 3. A newly imported walk is joined to the network here:
// - where it comes within the join distance of an existing point, it uses that point;
// - where it crosses or touches an existing segment, that segment is split there (a new junction);
// - where it runs along existing segments, it reuses them instead of drawing a second line beside them.
// Only the recorded points are used: nothing is drawn or guessed (CLAUDE.md: trails come from the field only).
import type { Position } from './geo.ts';
import { distanceM, lineLengthM, nearestOnLine, segmentIntersection, splitLine } from './geo-math.ts';

/** Points closer than this to the network join it (m). A setting of the tool, adjustable in the editor. */
export const JOIN_DISTANCE_M = 10;

export interface NetNode {
  readonly id: string;
  readonly lng: number;
  readonly lat: number;
}

export interface NetEdge {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly coordinates: readonly Position[];
}

export interface Network {
  readonly nodes: readonly NetNode[];
  readonly edges: readonly NetEdge[];
}

/** Where a piece of the new route starts or ends. */
export type Anchor =
  | { readonly kind: 'node'; readonly nodeId: string; readonly position: Position }
  | { readonly kind: 'edge'; readonly edgeId: string; readonly alongM: number; readonly position: Position }
  | { readonly kind: 'free'; readonly position: Position };

export type RoutePiece =
  /** A new segment through recorded points. */
  | { readonly kind: 'new'; readonly from: Anchor; readonly to: Anchor; readonly coordinates: readonly Position[] }
  /** Along existing segments between two anchors (the recorded points are kept in case no path is found). */
  | { readonly kind: 'along'; readonly from: Anchor; readonly to: Anchor; readonly coordinates: readonly Position[] };

export interface RoutePlan {
  readonly pieces: readonly RoutePiece[];
}

const nodePosition = (n: NetNode): Position => [n.lng, n.lat];

/** Where on the network a point is, within the join distance; null when it is off the network. */
function locate(p: Position, network: Network, joinM: number): Anchor | null {
  let bestNode: { node: NetNode; d: number } | null = null;
  for (const node of network.nodes) {
    const d = distanceM(p, nodePosition(node));
    if (d <= joinM && (!bestNode || d < bestNode.d)) bestNode = { node, d };
  }
  if (bestNode) return { kind: 'node', nodeId: bestNode.node.id, position: nodePosition(bestNode.node) };

  let bestEdge: { edge: NetEdge; alongM: number; position: Position; d: number } | null = null;
  for (const edge of network.edges) {
    const near = nearestOnLine(p, edge.coordinates);
    if (near.distanceM <= joinM && (!bestEdge || near.distanceM < bestEdge.d)) {
      bestEdge = { edge, alongM: near.alongM, position: near.point, d: near.distanceM };
    }
  }
  if (!bestEdge) return null;
  // Close to a segment's end: join its end point rather than cut off a sliver.
  const length = lineLengthM(bestEdge.edge.coordinates);
  const byId = new Map(network.nodes.map((n) => [n.id, n]));
  const end =
    bestEdge.alongM < joinM
      ? byId.get(bestEdge.edge.from)
      : length - bestEdge.alongM < joinM
        ? byId.get(bestEdge.edge.to)
        : null;
  if (end) return { kind: 'node', nodeId: end.id, position: nodePosition(end) };
  return { kind: 'edge', edgeId: bestEdge.edge.id, alongM: bestEdge.alongM, position: bestEdge.position };
}

/** The recorded points, plus a point wherever the walk crosses a segment between two recorded points. */
function withCrossings(line: readonly Position[], network: Network): Position[] {
  const points: Position[] = [];
  for (let i = 0; i < line.length; i++) {
    const a = line[i] as Position;
    points.push(a);
    const b = line[i + 1];
    if (!b) break;
    const crossings: Position[] = [];
    for (const edge of network.edges) {
      for (let k = 0; k < edge.coordinates.length - 1; k++) {
        const x = segmentIntersection(a, b, edge.coordinates[k] as Position, edge.coordinates[k + 1] as Position);
        if (x) crossings.push(x);
      }
    }
    crossings.sort((p, q) => distanceM(a, p) - distanceM(a, q));
    points.push(...crossings);
  }
  return points;
}

const sameAnchor = (a: Anchor, b: Anchor) => distanceM(a.position, b.position) < 0.01;

/** How a recorded walk joins the network. */
export function planRoute(line: readonly Position[], network: Network, joinM = JOIN_DISTANCE_M): RoutePlan {
  if (line.length < 2) return { pieces: [] };
  const points = withCrossings(line, network);
  const anchors = points.map((p) => locate(p, network, joinM));
  const pieces: RoutePiece[] = [];
  const first = anchors[0] ?? { kind: 'free', position: points[0] as Position };
  let current: Anchor = first;
  let buffer: Position[] = [current.position];

  const pushNew = (to: Anchor, coordinates: Position[]) => {
    // Two network points next to each other need no new segment between them.
    if (current.kind !== 'free' && to.kind !== 'free' && lineLengthM(coordinates) < joinM) return;
    if (sameAnchor(current, to) && lineLengthM(coordinates) < joinM) return;
    pieces.push({ kind: 'new', from: current, to, coordinates });
  };

  let i = anchors[0] ? 0 : 1;
  while (i < points.length) {
    const here = anchors[i];
    if (!here) {
      buffer.push(points[i] as Position);
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < points.length && anchors[j + 1]) j++;
    const entry = here;
    const exit = anchors[j] as Anchor;
    // The way here from the last anchor (even straight from it, with no recorded point between).
    if (buffer.length > 1 || !sameAnchor(current, entry)) pushNew(entry, [...buffer, entry.position]);
    if (distanceM(entry.position, exit.position) >= joinM) {
      pieces.push({ kind: 'along', from: entry, to: exit, coordinates: points.slice(i, j + 1) });
      current = exit;
    } else {
      current = entry;
    }
    buffer = [current.position];
    i = j + 1;
  }
  if (buffer.length > 1) {
    const lastPoint = points.at(-1) as Position;
    // A walk that comes back to where it started closes on its first point.
    const end: Anchor = distanceM(lastPoint, first.position) < joinM ? first : { kind: 'free', position: lastPoint };
    pushNew(end, end === first ? [...buffer, first.position] : buffer);
  }
  return { pieces };
}

// ── Applying a plan ─────────────────────────────────────────────────────────────────────────────

export interface SegmentRef {
  readonly edgeId: string;
  readonly direction: 'forward' | 'reverse';
}

export interface AppliedRoute {
  /** New junctions and end points. */
  readonly newNodes: readonly NetNode[];
  /** New segments through recorded points. */
  readonly newEdges: readonly NetEdge[];
  /** Existing segments cut at new junctions: the parts in order from the old start; parts[0] keeps the old id. */
  readonly splits: readonly { readonly edgeId: string; readonly parts: readonly NetEdge[] }[];
  /** The route, in walking order. */
  readonly segments: readonly SegmentRef[];
  readonly startNodeId: string | null;
  readonly endNodeId: string | null;
}

/** Shortest way between two points of the network (by length), as segments with their direction. */
function shortestPath(edges: readonly NetEdge[], from: string, to: string): SegmentRef[] | null {
  if (from === to) return [];
  const lengths = new Map(edges.map((e) => [e.id, lineLengthM(e.coordinates)]));
  const distance = new Map<string, number>([[from, 0]]);
  const previous = new Map<string, SegmentRef & { node: string }>();
  const done = new Set<string>();
  for (;;) {
    let node: string | null = null;
    for (const [n, d] of distance) if (!done.has(n) && (node === null || d < (distance.get(node) as number))) node = n;
    if (node === null) return null;
    if (node === to) break;
    done.add(node);
    for (const edge of edges) {
      const next = edge.from === node ? edge.to : edge.to === node ? edge.from : null;
      if (next === null || done.has(next)) continue;
      const d = (distance.get(node) as number) + (lengths.get(edge.id) as number);
      if (d < (distance.get(next) ?? Infinity)) {
        distance.set(next, d);
        previous.set(next, { edgeId: edge.id, direction: edge.from === node ? 'forward' : 'reverse', node });
      }
    }
  }
  const path: SegmentRef[] = [];
  for (let n = to; n !== from;) {
    const step = previous.get(n);
    if (!step) return null;
    path.unshift({ edgeId: step.edgeId, direction: step.direction });
    n = step.node;
  }
  return path;
}

/**
 * Turns a plan into network changes: new points, new segments, cuts in existing segments, and the route's segment list.
 * `newId` makes the ids of new records.
 */
export function applyPlan(network: Network, plan: RoutePlan, newId: () => string): AppliedRoute {
  const newNodes: NetNode[] = [];
  const nodeOf = new Map<Anchor, string>();
  const addNode = (position: Position): string => {
    const node = { id: newId(), lng: position[0], lat: position[1] };
    newNodes.push(node);
    return node.id;
  };

  const anchors: Anchor[] = [];
  for (const piece of plan.pieces) for (const a of [piece.from, piece.to]) if (!anchors.includes(a)) anchors.push(a);

  for (const a of anchors) {
    if (a.kind === 'node') nodeOf.set(a, a.nodeId);
    else if (a.kind === 'free') nodeOf.set(a, addNode(a.position));
  }

  // Cut existing segments where the route joins them.
  const edgesById = new Map(network.edges.map((e) => [e.id, e]));
  const cuts = new Map<string, Anchor[]>();
  for (const a of anchors) if (a.kind === 'edge') cuts.set(a.edgeId, [...(cuts.get(a.edgeId) ?? []), a]);
  const splits: { edgeId: string; parts: NetEdge[] }[] = [];
  const working = new Map(network.edges.map((e) => [e.id, e]));
  for (const [edgeId, onEdge] of cuts) {
    const edge = edgesById.get(edgeId) as NetEdge;
    const sorted = [...onEdge].sort((p, q) => (p as { alongM: number }).alongM - (q as { alongM: number }).alongM);
    const cutNodes: string[] = [];
    const cutAt: number[] = [];
    for (const a of sorted) {
      const along = (a as { alongM: number }).alongM;
      const last = cutAt.at(-1);
      if (last !== undefined && along - last < 0.5) {
        nodeOf.set(a, cutNodes.at(-1) as string); // the same point
        continue;
      }
      const id = addNode(a.position);
      nodeOf.set(a, id);
      cutNodes.push(id);
      cutAt.push(along);
    }
    const lines = splitLine(edge.coordinates, cutAt);
    const ends = [edge.from, ...cutNodes, edge.to];
    const parts = lines.map((coordinates, k) => ({
      id: k === 0 ? edge.id : newId(),
      from: ends[k] as string,
      to: ends[k + 1] as string,
      coordinates,
    }));
    splits.push({ edgeId, parts });
    working.delete(edgeId);
    for (const part of parts) working.set(part.id, part);
  }

  const allNodes = new Map([...network.nodes, ...newNodes].map((n) => [n.id, n]));
  const snap = (coordinates: readonly Position[], from: string, to: string): Position[] => {
    const a = allNodes.get(from) as NetNode;
    const b = allNodes.get(to) as NetNode;
    return [nodePosition(a), ...coordinates.slice(1, -1), nodePosition(b)];
  };

  const newEdges: NetEdge[] = [];
  const segments: SegmentRef[] = [];
  const addEdge = (from: string, to: string, coordinates: readonly Position[]) => {
    const line = snap(coordinates, from, to);
    if (from === to && lineLengthM(line) < 1) return;
    const edge = { id: newId(), from, to, coordinates: line };
    newEdges.push(edge);
    segments.push({ edgeId: edge.id, direction: 'forward' });
  };
  const existing = [...working.values()];
  for (const piece of plan.pieces) {
    const from = nodeOf.get(piece.from) as string;
    const to = nodeOf.get(piece.to) as string;
    if (piece.kind === 'new') {
      addEdge(from, to, piece.coordinates);
    } else {
      const path = shortestPath(existing, from, to);
      if (path) segments.push(...path);
      else addEdge(from, to, [piece.from.position, ...piece.coordinates, piece.to.position]);
    }
  }

  const firstPiece = plan.pieces[0];
  const lastPiece = plan.pieces.at(-1);
  return {
    newNodes,
    newEdges,
    splits,
    segments,
    startNodeId: firstPiece ? (nodeOf.get(firstPiece.from) ?? null) : null,
    endNodeId: lastPiece ? (nodeOf.get(lastPiece.to) ?? null) : null,
  };
}

/** A segment list after an edge was cut into parts: each use of the old segment becomes its parts, in walking order. */
export function replaceSplitSegments(
  segments: readonly SegmentRef[],
  edgeId: string,
  partIds: readonly string[],
): SegmentRef[] {
  return segments.flatMap((s) => {
    if (s.edgeId !== edgeId) return [s];
    const ordered = s.direction === 'forward' ? partIds : [...partIds].reverse();
    return ordered.map((id) => ({ edgeId: id, direction: s.direction }));
  });
}
