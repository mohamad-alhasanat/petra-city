import { afterEach, describe, expect, it } from 'vitest';
import { TRIP_PLANNER_DEFAULTS } from '@petra-city/shared';
import type {
  ListingsToReviewView,
  OptionView,
  PackResult,
  ProviderListing,
  StayDistanceView,
} from '@petra-city/shared';
import type { Browser, TestApi } from '../testing/api.ts';
import {
  addEditor,
  checkDocumentFor,
  setUpOwner,
  startApi,
  stopApis,
  testWebp,
  verifiedVisitor,
} from '../testing/api.ts';

afterEach(stopApis);

// Test values only: no real business, place, price or phone number.
const INSIDE = { lng: 35.44, lat: 30.32 };
const ROOM = {
  id: 'doubleroom',
  name: 'Test double room',
  count: 12,
  whole_place: false,
  bedrooms: null,
  beds: [{ type: 'double_bed', count: 1 }],
  sleeps: 2,
  max_adults: 2,
  size_m2: 22,
  features: ['private_bathroom'],
  breakfast: 'included',
  extra_beds: 0,
  extra_bed_fils: null,
  cribs: true,
  photos: [] as string[],
  price_fils: 45000,
};
const STAY = {
  check_in_from: '14:00',
  check_in_until: '23:00',
  check_out_until: '11:00',
  facilities: ['wifi', 'parking'],
  children: 'any_age',
  pets: 'not_allowed',
  rooms: [ROOM, { ...ROOM, id: 'familyroom', name: 'Test family room', sleeps: 4, price_fils: 70000 }],
};
const LISTING = {
  name: 'Test Guesthouse',
  description: 'A test place to stay.',
  phone: '+000 00 000 0000',
  whatsapp: '',
  kinds: [] as string[],
  ...INSIDE,
};

// A place to stay as the dashboard sends it: each room type's name in words of each language.
const DASHBOARD_ROOMS = STAY.rooms.map((r) => ({ ...r, name: { en: r.name } }));
const DASHBOARD_PLACE = {
  name: { en: 'Test dashboard stay' },
  summary: null,
  description: null,
  category: 'accommodation',
  ...INSIDE,
  official_url: null,
  ticket_info: null,
  recommended: false,
  source_id: null,
  source_url: null,
  verified_by: null,
  last_verified: null,
  confidence: 'needs_check',
  details: { stay: { ...STAY, rooms: DASHBOARD_ROOMS } },
};

interface Provider {
  auth: Record<string, string>;
  app: Browser;
}

async function stayProvider(api: TestApi, owner: Browser): Promise<Provider> {
  const app = api.browser();
  const { auth } = await verifiedVisitor(api);
  const applied = await app.send(
    'POST',
    '/account/provider',
    {
      category: 'accommodation',
      business_name: 'Test Stays',
      phone: '+000 00 000 0000',
      whatsapp: '',
      description: 'Test description of the place.',
      location: 'Test village, Petra District',
      accept_agreement: true,
    },
    auth,
  );
  expect(applied.status).toBe(201);
  const item = ((await owner.get('/providers')).body?.items as { id: string; submitted_at: string }[])[0]!;
  await checkDocumentFor(api.db, item.id);
  expect((await owner.post(`/providers/${item.id}/approve`, { submitted_at: item.submitted_at })).status).toBe(200);
  // Their phone for visitors (C4, Q263): a bookable listing is sent only with one.
  await api.db('providers').where({ id: item.id }).update({ visitor_phone: '+447700900456' });
  return { app, auth };
}

const send = (p: Provider, method: 'GET' | 'POST', path: string, body?: unknown) =>
  p.app.send(method, path, body, p.auth);

async function addProviderPhoto(p: Provider, l: ProviderListing, seed: number): Promise<ProviderListing> {
  const res = await fetch(`${p.app.base}/api/account/listings/${l.type}/${l.id}/photos?width=800&height=600`, {
    method: 'POST',
    headers: { 'content-type': 'image/webp', ...p.auth },
    body: testWebp(seed),
  });
  expect(res.status).toBe(201);
  return (await res.json()) as ProviderListing;
}

