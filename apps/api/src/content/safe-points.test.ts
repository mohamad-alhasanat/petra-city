// Safe points (Q139 A, Q22): marked on the dashboard's Safe points page, published into the content pack, and listed
// with the trails' points of type safe_high_ground. Made-up test points and files only.
import { afterEach, describe, expect, it } from 'vitest';
import type {
  PackManifest,
  Position,
  SafePointsView,
  TrailNode,
  TrailPartDetail,
  TrailRoute,
} from '@petra-city/shared';
import type { Browser, TestApi } from '../testing/api.ts';
import { addEditor, setUpOwner, startApi, stopApis, testWebp } from '../testing/api.ts';

afterEach(stopApis);

const ORIGIN: Position = [35.44, 30.32];
const M_PER_DEG_LAT = 111194.9;
const at = (east: number, north: number): Position => [
  ORIGIN[0] + east / (M_PER_DEG_LAT * Math.cos((ORIGIN[1] * Math.PI) / 180)),
  ORIGIN[1] + north / M_PER_DEG_LAT,
];
/** Far outside Petra District (Amman). */
const OUTSIDE: Position = [35.93, 31.95];

const PROVENANCE = {
  source_id: null,
  source_url: null,
  verified_by: null,
  last_verified: null,
  confidence: 'needs_check',
};

const read = (api: TestApi, key: string) => {
  const bytes = api.content.files.get(key);
  return bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>) : null;
};
const manifestOf = (api: TestApi) => read(api, 'content/manifest.json') as unknown as PackManifest;
const recordsOf = (api: TestApi, n: number, name: string) =>
  (read(api, `content/v${n}/${name}.json`) as unknown as { records: Record<string, unknown>[] }).records;

async function uploadedPhoto(browser: Browser, seed: number): Promise<string> {
  const up = await browser.upload('/media/upload?kind=image&width=800&height=600', testWebp(seed), 'image/webp');
  expect([200, 201]).toContain(up.status);
  return (up.body?.media as { id: string }).id;
}

interface Point {
  id: string;
  revision: number;
}

async function markPoint(browser: Browser, data: Record<string, unknown>): Promise<Point> {
  const made = await browser.post('/content/safe_points', { data: { notes: null, ...PROVENANCE, ...data } });
  expect(made.status).toBe(201);
  return (made.body as { record: Point }).record;
}

describe('safe points', () => {
  it('are marked, published into the content pack, and listed with the trails’ points', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { editor } = await addEditor(api, owner);

    // The spot is required.
    const noSpot = await editor.post('/content/safe_points', {
      data: { name: { en: 'Test high ground' }, notes: null, ...PROVENANCE },
    });
    expect(noSpot.status).toBe(400);
    expect(noSpot.body?.fields).toEqual(
      expect.arrayContaining([
        { field: 'lng', message: 'location_missing' },
        { field: 'lat', message: 'location_missing' },
      ]),
    );

    const photo = await uploadedPhoto(editor, 7);
    const point = await markPoint(editor, {
      name: { en: 'Test high ground' },
      notes: { en: 'Test notes.' },
      lng: ORIGIN[0],
      lat: ORIGIN[1],
      photo_media_id: photo,
    });

    // Only the owner publishes; then it is in the pack with its spot, notes and photo.
    expect((await editor.post(`/content/safe_points/${point.id}/publish`, { revision: point.revision })).status).toBe(
      403,
    );
    const published = await owner.post(`/content/safe_points/${point.id}/publish`, { revision: point.revision });
    expect(published.status).toBe(200);
    const manifest = manifestOf(api);
    expect(manifest.files.map((f) => f.name)).toContain('safe_points');
    expect(recordsOf(api, manifest.version, 'safe_points')).toEqual([
      expect.objectContaining({
        id: point.id,
        name: { en: 'Test high ground' },
        notes: { en: 'Test notes.' },
        location: ORIGIN,
        photo_media_id: photo,
      }),
    ]);
    expect(manifest.media.map((m) => m.id)).toContain(photo);

    // A trail's point marked as safe high ground is listed with its trail.
    const created = await owner.post('/content/trails', {
      data: {
        name: { en: 'Test trail' },
        summary: null,
        difficulty: null,
        needs_guide: null,
        needs_extra_ticket: null,
        ...PROVENANCE,
      },
    });
    const trail = (created.body as { record: Point }).record;
    const saved = await owner.post(`/trails/${trail.id}/route`, {
      revision: trail.revision,
      line: [at(0, 0), at(200, 0)],
    });
    expect(saved.status).toBe(200);
    const nodeId = (saved.body as { route: TrailRoute }).route.nodes[1]?.id as string;
    const node = (await owner.get(`/trail-nodes/${nodeId}`)).body as unknown as TrailPartDetail<TrailNode>;
    const marked = await owner.post(`/trail-nodes/${nodeId}`, {
      revision: node.record.revision,
      data: { type: 'safe_high_ground', name: { en: 'Test trail high ground' }, notes: null, ...PROVENANCE },
    });
    expect(marked.status).toBe(200);

    const view = (await editor.get('/safe-points')).body as unknown as SafePointsView;
    expect(view.points).toEqual([
      expect.objectContaining({
        id: point.id,
        name: 'Test high ground',
        notes: 'Test notes.',
        lng: ORIGIN[0],
        lat: ORIGIN[1],
        photo_media_id: photo,
        status: 'published',
        live: true,
      }),
    ]);
    expect(view.on_trails).toEqual([
      {
        id: nodeId,
        name: 'Test trail high ground',
        lng: node.record.lng,
        lat: node.record.lat,
        trails: [{ id: trail.id, name: 'Test trail' }],
      },
    ]);
  });

  it('are published only inside the district, with a photo that was uploaded', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const unknownPhoto = await owner.post('/content/safe_points', {
      data: {
        name: { en: 'Test point' },
        notes: null,
        lng: ORIGIN[0],
        lat: ORIGIN[1],
        photo_media_id: '01JAAAAAAAAAAAAAAAAAAAAAAA',
        ...PROVENANCE,
      },
    });
    expect(unknownPhoto.body?.fields).toEqual([{ field: 'photo_media_id', message: 'media_unknown' }]);

    const outside = await markPoint(owner, { name: { en: 'Test far point' }, lng: OUTSIDE[0], lat: OUTSIDE[1] });
    const refused = await owner.post(`/content/safe_points/${outside.id}/publish`, { revision: outside.revision });
    expect(refused.status).toBe(422);
    expect(refused.body?.problems).toEqual(expect.arrayContaining([{ field: 'lng', message: 'outside_boundary' }]));
  });

  it('take their photo with them when deleted', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const photo = await uploadedPhoto(owner, 9);
    const point = await markPoint(owner, {
      name: { en: 'Test point to delete' },
      lng: ORIGIN[0],
      lat: ORIGIN[1],
      photo_media_id: photo,
    });
    const published = await owner.post(`/content/safe_points/${point.id}/publish`, { revision: point.revision });
    expect(published.status).toBe(200);
    const fresh = ((await owner.get(`/content/safe_points/${point.id}`)).body as { record: Point }).record;
    expect((await owner.post(`/content/safe_points/${point.id}/delete`, { revision: fresh.revision })).status).toBe(
      200,
    );
    expect((await owner.get(`/content/safe_points/${point.id}`)).status).toBe(404);
    expect((await owner.get(`/media/${photo}`)).status).toBe(404);
    const manifest = manifestOf(api);
    expect(recordsOf(api, manifest.version, 'safe_points')).toEqual([]);
  });
});
