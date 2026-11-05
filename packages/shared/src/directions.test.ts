import { describe, expect, it } from 'vitest';
import { bearing, directionsOf, turnBetween } from './directions.ts';
import type { Position } from './geo.ts';
import type { PackEdge, PackNode } from './pack.ts';

// A cross-roads at J (about 100 m per 0.001°): W ─ J ─ E, with N above J and S below it, plus a viewpoint V on the
// way east (E ─ V) and stairs from N up to T (40 recorded steps).
const at = (x: number, y: number): Position => [35.44 + x * 0.001, 30.32 + y * 0.001];
const node = (id: string, location: Position, type = 'junction', name: string | null = null): PackNode => ({
  id,
  type,
  name: name ? { en: name } : null,
  notes: null,
  location,
  elevation_m: null,
  photo_media_id: null,
});
const nodes = [
  node('W', at(-1, 0)),
  node('J', at(0, 0)),
  node('E', at(1, 0), 'viewpoint', 'Sunset view'),
  node('N', at(0, 1), 'stairs_start'),
  node('S', at(0, -1)),
  node('T', at(0, 2), 'stairs_end'),
  node('V', at(2, 0)),
];
const place = (id: string) => nodes.find((n) => n.id === id)?.location as Position;
const edge = (id: string, from: string, to: string, steps: number | null = 0): PackEdge => ({
  id,
  from_node_id: from,
  to_node_id: to,
  geometry: { type: 'LineString', coordinates: [place(from), place(to)] },
  length_m: null,
  ascent_m: null,
  descent_m: null,
  steps_count: steps,
  difficulty: null,
  shade: null,
  stroller_ok: null,
  notes: null,
});
const edges = [
  edge('WJ', 'W', 'J'),
  edge('JE', 'J', 'E'),
  edge('JN', 'J', 'N'),
  edge('JS', 'J', 'S'),
  edge('NT', 'N', 'T', 40),
  edge('EV', 'E', 'V'),
];
const run = (...refs: [string, 'forward' | 'reverse'][]) =>
  directionsOf({ segments: refs.map(([edge_id, direction]) => ({ edge_id, direction })), edges, nodes });

describe('directions', () => {
  it('reads compass bearings and tells the turn between two headings', () => {
    expect(Math.round(bearing(at(0, 0), at(0, 1)))).toBe(0);
    expect(Math.round(bearing(at(0, 0), at(1, 0)))).toBe(90);
    expect(turnBetween(90, 0)).toBe('left');
    expect(turnBetween(90, 180)).toBe('right');
    expect(turnBetween(90, 100)).toBe('straight');
    expect(turnBetween(90, 130)).toBe('slight_right');
    expect(turnBetween(90, 240)).toBe('sharp_right');
    expect(turnBetween(90, 270)).toBe('back');
  });

  it('turns at a junction where the way divides, and goes straight across', () => {
    expect(run(['WJ', 'forward'], ['JN', 'forward']).map((s) => [s.kind, s.turn])).toEqual([
      ['start', null],
      ['turn', 'left'],
      ['arrive', null],
    ]);
    expect(run(['WJ', 'forward'], ['JS', 'forward'])[1]?.turn).toBe('right');
    expect(run(['WJ', 'forward'], ['JE', 'forward'])[1]?.turn).toBe('straight');
  });

  it('announces recorded stairs with their count, and points passed on the way', () => {
    const steps = run(['JN', 'forward'], ['NT', 'forward']);
    expect(steps.find((s) => s.kind === 'stairs')).toMatchObject({ steps: 40 });
    const passing = run(['JE', 'forward'], ['EV', 'forward']);
    expect(passing.map((s) => s.kind)).toEqual(['start', 'point', 'arrive']);
    expect(passing[1]?.node?.name?.en).toBe('Sunset view');
  });

  it('measures the distance to each next instruction, walking either way', () => {
    const back = run(['JE', 'reverse'], ['WJ', 'reverse']);
    expect(back[0]?.node?.id).toBe('E');
    expect(back.at(-1)?.node?.id).toBe('W');
    expect(back[0]?.nextM).toBeGreaterThan(90);
    expect(back.at(-1)?.nextM).toBe(0);
    expect(Math.round(back.at(-1)?.atM ?? 0)).toBe(Math.round((back[0]?.nextM ?? 0) + (back[1]?.nextM ?? 0)));
  });
});

describe('directions from where the visitor is', () => {
  it('starts on the path, then turns at the first junction', () => {
    const steps = directionsOf({
      lead: { coordinates: [at(-0.5, 0), at(0, 0)], toNode: 'J', steps: 0 },
      segments: [{ edge_id: 'JN', direction: 'forward' }],
      edges,
      nodes,
    });
    expect(steps.map((s) => [s.kind, s.turn])).toEqual([
      ['start', null],
      ['turn', 'left'],
      ['arrive', null],
    ]);
    expect(steps[0]?.node).toBeNull();
    expect(steps[0]?.nextM).toBeGreaterThan(45);
    expect(steps[0]?.nextM).toBeLessThan(50);
  });
});
