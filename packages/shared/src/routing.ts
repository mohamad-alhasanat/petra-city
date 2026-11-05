// Offline routing (task 3.1): A* over the path network, in three modes (Mohamad, 2026-11-05):
// - shortest: the least distance;
// - fewer steps: the fewest recorded steps; a segment whose step count was never recorded "may have steps" (Q61), so
//   among routes with the same recorded steps the one with fewer such segments wins, then the shorter one;
// - stroller: only segments marked "stroller OK" in the dashboard; unmarked segments are left out (Q60).
// Closed segments are never used. No distance or step is invented: lengths come from the paths' shapes, steps from
// recorded counts.
// OpenStreetMap paths (osm-paths.ts, Mohamad 2026-11-05) fill the gaps: they cost UNCHECKED_WEIGHT times their length,
// so a recorded path is preferred wherever both go; a stairway mapped there "may have steps"; they are never
// stroller-friendly; and every route says how much of it is not checked in the field.
import type { Position } from './geo.ts';
import { distanceM, lineLengthM, nearestOnLine, splitLine } from './geo-math.ts';
import type { WalkEdge } from './osm-paths.ts';
import type { PackNode } from './pack.ts';

export const ROUTE_MODES = ['shortest', 'fewer_steps', 'stroller'] as const;
export type RouteMode = (typeof ROUTE_MODES)[number];

export interface RoutingNode {
  readonly id: string;
  readonly location: Position;
}

export interface RoutingEdge {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly coordinates: readonly Position[];
  readonly length_m: number | null;
  /** In the segment's own direction (from → to); walked backwards, ascent and descent swap. */
  readonly ascent_m: number | null;
  readonly descent_m: number | null;
  readonly steps_count: number | null;
  readonly stroller_ok: boolean | null;
  /** Not recorded in the field (an OpenStreetMap path, or a link to one). */
  readonly unchecked?: boolean;
  /** OpenStreetMap maps it as a stairway; its step count is not recorded. */
  readonly stairs_mapped?: boolean;
}

/** A path not checked in the field counts this many times its length, so a recorded path is preferred. */
export const UNCHECKED_WEIGHT = 1.2;

const weightOf = (edge: RoutingEdge) => (edge.unchecked ? UNCHECKED_WEIGHT : 1);

/**
 * A segment that may have steps (Q61): a recorded one whose step count was never recorded, or a stairway mapped in
 * OpenStreetMap. Other OpenStreetMap paths are not counted here: the route says how much of it is not checked.
 */
export const mayHaveSteps = (edge: RoutingEdge): boolean =>
  edge.steps_count === null && (!edge.unchecked || edge.stairs_mapped === true);

interface Step {
  readonly edge: RoutingEdge;
  readonly to: string;
  readonly direction: 'forward' | 'reverse';
  readonly lengthM: number;
  /** The length weighted for choosing a route (UNCHECKED_WEIGHT). */
  readonly costM: number;
}

export interface RoutingGraph {
  readonly nodes: ReadonlyMap<string, RoutingNode>;
  readonly edges: ReadonlyMap<string, RoutingEdge>;
  readonly next: ReadonlyMap<string, readonly Step[]>;
}

/** The walkable network: every open segment, both ways. Segments closed now are left out. */
export function buildGraph(
  nodes: readonly RoutingNode[],
  edges: readonly RoutingEdge[],
  closedEdges: ReadonlySet<string> = new Set(),
): RoutingGraph {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const edgeMap = new Map<string, RoutingEdge>();
  const next = new Map<string, Step[]>();
  const add = (at: string, step: Step) => {
    const list = next.get(at);
    if (list) list.push(step);
    else next.set(at, [step]);
  };
  for (const edge of edges) {
    if (closedEdges.has(edge.id) || !nodeMap.has(edge.from) || !nodeMap.has(edge.to)) continue;
    edgeMap.set(edge.id, edge);
    const lengthM = edge.length_m ?? lineLengthM(edge.coordinates);
    const costM = lengthM * weightOf(edge);
    add(edge.from, { edge, to: edge.to, direction: 'forward', lengthM, costM });
    add(edge.to, { edge, to: edge.from, direction: 'reverse', lengthM, costM });
  }
  return { nodes: nodeMap, edges: edgeMap, next };
}

