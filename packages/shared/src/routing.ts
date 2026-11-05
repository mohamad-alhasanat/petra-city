// Offline routing (task 3.1): A* over the path network, in three modes (Mohamad, 2026-11-05):
// - shortest: the least distance;
// - fewer steps: the fewest recorded steps; a segment whose step count was never recorded "may have steps" (Q61), so
//   among routes with the same recorded steps the one with fewer such segments wins, then the shorter one;
// - stroller: only segments marked "stroller OK" in the dashboard; unmarked segments are left out (Q60).
// Closed segments are never used. Everything comes from the recorded network: no distance or step is invented.
import type { Position } from './geo.ts';
import { distanceM, lineLengthM, nearestOnLine, splitLine } from './geo-math.ts';
import type { PackEdge, PackNode } from './pack.ts';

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
}

interface Step {
  readonly edge: RoutingEdge;
  readonly to: string;
  readonly direction: 'forward' | 'reverse';
  readonly lengthM: number;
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
    add(edge.from, { edge, to: edge.to, direction: 'forward', lengthM });
    add(edge.to, { edge, to: edge.from, direction: 'reverse', lengthM });
  }
  return { nodes: nodeMap, edges: edgeMap, next };
}

/** The graph from the content pack's network (network.json) and its closures (closures.json). */
export function graphFromPack(
  network: { readonly nodes: readonly PackNode[]; readonly edges: readonly PackEdge[] },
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
  /** Segments whose step count was never recorded: they may have steps (Q61). */
  readonly segmentsWithoutSteps: number;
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
  if (mode === 'stroller') return step.edge.stroller_ok === true ? [step.lengthM] : null;
  if (mode === 'fewer_steps') {
    const steps = step.edge.steps_count;
    return [steps ?? 0, steps === null ? 1 : 0, step.lengthM];
  }
  return [step.lengthM];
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

/** The best route between two points of the network in a mode, or null when none can be walked. */
export function findRoute(graph: RoutingGraph, from: string, to: string, mode: RouteMode): FoundRoute | null {
  const goal = graph.nodes.get(to);
  if (!graph.nodes.has(from) || !goal) return null;
  const zero: Cost = mode === 'fewer_steps' ? [0, 0, 0] : [0];
  // A*: the straight-line distance to the goal never overestimates the remaining length, and it only adds to the
  // last (length) place, so it never reorders routes on recorded steps.
  const estimate = (node: string): Cost => {
    const here = graph.nodes.get(node);
    const d = here ? distanceM(here.location, goal.location) : 0;
    return zero.map((_, i) => (i === zero.length - 1 ? d : 0));
  };
  const best = new Map<string, Cost>([[from, zero]]);
  const came = new Map<string, { from: string; step: Step }>();
  const done = new Set<string>();
  const queue = new Queue();
  queue.push(from, estimate(from));
  while (queue.size > 0) {
    const node = queue.pop() as string;
    if (done.has(node)) continue;
    if (node === to) break;
    done.add(node);
    const here = best.get(node) as Cost;
    for (const step of graph.next.get(node) ?? []) {
      if (done.has(step.to)) continue;
      const cost = stepCost(mode, step);
      if (!cost) continue;
      const total = add(here, cost);
      const known = best.get(step.to);
      if (known && !less(total, known)) continue;
      best.set(step.to, total);
      came.set(step.to, { from: node, step });
      queue.push(step.to, add(total, estimate(step.to)));
    }
  }
  if (from !== to && !came.has(to)) return null;

  const steps: Step[] = [];
  for (let at = to; at !== from;) {
    const link = came.get(at) as { from: string; step: Step };
    steps.unshift(link.step);
    at = link.from;
  }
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
    segmentsWithoutSteps: steps.filter((s) => s.edge.steps_count === null).length,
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
}

export interface RouteFromHere extends FoundRoute {
  /** Null when the snapped point is the route's first point. Its climb is not counted: only part of the segment is walked. */
  readonly lead: LeadIn | null;
}

const MIN_LEAD_M = 0.5;

/** The best route from a snapped point to a network point: along the snapped segment to either end, then on. */
export function findRouteFrom(
  graph: RoutingGraph,
  snap: NetworkSnap,
  to: string,
  mode: RouteMode,
): RouteFromHere | null {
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
    },
    {
      edge_id: edge.id,
      coordinates: along >= total - MIN_LEAD_M ? [] : along <= MIN_LEAD_M ? [...edge.coordinates] : [...(after ?? [])],
      lengthM: total - along,
      toNode: edge.to,
      steps: edge.steps_count,
    },
  ];
  let best: { route: RouteFromHere; cost: Cost } | null = null;
  for (const lead of leads) {
    const rest = findRoute(graph, lead.toNode, to, mode);
    if (!rest) continue;
    const walked = lead.lengthM > MIN_LEAD_M;
    const leadCost: Cost = !walked
      ? mode === 'fewer_steps'
        ? [0, 0, 0]
        : [0]
      : mode === 'fewer_steps'
        ? [lead.steps ?? 0, lead.steps === null ? 1 : 0, lead.lengthM]
        : [lead.lengthM];
    const restCost: Cost =
      mode === 'fewer_steps' ? [rest.stepsRecorded, rest.segmentsWithoutSteps, rest.lengthM] : [rest.lengthM];
    const cost = add(leadCost, restCost);
    if (best && !less(cost, best.cost)) continue;
    best = {
      cost,
      route: {
        ...rest,
        from: lead.toNode,
        lead: walked ? lead : null,
        lengthM: rest.lengthM + (walked ? lead.lengthM : 0),
        stepsRecorded: rest.stepsRecorded + (walked ? (lead.steps ?? 0) : 0),
        segmentsWithoutSteps: rest.segmentsWithoutSteps + (walked && lead.steps === null ? 1 : 0),
      },
    };
  }
  return best?.route ?? null;
}

/** What a found route costs in a mode, in the order findRoute compares them. */
export function routeCost(route: FoundRoute, mode: RouteMode): readonly number[] {
  return mode === 'fewer_steps' ? [route.stepsRecorded, route.segmentsWithoutSteps, route.lengthM] : [route.lengthM];
}

/** The better of the routes in a mode (to the nearest of several destinations: Take me to the exit, task 3.4). */
export function bestRoute<T extends FoundRoute>(routes: readonly (T | null)[], mode: RouteMode): T | null {
  let best: T | null = null;
  for (const route of routes) {
    if (route && (!best || less(routeCost(route, mode), routeCost(best, mode)))) best = route;
  }
  return best;
}
