// The content pack (task 1.7). Test records and made-up files only.
import { afterEach, describe, expect, it } from 'vitest';
import type { PackManifest, PackPreview, PackResult, PackStatus, Position } from '@petra-city/shared';
import type { Browser, TestApi } from '../testing/api.ts';
import { addEditor, addPhoto, setUpOwner, startApi, stopApis } from '../testing/api.ts';

afterEach(stopApis);

const ORIGIN: Position = [35.44, 30.32];
const M_PER_DEG_LAT = 111194.9;
const at = (east: number, north: number): Position => [
  ORIGIN[0] + east / (M_PER_DEG_LAT * Math.cos((ORIGIN[1] * Math.PI) / 180)),
  ORIGIN[1] + north / M_PER_DEG_LAT,
];

async function fieldSource(browser: Browser): Promise<string> {
  const res = await browser.post('/sources', {
    data: { name: 'Test field recording', type: 'field', url: null, terms_reviewed_at: null, notes: null },
  });
  return (res.body?.source as { id: string }).id;
}

const provenance = (sourceId: string) => ({
  source_id: sourceId,
  source_url: null,
  verified_by: 'Test Owner',
  last_verified: '2026-11-04',
  confidence: 'needs_check',
});

interface Record {
  id: string;
  revision: number;
  status: string;
}

async function publishedPlace(browser: Browser, sourceId: string, name = 'Test place') {
  const created = await browser.post('/content/places', {
    data: {
      name: { en: name },
      summary: null,
      description: null,
      category: 'landmark',
      lng: ORIGIN[0],
      lat: ORIGIN[1],
      official_url: null,
      hours: null,
      ticket_info: null,
      ...provenance(sourceId),
    },
  });
  const record = (created.body as { record: Record }).record;
  await addPhoto(browser, record.id, name.length);
  const fresh = ((await browser.get(`/content/places/${record.id}`)).body as { record: Record }).record;
  const published = await browser.post(`/content/places/${record.id}/publish`, { revision: fresh.revision });
  expect(published.status).toBe(200);
  return published.body as { record: Record; pack: PackResult };
}

const read = (api: TestApi, key: string) => {
  const bytes = api.content.files.get(key);
  return bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as Record & { [k: string]: unknown }) : null;
};
const manifestOf = (api: TestApi) => read(api, 'content/manifest.json') as unknown as PackManifest;
const recordsOf = (api: TestApi, n: number, name: string) =>
  (read(api, `content/v${n}/${name}.json`) as unknown as { records: { [k: string]: unknown }[] }).records;