/** The graph from the content pack's network (network.json), joined OpenStreetMap paths, and closures (closures.json). */
export function graphFromPack(
  network: { readonly nodes: readonly PackNode[]; readonly edges: readonly WalkEdge[] },
  closedEdges: ReadonlySet<string> = new Set(),
): RoutingGraph {
  return buildGraph(
    network.nodes.map((n) => ({ id: n.id, location: n.location })),
    network.edges.map((e) => ({
      id: e.id,
      from: e.from_node_id,
      to: e.to_node_id,
      coordinates: e.geometry.coordinates,
      length_m: e.length_m,
      ascent_m: e.ascent_m,
      descent_m: e.descent_m,
      steps_count: e.steps_count,
      stroller_ok: e.stroller_ok,
      unchecked: e.origin !== undefined,
      stairs_mapped: e.osm_kind === 'steps',
    })),
    closedEdges,
  );
}

export interface FoundRoute {
  readonly mode: RouteMode;
  readonly from: string;
  readonly to: string;
  /** In walking order, as a trail's segments are stored (walkOf turns this into a measured walk). */
  readonly segments: readonly { readonly edge_id: string; readonly direction: 'forward' | 'reverse' }[];
  readonly lengthM: number;
  /** Null when a segment on the way has no recorded figure: a partial sum would mislead. */
  readonly ascentM: number | null;
  readonly descentM: number | null;
  readonly stepsRecorded: number;
  /** Segments that may have steps (Q61, mayHaveSteps): no recorded count, or a stairway mapped in OpenStreetMap. */
  readonly segmentsWithoutSteps: number;
  /** Metres on paths not checked in the field (OpenStreetMap). */
  readonly uncheckedM: number;
  /** Metres off the paths between the start place and the first point, and between the last point and the place. */
  readonly startGapM: number;
  readonly endGapM: number;
  /** What the route costs for choosing: its length weighted (UNCHECKED_WEIGHT) plus its gaps (GAP_WEIGHT). */
  readonly costM: number;
}

type Cost = readonly number[];

const less = (a: Cost, b: Cost): boolean => {
  for (let i = 0; i < a.length; i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0);
  }
  return false;
};

const add = (a: Cost, b: Cost): Cost => a.map((x, i) => x + (b[i] ?? 0));

/** What a step costs in each mode; null when the mode may not use it. */
function stepCost(mode: RouteMode, step: Step): Cost | null {
  if (mode === 'stroller') return step.edge.stroller_ok === true ? [step.costM] : null;
  if (mode === 'fewer_steps') return [step.edge.steps_count ?? 0, mayHaveSteps(step.edge) ? 1 : 0, step.costM];
  return [step.costM];
}

/** A small binary heap ordered by cost (with the distance-to-goal estimate added to the last place). */
class Queue {
  private readonly items: { node: string; key: Cost }[] = [];
  get size() {
    return this.items.length;
  }
  push(node: string, key: Cost) {
    const items = this.items;
    items.push({ node, key });
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!less((items[i] as { key: Cost }).key, (items[parent] as { key: Cost }).key)) break;
      [items[i], items[parent]] = [
        items[parent] as { node: string; key: Cost },
        items[i] as { node: string; key: Cost },
      ];
      i = parent;
    }
  }
  pop(): string | undefined {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (!top || !last) return undefined;
    if (items.length > 0) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < items.length && less((items[l] as { key: Cost }).key, (items[m] as { key: Cost }).key)) m = l;
        if (r < items.length && less((items[r] as { key: Cost }).key, (items[m] as { key: Cost }).key)) m = r;
        if (m === i) break;
        [items[i], items[m]] = [items[m] as { node: string; key: Cost }, items[i] as { node: string; key: Cost }];
        i = m;
      }
    }
    return top.node;
  }
}

/** A point a route may start or end at, and the metres between it and the place itself, off the paths. */
export interface RouteEnd {
  readonly node: string;
  readonly gapM: number;
}

