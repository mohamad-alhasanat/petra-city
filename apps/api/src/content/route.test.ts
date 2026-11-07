// Trail routes (task 1.5a). All positions are made-up test points, and the elevation grid is a test slope.
import { afterEach, describe, expect, it } from 'vitest';
import { elevationGrid } from '@petra-city/shared';
import type { NetworkView, Position, RouteSaveSummary, TrailRoute } from '@petra-city/shared';
import type { Browser, Reply } from '../testing/api.ts';
import { addEditor, setUpOwner, startApi, stopApis } from '../testing/api.ts';

afterEach(stopApis);

const ORIGIN: Position = [35.44, 30.32];
const M_PER_DEG_LAT = 111194.9;
const at = (east: number, north: number): Position => [
  ORIGIN[0] + east / (M_PER_DEG_LAT * Math.cos((ORIGIN[1] * Math.PI) / 180)),
  ORIGIN[1] + north / M_PER_DEG_LAT,
];

/** A test slope: 5 m higher for every 0.001° east (about 96 m). */
function slope() {
  const width = 40;
  const height = 40;
  const bytes = new Uint8Array(width * height * 2);
  const view = new DataView(bytes.buffer);
  for (let row = 0; row < height; row++)
    for (let col = 0; col < width; col++) view.setInt16((row * width + col) * 2, 10000 + col * 50, true);
  return elevationGrid(
    { file: 't', width, height, west: 35.425, north: 30.335, dx: 0.001, dy: 0.001, scale: 0.1, nodata: -32768 },
    bytes,
  );
}

const TRAIL = {
  name: { en: 'Test trail' },
  summary: null,
  difficulty: null,
  needs_guide: null,
  needs_extra_ticket: null,
  source_id: null,
  source_url: null,
  verified_by: null,
  last_verified: null,
  confidence: 'needs_check',
};

interface Saved {
  detail: {
    record: Record<string, unknown> & { id: string; revision: number };
    problems: { field: string; message: string }[];
  };
  route: TrailRoute;
  summary: RouteSaveSummary;
}

async function newTrail(browser: Browser, name = 'Test trail') {
  const res = await browser.post('/content/trails', { data: { ...TRAIL, name: { en: name } } });
  expect(res.status).toBe(201);
  return (res.body as { record: { id: string; revision: number } }).record;
}

async function saveRoute(browser: Browser, trail: { id: string; revision: number }, line: Position[]): Promise<Reply> {
  return browser.post(`/trails/${trail.id}/route`, { revision: trail.revision, line });
}

const saved = (reply: Reply) => reply.body as unknown as Saved;

