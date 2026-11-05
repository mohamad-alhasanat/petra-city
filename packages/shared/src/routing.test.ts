import { describe, expect, it } from 'vitest';
import type { Position } from './geo.ts';
import { buildGraph, findRoute, nearestNode } from './routing.ts';
import type { RoutingEdge, RoutingNode } from './routing.ts';

// A small network, about 100 m per 0.001° of longitude here:
//
//   A ── B ── C          A–B–C is short, with stairs on B–C (40 recorded steps);
//   │         │          A–D–E–C is longer, flat (0 steps), and marked stroller OK;
//   D ── E ───┘          B–E links the two (steps never recorded).
const at = (x: number, y: number): Position => [35.44 + x * 0.001, 30.32 + y * 0.001];
const nodes: RoutingNode[] = [
  { id: 'A', location: at(0, 1) },
  { id: 'B', location: at(1, 1) },
  { id: 'C', location: at(2, 1) },
  { id: 'D', location: at(0, 0) },
  { id: 'E', location: at(1, 0) },
];
const edge = (id: string, from: string, to: string, extra: Partial<RoutingEdge> = {}): RoutingEdge => {
  const a = nodes.find((n) => n.id === from)?.location as Position;
  const b = nodes.find((n) => n.id === to)?.location as Position;
  return {
    id,
    from,
    to,
    coordinates: [a, b],
    length_m: null,
    ascent_m: null,
    descent_m: null,
    steps_count: 0,
    stroller_ok: null,
    ...extra,
  };
};
const edges: RoutingEdge[] = [
  edge('AB', 'A', 'B', { ascent_m: 2, descent_m: 0 }),
  edge('BC', 'B', 'C', { steps_count: 40, ascent_m: 10, descent_m: 1 }),
  edge('AD', 'A', 'D', { stroller_ok: true, ascent_m: 0, descent_m: 3 }),
  edge('DE', 'D', 'E', { stroller_ok: true, ascent_m: 1, descent_m: 0 }),
  edge('EC', 'E', 'C', { stroller_ok: true, ascent_m: 4, descent_m: 0 }),
  edge('BE', 'B', 'E', { steps_count: null }),
];
const ids = (route: ReturnType<typeof findRoute>) => route?.segments.map((s) => s.edge_id);

describe('offline routing', () => {
  it('finds the shortest route, measured from the recorded shapes', () => {
    const route = findRoute(buildGraph(nodes, edges), 'A', 'C', 'shortest');
    expect(ids(route)).toEqual(['AB', 'BC']);
    expect(route?.lengthM).toBeGreaterThan(190);
    expect(route?.lengthM).toBeLessThan(200);
    expect(route?.stepsRecorded).toBe(40);
  });

  it('never uses a closed segment, and finds nothing when the only way is closed', () => {
    expect(ids(findRoute(buildGraph(nodes, edges, new Set(['BC'])), 'A', 'C', 'shortest'))).toEqual(['AB', 'BE', 'EC']);
    expect(findRoute(buildGraph(nodes, edges, new Set(['BC', 'EC'])), 'A', 'C', 'shortest')).toBeNull();
  });

  it('with fewer steps, avoids recorded stairs, then segments whose steps were never recorded', () => {
    const route = findRoute(buildGraph(nodes, edges), 'A', 'C', 'fewer_steps');
    expect(ids(route)).toEqual(['AD', 'DE', 'EC']);
    expect(route?.stepsRecorded).toBe(0);
    expect(route?.segmentsWithoutSteps).toBe(0);
    const viaUnknown = findRoute(buildGraph(nodes, edges, new Set(['DE'])), 'A', 'C', 'fewer_steps');
    expect(ids(viaUnknown)).toEqual(['AB', 'BE', 'EC']);
    expect(viaUnknown?.segmentsWithoutSteps).toBe(1);
  });

  it('for a stroller, uses only segments marked stroller OK', () => {
    expect(ids(findRoute(buildGraph(nodes, edges), 'A', 'C', 'stroller'))).toEqual(['AD', 'DE', 'EC']);
    expect(findRoute(buildGraph(nodes, edges), 'A', 'B', 'stroller')).toBeNull();
  });

  it('adds climb in the walking direction, and gives none when a segment has no figure', () => {
    const there = findRoute(buildGraph(nodes, edges), 'A', 'C', 'stroller');
    expect([there?.ascentM, there?.descentM]).toEqual([5, 3]);
    const back = findRoute(buildGraph(nodes, edges), 'C', 'A', 'stroller');
    expect(back?.segments.map((s) => s.direction)).toEqual(['reverse', 'reverse', 'reverse']);
    expect([back?.ascentM, back?.descentM]).toEqual([3, 5]);
    expect(findRoute(buildGraph(nodes, edges), 'B', 'E', 'shortest')?.ascentM).toBeNull();
  });

  it('gives an empty route from a point to itself, and nothing for an unknown point', () => {
    expect(findRoute(buildGraph(nodes, edges), 'A', 'A', 'shortest')?.lengthM).toBe(0);
    expect(findRoute(buildGraph(nodes, edges), 'A', 'Z', 'shortest')).toBeNull();
  });

  it('finds the network point nearest to a position, within a distance', () => {
    const graph = buildGraph(nodes, edges);
    expect(nearestNode(graph, at(1.1, 0.95))?.node.id).toBe('B');
    expect(nearestNode(graph, at(1.1, 0.95), 5)).toBeNull();
  });
});
