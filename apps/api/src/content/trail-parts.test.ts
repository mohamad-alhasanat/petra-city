// Describing trails (task 1.5b). All positions are made-up test points.
import { afterEach, describe, expect, it } from 'vitest';
import type {
  ClosureView,
  Position,
  TrailEdge,
  TrailNode,
  TrailPartDetail,
  TrailPlaceLink,
  TrailRoute,
} from '@petra-city/shared';
import type { Browser } from '../testing/api.ts';
import { addEditor, setUpOwner, startApi, stopApis, testWebp } from '../testing/api.ts';

afterEach(stopApis);

const ORIGIN: Position = [35.44, 30.32];
const M_PER_DEG_LAT = 111194.9;
const at = (east: number, north: number): Position => [
  ORIGIN[0] + east / (M_PER_DEG_LAT * Math.cos((ORIGIN[1] * Math.PI) / 180)),
  ORIGIN[1] + north / M_PER_DEG_LAT,
];

const PROVENANCE = {
  source_id: null,
  source_url: null,
  verified_by: null,
  last_verified: null,
  confidence: 'needs_check',
};

async function trailWithRoute(browser: Browser, line: Position[], name = 'Test trail') {
  const created = await browser.post('/content/trails', {
    data: {
      name: { en: name },
      summary: null,
      difficulty: null,
      needs_guide: null,
      needs_extra_ticket: null,
      ...PROVENANCE,
    },
  });
  const trail = (created.body as { record: { id: string; revision: number } }).record;
  const saved = await browser.post(`/trails/${trail.id}/route`, { revision: trail.revision, line });
  expect(saved.status).toBe(200);
  return { id: trail.id, route: (saved.body as { route: TrailRoute }).route };
}

const routeOf = async (browser: Browser, id: string) =>
  (await browser.get(`/trails/${id}/route`)).body as unknown as TrailRoute;
const edgeOf = async (browser: Browser, id: string) =>
  (await browser.get(`/trail-edges/${id}`)).body as unknown as TrailPartDetail<TrailEdge>;
const nodeOf = async (browser: Browser, id: string) =>
  (await browser.get(`/trail-nodes/${id}`)).body as unknown as TrailPartDetail<TrailNode>;

const EDGE_DATA = {
  steps_count: null,
  difficulty: null,
  shade: null,
  stroller_ok: null,
  ascent_m: null,
  descent_m: null,
  notes: null,
  ...PROVENANCE,
};

