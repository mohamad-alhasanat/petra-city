import { describe, expect, it } from 'vitest';
import { PETRA_DISTRICT, boundingBox } from '@petra-city/shared';
import type { PackEdge, PackNode, PackRecord } from '@petra-city/shared';
import { boundsOf, mapLines, mapPoints, positionsOf, shownPoints } from './layers';

// A point inside the district: the middle of its box, nudged until it is inside the line.
const [w, s, e, n] = boundingBox(PETRA_DISTRICT);
const mid: [number, number] = [(w + e) / 2, (s + n) / 2];
const near = (dx: number): [number, number] => [mid[0] + dx, mid[1]];

const node = (id: string, type: string): PackNode => ({
  id,
  type,
  name: null,
  notes: null,
  location: mid,
  elevation_m: null,
  photo_media_id: null,
});
const edge = (id: string, dx: number, from = 'a', to = 'b'): PackEdge => ({
  id,
  from_node_id: from,
  to_node_id: to,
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

// Test records only: none of these are facts about Petra.
describe('the district map pins', () => {
  it('give each place and service its category, pill, glyph and look', () => {
    const points = mapPoints({
      places: [
        { id: 'p1', name: { en: 'Site' }, category: 'landmark', location: mid },
        { id: 'p2', name: { en: 'Café' }, category: 'food', location: mid },
        { id: 'p3', name: { en: 'Inn' }, category: 'accommodation', location: mid },
        { id: 'p4', name: { en: 'Village' }, category: 'village', location: mid },
        { id: 'p5', name: { en: 'Centre' }, category: 'visitor_center', location: mid },
      ],
      services: [
        { id: 's1', name: { en: 'Water' }, type: 'water', location: mid },
        { id: 's2', name: { en: 'Bus' }, type: 'transport', location: mid },
      ],
      nodes: [],
    });
    expect(points.features.map((f) => f.properties).map((p) => [p.key, p.category, p.filter, p.glyph, p.look])).toEqual(
      [
        ['places:p1', 'archaeological_sites', 'archaeological_sites', 'landmark', 'place'],
        ['places:p2', 'restaurants', 'restaurants', 'restaurant', 'place'],
        ['places:p3', 'accommodation', 'accommodation', 'accommodation', 'place'],
        ['places:p4', null, null, 'village', 'place'],
        ['places:p5', 'services', 'services', 'info', 'service'],
        ['amenities:s1', 'services', 'services', 'water', 'service'],
        ['amenities:s2', 'transportation', 'services', 'transport', 'service'],
      ],
    );
  });

  it('put experiences and events where they are, or at their linked place, under Things To Do', () => {
    const points = mapPoints({
      places: [{ id: 'p1', name: { en: 'Site' }, category: 'landmark', location: near(0.001) }],
      services: [],
      activities: [{ id: 'x1', title: { en: 'Cooking' }, kind: 'cooking', location: mid, place_id: null }],
      events: [
        { id: 'e1', title: { en: 'Concert' }, location: null, place_id: 'p1' },
        { id: 'e2', title: { en: 'Nowhere' }, location: null, place_id: null },
      ],
      nodes: [],
    });
    expect(
      points.features
        .filter((f) => f.properties.filter === 'things_to_do')
        .map((f) => [f.properties.key, f.properties.glyph, f.geometry.coordinates]),
    ).toEqual([
      ['activities:x1', 'experience', mid],
      ['events:e1', 'event', near(0.001)],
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

  it('show trail viewpoints under Viewpoints (opening their trail) and safe high ground, with no page', () => {
    const points = mapPoints({
      places: [],
      services: [],
      nodes: [node('a', 'junction'), node('b', 'safe_high_ground'), node('c', 'viewpoint')],
      trails: [{ id: 't1', name: { en: 'Trail' }, segments: [{ edge_id: 'e1' }] }],
      edges: [edge('e1', 0, 'a', 'c')],
    });
    expect(points.features.map((f) => f.properties)).toEqual([
      {
        key: 'nodes:b',
        kind: null,
        id: 'b',
        title: '',
        type: 'safe_high_ground',
        category: null,
        filter: null,
        glyph: 'safe',
        look: 'safe',
        trailId: null,
      },
      {
        key: 'nodes:c',
        kind: null,
        id: 'c',
        title: '',
        type: 'viewpoint',
        category: 'viewpoints',
        filter: 'viewpoints',
        glyph: 'viewpoint',
        look: 'place',
        trailId: 't1',
      },
    ]);
  });

  it('show the safe points marked on the dashboard with the trails’ ones, by the Layers button, with no page (Q139)', () => {
    const points = mapPoints({
      places: [],
      services: [],
      nodes: [node('b', 'safe_high_ground')],
      safePoints: [
        { id: 's1', name: { en: 'Test high ground' }, notes: { en: 'Test notes.' }, location: near(0.002) },
        // Outside the district: left out, as everything else.
        { id: 's2', name: { en: 'Test far point' }, notes: null, location: [35.93, 31.95] },
      ],
    });
    expect(points.features.map((f) => f.properties)).toEqual([
      expect.objectContaining({ key: 'nodes:b', look: 'safe' }),
      {
        key: 'safe_points:s1',
        kind: 'safe_points',
        id: 's1',
        title: 'Test high ground',
        type: 'safe_high_ground',
        category: null,
        filter: null,
        glyph: 'safe',
        look: 'safe',
        trailId: null,
      },
    ]);
    // Safe points follow the Layers button, whatever the pill.
    expect(shownPoints(points, 'viewpoints', new Set(['safe'])).features).toHaveLength(2);
    expect(shownPoints(points, null, new Set(['trails'])).features).toHaveLength(0);
  });

  it('show every pin with no pill chosen, only its own with a pill, and safe points by the Layers button', () => {
    const points = mapPoints({
      places: [
        { id: 'p1', name: { en: 'Site' }, category: 'landmark', location: mid },
        { id: 'p2', name: { en: 'Village' }, category: 'village', location: mid },
      ],
      services: [{ id: 's1', name: { en: 'Bus' }, type: 'transport', location: mid }],
      nodes: [node('b', 'safe_high_ground')],
    });
    const keys = (filter: Parameters<typeof shownPoints>[1], overlays: string[]) =>
      shownPoints(points, filter, new Set(overlays as never[])).features.map((f) => f.properties.key);
    expect(keys(null, ['safe'])).toEqual(['places:p1', 'places:p2', 'amenities:s1', 'nodes:b']);
    expect(keys('archaeological_sites', ['safe'])).toEqual(['places:p1', 'nodes:b']);
    expect(keys('services', [])).toEqual(['amenities:s1']);
    expect(keys(null, [])).toEqual(['places:p1', 'places:p2', 'amenities:s1']);
  });
});

describe('the district map trails', () => {
  it("draw each trail's segments and mark the closed ones", () => {
    const lines = mapLines({
      trails: [
        { id: 't1', name: { en: 'Trail' }, segments: [{ edge_id: 'e1' }, { edge_id: 'e2' }, { edge_id: 'gone' }] },
      ],
      edges: [edge('e1', 0), edge('e2', 0.001)],
      closedEdges: new Set(['e2']),
    });
    expect(lines.features.map((f) => [f.id, f.properties.key, f.properties.closed])).toEqual([
      ['t1:e1', 'trails:t1', false],
      ['t1:e2', 'trails:t1', true],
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
