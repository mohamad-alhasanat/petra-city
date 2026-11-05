import { describe, expect, it } from 'vitest';
import { PETRA_DISTRICT, boundingBox } from '@petra-city/shared';
import type { PackEdge, PackNode, PackRecord } from '@petra-city/shared';
import { boundsOf, mapLines, mapPoints, positionsOf } from './layers';

// A point inside the district: the middle of its box, nudged until it is inside the line.
const [w, s, e, n] = boundingBox(PETRA_DISTRICT);
const mid: [number, number] = [(w + e) / 2, (s + n) / 2];
const near = (dx: number): [number, number] => [mid[0] + dx, mid[1]];

describe('the district map layers', () => {
  it('put places in landmarks, food or accommodation, and services in services', () => {
    const points = mapPoints({
      places: [
        { id: 'p1', name: { en: 'Site' }, category: 'landmark', location: mid },
        { id: 'p2', name: { en: 'Café' }, category: 'food', location: mid },
        { id: 'p3', name: { en: 'Inn' }, category: 'accommodation', location: mid },
        { id: 'p4', name: { en: 'Village' }, category: 'village', location: mid },
      ],
      services: [{ id: 's1', name: { en: 'Water' }, type: 'water', location: mid }],
      nodes: [],
    });
    expect(points.features.map((f) => [f.properties.id, f.properties.layer, f.properties.kind])).toEqual([
      ['p1', 'landmarks', 'places'],
      ['p2', 'food', 'places'],
      ['p3', 'accommodation', 'places'],
      ['p4', 'landmarks', 'places'],
      ['s1', 'services', 'amenities'],
    ]);
  });

  it('leave out records with no position or a position outside the district', () => {
    const points = mapPoints({
      places: [
        { id: 'none', name: { en: 'No pin' }, category: 'landmark', location: null },
        { id: 'far', name: { en: 'Amman' }, category: 'landmark', location: [35.93, 31.95] },
      ],
      services: [],
      nodes: [],
    });
    expect(points.features).toEqual([]);
  });

  it('show only safe high ground from the path network, with no page to open', () => {
    const node = (id: string, type: string): PackNode => ({
      id,
      type,
      name: null,
      notes: null,
      location: mid,
      elevation_m: null,
      photo_media_id: null,
    });
    const points = mapPoints({
      places: [],
      services: [],
      nodes: [node('a', 'junction'), node('b', 'safe_high_ground')],
    });
    expect(points.features.map((f) => f.properties)).toEqual([
      { layer: 'safe', kind: null, id: 'b', title: '', type: 'safe_high_ground' },
    ]);
  });

  it("draw each trail's segments and mark the closed ones", () => {
    const edge = (id: string, dx: number): PackEdge => ({
      id,
      from_node_id: 'a',
      to_node_id: 'b',
      geometry: { type: 'LineString', coordinates: [near(dx), near(dx + 0.001)] },
      length_m: null,
      ascent_m: null,
      descent_m: null,
      steps_count: null,
      difficulty: null,
      shade: null,
      stroller_ok: null,
      notes: null,
    });
    const lines = mapLines({
      trails: [
        { id: 't1', name: { en: 'Trail' }, segments: [{ edge_id: 'e1' }, { edge_id: 'e2' }, { edge_id: 'gone' }] },
      ],
      edges: [edge('e1', 0), edge('e2', 0.001)],
      closedEdges: new Set(['e2']),
    });
    expect(lines.features.map((f) => [f.id, f.properties.closed])).toEqual([
      ['t1:e1', false],
      ['t1:e2', true],
    ]);
    expect(boundsOf(positionsOf({ type: 'FeatureCollection', features: [] }, lines))).toEqual([
      mid[0],
      mid[1],
      mid[0] + 0.002,
      mid[1],
    ]);
  });

  it('read a place exactly as the content pack publishes it', () => {
    // The shape of content/v{n}/places.json records (PackRecord): position in `location`, not lng/lat fields.
    const published: PackRecord = {
      id: 'treasury',
      name: { en: 'The Treasury' },
      category: 'landmark',
      location: mid,
      published_at: '2026-11-04T19:14:25.485Z',
      source: { name: 'Field', type: 'field' },
      source_url: null,
      verified_by: null,
      last_verified: '2026-11-04',
      confidence: 'confirmed',
    };
    const points = mapPoints({ places: [published], services: [], nodes: [] });
    expect(points.features.map((f) => [f.properties.title, f.geometry.coordinates])).toEqual([['The Treasury', mid]]);
  });

  it('have no bounds when there is nothing to show', () => {
    expect(boundsOf([])).toBeNull();
  });
});
