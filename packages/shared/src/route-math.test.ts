// Tests for the route tools. All positions here are made-up test points, not trails.
import { describe, expect, it } from 'vitest';
import { CLEAN_DEFAULTS, findProblemPoints, withoutPoints } from './clean.ts';
import type { TrackPoint } from './clean.ts';
import { climb, elevationGrid, heightAt, lineClimb } from './elevation.ts';
import type { Position } from './geo.ts';
import { distanceM, lineLengthM, nearestOnLine, pointAlong, segmentIntersection, splitLine } from './geo-math.ts';
import { applyPlan, planRoute, replaceSplitSegments } from './network.ts';
import type { Network } from './network.ts';

/** A point `east` and `north` meters from a test origin. */
const ORIGIN: Position = [35.44, 30.32];
const M_PER_DEG_LAT = 111194.9;
const at = (east: number, north: number): Position => [
  ORIGIN[0] + east / (M_PER_DEG_LAT * Math.cos((ORIGIN[1] * Math.PI) / 180)),
  ORIGIN[1] + north / M_PER_DEG_LAT,
];

describe('distances', () => {
  it('measure meters on the ground', () => {
    expect(distanceM(at(0, 0), at(300, 400))).toBeCloseTo(500, 0);
    expect(lineLengthM([at(0, 0), at(100, 0), at(100, 100)])).toBeCloseTo(200, 0);
  });

  it('find the nearest point on a line, and how far along it is', () => {
    const near = nearestOnLine(at(50, 8), [at(0, 0), at(100, 0)]);
    expect(near.distanceM).toBeCloseTo(8, 0);
    expect(near.alongM).toBeCloseTo(50, 0);
  });

  it('find where two segments cross', () => {
    const x = segmentIntersection(at(0, -20), at(0, 20), at(-50, 0), at(50, 0));
    expect(x && distanceM(x, at(0, 0))).toBeLessThan(0.01);
    expect(segmentIntersection(at(0, 5), at(0, 20), at(-50, 0), at(50, 0))).toBeNull();
  });

  it('cut a line at distances along it', () => {
    const pieces = splitLine([at(0, 0), at(100, 0)], [30, 60]);
    expect(pieces.map((p) => Math.round(lineLengthM(p)))).toEqual([30, 30, 40]);
    expect(distanceM(pointAlong([at(0, 0), at(100, 0)], 30), at(30, 0))).toBeLessThan(0.01);
  });
});

describe('clean trail', () => {
  const walk = (positions: Position[], seconds: number[]): TrackPoint[] =>
    positions.map((p, i) => ({
      lng: p[0],
      lat: p[1],
      time: seconds[i] !== undefined ? (seconds[i] as number) * 1000 : null,
    }));

  it('finds a GPS jump: a point that would need an impossible speed', () => {
    const points = walk([at(0, 0), at(5, 0), at(400, 0), at(10, 0), at(15, 0)], [0, 4, 8, 12, 16]);
    expect(findProblemPoints(points)).toEqual({ jumps: [2], repeats: [] });
  });

  it('uses distance when the recording has no times', () => {
    const points = walk([at(0, 0), at(20, 0), at(500, 0), at(40, 0)], []);
    expect(findProblemPoints(points, CLEAN_DEFAULTS).jumps).toEqual([2]);
  });

  it('finds repeated points and removes only what it is asked to', () => {
    const points = walk([at(0, 0), at(0.3, 0), at(5, 0)], [0, 1, 4]);
    expect(findProblemPoints(points).repeats).toEqual([1]);
    expect(withoutPoints(points, [1])).toHaveLength(2);
  });
});

describe('elevation', () => {
  // A 3 × 3 grid of 0.001° cells rising 10 m per cell to the east (values in decimeters).
  const header = {
    file: 'test.bin',
    width: 3,
    height: 3,
    west: 35.44,
    north: 30.32,
    dx: 0.001,
    dy: 0.001,
    scale: 0.1,
    nodata: -32768,
  };
  const bytes = new Uint8Array(18);
  const view = new DataView(bytes.buffer);
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 3; col++) view.setInt16((row * 3 + col) * 2, 10000 + col * 100, true);
  const grid = elevationGrid(header, bytes);

  it('reads heights between cell centers', () => {
    expect(heightAt(grid, [35.4405, 30.3195])).toBeCloseTo(1000, 5);
    expect(heightAt(grid, [35.441, 30.3185])).toBeCloseTo(1005, 5);
    expect(heightAt(grid, [35.6, 30.3])).toBeNull();
  });

  it('adds up climb and drop, ignoring small wobbles', () => {
    expect(climb([100, 101, 100, 105, 110, 104, 98])).toEqual({ ascentM: 10, descentM: 12 });
    expect(
      lineClimb(grid, [
        [35.4405, 30.3185],
        [35.4425, 30.3185],
      ]),
    ).toEqual({ ascentM: 20, descentM: 0 });
    expect(lineClimb(null, [])).toBeNull();
  });
});

