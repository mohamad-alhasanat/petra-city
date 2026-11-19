// The Petra City order on the server (Stage F1, Q170–Q172): the content pack's ranking file and a provider's place in
// the list. Test values only. The test clock starts on Tuesday 3 November 2026 at 10:00 UTC, 13:00 in Petra; the test
// listing starts at 18:30 and has 3 photos, a short description, a price, start times and how long it takes.
import { afterEach, describe, expect, it } from 'vitest';
import type { BookingView, PackManifest, PackRanking, ProviderListing, ProviderListings } from '@petra-city/shared';
import type { TestApi } from '../testing/api.ts';
import { setUpOwner, startApi, stopApis } from '../testing/api.ts';
import { LISTING, approvedProvider, book, liveListing, send, visitor } from '../testing/bookings.ts';
import type { Person } from '../testing/bookings.ts';
import { migration } from '../migrations/031_first_published.ts';

afterEach(stopApis);

const DAY = 24 * 60 * 60 * 1000;
const json = (bytes: Uint8Array | undefined) =>
  bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>) : null;
const manifestOf = (api: TestApi) => json(api.content.files.get('content/manifest.json')) as unknown as PackManifest;

/** The pack's ranking file, as phones read it. */
function rankingFile(api: TestApi): PackRanking[] {
  const entry = manifestOf(api).files.find((f) => f.name === 'ranking')!;
  const key = entry.url.replace(/^.*?\/(content\/v\d+\/ranking-[0-9a-f]{16}\.json)$/, '$1');
  return (json(api.content.files.get(key)) as { records: PackRanking[] }).records;
}

const mine = async (p: Person) => (await send(p, 'GET', '/account/listings')).body as unknown as ProviderListings;

/** The owner, an approved Things To Do provider with a live listing, and a visitor. */
async function setUp() {
  const api = await startApi();
  const owner = await setUpOwner(api);
  const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
  const live = await liveListing(host, owner);
  const guest = await visitor(api);
  return { api, owner, host, live, guest };
}

describe('the Petra City order on the server (Stage F1)', () => {
  it("writes each live listing's parts and first publish into the pack, never its bookings", async () => {
    const { api, live } = await setUp();
    expect(rankingFile(api)).toEqual([
      {
        id: `activities:${live.id}`,
        type: 'activities',
        listing_id: live.id,
        // No reviews: the starting 3 stars.
        rating: 0.5,
        // 0.3 × 3/8 photos + 0.2 × 17/600 characters + price 0.1 + start times 0.1 + 0.3 × 1/14 details (how long; its
        // own questions, Stage F4, not answered).
        quality: 0.34,
        // No bookings yet: the starting 100%.
        reliability: 1,
        first_published_at: '2026-11-03T10:00:00.000Z',
      },
    ]);
  });

  it("follows a provider's answers: a declined booking lowers their reliability, in steps of 5%", async () => {
    const { api, host, live, guest } = await setUp();
    const waiting = (await book(guest, live, '2026-11-04', '18:30', 2)).body as unknown as BookingView;
    expect(rankingFile(api)[0]?.reliability).toBe(1);
    const declined = await send(host, 'POST', `/account/provider/bookings/${waiting.id}/decline`, {
      reason: 'Test reason: closed that evening.',
    });
    expect(declined.status).toBe(200);
    // (0 good + 5 × 100%) ÷ (1 counted + 5) = 83% → 85%.
    expect(rankingFile(api)[0]?.reliability).toBe(0.85);
    const rank = (await mine(host)).listings[0]?.rank;
    expect(rank).toMatchObject({
      category: 'things_to_do',
      position: 1,
      total: 1,
      pinned: false,
      pinned_above: 0,
      reliability: { good: 0, total: 1 },
      rating: { count: 0, average: null },
      fresh_ends_on: '2027-01-02',
    });
    expect(rank?.parts).toEqual({ rating: 20, quality: 10.2, reliability: 17, fresh: 10, total: 57.2 });
  });

  it('keeps the first publish when a listing is published again', async () => {
    const { api, owner, host, live } = await setUp();
    api.advance(3 * DAY);
    const changed = (
      await send(host, 'POST', `/account/listings/${live.type}/${live.id}`, {
        revision: (await mine(host)).listings[0]?.revision,
        data: { ...LISTING, description: 'A longer test description for the listing.' },
        send: true,
      })
    ).body as unknown as ProviderListing;
    expect((await owner.post(`/content/activities/${live.id}/publish`, { revision: changed.revision })).status).toBe(
      200,
    );
    const [record] = rankingFile(api);
    expect(record?.first_published_at).toBe('2026-11-03T10:00:00.000Z');
    expect(record?.quality).toBeGreaterThan(0.34);
  });

  it("puts the owner's Recommended picks first in a provider's place in the list", async () => {
    const { api, owner, host } = await setUp();
    const other = await approvedProvider(api, owner, 'experience', 'other@example.test');
    const picked = await liveListing(other, owner, { name: 'Other test listing' });
    // The owner's tick, in the published copy (the dashboard's Recommended).
    const row = (await api.db('activities').where({ id: picked.id }).first('published_data')) as {
      published_data: string;
    };
    await api
      .db('activities')
      .where({ id: picked.id })
      .update({ published_data: JSON.stringify({ ...JSON.parse(row.published_data), recommended: true }) });
    expect((await mine(other)).listings[0]?.rank).toMatchObject({ position: 1, total: 2, pinned: true });
    expect((await mine(host)).listings[0]?.rank).toMatchObject({
      position: 2,
      total: 2,
      pinned: false,
      pinned_above: 1,
    });
  });

  it('has no place for a listing not live', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const draft = (await send(host, 'POST', '/account/listings', { data: LISTING })).body as unknown as ProviderListing;
    expect(draft.rank).toBeNull();
    expect((await mine(host)).listings[0]?.rank).toBeNull();
  });

  it('migration 031 takes a live listing’s first publish from the change log, else its last publish', async () => {
    const { api, live } = await setUp();
    await api.db('activities').where({ id: live.id }).update({ first_published_at: null });
    await migration.up(api.db);
    expect(await api.db('activities').where({ id: live.id }).first('first_published_at')).toEqual({
      first_published_at: '2026-11-03 10:00:00.000',
    });
    await api.db('activities').where({ id: live.id }).update({ first_published_at: null });
    await api.db('audit_log').where({ entity_id: live.id, action: 'content.publish' }).delete();
    await api.db('activities').where({ id: live.id }).update({ published_at: '2026-11-02 08:00:00.000' });
    await migration.up(api.db);
    expect(await api.db('activities').where({ id: live.id }).first('first_published_at')).toEqual({
      first_published_at: '2026-11-02 08:00:00.000',
    });
  });
});