/**
 * Walking off the paths, between a place and a path point near it, counts this many times its length: of the points
 * near a place, the one giving the best whole route wins, not simply the nearest (a side path can be nearer).
 */
export const GAP_WEIGHT = 3;

/** The search sentinel reached from every end. */
const GOAL = '\u0000goal';

/**
 * The best route from any of `starts` to any of `ends` in a mode, counting each start's and end's gap (GAP_WEIGHT), or
 * null when none can be walked. One A* search: the estimate is the straight-line distance to the ends' area, which
 * never overestimates, and it only adds to the last (length) place, so it never reorders routes on recorded steps.
 */
export function findRouteBetween(
  graph: RoutingGraph,
  starts: readonly RouteEnd[],
  ends: readonly RouteEnd[],
  mode: RouteMode,
): FoundRoute | null {
  const zero: Cost = mode === 'fewer_steps' ? [0, 0, 0] : [0];
  const last = zero.length - 1;
  const plusM = (cost: Cost, m: number): Cost => cost.map((x, i) => (i === last ? x + m : x));
  const goals = new Map<string, number>();
  for (const end of ends) {
    if (!graph.nodes.has(end.node)) continue;
    const known = goals.get(end.node);
    if (known === undefined || end.gapM < known) goals.set(end.node, end.gapM);
  }
  if (goals.size === 0) return null;
  // The ends' area: its centre and radius. From any point, an end is at least (distance to centre − radius) away.
  const goalAt = [...goals.keys()].map((id) => (graph.nodes.get(id) as RoutingNode).location);
  const centre: Position = [
    goalAt.reduce((sum, p) => sum + p[0], 0) / goalAt.length,
    goalAt.reduce((sum, p) => sum + p[1], 0) / goalAt.length,
  ];
  const radius = Math.max(...goalAt.map((p) => distanceM(p, centre)));
  const estimate = (node: string): number => {
    const here = graph.nodes.get(node);
    return here ? Math.max(0, distanceM(here.location, centre) - radius) : 0;
  };

  const best = new Map<string, Cost>();
  const came = new Map<string, { from: string; step: Step }>();
  const startGap = new Map<string, number>();
  const done = new Set<string>();
  const queue = new Queue();
  for (const start of starts) {
    if (!graph.nodes.has(start.node)) continue;
    const cost = plusM(zero, start.gapM * GAP_WEIGHT);
    const known = best.get(start.node);
    if (known && !less(cost, known)) continue;
    best.set(start.node, cost);
    startGap.set(start.node, start.gapM);
    queue.push(start.node, plusM(cost, estimate(start.node)));
  }
  let reached: string | null = null;
  let reachedCost: Cost | null = null;
  while (queue.size > 0) {
    const node = queue.pop() as string;
    if (node === GOAL) break;
    if (done.has(node)) continue;
    done.add(node);
    const here = best.get(node) as Cost;
    const gap = goals.get(node);
    if (gap !== undefined) {
      const total = plusM(here, gap * GAP_WEIGHT);
      if (!reachedCost || less(total, reachedCost)) {
        reached = node;
        reachedCost = total;
        queue.push(GOAL, total);
      }
    }
    for (const step of graph.next.get(node) ?? []) {
      if (done.has(step.to)) continue;
      const cost = stepCost(mode, step);
      if (!cost) continue;
      const total = add(here, cost);
      const known = best.get(step.to);
      if (known && !less(total, known)) continue;
      best.set(step.to, total);
      came.set(step.to, { from: node, step });
      queue.push(step.to, plusM(total, estimate(step.to)));
    }
  }
  if (reached === null) return null;

  // Back along the search tree to the start the route came from (a start reached more cheaply from another start
  // has a link back to it).
  const steps: Step[] = [];
  let from = reached;
  for (let link = came.get(from); link; link = came.get(from)) {
    steps.unshift(link.step);
    from = link.from;
  }
  return measure(mode, from, reached, steps, startGap.get(from) ?? 0, goals.get(reached) ?? 0);
}

