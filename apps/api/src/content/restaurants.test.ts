import { afterEach, describe, expect, it } from 'vitest';
import type { OptionLists, OptionView, PackResult, ProviderListing } from '@petra-city/shared';
import type { Browser, TestApi } from '../testing/api.ts';
import { setUpOwner, startApi, stopApis, testWebp, verifiedVisitor } from '../testing/api.ts';

afterEach(stopApis);

// Test values only: no real business, dish, price or phone number.
const INSIDE = { lng: 35.44, lat: 30.32 };
const MENU = [
  {
    name: 'Test starters',
    dishes: [
      { name: 'Test soup', description: 'Test lentils', price_fils: 2500, dietary: ['vegan'] },
      { name: 'Test dip', description: '', price_fils: 3000, dietary: [] },
    ],
  },
  { name: 'Test mains', dishes: [{ name: 'Test lamb', description: '', price_fils: null, dietary: ['halal'] }] },
];
const RESTAURANT = {
  meals: ['lunch', 'dinner'],
  price_level: 'mid_range',
  features: ['outdoor_terrace', 'wifi'],
  dietary: ['halal'],
  alcohol: 'none',
  reservations: 'recommended',
  menu_tax: 'included',
  menu: MENU,
};
const LISTING = {
  name: 'Test Kitchen',
  description: 'A test restaurant.',
  phone: '+000 00 000 0000',
  whatsapp: '',
  kinds: [] as string[],
  ...INSIDE,
};

interface Provider {
  auth: Record<string, string>;
  app: Browser;
}