describe('joining the shared network', () => {
  let n = 0;
  const newId = () => `new-${++n}`;
  const empty: Network = { nodes: [], edges: [] };
  const existing: Network = {
    nodes: [
      { id: 'A', lng: at(0, 0)[0], lat: at(0, 0)[1] },
      { id: 'B', lng: at(200, 0)[0], lat: at(200, 0)[1] },
    ],
    edges: [{ id: 'AB', from: 'A', to: 'B', coordinates: [at(0, 0), at(100, 0), at(200, 0)] }],
  };

  it('makes one new segment with two new end points on an empty network', () => {
    const applied = applyPlan(empty, planRoute([at(0, 0), at(50, 0), at(100, 10)], empty), newId);
    expect(applied.newNodes).toHaveLength(2);
    expect(applied.newEdges).toHaveLength(1);
    expect(applied.segments).toEqual([{ edgeId: applied.newEdges[0]?.id, direction: 'forward' }]);
    expect(applied.splits).toEqual([]);
  });

  it('starts at an existing point when the walk begins near it', () => {
    const applied = applyPlan(existing, planRoute([at(3, 4), at(0, 60), at(0, 120)], existing), newId);
    expect(applied.startNodeId).toBe('A');
    expect(applied.newNodes).toHaveLength(1);
    expect(applied.splits).toEqual([]);
  });

  it('splits a segment where the walk crosses it, even between two recorded points', () => {
    const applied = applyPlan(existing, planRoute([at(60, -40), at(60, -20), at(60, 20), at(60, 40)], existing), newId);
    expect(applied.splits).toHaveLength(1);
    const [split] = applied.splits;
    expect(split?.parts.map((p) => Math.round(lineLengthM(p.coordinates)))).toEqual([60, 140]);
    expect(split?.parts[0]?.id).toBe('AB');
    // Two new segments meet at the new junction.
    expect(applied.newEdges).toHaveLength(2);
    expect(applied.newEdges[0]?.to).toBe(applied.newEdges[1]?.from);
    expect(applied.newEdges[0]?.to).toBe(split?.parts[0]?.to);
  });

  it('splits a segment crossed by a walk of only two points', () => {
    const applied = applyPlan(existing, planRoute([at(60, -80), at(60, 80)], existing), newId);
    expect(applied.splits).toHaveLength(1);
    expect(applied.newEdges).toHaveLength(2);
    expect(applied.segments).toHaveLength(2);
  });

  it('reuses an existing segment where the walk runs along it', () => {
    const line = [at(40, 3), at(80, -2), at(120, 4), at(150, 3), at(150, 60), at(150, 120)];
    const applied = applyPlan(existing, planRoute(line, existing), newId);
    const split = applied.splits[0];
    expect(split?.parts.map((p) => Math.round(lineLengthM(p.coordinates)))).toEqual([40, 110, 50]);
    // Along the middle part (reused), then one new segment away from it.
    expect(applied.segments).toEqual([
      { edgeId: split?.parts[1]?.id, direction: 'forward' },
      { edgeId: applied.newEdges[0]?.id, direction: 'forward' },
    ]);
  });

  it('closes a walk that comes back to its start', () => {
    const loop = [at(0, 300), at(100, 300), at(100, 400), at(0, 400), at(2, 302)];
    const applied = applyPlan(empty, planRoute(loop, empty), newId);
    expect(applied.newNodes).toHaveLength(1);
    expect(applied.startNodeId).toBe(applied.endNodeId);
  });

  it('keeps other trails whole when their segment is cut', () => {
    expect(
      replaceSplitSegments(
        [
          { edgeId: 'X', direction: 'forward' },
          { edgeId: 'AB', direction: 'reverse' },
        ],
        'AB',
        ['AB', 'AB2'],
      ),
    ).toEqual([
      { edgeId: 'X', direction: 'forward' },
      { edgeId: 'AB2', direction: 'reverse' },
      { edgeId: 'AB', direction: 'reverse' },
    ]);
  });
});
