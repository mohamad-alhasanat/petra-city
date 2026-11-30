import { afterEach, describe, expect, it } from 'vitest';
import type { AppVisualView, PackResult, ProviderListing } from '@petra-city/shared';
import { checkDocumentFor, setUpOwner, startApi, stopApis, testWebp, verifiedVisitor } from '../testing/api.ts';
import type { Browser, TestApi } from '../testing/api.ts';

afterEach(stopApis);

// Test files and values only.
async function uploadPhoto(owner: Browser, seed: number): Promise<string> {
  const up = await owner.upload('/media/upload?kind=image&width=800&height=600', testWebp(seed), 'image/webp');
  expect([200, 201]).toContain(up.status);
  return (up.body?.media as { id: string }).id;
}

const packFile = (api: TestApi, version: number, name: string) => {
  const bytes = api.content.files.get(`content/v${version}/${name}.json`);
  return bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as { records: Record<string, unknown>[] }) : null;
};

describe('the app visuals (SYSTEM → App visuals)', () => {
  it('replace a slot’s built-in image through the content pack, and go back to it', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const slots = (await owner.get('/visuals')).body?.visuals as AppVisualView[];
    expect(slots.map((s) => s.slot)).toContain('cover.restaurants');
    expect(slots.every((s) => s.media === null)).toBe(true);

    const first = await uploadPhoto(owner, 1);
    const set = await owner.post('/visuals/cover.restaurants', { media_id: first });
    expect(set.status).toBe(200);
    const pack = set.body?.pack as PackResult;
    expect(pack.ok).toBe(true);
    expect(packFile(api, pack.version as number, 'visuals')?.records).toEqual([
      { id: 'cover.restaurants', slot: 'cover.restaurants', media_id: first },
    ]);
    expect([...api.content.files.keys()].some((k) => k.startsWith('content/media/'))).toBe(true);
    expect((await owner.post('/visuals/no.such.slot', { media_id: first })).status).toBe(404);

    // Replacing it deletes the photo it replaced (nothing else used it), and going back deletes the new one.
    const second = await uploadPhoto(owner, 2);
    await owner.post('/visuals/cover.restaurants', { media_id: second });
    expect((await owner.get(`/media/${first}`)).status).toBe(404);
    const reset = await owner.post('/visuals/cover.restaurants/reset', {});
    expect((reset.body?.visuals as AppVisualView[]).find((v) => v.slot === 'cover.restaurants')?.media).toBeNull();
    expect((await owner.get(`/media/${second}`)).status).toBe(404);

    // The change log names the slot (the dashboard words it), never "no longer exists".
    const log = (await owner.get('/audit')).body?.entries as { action: string; title: string | null }[];
    expect(log.filter((e) => e.action.startsWith('visual.')).map((e) => [e.action, e.title])).toEqual([
      ['visual.reset', 'cover.restaurants'],
      ['visual.set', 'cover.restaurants'],
      ['visual.set', 'cover.restaurants'],
    ]);
  });
});

describe("a provider's photos (M2.4)", () => {
  it('are added from the app, wait for review, and reach the app with the listing', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const app = api.browser();
    const { auth } = await verifiedVisitor(api);
    await app.send(
      'POST',
      '/account/provider',
      {
        category: 'transport',
        business_name: 'Test Transfers',
        phone: '+000 00 000 0000',
        whatsapp: '',
        description: 'Test.',
        location: 'Test.',
        accept_agreement: true,
      },
      auth,
    );
    const pending = (await owner.get('/providers')).body?.items as { id: string; submitted_at: string }[];
    await checkDocumentFor(api.db, pending[0]!.id);
    await owner.post(`/providers/${pending[0]!.id}/approve`, { submitted_at: pending[0]!.submitted_at });
    // Their phone for visitors (C4, Q263): a bookable listing is sent only with one.
    await api.db('providers').where({ id: pending[0]!.id }).update({ visitor_phone: '+447700900456' });
    const data = {
      name: 'Test transfer',
      description: 'Test description.',
      phone: '+000 00 000 0000',
      price_fils: 10000,
      price_unit: 'trip',
    };
    const made = (await app.send('POST', '/account/listings', { data }, auth)).body as unknown as ProviderListing;
    const sendIt = async (revision: number) =>
      (await app.send('POST', `/account/listings/amenities/${made.id}`, { revision, data, send: true }, auth))
        .body as unknown as ProviderListing;

    const photo = async (bytes: Uint8Array, query = '?width=800&height=600', headers = auth) =>
      fetch(`${app.base}/api/account/listings/amenities/${made.id}/photos${query}`, {
        method: 'POST',
        headers: { 'content-type': 'image/webp', ...headers },
        body: bytes,
      });
    expect((await photo(testWebp(1), '')).status).toBe(400);
    // Without the provider's sign-in, a file is refused before anything else.
    expect((await photo(testWebp(1), '?width=800&height=600', {})).status).toBe(415);

    // Its 3 photos (Q94), then sent and published: live.
    let view = made;
    for (const seed of [1, 2, 3]) {
      const added = await photo(testWebp(seed));
      expect(added.status).toBe(201);
      view = (await added.json()) as ProviderListing;
    }
    expect(view).toMatchObject({ state: 'draft', live: false, photos: [{ width: 800, height: 600 }, {}, {}] });
    await owner.post(`/content/amenities/${made.id}/publish`, { revision: (await sendIt(view.revision)).revision });

    // A photo added to a live listing is the provider's change, sent with "Send for review" (B1).
    const added = await photo(testWebp(4));
    expect(added.status).toBe(201);
    view = (await added.json()) as ProviderListing;
    expect(view).toMatchObject({ state: 'draft', live: true });
    expect(view.photos).toHaveLength(4);

    // The provider sees their own photo; the dashboard sees it on the record, credited to them.
    const file = await fetch(`${app.base}/api${view.photos[0]!.url}`, { headers: auth });
    expect(file.status).toBe(200);
    const gallery = (await owner.get(`/amenities/${made.id}/media`)).body?.gallery as { credit: string; alt: string }[];
    expect(gallery).toHaveLength(4);
    expect(gallery[0]).toMatchObject({ credit: 'Test Transfers', alt: 'Test transfer' });

    // Sent and published: the app gets the service with its photos.
    const published = await owner.post(`/content/amenities/${made.id}/publish`, {
      revision: (await sendIt(view.revision)).revision,
    });
    const version = (published.body?.pack as PackResult).version;
    expect(packFile(api, version as number, 'amenities')?.records[0]).toMatchObject({
      gallery: view.photos.map((p) => p.id),
    });

    // Removed: deleted, since nothing else uses it.
    const removed = await app.send(
      'POST',
      `/account/listings/amenities/${made.id}/photos/${view.photos[0]!.id}/remove`,
      {},
      auth,
    );
    expect((removed.body as unknown as ProviderListing).photos.map((p) => p.id)).toEqual(
      view.photos.slice(1).map((p) => p.id),
    );
  });
});