describe('trail points', () => {
  it('get a type, a name and notes, from the version the editor saw', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { editor } = await addEditor(api, owner);
    const trail = await trailWithRoute(owner, [at(0, 0), at(200, 0)]);
    const node = await nodeOf(editor, trail.route.nodes[0]?.id as string);
    expect(node.trails).toEqual([{ id: trail.id, title: 'Test trail' }]);
    const data = { type: 'viewpoint', name: { en: 'Test viewpoint' }, notes: null, ...PROVENANCE };
    const saved = await editor.post(`/trail-nodes/${node.record.id}`, { revision: node.record.revision, data });
    expect(saved.status).toBe(200);
    expect((saved.body as { record: TrailNode }).record).toMatchObject({
      type: 'viewpoint',
      name: { en: 'Test viewpoint' },
      revision: 2,
    });
    expect(await editor.post(`/trail-nodes/${node.record.id}`, { revision: 1, data })).toMatchObject({
      status: 409,
      body: { error: 'revision_conflict' },
    });
    expect((await routeOf(owner, trail.id)).nodes.find((n) => n.id === node.record.id)).toMatchObject({
      name: 'Test viewpoint',
    });
  });

  it('take an uploaded photo, and only an image that exists', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const trail = await trailWithRoute(owner, [at(0, 0), at(200, 0)]);
    const node = await nodeOf(owner, trail.route.nodes[0]?.id as string);
    const photo = (await owner.upload('/media/upload?kind=image&width=10&height=10', testWebp(7), 'image/webp')).body
      ?.media as { id: string };
    const data = { type: 'junction', name: null, notes: null, ...PROVENANCE };
    const unknown = await owner.post(`/trail-nodes/${node.record.id}`, {
      revision: node.record.revision,
      data: { ...data, photo_media_id: '01JB0000000000000000000000' },
    });
    expect(unknown.body?.fields).toEqual([{ field: 'photo_media_id', message: 'media_unknown' }]);
    const saved = await owner.post(`/trail-nodes/${node.record.id}`, {
      revision: node.record.revision,
      data: { ...data, photo_media_id: photo.id },
    });
    expect((saved.body as { record: TrailNode }).record.photo_media_id).toBe(photo.id);
  });

  it('can be added on a segment and removed again, keeping the trail whole', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const trail = await trailWithRoute(owner, [at(0, 0), at(100, 0), at(200, 0)]);
    const edgeId = trail.route.segments[0]?.edge_id as string;
    const edge = await edgeOf(owner, edgeId);
    // A step count set before the split cannot be divided, so it is cleared.
    await owner.post(`/trail-edges/${edgeId}`, {
      revision: edge.record.revision,
      data: { ...EDGE_DATA, steps_count: 40 },
    });
    const split = await owner.post(`/trail-edges/${edgeId}/split`, {
      revision: edge.record.revision + 1,
      at: at(80, 3),
      type: 'stairs_start',
    });
    expect(split.status).toBe(201);
    const { node_id, steps_cleared } = split.body as { node_id: string; steps_cleared: boolean };
    expect(steps_cleared).toBe(true);
    const twoParts = await routeOf(owner, trail.id);
    expect(twoParts.segments.map((s) => Math.round(s.length_m ?? 0))).toEqual([80, 120]);
    expect(twoParts.nodes.find((n) => n.id === node_id)?.type).toBe('stairs_start');

    // Too close to an end: that end is the point already.
    const firstPart = await edgeOf(owner, twoParts.segments[0]?.edge_id as string);
    expect(
      await owner.post(`/trail-edges/${firstPart.record.id}/split`, {
        revision: firstPart.record.revision,
        at: at(0.3, 0),
        type: 'water',
      }),
    ).toMatchObject({ status: 400 });

    // The trail's ends cannot be removed; the added point can.
    const start = trail.route.nodes.find((n) => n.id !== node_id) as { id: string };
    const startNode = await nodeOf(owner, start.id);
    expect(await owner.post(`/trail-nodes/${start.id}/remove`, { revision: startNode.record.revision })).toMatchObject({
      status: 409,
      body: { error: 'point_in_use', fields: [{ field: 'point', message: 'point_trail_end' }] },
    });
    const added = await nodeOf(owner, node_id);
    expect((await owner.post(`/trail-nodes/${node_id}/remove`, { revision: added.record.revision })).status).toBe(200);
    const joined = await routeOf(owner, trail.id);
    expect(joined.segments).toHaveLength(1);
    expect(joined.segments[0]?.length_m).toBeCloseTo(200, 0);
  });
});