async function restaurantProvider(api: TestApi, owner: Browser): Promise<Provider> {
  const app = api.browser();
  const { auth } = await verifiedVisitor(api);
  const applied = await app.send(
    'POST',
    '/account/provider',
    {
      category: 'restaurant',
      business_name: 'Test Kitchens',
      phone: '+000 00 000 0000',
      whatsapp: '',
      description: 'Test description of the restaurant.',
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

const send = (p: Provider, method: 'GET' | 'POST', path: string, body?: unknown) =>
  p.app.send(method, path, body, p.auth);

/** A restaurant with the 3 photos it needs to be sent, its draft saved. */
async function restaurantWithPhotos(p: Provider): Promise<ProviderListing> {
  const made = await send(p, 'POST', '/account/listings', { data: { name: 'Test Kitchen' } });
  expect(made.status).toBe(201);
  let listing = made.body as unknown as ProviderListing;
  for (let seed = 1; seed <= 3; seed++) {
    const res = await fetch(`${p.app.base}/api/account/listings/places/${listing.id}/photos?width=800&height=600`, {
      method: 'POST',
      headers: { 'content-type': 'image/webp', ...p.auth },
      body: testWebp(seed),
    });
    expect(res.status).toBe(201);
    listing = (await res.json()) as ProviderListing;
  }
  return listing;
}

const sendRestaurant = (p: Provider, l: ProviderListing, data: Record<string, unknown>) =>
  send(p, 'POST', `/account/listings/places/${l.id}`, { revision: l.revision, data, send: true });

async function publish(owner: Browser, id: string): Promise<PackResult> {
  const detail = await owner.get(`/content/places/${id}`);
  const revision = (detail.body as { record: { revision: number } }).record.revision;
  const res = await owner.post(`/content/places/${id}/publish`, { revision });
  expect(res.status).toBe(200);
  return res.body?.pack as PackResult;
}

const packPlaces = (api: TestApi, pack: PackResult) => {
  const bytes = api.content.files.get(`content/v${String(pack.version)}/places.json`);
  return bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as { records: Record<string, unknown>[] }).records : [];
};

describe('a restaurant (Stage F10)', () => {
  it('is sent with its answers and menu, each choice in its list, and shows them in the app', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const p = await restaurantProvider(api, owner);
    const listing = await restaurantWithPhotos(p);

    // The two new lists reach the provider's forms (migration 039).
    const lists = (await send(p, 'GET', '/account/options')).body?.lists as OptionLists;
    expect(lists.meal?.map((o) => o.value)).toEqual(['breakfast', 'lunch', 'dinner', 'coffee_desserts']);
    expect(lists.restaurant_feature?.map((o) => o.label)).toContain('Outdoor terrace');

    // A choice not in its list (Q88), a dish's tag too.
    const unknown = await sendRestaurant(p, listing, {
      ...LISTING,
      restaurant: { ...RESTAURANT, features: ['no_such_feature'], meals: ['supper'] },
    });
    expect(unknown.body?.fields).toEqual([
      { field: 'restaurant.meals', message: 'choice_required' },
      { field: 'restaurant.features', message: 'choice_required' },
    ]);
    const tag = await sendRestaurant(p, listing, {
      ...LISTING,
      restaurant: { ...RESTAURANT, menu: [{ name: 'Test', dishes: [{ name: 'Test', dietary: ['no_such_need'] }] }] },
    });
    expect(tag.body?.fields).toEqual([{ field: 'restaurant.menu.0.dishes.0.dietary', message: 'choice_required' }]);
    // A section needs a dish; no contact details in a dish (Q89).
    const empty = await sendRestaurant(p, listing, {
      ...LISTING,
      restaurant: { ...RESTAURANT, menu: [{ name: 'Test', dishes: [] }] },
    });
    expect(empty.body?.fields).toEqual([{ field: 'restaurant.menu.0.dishes', message: 'dish_needed' }]);
    const contact = await sendRestaurant(p, listing, {
      ...LISTING,
      restaurant: { ...RESTAURANT, menu: [{ name: 'Test', dishes: [{ name: 'Test', description: 'www.test.com' }] }] },
    });
    expect(contact.body?.fields).toEqual([
      { field: 'restaurant.menu.0.dishes.0.description', message: 'contact_in_text' },
    ]);

    const sent = await sendRestaurant(p, listing, {
      ...LISTING,
      price_info: 'Mains from 6 to 12',
      restaurant: RESTAURANT,
    });
    expect(sent.status).toBe(200);
    expect((sent.body as unknown as ProviderListing).listing.restaurant).toMatchObject({
      price_level: 'mid_range',
      menu: [{ name: 'Test starters' }, { name: 'Test mains' }],
    });

    // In the app: its answers in its details, as the app reads them.
    const live = packPlaces(api, await publish(owner, listing.id)).find((r) => r.id === listing.id);
    expect(live).toMatchObject({ category: 'food', price_info: { en: 'Mains from 6 to 12' } });
    const restaurant = (live?.details as { restaurant: Record<string, unknown> }).restaurant;
    expect(restaurant).toMatchObject({ meals: ['lunch', 'dinner'], alcohol: 'none', menu_tax: 'included' });
    expect((restaurant.menu as { dishes: unknown[] }[])[0]?.dishes[0]).toEqual({
      name: { en: 'Test soup' },
      description: { en: 'Test lentils' },
      price_fils: 2500,
      dietary: ['vegan'],
    });

    // An option a restaurant or one of its dishes uses cannot be deleted.
    const all = (await owner.get('/options')).body?.lists as Record<string, OptionView[]>;
    const wifi = all.restaurant_feature!.find((o) => o.value === 'wifi')!;
    expect(await owner.post(`/options/${wifi.id}/delete`, {})).toMatchObject({
      status: 409,
      body: { error: 'option_in_use', count: 1 },
    });
    const vegan = all.dietary!.find((o) => o.value === 'vegan')!;
    expect(await owner.post(`/options/${vegan.id}/delete`, {})).toMatchObject({ status: 409 });
    const rooftop = all.restaurant_feature!.find((o) => o.value === 'rooftop')!;
    expect((await owner.post(`/options/${rooftop.id}/delete`, {})).status).toBe(200);
    // Meals are built in: renamed, never deleted.
    const lunch = all.meal!.find((o) => o.value === 'lunch')!;
    expect((await owner.post(`/options/${lunch.id}/delete`, {})).status).toBe(409);
  });

  it('may use its provider’s own dietary option, not on a dish, and the owner’s swap updates it', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const p = await restaurantProvider(api, owner);
    const listing = await restaurantWithPhotos(p);

    // A restaurant may suggest a dietary option (Q143), not a feature.
    const suggested = await send(p, 'POST', '/account/options', { list: 'dietary', label: 'Test diet' });
    expect(suggested.status).toBe(201);
    const own = (suggested.body?.option as OptionView).value;
    expect((await send(p, 'POST', '/account/options', { list: 'restaurant_feature', label: 'Test seat' })).status).toBe(
      409,
    );

    const onDish = await sendRestaurant(p, listing, {
      ...LISTING,
      restaurant: { ...RESTAURANT, menu: [{ name: 'Test', dishes: [{ name: 'Test', dietary: [own] }] }] },
    });
    expect(onDish.body?.fields).toEqual([{ field: 'restaurant.menu.0.dishes.0.dietary', message: 'choice_required' }]);
    const mine = await sendRestaurant(p, listing, { ...LISTING, restaurant: { ...RESTAURANT, dietary: [own] } });
    expect(mine.status).toBe(200);

    // The owner puts one of his own options in its place: the restaurant's answer follows.
    const suggestion = (
      (await owner.get('/options/suggestions')).body?.suggestions as {
        id: string;
        updated_at: string;
        listings: { id: string }[];
      }[]
    )[0]!;
    expect(suggestion.listings.map((l) => l.id)).toEqual([listing.id]);
    const lists = (await owner.get('/options')).body?.lists as Record<string, OptionView[]>;
    const vegan = lists.dietary!.find((o) => o.value === 'vegan')!;
    const swapped = await owner.post(`/options/${suggestion.id}/swap`, {
      updated_at: suggestion.updated_at,
      to: vegan.id,
    });
    expect(swapped.status).toBe(200);
    const record = (await owner.get(`/content/places/${listing.id}`)).body?.record as Record<string, unknown>;
    expect((record.details as { restaurant: { dietary: string[] } }).restaurant.dietary).toEqual(['vegan']);
  });

  it('is written on the dashboard too, its choices in their lists; any other place keeps none', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const dashboardMenu = MENU.map((s) => ({
      name: { en: s.name },
      dishes: s.dishes.map((d) => ({
        name: { en: d.name },
        description: d.description ? { en: d.description } : null,
        price_fils: d.price_fils,
        dietary: d.dietary,
      })),
    }));
    const place = {
      name: { en: 'Test dashboard restaurant' },
      summary: null,
      description: null,
      category: 'food',
      ...INSIDE,
      official_url: null,
      ticket_info: null,
      recommended: false,
      source_id: null,
      source_url: null,
      verified_by: null,
      last_verified: null,
      confidence: 'needs_check',
      details: { restaurant: { ...RESTAURANT, menu: dashboardMenu } },
    };
    const created = await owner.post('/content/places', { data: place });
    expect(created.status).toBe(201);
    const record = (created.body?.record ?? {}) as Record<string, unknown>;
    expect((record.details as { restaurant: { menu: unknown[]; price_level: string } }).restaurant).toMatchObject({
      price_level: 'mid_range',
      menu: [{ name: { en: 'Test starters' } }, { name: { en: 'Test mains' } }],
    });

    const wrong = await owner.post(`/content/places/${String(record.id)}`, {
      revision: record.revision,
      data: { ...place, details: { restaurant: { ...RESTAURANT, menu: [], meals: ['supper'] } } },
    });
    expect(wrong.status).toBe(400);
    expect(wrong.body?.fields).toEqual([{ field: 'details.restaurant.meals', message: 'choice_required' }]);

    // Publishing checks the menu: a section needs a dish.
    const saved = await owner.post(`/content/places/${String(record.id)}`, {
      revision: record.revision,
      data: { ...place, details: { restaurant: { menu: [{ name: { en: 'Test' }, dishes: [] }] } } },
    });
    expect(saved.status).toBe(200);
    const revision = (saved.body?.record as { revision: number }).revision;
    const refused = await owner.post(`/content/places/${String(record.id)}/publish`, { revision });
    expect(refused.status).toBe(422);
    expect(refused.body?.problems).toContainEqual({
      field: 'details.restaurant.menu.0.dishes',
      message: 'dish_needed',
    });

    const landmark = await owner.post('/content/places', {
      data: { ...place, name: { en: 'Test spot' }, category: 'landmark' },
    });
    expect(landmark.status).toBe(201);
    expect((landmark.body?.record as Record<string, unknown>).details).toBeNull();
  });
});
