// A tour's answers (Stage F3; Mohamad, 2026-11-19, Q182–Q184): saved from Provider Mode and the dashboard, checked,
// published to phones, and counted where their choices are used. Test values only.
import { afterEach, describe, expect, it } from 'vitest';
import type { ContentDetail, PackManifest } from '@petra-city/shared';
import type { Browser, TestApi } from '../testing/api.ts';
import { setUpOwner, startApi, stopApis } from '../testing/api.ts';
import { LISTING, approvedProvider, liveListing, send } from '../testing/bookings.ts';

afterEach(stopApis);

/** Test spots: one inside Petra District, one outside it. */
const INSIDE: [number, number] = [35.44, 30.32];
const OUTSIDE: [number, number] = [35.2, 30.32];

const TOUR = {
  private: true,
  transport: ['test_walk'],
  pickup: true,
  pickup_info: 'Test hotels',
  end: 'elsewhere',
  end_info: 'Test end',
  end_location: INSIDE,
  fitness: 'moderate',
  stops: [{ name: 'Test stop', location: INSIDE, minutes: 30 }],
};

const json = (bytes: Uint8Array | undefined) =>
  bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>) : null;

/** The experiences file of the content pack, as phones read it. */
function packActivities(api: TestApi): Record<string, unknown>[] {
  const manifest = json(api.content.files.get('content/manifest.json')) as unknown as PackManifest;
  const entry = manifest.files.find((f) => f.name === 'activities')!;
  const key = entry.url.replace(/^.*?\/(content\/v\d+\/activities\.json)$/, '$1');
  return (json(api.content.files.get(key)) as { records: Record<string, unknown>[] }).records;
}

async function setUp() {
  const api = await startApi();
  const owner = await setUpOwner(api);
  expect((await owner.post('/options', { list: 'tour_transport', label: 'Test walk' })).status).toBe(201);
  const guide = await approvedProvider(api, owner, 'tour_guide', 'guide@example.test');
  return { api, owner, guide };
}

const detailOf = async (owner: Browser, id: string) =>
  (await owner.get(`/content/activities/${id}`)).body as unknown as ContentDetail;

describe("a tour's answers (Stage F3)", () => {
  it('are saved from Provider Mode, kept when an app made before saves, and reach phones once published', async () => {
    const { api, owner, guide } = await setUp();
    const live = await liveListing(guide, owner, { tour: TOUR });
    const { record } = await detailOf(owner, live.id);
    expect((record as unknown as Record<string, unknown>).details).toEqual({
      tour: expect.objectContaining({
        private: true,
        transport: ['test_walk'],
        pickup_info: { en: 'Test hotels' },
        end: 'elsewhere',
        end_location: INSIDE,
        fitness: 'moderate',
        stops: [{ name: { en: 'Test stop' }, location: INSIDE, minutes: 30 }],
        entry_ticket: null,
      }),
    });
    const inPack = packActivities(api).find((r) => r.id === live.id);
    expect((inPack?.details as { tour: { stops: unknown[] } }).tour.stops).toHaveLength(1);

    // An app made before F3 sends no answers: the listing keeps its own.
    const mine = (await send(guide, 'GET', '/account/listings')).body as {
      listings: { id: string; revision: number }[];
    };
    const revision = mine.listings.find((l) => l.id === live.id)!.revision;
    const saved = await send(guide, 'POST', `/account/listings/activities/${live.id}`, { revision, data: LISTING });
    expect(saved.status).toBe(200);
    expect(((await detailOf(owner, live.id)).record as unknown as { details: unknown }).details).not.toBeNull();
  });

  it('refuse a choice not in its list, a trail that is not published, and a stop outside the district', async () => {
    const { guide } = await setUp();
    const unknown = await send(guide, 'POST', '/account/listings', {
      data: { ...LISTING, tour: { transport: ['no_such_choice'], trail_id: '01JB0000000000000000000000' } },
    });
    expect(unknown.status).toBe(400);
    expect(unknown.body?.fields).toEqual([
      { field: 'tour.transport', message: 'choice_required' },
      { field: 'tour.trail_id', message: 'trail_unknown' },
    ]);
    const draft = await send(guide, 'POST', '/account/listings', {
      data: { ...LISTING, tour: { stops: [{ name: 'Test far stop', location: OUTSIDE }] } },
    });
    expect(draft.status).toBe(201);
    const { type, id, revision } = draft.body as { type: string; id: string; revision: number };
    const sent = await send(guide, 'POST', `/account/listings/${type}/${id}`, {
      revision,
      data: { ...LISTING, tour: { stops: [{ name: 'Test far stop', location: OUTSIDE }] } },
      send: true,
    });
    expect(sent.status).toBe(400);
    expect(sent.body?.fields).toContainEqual({ field: 'tour.stops.0.location', message: 'outside_boundary' });
  });

  it('are kept from the dashboard only on a tour guide’s tour, and checked before publishing', async () => {
    const { owner } = await setUp();
    const tour = await owner.post('/content/activities', {
      data: {
        title: { en: 'Test tour' },
        kind: 'guided_tour',
        recommended: false,
        details: { tour: { private: false, stops: [{ name: { en: 'Test far stop' }, location: OUTSIDE }] } },
      },
    });
    expect(tour.status).toBe(201);
    const made = tour.body as unknown as ContentDetail;
    expect((made.record as unknown as { details: unknown }).details).toMatchObject({ tour: { private: false } });
    expect(made.problems).toContainEqual({ field: 'details.tour.stops.0.location', message: 'outside_boundary' });

    const experience = await owner.post('/content/activities', {
      data: {
        title: { en: 'Test cooking' },
        kind: 'cooking',
        recommended: false,
        details: { tour: { private: true } },
      },
    });
    expect((experience.body as unknown as { record: { details: unknown } }).record.details).toBeNull();

    const unknown = await owner.post('/content/activities', {
      data: {
        title: { en: 'Test tour' },
        kind: 'guided_tour',
        recommended: false,
        details: { tour: { bring: ['x'] } },
      },
    });
    expect(unknown.body?.fields).toEqual([{ field: 'details.tour.bring', message: 'choice_required' }]);
  });

  it('keep a choice in use from being deleted', async () => {
    const { owner, guide } = await setUp();
    await liveListing(guide, owner, { tour: TOUR });
    const lists = (await owner.get('/options')).body as { lists: Record<string, { id: string; value: string }[]> };
    const walk = lists.lists.tour_transport?.find((o) => o.value === 'test_walk');
    expect(walk).toBeDefined();
    const refused = await owner.post(`/options/${walk!.id}/delete`, {});
    expect(refused).toMatchObject({ status: 409, body: { error: 'option_in_use', count: 1 } });
    expect(lists.lists.fitness?.map((o) => o.value)).toEqual(['easy', 'moderate', 'challenging']);
  });
});