/** The best route between two points of the network in a mode, or null when none can be walked. */
export function findRoute(graph: RoutingGraph, from: string, to: string, mode: RouteMode): FoundRoute | null {
  return findRouteBetween(graph, [{ node: from, gapM: 0 }], [{ node: to, gapM: 0 }], mode);
}

/** A found route's figures, from its steps in walking order. */
function measure(
  mode: RouteMode,
  from: string,
  to: string,
  steps: readonly Step[],
  startGapM: number,
  endGapM: number,
): FoundRoute {
  let ascent: number | null = 0;
  let descent: number | null = 0;
  for (const s of steps) {
    const up = s.direction === 'forward' ? s.edge.ascent_m : s.edge.descent_m;
    const down = s.direction === 'forward' ? s.edge.descent_m : s.edge.ascent_m;
    ascent = ascent === null || up === null ? null : ascent + up;
    descent = descent === null || down === null ? null : descent + down;
  }
  return {
    mode,
    from,
    to,
    segments: steps.map((s) => ({ edge_id: s.edge.id, direction: s.direction })),
    lengthM: steps.reduce((sum, s) => sum + s.lengthM, 0),
    ascentM: ascent,
    descentM: descent,
    stepsRecorded: steps.reduce((sum, s) => sum + (s.edge.steps_count ?? 0), 0),
    segmentsWithoutSteps: steps.filter((s) => mayHaveSteps(s.edge)).length,
    uncheckedM: steps.reduce((sum, s) => sum + (s.edge.unchecked ? s.lengthM : 0), 0),
    startGapM,
    endGapM,
    costM: steps.reduce((sum, s) => sum + s.costM, 0) + (startGapM + endGapM) * GAP_WEIGHT,
  };
}

/** The network point nearest to a position, within `maxM` metres (or null when none is that close). */
export function nearestNode(
  graph: RoutingGraph,
  position: Position,
  maxM = Number.POSITIVE_INFINITY,
): { readonly node: RoutingNode; readonly distanceM: number } | null {
  let found: { node: RoutingNode; distanceM: number } | null = null;
  for (const node of graph.nodes.values()) {
    if (!graph.next.has(node.id)) continue;
    const d = distanceM(position, node.location);
    if (d <= maxM && (!found || d < found.distanceM)) found = { node, distanceM: d };
  }
  return found;
}

/** The network points within `maxM` metres of a position, nearest first (at most `limit`): where a route to or from a
 * place may end or start. */
export function nodesNear(graph: RoutingGraph, position: Position, maxM: number, limit = 40): RouteEnd[] {
  const near: RouteEnd[] = [];
  for (const node of graph.nodes.values()) {
    if (!graph.next.has(node.id)) continue;
    const d = distanceM(position, node.location);
    if (d <= maxM) near.push({ node: node.id, gapM: d });
  }
  return near.sort((a, b) => a.gapM - b.gapM).slice(0, limit);
}

/** Where a position meets the network: the nearest point on any open segment. */
export interface NetworkSnap {
  readonly edge: RoutingEdge;
  /** Metres along the segment's shape, from its `from` point to the snapped point. */
  readonly alongM: number;
  readonly point: Position;
  /** From the position to the snapped point. */
  readonly distanceM: number;
}

/** The nearest point on an open segment, within `maxM` metres of the position (or null when none is that close). */
export function snapToNetwork(
  graph: RoutingGraph,
  position: Position,
  maxM = Number.POSITIVE_INFINITY,
): NetworkSnap | null {
  let found: NetworkSnap | null = null;
  for (const edge of graph.edges.values()) {
    const near = nearestOnLine(position, edge.coordinates);
    if (near.distanceM <= maxM && (!found || near.distanceM < found.distanceM)) {
      found = { edge, alongM: near.alongM, point: near.point, distanceM: near.distanceM };
    }
  }
  return found;
}

/** The part of the snapped segment walked first, from the snapped point to one of its ends. */
export interface LeadIn {
  readonly edge_id: string;
  /** From the snapped point to the segment's end, in walking order. */
  readonly coordinates: readonly Position[];
  readonly lengthM: number;
  /** The segment's end the route goes on from. */
  readonly toNode: string;
  readonly steps: number | null;
  /** On a path not checked in the field (OpenStreetMap). */
  readonly unchecked: boolean;
  /** On a stairway mapped in OpenStreetMap. */
  readonly stairsMapped: boolean;
}

