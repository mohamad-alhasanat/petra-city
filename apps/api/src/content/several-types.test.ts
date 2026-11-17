import { afterEach, describe, expect, it } from 'vitest';
import type { OptionLists, OptionView, ProviderListing, ProviderListings } from '@petra-city/shared';
import type { Browser, TestApi } from '../testing/api.ts';
import { setUpOwner, startApi, stopApis, verifiedVisitor } from '../testing/api.ts';

afterEach(stopApis);

// Test options and records only (Part 5: several types, Q144 B).

const listOf = (body: unknown, list: keyof OptionLists) =>
  ((body as { lists: OptionLists }).lists[list] ?? []) as OptionView[];

/** The owner's restaurant types for these tests. */
async function restaurantTypes(owner: Browser): Promise<void> {
  for (const label of ['Test Grill', 'Test Cafe', 'Test Bakery', 'Test Rooftop']) {
    expect((await owner.post('/options', { list: 'restaurant_type', label })).status).toBe(201);
  }
}

const RESTAURANT = { name: { en: 'Test Restaurant' }, category: 'food', recommended: false };

interface Provider {
  auth: Record<string, string>;
  app: Browser;
}

async function approvedRestaurant(api: TestApi, owner: Browser): Promise<Provider> {
  const app = api.browser();
  const { auth } = await verifiedVisitor(api, {
    name: 'Visitor Test',
    email: 'host@example.test',
    password: 'visitor-pass-1',
  });
  const applied = await app.send(
    'POST',
    '/account/provider',
    {
      category: 'restaurant',
      business_name: 'Test Kitchen',
      phone: '+000 00 000 0000',
      whatsapp: '',
      description: 'Test description of the service.',
      location: 'Test village, Petra District',
      accept_agreement: true,
    },
    auth,
  );
  expect(applied.status).toBe(201);
  const item = ((await owner.get('/providers')).body?.items as { id: string; submitted_at: string }[])[0]!;
  expect((await owner.post(`/providers/${item.id}/approve`, { submitted_at: item.submitted_at })).status).toBe(200);
  return { app, auth };
}

describe('several types (Part 5, Q144 B)', () => {
  it('lets the dashboard give a restaurant up to 3 types, the first kept as its kind', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    await restaurantTypes(owner);

    const made = await owner.post('/content/places', { data: { ...RESTAURANT, kinds: ['test_cafe', 'test_grill'] } });
    expect(made.status).toBe(201);
    expect(made.body?.record).toMatchObject({ kind: 'test_cafe', kinds: ['test_cafe', 'test_grill'] });

    // More than 3, or one not in the list, is refused; a place with no type list keeps none.
    const four = await owner.post('/content/places', {
      data: { ...RESTAURANT, kinds: ['test_grill', 'test_cafe', 'test_bakery', 'test_rooftop'] },
    });
    expect(four.body?.fields).toContainEqual({ field: 'kinds', message: 'too_many_kinds' });
    const unknown = await owner.post('/content/places', { data: { ...RESTAURANT, kinds: ['no_such_type'] } });
    expect(unknown.body?.fields).toEqual([{ field: 'kinds', message: 'choice_required' }]);
    const site = await owner.post('/content/places', {
      data: { ...RESTAURANT, category: 'landmark', kinds: ['test_grill'] },
    });
    expect(site.body?.record).toMatchObject({ kind: null, kinds: null });

    // A type is in use while any restaurant holds it, first or not.
    const grill = listOf((await owner.get('/options')).body, 'restaurant_type').find((o) => o.value === 'test_grill')!;
    expect((await owner.post(`/options/${grill.id}/delete`, {})).body).toMatchObject({
      error: 'option_in_use',
      count: 1,
    });
  });

  it('lets a provider choose several, and an app made before keeps the others', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    await restaurantTypes(owner);
    const p = await approvedRestaurant(api, owner);
    const send = (method: 'GET' | 'POST', path: string, body?: unknown) => p.app.send(method, path, body, p.auth);

    const made = await send('POST', '/account/listings', {
      data: { name: 'Test Listing', kinds: ['test_rooftop', 'test_bakery'] },
    });
    expect(made.status).toBe(201);
    let listing = made.body as unknown as ProviderListing;
    expect(listing.listing).toMatchObject({ kind: 'test_rooftop', kinds: ['test_rooftop', 'test_bakery'] });
    expect(
      (
        await send('POST', '/account/listings', {
          data: { name: 'Test Listing', kinds: ['test_rooftop', 'test_bakery', 'test_cafe', 'test_grill'] },
        })
      ).body?.fields,
    ).toContainEqual({ field: 'kinds', message: 'too_many_kinds' });

    // An app made before sends its first type only: the listing keeps the others while that one stays…
    const old = await send('POST', `/account/listings/${listing.type}/${listing.id}`, {
      revision: listing.revision,
      data: { name: 'Test Listing renamed', kind: 'test_rooftop' },
    });
    expect(old.status).toBe(200);
    listing = old.body as unknown as ProviderListing;
    expect(listing.listing.kinds).toEqual(['test_rooftop', 'test_bakery']);
    // …and a new first type replaces them.
    const changed = await send('POST', `/account/listings/${listing.type}/${listing.id}`, {
      revision: listing.revision,
      data: { name: 'Test Listing renamed', kind: 'test_grill' },
    });
    expect((changed.body as unknown as ProviderListing).listing.kinds).toEqual(['test_grill']);

    // Their own type (Part 4) is one of several, and the owner's swap keeps the others.
    const own = (await send('POST', '/account/options', { list: 'restaurant_type', label: 'Test Own Type' })).body
      ?.option as OptionView;
    const current = ((await send('GET', '/account/listings')).body as unknown as ProviderListings).listings[0]!;
    const saved = await send('POST', `/account/listings/${current.type}/${current.id}`, {
      revision: current.revision,
      data: { name: 'Test Listing renamed', kinds: ['test_grill', own.value] },
    });
    expect(saved.status).toBe(200);
    const waiting = (await owner.get('/options/suggestions')).body?.suggestions as { updated_at: string }[];
    const cafe = listOf((await owner.get('/options')).body, 'restaurant_type').find((o) => o.value === 'test_cafe')!;
    expect(
      (await owner.post(`/options/${own.id}/swap`, { updated_at: waiting[0]!.updated_at, to: cafe.id })).status,
    ).toBe(200);
    const after = ((await send('GET', '/account/listings')).body as unknown as ProviderListings).listings[0]!;
    expect(after.listing).toMatchObject({ kind: 'test_grill', kinds: ['test_grill', 'test_cafe'] });
  });
});