describe('trail segments', () => {
  it('save their details; the trail adds up steps and returns to draft if it was published', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const trail = await trailWithRoute(owner, [at(0, 0), at(200, 0)]);
    // Publish the trail first (with a field-recording source and verification).
    const source = await owner.post('/sources', {
      data: { name: 'Test field', type: 'field', url: null, terms_reviewed_at: null, notes: null },
    });
    const sourceId = (source.body as { source: { id: string } }).source.id;
    const detail = (await owner.get(`/content/trails/${trail.id}`)).body as {
      record: Record<string, unknown> & { revision: number };
    };
    const saved = await owner.post(`/content/trails/${trail.id}`, {
      revision: detail.record.revision,
      data: {
        name: { en: 'Test trail' },
        summary: null,
        difficulty: null,
        needs_guide: null,
        needs_extra_ticket: null,
        source_id: sourceId,
        source_url: null,
        verified_by: 'Test',
        last_verified: '2026-11-04',
        confidence: 'needs_check',
      },
    });
    const ready = (saved.body as { record: { revision: number } }).record;
    expect((await owner.post(`/content/trails/${trail.id}/publish`, { revision: ready.revision })).status).toBe(200);

    const edgeId = trail.route.segments[0]?.edge_id as string;
    const edge = await edgeOf(owner, edgeId);
    const update = await owner.post(`/trail-edges/${edgeId}`, {
      revision: edge.record.revision,
      data: {
        ...EDGE_DATA,
        steps_count: 120,
        difficulty: 'hard',
        shade: 'partial',
        stroller_ok: false,
        ascent_m: 25,
        descent_m: 3,
      },
    });
    expect(update.status).toBe(200);
    const after = (await owner.get(`/content/trails/${trail.id}`)).body as {
      record: Record<string, unknown>;
      live: boolean;
    };
    expect(after.record).toMatchObject({ steps_count: 120, ascent_m: 25, descent_m: 3, status: 'draft' });
    expect(after.live).toBe(true);
  });

  it('are closed and opened again by the owner only, with a reason and a history', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { editor } = await addEditor(api, owner);
    const trail = await trailWithRoute(owner, [at(0, 0), at(200, 0)]);
    const edgeId = trail.route.segments[0]?.edge_id as string;
    const reason = { reason: { en: 'Test closure reason' }, ends_at: null };
    expect((await editor.post(`/trail-edges/${edgeId}/close`, reason)).status).toBe(403);
    const closed = (await owner.post(`/trail-edges/${edgeId}/close`, reason))
      .body as unknown as TrailPartDetail<TrailEdge>;
    expect(closed.record.open).toBe(false);
    expect(closed.closures?.[0]).toMatchObject({ reason: 'Test closure reason', active: true });
    expect((await routeOf(owner, trail.id)).segments[0]?.open).toBe(false);

    const closureId = (closed.closures?.[0] as ClosureView).id;
    expect((await editor.post(`/segment-closures/${closureId}/reopen`, {})).status).toBe(403);
    const reopened = (await owner.post(`/segment-closures/${closureId}/reopen`, {}))
      .body as unknown as TrailPartDetail<TrailEdge>;
    expect(reopened.record.open).toBe(true);
    expect(reopened.closures?.[0]).toMatchObject({ active: false });
    expect(reopened.closures?.[0]?.reopened_at).toBeTruthy();
  });
});

describe('places linked to a trail', () => {
  it('are linked with a role, changed and unlinked', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const trail = await trailWithRoute(owner, [at(0, 0), at(200, 0)]);
    const place = await owner.post('/content/places', {
      data: {
        name: { en: 'Test place' },
        summary: null,
        description: null,
        category: 'landmark',
        lng: null,
        lat: null,
        official_url: null,
        ticket_info: null,
        ...PROVENANCE,
      },
    });
    const placeId = (place.body as { record: { id: string } }).record.id;
    const linked = await owner.post(`/trails/${trail.id}/places`, { place_id: placeId, role: 'start' });
    expect((linked.body as { places: TrailPlaceLink[] }).places).toEqual([
      { place_id: placeId, role: 'start', title: 'Test place', status: 'draft' },
    ]);
    const moved = await owner.post(`/trails/${trail.id}/places`, { place_id: placeId, role: 'end' });
    expect((moved.body as { places: TrailPlaceLink[] }).places[0]?.role).toBe('end');
    const unlinked = await owner.post(`/trails/${trail.id}/places/${placeId}/remove`, {});
    expect((unlinked.body as { places: TrailPlaceLink[] }).places).toEqual([]);
    expect(
      (await owner.post(`/trails/${trail.id}/places`, { place_id: '01JB0000000000000000000000', role: 'along' }))
        .status,
    ).toBe(400);
  });
});