/** A stay with its photos (3 to send it), its draft saved. */
async function stayWithPhotos(p: Provider, photos = 3): Promise<ProviderListing> {
  const made = await send(p, 'POST', '/account/listings', { data: { name: 'Test Guesthouse' } });
  expect(made.status).toBe(201);
  let listing = made.body as unknown as ProviderListing;
  for (let seed = 1; seed <= photos; seed++) listing = await addProviderPhoto(p, listing, seed);
  return listing;
}

const sendStay = (p: Provider, l: ProviderListing, data: Record<string, unknown>) =>
  send(p, 'POST', `/account/listings/${l.type}/${l.id}`, { revision: l.revision, data, send: true });

async function publish(owner: Browser, l: ProviderListing): Promise<PackResult> {
  const detail = await owner.get(`/content/places/${l.id}`);
  const revision = (detail.body as { record: { revision: number } }).record.revision;
  const res = await owner.post(`/content/places/${l.id}/publish`, { revision });
  expect(res.status).toBe(200);
  return res.body?.pack as PackResult;
}

const packFile = (api: TestApi, version: number, name: string) => {
  const bytes = api.content.files.get(`content/v${version}/${name}.json`);
  return bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as { records: Record<string, unknown>[] }) : null;
};

describe('a place to stay (Stage F8)', () => {
  it('is sent with its answers, priced by its cheapest room; its room photos are its own', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const p = await stayProvider(api, owner);
    const listing = await stayWithPhotos(p, 4);

    // Check-in, check-out and a room type are needed (plan approved 2026-11-25).
    const bare = await sendStay(p, listing, LISTING);
    expect(bare.status).toBe(400);
    expect((bare.body?.fields as { field: string }[]).map((f) => f.field)).toEqual([
      'stay.check_in_from',
      'stay.check_out_until',
      'stay.rooms',
    ]);
    // A room type's photo is the listing's own (Q226).
    const stray = await sendStay(p, listing, {
      ...LISTING,
      stay: { ...STAY, rooms: [{ ...ROOM, photos: ['01HX0000000000000000000009'] }] },
    });
    expect(stray.body?.fields).toEqual([{ field: 'stay.rooms.0.photos', message: 'photo_not_found' }]);
    // A facility not in its list (Q88).
    const unknown = await sendStay(p, listing, { ...LISTING, stay: { ...STAY, facilities: ['no_such_facility'] } });
    expect(unknown.body?.fields).toEqual([{ field: 'stay.facilities', message: 'choice_required' }]);

    const [first, second] = listing.photos;
    const sent = await sendStay(p, listing, {
      ...LISTING,
      stay: { ...STAY, rooms: [{ ...ROOM, photos: [first!.id, second!.id] }, STAY.rooms[1]] },
    });
    expect(sent.status).toBe(200);
    const view = sent.body as unknown as ProviderListing;
    expect(view.listing.stay?.rooms[0]?.photos).toEqual([first!.id, second!.id]);
    expect(view.official_rating).toBeNull();
    const record = (await owner.get(`/content/places/${listing.id}`)).body?.record as Record<string, unknown>;
    expect(record).toMatchObject({ price_fils: 45000, price_unit: 'night', category: 'accommodation' });

    // A photo the provider removes leaves its room types.
    const removed = await send(p, 'POST', `/account/listings/places/${listing.id}/photos/${first!.id}/remove`, {});
    expect(removed.status).toBe(200);
    expect((removed.body as unknown as ProviderListing).listing.stay?.rooms[0]?.photos).toEqual([second!.id]);

    // In the app: its answers and price, its room types' photos those of its gallery.
    const again = removed.body as unknown as ProviderListing;
    expect(
      (await sendStay(p, again, { ...LISTING, stay: { ...STAY, rooms: [{ ...ROOM, photos: [second!.id] }] } })).status,
    ).toBe(200);
    const pack = await publish(owner, listing);
    const places = packFile(api, pack.version as number, 'places')?.records ?? [];
    const live = places.find((r) => r.id === listing.id) as Record<string, unknown>;
    expect(live).toMatchObject({ price_fils: 45000, price_unit: 'night', official_rating: null });
    const stay = (live.details as { stay: { rooms: { photos: string[] }[]; check_in_from: string } }).stay;
    expect(stay.check_in_from).toBe('14:00');
    expect(stay.rooms[0]?.photos).toEqual([second!.id]);
  });

  it('is written on the dashboard too: its answers and room types kept, priced by its rooms (F8 check)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const rooms = DASHBOARD_ROOMS;
    const place = DASHBOARD_PLACE;
    const created = await owner.post('/content/places', { data: place });
    expect(created.status).toBe(201);
    const record = (created.body?.record ?? {}) as Record<string, unknown>;
    expect(record).toMatchObject({ price_fils: 45000, price_unit: 'night' });
    expect((record.details as { stay: { rooms: unknown[] } }).stay.rooms).toHaveLength(2);

    // More adults than the room type sleeps is typed wrong: refused on Save, under its box (Q221).
    const wrong = await owner.post(`/content/places/${String(record.id)}`, {
      revision: record.revision,
      data: { ...place, details: { stay: { ...STAY, rooms: [{ ...rooms[0], max_adults: 3 }] } } },
    });
    expect(wrong.status).toBe(400);
    expect(wrong.body?.fields).toContainEqual({ field: 'details.stay.rooms.0.max_adults', message: 'number_too_big' });

    // Any other place keeps no stay answers.
    const landmark = await owner.post('/content/places', {
      data: { ...place, name: { en: 'Test spot' }, category: 'landmark' },
    });
    expect(landmark.status).toBe(201);
    expect((landmark.body?.record as Record<string, unknown>).details).toBeNull();
  });

  it('keeps the time its provider sent it in Listings to review, whatever the owner saves meanwhile', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const p = await stayProvider(api, owner);
    const listing = await stayWithPhotos(p);
    expect((await sendStay(p, listing, { ...LISTING, stay: STAY })).status).toBe(200);
    const queue = async () =>
      ((await owner.get('/marketplace/listings')).body as unknown as ListingsToReviewView).items;
    const sentAt = (await queue())[0]?.sent_at;
    expect(sentAt).toBeTruthy();

    // An hour later the owner corrects it on the dashboard: still sent when the provider sent it.
    api.advance(60 * 60 * 1000);
    const record = (await owner.get(`/content/places/${listing.id}`)).body?.record as Record<string, unknown>;
    const saved = await owner.post(`/content/places/${listing.id}`, {
      revision: record.revision,
      data: { ...DASHBOARD_PLACE, name: { en: 'Test Guesthouse' } },
    });
    expect(saved.status).toBe(200);
    expect((saved.body?.record as Record<string, unknown>).updated_at).not.toBe(sentAt);
    expect((await queue())[0]?.sent_at).toBe(sentAt);
  });

  it('may have 20 photos', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const p = await stayProvider(api, owner);
    let listing = await stayWithPhotos(p);
    for (let seed = 4; seed <= 20; seed++) listing = await addProviderPhoto(p, listing, seed);
    expect(listing.photos).toHaveLength(20);
    const res = await fetch(`${p.app.base}/api/account/listings/places/${listing.id}/photos?width=800&height=600`, {
      method: 'POST',
      headers: { 'content-type': 'image/webp', ...p.auth },
      body: testWebp(21),
    });
    expect(res.status).toBe(400);
  });

  it('gets its official rating from the owner only, live at once, kept through the provider’s changes', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { editor } = await addEditor(api, owner);
    const p = await stayProvider(api, owner);
    const listing = await stayWithPhotos(p);
    expect((await sendStay(p, listing, { ...LISTING, stay: STAY })).status).toBe(200);
    await publish(owner, listing);

    const path = `/content/places/${listing.id}/official-rating`;
    expect((await editor.post(path, { official_rating: 'stars_4' })).status).toBe(403);
    expect((await owner.post(path, { official_rating: 'no_such_rating' })).status).toBe(400);
    const set = await owner.post(path, { official_rating: 'stars_4' });
    expect(set.status).toBe(200);
    const pack = set.body?.pack as PackResult;
    const live = () =>
      (packFile(api, (pack.version as number) ?? 0, 'places')?.records ?? []).find((r) => r.id === listing.id);
    expect(live()).toMatchObject({ official_rating: 'stars_4' });

    // The dashboard's own form cannot write it (the rating has its own action).
    const detail = (await owner.get(`/content/places/${listing.id}`)).body?.record as Record<string, unknown>;
    expect(detail.official_rating).toBe('stars_4');
    const viaForm = await owner.post(`/content/places/${listing.id}`, {
      revision: detail.revision,
      data: { name: { en: 'Test Guesthouse' }, category: 'accommodation', official_rating: 'stars_5' },
    });
    expect(viaForm.status).toBe(400);

    // The provider sees it, and their next change keeps it, published again.
    const mine = ((await send(p, 'GET', '/account/listings')).body?.listings as ProviderListing[])[0]!;
    expect(mine.official_rating).toBe('stars_4');
    expect((await sendStay(p, mine, { ...LISTING, name: 'Test Guesthouse Two', stay: STAY })).status).toBe(200);
    const after = await publish(owner, listing);
    const places = packFile(api, after.version as number, 'places')?.records ?? [];
    expect(places.find((r) => r.id === listing.id)).toMatchObject({
      official_rating: 'stars_4',
      name: { en: 'Test Guesthouse Two' },
    });

    // An official rating in use cannot be deleted; "not rated" is built in.
    const lists = (await owner.get('/options')).body?.lists as Record<string, OptionView[]>;
    const four = lists.official_rating!.find((o) => o.value === 'stars_4')!;
    expect((await owner.post(`/options/${four.id}/delete`, {})).status).toBe(409);
    const wifi = lists.facility!.find((o) => o.value === 'wifi')!;
    expect(await owner.post(`/options/${wifi.id}/delete`, {})).toMatchObject({
      status: 409,
      body: { error: 'option_in_use', count: 1 },
    });
  });

  it('shows its distance from the pin the owner picks (Q228)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { editor } = await addEditor(api, owner);
    const p = await stayProvider(api, owner);
    const listing = await stayWithPhotos(p);
    expect((await sendStay(p, listing, { ...LISTING, stay: STAY })).status).toBe(200);

    // Only a place or service in the app can be picked.
    const from = { type: 'places', id: listing.id };
    expect((await owner.post('/settings/stay-distance', { from })).status).toBe(400);
    await publish(owner, listing);
    expect((await editor.post('/settings/stay-distance', { from })).status).toBe(403);
    const view = (await editor.get('/settings/stay-distance')).body as unknown as StayDistanceView;
    expect(view.from).toBeNull();
    expect(view.choices).toEqual([{ type: 'places', id: listing.id, name: 'Test Guesthouse' }]);

    const picked = await owner.post('/settings/stay-distance', { from });
    expect(picked.status).toBe(200);
    expect((picked.body as unknown as StayDistanceView).from).toMatchObject({
      id: listing.id,
      name: 'Test Guesthouse',
    });
    const pack = picked.body?.pack as PackResult;
    // The trip planner's numbers are always there (Stage G1).
    const planner = { id: 'trip_planner', ...TRIP_PLANNER_DEFAULTS };
    expect(packFile(api, pack.version as number, 'settings')?.records).toEqual([
      { id: 'stay_distance', name: { en: 'Test Guesthouse' }, ...INSIDE },
      planner,
    ]);
    const none = await owner.post('/settings/stay-distance', { from: null });
    expect(packFile(api, (none.body?.pack as PackResult).version as number, 'settings')?.records).toEqual([planner]);
  });
});
