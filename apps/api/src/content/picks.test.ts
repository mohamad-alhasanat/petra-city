// The dashboard's Place column and the limit of 3 Recommended picks per page (Stage F2; Mohamad, 2026-11-18, Q171,
// Q181). Test values only.
import { afterEach, describe, expect, it } from 'vitest';
import type { ContentDetail, ContentListItem } from '@petra-city/shared';
import type { Browser } from '../testing/api.ts';
import { setUpOwner, startApi, stopApis } from '../testing/api.ts';
import { approvedProvider, liveListing } from '../testing/bookings.ts';

afterEach(stopApis);

/** A Petra City experience: Things To Do, or Tour Guides for a tour guide's tour (Q149). */
const experience = (owner: Browser, title: string, recommended: boolean, kind = 'cooking') =>
  owner.post('/content/activities', { data: { title: { en: title }, kind, recommended } });

const idOf = (reply: { body: Record<string, unknown> | null }) => (reply.body as unknown as ContentDetail).record.id;
const detailOf = async (owner: Browser, id: string) =>
  (await owner.get(`/content/activities/${id}`)).body as unknown as ContentDetail;

/** Saves a record again with these changes, at its current revision. */
async function save(owner: Browser, id: string, changes: Record<string, unknown>) {
  const { record } = await detailOf(owner, id);
  const { title, kind, recommended } = record as unknown as Record<string, unknown>;
  return owner.post(`/content/activities/${id}`, {
    revision: record.revision,
    data: { title, kind, recommended, ...changes },
  });
}

async function threePicks(owner: Browser): Promise<string[]> {
  const ids: string[] = [];
  for (const title of ['Test pick C', 'Test pick A', 'Test pick B']) {
    const made = await experience(owner, title, true);
    expect(made.status).toBe(201);
    ids.push(idOf(made));
  }
  return ids;
}

describe('Recommended picks in the dashboard (Stage F2)', () => {
  it('refuses a 4th pick on a page, naming the 3, and takes it on another page', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    await threePicks(owner);
    const fourth = await experience(owner, 'Test pick D', true);
    expect(fourth.status).toBe(400);
    expect(fourth.body).toMatchObject({
      error: 'invalid_request',
      fields: [{ field: 'recommended', message: 'recommended_full' }],
      picks: [
        { type: 'activities', title: 'Test pick A' },
        { type: 'activities', title: 'Test pick B' },
        { type: 'activities', title: 'Test pick C' },
      ],
    });
    // Without the tick it is saved; Tour Guides is another page.
    expect((await experience(owner, 'Test pick D', false)).status).toBe(201);
    expect((await experience(owner, 'Test tour', true, 'guided_tour')).status).toBe(201);
  });

  it('always lets a pick be unticked, and keeps ticks that were already there', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const [c, a] = await threePicks(owner);
    const other = idOf(await experience(owner, 'Test other', false));
    expect((await save(owner, other, { recommended: true })).status).toBe(400);
    expect((await save(owner, a!, { recommended: false })).status).toBe(200);
    expect((await save(owner, other, { recommended: true })).status).toBe(200);
    // Four ticks from before the limit: saving one of them still works, as long as it is not a new tick.
    await api.db('activities').where({ id: a }).update({ recommended: true });
    expect((await save(owner, c!, { title: { en: 'Test pick C, renamed' } })).status).toBe(200);
  });

  it('never counts an event: its tick is for Explore', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    await threePicks(owner);
    const event = await owner.post('/content/events', {
      data: { title: { en: 'Test event' }, starts_at: '2026-12-02T18:00:00Z', recommended: true },
    });
    expect(event.status).toBe(201);
    expect((event.body as unknown as ContentDetail).picks).toBeNull();
  });

  it("names the page's other picks on a listing's page", async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const [, a] = await threePicks(owner);
    const other = idOf(await experience(owner, 'Test other', false));
    expect((await detailOf(owner, other)).picks?.map((p) => p.title)).toEqual([
      'Test pick A',
      'Test pick B',
      'Test pick C',
    ]);
    expect((await detailOf(owner, a!)).picks?.map((p) => p.title)).toEqual(['Test pick B', 'Test pick C']);
    // Not in the app: no place yet.
    expect((await detailOf(owner, other)).rank).toBeNull();
  });

  it("shows each live listing's place in the list and on its page", async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const live = await liveListing(host, owner);
    const draft = idOf(await experience(owner, 'Test draft', false));
    const items = ((await owner.get('/content/activities')).body as unknown as { items: ContentListItem[] }).items;
    expect(items.find((i) => i.id === live.id)?.rank).toMatchObject({
      category: 'things_to_do',
      position: 1,
      total: 1,
      pinned: false,
    });
    expect(items.find((i) => i.id === draft)?.rank).toBeNull();
    expect((await detailOf(owner, live.id)).rank).toMatchObject({ position: 1, total: 1 });
  });
});