export interface RouteFromHere extends FoundRoute {
  /** Null when the snapped point is the route's first point. Its climb is not counted: only part of the segment is walked. */
  readonly lead: LeadIn | null;
}

const MIN_LEAD_M = 0.5;

/** The best route from a snapped point to a network point (or the best of several ends): along the snapped segment to
 * either end, then on. */
export function findRouteFrom(
  graph: RoutingGraph,
  snap: NetworkSnap,
  to: string | readonly RouteEnd[],
  mode: RouteMode,
): RouteFromHere | null {
  const ends = typeof to === 'string' ? [{ node: to, gapM: 0 }] : to;
  const { edge } = snap;
  if (mode === 'stroller' && edge.stroller_ok !== true) return null;
  const total = lineLengthM(edge.coordinates);
  const along = Math.max(0, Math.min(total, snap.alongM));
  const [before, after] =
    along > MIN_LEAD_M && along < total - MIN_LEAD_M ? splitLine(edge.coordinates, [along]) : [[], []];
  const leads: LeadIn[] = [
    {
      edge_id: edge.id,
      coordinates:
        along <= MIN_LEAD_M
          ? []
          : along >= total - MIN_LEAD_M
            ? [...edge.coordinates].reverse()
            : [...(before ?? [])].reverse(),
      lengthM: along,
      toNode: edge.from,
      steps: edge.steps_count,
      unchecked: edge.unchecked === true,
      stairsMapped: edge.stairs_mapped === true,
    },
    {
      edge_id: edge.id,
      coordinates: along >= total - MIN_LEAD_M ? [] : along <= MIN_LEAD_M ? [...edge.coordinates] : [...(after ?? [])],
      lengthM: total - along,
      toNode: edge.to,
      steps: edge.steps_count,
      unchecked: edge.unchecked === true,
      stairsMapped: edge.stairs_mapped === true,
    },
  ];
  let best: { route: RouteFromHere; cost: Cost } | null = null;
  for (const lead of leads) {
    const rest = findRouteBetween(graph, [{ node: lead.toNode, gapM: 0 }], ends, mode);
    if (!rest) continue;
    const walked = lead.lengthM > MIN_LEAD_M;
    const leadM = walked ? lead.lengthM : 0;
    const leadCostM = leadM * weightOf(edge);
    const leadMaySteps = walked && mayHaveSteps(edge);
    const leadCost: Cost =
      mode === 'fewer_steps' ? [walked ? (lead.steps ?? 0) : 0, leadMaySteps ? 1 : 0, leadCostM] : [leadCostM];
    const cost = add(leadCost, routeCost(rest, mode));
    if (best && !less(cost, best.cost)) continue;
    best = {
      cost,
      route: {
        ...rest,
        from: lead.toNode,
        lead: walked ? lead : null,
        lengthM: rest.lengthM + leadM,
        stepsRecorded: rest.stepsRecorded + (walked ? (lead.steps ?? 0) : 0),
        segmentsWithoutSteps: rest.segmentsWithoutSteps + (leadMaySteps ? 1 : 0),
        uncheckedM: rest.uncheckedM + (lead.unchecked ? leadM : 0),
        costM: rest.costM + leadCostM,
      },
    };
  }
  return best?.route ?? null;
}

/** What a found route costs in a mode, in the order findRoute compares them. */
export function routeCost(route: FoundRoute, mode: RouteMode): readonly number[] {
  return mode === 'fewer_steps' ? [route.stepsRecorded, route.segmentsWithoutSteps, route.costM] : [route.costM];
}

/** The better of the routes in a mode (to the nearest of several destinations: Take me to the exit, task 3.4). */
export function bestRoute<T extends FoundRoute>(routes: readonly (T | null)[], mode: RouteMode): T | null {
  let best: T | null = null;
  for (const route of routes) {
    if (route && (!best || less(routeCost(route, mode), routeCost(best, mode)))) best = route;
  }
  return best;
}