describe('the content pack', () => {
  it('is built when a place is published: its published copy, its photo, and a manifest', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const sourceId = await fieldSource(owner);
    const { record, pack } = await publishedPlace(owner, sourceId);
    expect(pack).toEqual({ ok: true, version: 1, error: null, excluded: [], missing_media: [] });

    const manifest = manifestOf(api);
    expect(manifest).toMatchObject({ schema: 1, version: 1 });
    expect(manifest.files.map((f) => f.name)).toEqual([
      'places',
      'events',
      'activities',
      'amenities',
      'offers',
      'alerts',
      'trails',
      // Safe points (Q139).
      'safe_points',
      'network',
      'closures',
      'options',
      'visuals',
      // The providers' calendars (B2), under a name that changes with the days.
      'availability',
      // The providers' approved business profiles (B3).
      'hosts',
      // Visitors' reviews (D1), under a name that changes with each review.
      'reviews',
      'ranking',
      'departures',
      'settings',
      'media',
    ]);
    expect(manifest.files.find((f) => f.name === 'availability')?.url).toMatch(
      /\/content\/v1\/availability-[0-9a-f]{16}\.json$/,
    );
    expect(manifest.files[0]).toMatchObject({ url: 'http://localhost/uploads/content/v1/places.json', records: 1 });
    const [place] = recordsOf(api, 1, 'places');
    expect(place).toMatchObject({
      id: record.id,
      name: { en: 'Test place' },
      location: ORIGIN,
      source: { name: 'Test field recording', type: 'field' },
      last_verified: '2026-11-04',
      confidence: 'needs_check',
    });
    // Who checked it, and the bookkeeping, stay in the dashboard.
    for (const key of ['verified_by', 'created_by', 'revision', 'status', 'lng', 'published_data']) {
      expect(place).not.toHaveProperty(key);
    }
    // The photo: copied once into the public store, by its fingerprint.
    const [photo] = manifest.media;
    expect(place?.gallery).toEqual([photo?.id]);
    expect(photo?.url).toMatch(/^http:\/\/localhost\/uploads\/content\/media\/[0-9a-f]{64}\.webp$/);
    expect(api.content.files.has(`content/media/${photo?.sha256}.webp`)).toBe(true);
    expect(recordsOf(api, 1, 'media')[0]).toMatchObject({
      id: photo?.id,
      alt: { en: 'Test photo' },
      origin: 'real_photo',
    });
  });

  it("keeps a place's published photos until the change is published (Q55)", async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const sourceId = await fieldSource(owner);
    const { record } = await publishedPlace(owner, sourceId);
    const before = manifestOf(api).media.map((m) => m.id);
    // A second photo, then a manual build: the app still gets the published gallery.
    await addPhoto(owner, record.id, 99);
    const manual = (await owner.post('/content-pack/build', {})).body as unknown as PackResult;
    expect(manual).toMatchObject({ ok: true, version: 2 });
    expect(recordsOf(api, 2, 'places')[0]?.gallery).toEqual(before);
    // Published again: now both photos.
    const fresh = ((await owner.get(`/content/places/${record.id}`)).body as { record: Record }).record;
    await owner.post(`/content/places/${record.id}/publish`, { revision: fresh.revision });
    expect((recordsOf(api, 3, 'places')[0]?.gallery as string[]).length).toBe(2);
  });

  it('takes the photos of a place published before task 1.7, and keeps them in its published copy', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const sourceId = await fieldSource(owner);
    const { record } = await publishedPlace(owner, sourceId);
    // As the published copy looked before task 1.7: no photos in it.
    const row = (await api.db('places').where({ id: record.id }).first('published_data')) as { published_data: string };
    const { media: _media, ...old } = JSON.parse(row.published_data) as { media: unknown };
    await api
      .db('places')
      .where({ id: record.id })
      .update({ published_data: JSON.stringify(old) });

    const built = (await owner.post('/content-pack/build', {})).body as unknown as PackResult;
    expect(recordsOf(api, built.version as number, 'places')[0]?.gallery).toHaveLength(1);
    const after = (await api.db('places').where({ id: record.id }).first('published_data')) as {
      published_data: string;
    };
    expect(JSON.parse(after.published_data)).toHaveProperty('media.gallery');
  });

  it('drops a deleted record, and leaves out one that fails the checks, saying why', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const sourceId = await fieldSource(owner);
    const first = await publishedPlace(owner, sourceId, 'First place');
    await publishedPlace(owner, sourceId, 'Second place');
    expect(recordsOf(api, 2, 'places')).toHaveLength(2);

    // Someone edits the published copy by hand in the database: the pack refuses it, with the reason.
    const row = (await api.db('places').where({ id: first.record.id }).first('published_data')) as {
      published_data: string;
    };
    const pd = JSON.parse(row.published_data) as { summary: unknown };
    pd.summary = { en: 'Hours [TBD]' };
    await api
      .db('places')
      .where({ id: first.record.id })
      .update({ published_data: JSON.stringify(pd) });
    const built = (await owner.post('/content-pack/build', {})).body as unknown as PackResult;
    expect(built.excluded).toEqual([
      {
        type: 'places',
        id: first.record.id,
        title: 'First place',
        reasons: [{ rule: 'tbd', detail: '[TBD] in summary.en' }],
      },
    ]);
    expect(recordsOf(api, 3, 'places').map((p) => p.name)).toEqual([{ en: 'Second place' }]);
    const status = (await owner.get('/content-pack')).body as unknown as PackStatus;
    expect(status.current).toMatchObject({ version: 3, built_by: 'Owner Test', excluded: built.excluded });

    // Deleted (Q90): out of the next pack.
    const second = ((await owner.get('/content/places')).body as { items: { id: string; title: string }[] }).items.find(
      (p) => p.title === 'Second place',
    ) as { id: string };
    const fresh = ((await owner.get(`/content/places/${second.id}`)).body as { record: Record }).record;
    const deleted = (await owner.post(`/content/places/${second.id}/delete`, { revision: fresh.revision })).body as {
      pack: PackResult;
    };
    expect(deleted.pack.version).toBe(4);
    expect(recordsOf(api, 4, 'places')).toEqual([]);
  });

  it("takes a trail's route as published, and closures at once", async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const sourceId = await fieldSource(owner);
    const created = await owner.post('/content/trails', {
      data: {
        name: { en: 'Test trail' },
        summary: null,
        difficulty: 'easy',
        needs_guide: null,
        needs_extra_ticket: null,
        ...provenance(sourceId),
      },
    });
    const trail = (created.body as { record: Record }).record;
    const routed = await owner.post(`/trails/${trail.id}/route`, {
      revision: trail.revision,
      line: [at(0, 0), at(300, 0)],
    });
    expect(routed.status).toBe(200);
    const fresh = ((await owner.get(`/content/trails/${trail.id}`)).body as { record: Record }).record;
    const published = (await owner.post(`/content/trails/${trail.id}/publish`, { revision: fresh.revision })).body as {
      pack: PackResult;
    };
    expect(published.pack).toMatchObject({ ok: true, version: 1, excluded: [] });
    const [packed] = recordsOf(api, 1, 'trails');
    const network = read(api, 'content/v1/network.json') as unknown as {
      edges: { id: string; geometry: { coordinates: Position[] } }[];
      nodes: { id: string; location: Position }[];
    };
    expect(network.edges).toHaveLength(1);
    expect(network.nodes).toHaveLength(2);
    expect(packed?.segments).toEqual([{ edge_id: network.edges[0]?.id, direction: 'forward' }]);

    const closed = (
      await owner.post(`/trail-edges/${network.edges[0]?.id}/close`, {
        reason: { en: 'Test closure reason' },
        ends_at: null,
      })
    ).body as { pack: PackResult };
    expect(closed.pack.version).toBe(2);
    expect(recordsOf(api, 2, 'closures')).toEqual([
      expect.objectContaining({ edge_id: network.edges[0]?.id, reason: { en: 'Test closure reason' }, ends_at: null }),
    ]);

    // Exports of what the app has now.
    const json = await owner.get('/export/content.json');
    expect(json.body).toMatchObject({ manifest: { version: 2 }, trails: { records: [{ id: trail.id }] } });
    const geo = (await owner.get('/export/content.geojson')).body as {
      features: { properties: { kind: string; trails?: string[]; closed?: boolean } }[];
    };
    expect(geo.features.map((f) => f.properties.kind).sort()).toEqual(['point', 'point', 'segment']);
    expect(geo.features.find((f) => f.properties.kind === 'segment')?.properties).toMatchObject({
      trails: ['Test trail'],
      closed: true,
    });
  });

  it('can be previewed for one record: its current version as the app would get it, and what would stop it', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { editor } = await addEditor(api, owner);
    const sourceId = await fieldSource(owner);
    const { record } = await publishedPlace(owner, sourceId);
    // A change waiting for review shows in the preview, not in the app.
    const fresh = ((await editor.get(`/content/places/${record.id}`)).body as { record: Record }).record;
    await editor.post(`/content/places/${record.id}`, {
      revision: fresh.revision,
      data: {
        name: { en: 'Renamed [TBD]' },
        summary: null,
        description: null,
        category: 'landmark',
        lng: ORIGIN[0],
        lat: ORIGIN[1],
        official_url: null,
        hours: null,
        ticket_info: null,
        ...provenance(sourceId),
      },
    });
    const preview = (await editor.get(`/content/places/${record.id}/preview`)).body as unknown as PackPreview;
    expect(preview.record).toMatchObject({ id: record.id, name: { en: 'Renamed [TBD]' }, location: ORIGIN });
    expect(preview.issues).toEqual([{ rule: 'tbd', detail: '[TBD] in name.en' }]);
    expect(preview.media[0]?.url).toBe(`/api/media/${preview.media[0]?.id}/file`);
    expect(recordsOf(api, 1, 'places')[0]?.name).toEqual({ en: 'Test place' });

    const trail = await owner.post('/content/trails', {
      data: {
        name: { en: 'Test trail' },
        summary: null,
        difficulty: null,
        needs_guide: null,
        needs_extra_ticket: null,
        ...provenance(sourceId),
      },
    });
    const t = (trail.body as { record: Record }).record;
    await owner.post(`/trails/${t.id}/route`, { revision: t.revision, line: [at(0, 0), at(200, 0)] });
    await owner.post(`/trails/${t.id}/places`, { place_id: record.id, role: 'end' });
    const trailPreview = (await owner.get(`/content/trails/${t.id}/preview`)).body as unknown as PackPreview;
    expect(trailPreview.route?.edges).toHaveLength(1);
    expect(trailPreview.places).toEqual([{ id: record.id, title: 'Renamed [TBD]', role: 'end' }]);
    expect((await owner.get('/content/trails/01JB0000000000000000000000/preview')).status).toBe(404);
  });

  it('is built by hand by the owner only, and exports need a pack', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { editor } = await addEditor(api, owner);
    expect((await editor.post('/content-pack/build', {})).status).toBe(403);
    expect((await owner.get('/export/content.json')).status).toBe(404);
    expect(((await editor.get('/content-pack')).body as unknown as PackStatus).current).toBeNull();
    const built = (await owner.post('/content-pack/build', {})).body as unknown as PackResult;
    expect(built).toMatchObject({ ok: true, version: 1 });
    const status = (await editor.get('/content-pack')).body as unknown as PackStatus;
    expect(status.versions).toEqual([expect.objectContaining({ version: 1, status: 'published', by: 'Owner Test' })]);
  });
});