describe('trail routes', () => {
  it('saves a walk on an empty network: segment, end points, length and climb', async () => {
    const api = await startApi({ elevation: slope() });
    const owner = await setUpOwner(api);
    const trail = await newTrail(owner);
    const reply = await saveRoute(owner, trail, [at(0, 0), at(100, 0), at(200, 0), at(300, 0)]);
    expect(reply.status).toBe(200);
    const result = saved(reply);
    expect(result.summary).toEqual({
      segments: 1,
      new_segments: 1,
      reused_segments: 0,
      split_segments: 0,
      new_points: 2,
    });
    const record = result.detail.record;
    expect(record.length_m as number).toBeCloseTo(300, -1);
    expect(record.ascent_m as number).toBeGreaterThan(10);
    expect(record.descent_m).toBe(0);
    expect(record.start_node_id).toBeTruthy();
    expect(record.revision).toBe(trail.revision + 1);
    expect(result.route.segments).toHaveLength(1);
    expect(result.route.nodes.every((n) => n.type === 'junction' && n.elevation_m !== null)).toBe(true);
    expect(result.detail.problems.map((p) => p.message)).not.toContain('segments_missing');

    const log = (await owner.get('/audit')).body?.entries as { action: string; title: string }[];
    expect(log[0]).toMatchObject({ action: 'trail.route_saved', title: 'Test trail' });
  });

  it('reuses the same segment when another trail walks it the other way', async () => {
    const api = await startApi({ elevation: slope() });
    const owner = await setUpOwner(api);
    const first = saved(await saveRoute(owner, await newTrail(owner), [at(0, 0), at(150, 0), at(300, 0)]));
    const back = saved(await saveRoute(owner, await newTrail(owner, 'Back'), [at(300, 3), at(150, -4), at(0, 2)]));
    expect(back.summary).toMatchObject({ new_segments: 0, reused_segments: 1, new_points: 0 });
    expect(back.route.segments[0]).toMatchObject({ edge_id: first.route.segments[0]?.edge_id, direction: 'reverse' });
    // Walking it the other way, the climb becomes the drop.
    expect(back.detail.record.ascent_m).toBe(first.detail.record.descent_m);
    expect(back.detail.record.descent_m).toBe(first.detail.record.ascent_m);
  });

  it("splits a segment where another walk crosses it, and keeps the first trail's way whole", async () => {
    const api = await startApi({ elevation: slope() });
    const owner = await setUpOwner(api);
    const firstTrail = await newTrail(owner);
    const first = saved(await saveRoute(owner, firstTrail, [at(0, 0), at(300, 0)]));
    const crossing = saved(await saveRoute(owner, await newTrail(owner, 'Crossing'), [at(120, -80), at(120, 80)]));
    expect(crossing.summary).toMatchObject({ split_segments: 1, new_segments: 2 });

    const firstNow = (await owner.get(`/trails/${firstTrail.id}/route`)).body as unknown as TrailRoute;
    expect(firstNow.segments).toHaveLength(2);
    const total = firstNow.segments.reduce((sum, s) => sum + (s.length_m ?? 0), 0);
    expect(total).toBeCloseTo(first.route.segments[0]?.length_m as number, 0);
    const network = (await owner.get('/network')).body as { nodes: unknown[]; edges: unknown[] };
    expect(network.edges).toHaveLength(4);
    expect(network.nodes).toHaveLength(5);
  });

  it('deletes the old segments and points a replaced route no longer uses (Q90)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const trail = await newTrail(owner);
    const once = saved(await saveRoute(owner, trail, [at(0, 0), at(200, 0)]));
    const again = saved(
      await saveRoute(owner, { id: trail.id, revision: once.detail.record.revision }, [at(0, 300), at(200, 300)]),
    );
    expect(again.route.segments[0]?.edge_id).not.toBe(once.route.segments[0]?.edge_id);
    const network = (await owner.get('/network')).body as { edges: { id: string }[]; nodes: unknown[] };
    expect(network.edges.map((e) => e.id)).toEqual([again.route.segments[0]?.edge_id]);
    expect(network.nodes).toHaveLength(2);
    expect(await api.db('trail_edges').count({ n: '*' }).first()).toMatchObject({ n: 1 });
    expect(await api.db('trail_nodes').count({ n: '*' }).first()).toMatchObject({ n: 2 });
    // Without an elevation file, climb stays empty rather than guessed.
    expect(again.detail.record.ascent_m).toBeNull();
  });

  it("gives each segment's recorded figures and whether it is closed now (route test, task 3.1)", async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const trail = await newTrail(owner);
    const result = saved(await saveRoute(owner, trail, [at(0, 0), at(200, 0)]));
    const edgeId = result.route.segments[0]?.edge_id as string;
    const view = async () => (await owner.get('/network')).body as unknown as NetworkView;
    expect((await view()).edges[0]).toMatchObject({ id: edgeId, steps_count: null, stroller_ok: null, closed: false });
    expect((await view()).edges[0]?.length_m).toBeGreaterThan(190);
    await owner.post(`/trail-edges/${edgeId}/close`, { reason: { en: 'Test closure reason' }, ends_at: null });
    expect((await view()).edges[0]?.closed).toBe(true);
  });

  it('refuses to publish a trail whose route leaves Petra District', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const trail = await newTrail(owner);
    const result = saved(
      await saveRoute(owner, trail, [
        [35.3, 30.32],
        [35.302, 30.32],
      ]),
    );
    expect(result.detail.problems).toContainEqual({ field: 'segments', message: 'outside_boundary' });
  });

  it('checks who saves, from which version, and what', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { editor } = await addEditor(api, owner);
    const trail = await newTrail(owner);
    expect((await saveRoute(api.browser(), trail, [at(0, 0), at(100, 0)])).status).toBe(401);
    expect((await saveRoute(editor, trail, [at(0, 0), at(100, 0)])).status).toBe(200);
    expect(await saveRoute(owner, trail, [at(0, 0), at(100, 0)])).toMatchObject({
      status: 409,
      body: { error: 'revision_conflict' },
    });
    const fresh = await newTrail(owner, 'Fresh');
    expect(await saveRoute(owner, fresh, [at(0, 0)])).toMatchObject({ status: 400 });
    expect(await saveRoute(owner, fresh, [at(500, 500), at(500.5, 500)])).toMatchObject({
      status: 400,
      body: { error: 'route_too_short' },
    });
  });
});
