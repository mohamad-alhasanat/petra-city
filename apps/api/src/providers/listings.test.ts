import { afterEach, describe, expect, it } from 'vitest';
import type { ProviderCategory, ProviderListing, ProviderListings, ProviderOfferView } from '@petra-city/shared';
import type { Browser, TestApi } from '../testing/api.ts';
import { addEditor, addPhoto, setUpOwner, startApi, stopApis, verifiedVisitor } from '../testing/api.ts';

afterEach(stopApis);

// Test values only: no real business, person, place, price or phone number.
const INSIDE = { lng: 35.44, lat: 30.32 };
const OUTSIDE = { lng: 35.2, lat: 30.32 };
const WEEK = {
  periods: [
    {
      label: null,
      from: null,
      to: null,
      days: {
        mon: { open: '09:00', close: '17:00' },
        tue: { open: '09:00', close: '17:00' },
        wed: 'closed',
        thu: null,
        fri: null,
        sat: null,
        sun: null,
      },
    },
  ],
  note: { en: 'Test note.' },
};
const LISTING = {
  name: 'Test Listing',
  description: 'Test description.',
  phone: '+000 00 000 0000',
  whatsapp: '',
  website: 'https://example.test',
  hours: WEEK,
  price_fils: 12500,
  price_unit: 'person',
  price_info: 'Test range',
  duration_min: 90,
};

interface Provider {
  auth: Record<string, string>;
  app: Browser;
}

/** A visitor who applied in this category and whom the owner approved. */
async function approvedProvider(
  api: TestApi,
  owner: Browser,
  category: ProviderCategory,
  email = 'visitor@example.test',
): Promise<Provider> {
  const app = api.browser();
  const { auth } = await verifiedVisitor(api, { name: 'Visitor Test', email, password: 'visitor-pass-1' });
  const applied = await app.send(
    'POST',
    '/account/provider',
    {
      category,
      business_name: `Test ${category}`,
      phone: '+000 00 000 0000',
      whatsapp: '',
      description: 'Test description of the service.',
      location: 'Test village, Petra District',
      accept_agreement: true,
    },
    auth,
  );
  expect(applied.status).toBe(201);
  const list = await owner.get('/providers');
  const item = (list.body?.items as { id: string; submitted_at: string; account_email: string }[]).find(
    (i) => i.account_email === email,
  );
  expect((await owner.post(`/providers/${item!.id}/approve`, { submitted_at: item!.submitted_at })).status).toBe(200);
  return { app, auth };
}

const send = (p: Provider, method: 'GET' | 'POST', path: string, body?: unknown) =>
  p.app.send(method, path, body, p.auth);

async function create(p: Provider, data: Record<string, unknown>): Promise<ProviderListing> {
  const res = await send(p, 'POST', '/account/listings', { data });
  expect(res.status).toBe(201);
  return res.body as unknown as ProviderListing;
}

const contentPath = (l: ProviderListing) => `/content/${l.type}/${l.id}`;
const revisionOf = (body: unknown) => (body as { record: { revision: number } }).record.revision;

describe('provider listings (step M2.1)', () => {
  it('are made only by an approved provider', async () => {
    const api = await startApi();
    await setUpOwner(api);
    const app = api.browser();
    expect((await app.get('/account/listings')).status).toBe(401);
    const { auth } = await verifiedVisitor(api);
    const visitor = { app, auth };
    expect(await send(visitor, 'GET', '/account/listings')).toMatchObject({
      status: 403,
      body: { error: 'not_a_provider' },
    });
    // Applied, not approved yet.
    await send(visitor, 'POST', '/account/provider', {
      category: 'restaurant',
      business_name: 'Test',
      phone: '+000 00 000 0000',
      description: 'Test.',
      location: 'Test.',
      accept_agreement: true,
    });
    expect((await send(visitor, 'POST', '/account/listings', { data: { ...LISTING, ...INSIDE } })).status).toBe(403);
  });

  it('wait for review, carry the provider, and go live only when the owner publishes', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const p = await approvedProvider(api, owner, 'restaurant');

    // A restaurant needs its pin inside Petra District.
    const noPin = await send(p, 'POST', '/account/listings', { data: LISTING });
    expect(noPin).toMatchObject({ status: 400, body: { fields: [{ field: 'lng', message: 'location_missing' }] } });
    const outside = await send(p, 'POST', '/account/listings', { data: { ...LISTING, ...OUTSIDE } });
    expect(outside.body?.fields).toEqual([{ field: 'lng', message: 'outside_boundary' }]);

    const made = await create(p, { ...LISTING, ...INSIDE });
    expect(made).toMatchObject({ type: 'places', state: 'waiting', live: false, revision: 1 });
    // A restaurant gives a price range in words, not one price (Q83).
    expect(made.listing).toMatchObject({ name: 'Test Listing', price_info: 'Test range', price_fils: null });

    const shown = await owner.get(contentPath(made));
    expect(shown.body).toMatchObject({
      provider: {
        business_name: 'Test restaurant',
        category: 'restaurant',
        contact: { account_email: 'visitor@example.test', phone: '+000 00 000 0000' },
      },
      created_by_name: null,
      record: {
        status: 'in_review',
        category: 'food',
        phone: '+000 00 000 0000',
        official_url: 'https://example.test',
        price_info: { en: 'Test range' },
      },
    });
    const list = await owner.get('/content/places');
    expect(list.body?.items).toEqual([expect.objectContaining({ id: made.id, provider_name: 'Test restaurant' })]);
    // The review queue (owner only); an editor sees the provider but not their contact.
    const queue = await owner.get('/marketplace/listings');
    expect(queue.body?.items).toEqual([
      expect.objectContaining({ type: 'places', id: made.id, live: false, provider_name: 'Test restaurant' }),
    ]);
    const { editor } = await addEditor(api, owner);
    expect((await editor.get('/marketplace/listings')).status).toBe(403);
    expect((await editor.get(contentPath(made))).body?.provider).toMatchObject({
      business_name: 'Test restaurant',
      contact: null,
    });

    // Sent back with a reason: the provider sees it and is told by email.
    const sentBack = await owner.post(`${contentPath(made)}/send_back`, { revision: 1, note: 'Test reason.' });
    expect(sentBack.status).toBe(200);
    expect(api.mails.at(-1)).toMatchObject({
      to: 'visitor@example.test',
      subject: 'Your Petra City listing needs a change',
      text: expect.stringContaining('What to change: Test reason.'),
    });
    const mine = (await send(p, 'GET', '/account/listings')).body as unknown as ProviderListings;
    expect(mine.listings[0]).toMatchObject({ state: 'sent_back', review_note: 'Test reason.', revision: 2 });

    // Changed and sent again: back in review, the reason cleared.
    const again = await send(p, 'POST', `/account/listings/places/${made.id}`, {
      revision: 2,
      data: { ...LISTING, ...INSIDE, description: 'Test description, changed.' },
    });
    expect(again.body).toMatchObject({ state: 'waiting', review_note: null, revision: 3 });

    // The owner publishes (a place needs a photo first): live, and the provider is told.
    await addPhoto(owner, made.id);
    const detail = await owner.get(contentPath(made));
    const published = await owner.post(`${contentPath(made)}/publish`, { revision: revisionOf(detail.body) });
    expect(published.status).toBe(200);
    expect(api.mails.at(-1)).toMatchObject({ subject: 'Your Petra City listing is live' });
    const live = (await send(p, 'GET', '/account/listings')).body as unknown as ProviderListings;
    expect(live.listings[0]).toMatchObject({ state: 'live', live: true });
  });

  it('keep the published version in the app while a change waits (Q86)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const p = await approvedProvider(api, owner, 'restaurant');
    const made = await create(p, { ...LISTING, ...INSIDE });
    await addPhoto(owner, made.id);
    const before = await owner.get(contentPath(made));
    await owner.post(`${contentPath(made)}/publish`, { revision: revisionOf(before.body) });
    const live = (await send(p, 'GET', '/account/listings')).body as unknown as ProviderListings;

    const changed = await send(p, 'POST', `/account/listings/places/${made.id}`, {
      revision: live.listings[0]!.revision,
      data: { ...LISTING, ...INSIDE, name: 'Test Listing, new name' },
    });
    expect(changed.body).toMatchObject({
      state: 'change_waiting',
      live: true,
      listing: { name: 'Test Listing, new name' },
    });
    const record = (await owner.get(contentPath(made))).body?.record as Record<string, unknown>;
    expect(record).toMatchObject({ status: 'in_review', name: { en: 'Test Listing, new name' } });
    expect(record.published_data).toMatchObject({ name: { en: 'Test Listing' } });

    // An old revision is refused; another provider cannot see or change it.
    const stale = await send(p, 'POST', `/account/listings/places/${made.id}`, {
      revision: 1,
      data: { ...LISTING, ...INSIDE },
    });
    expect(stale).toMatchObject({ status: 409, body: { error: 'revision_conflict' } });
    const other = await approvedProvider(api, owner, 'restaurant', 'other@example.test');
    const foreign = await send(other, 'POST', `/account/listings/places/${made.id}`, {
      revision: (changed.body as unknown as ProviderListing).revision,
      data: { ...LISTING, ...INSIDE },
    });
    expect(foreign.status).toBe(404);
    expect(((await send(other, 'GET', '/account/listings')).body as unknown as ProviderListings).listings).toEqual([]);
  });

  it('land in the right category for each kind of provider', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);

    const guide = await approvedProvider(api, owner, 'tour_guide', 'guide@example.test');
    const noPrice = await send(guide, 'POST', '/account/listings', {
      data: { ...LISTING, price_fils: null, price_unit: null },
    });
    expect(noPrice.body?.fields).toEqual([
      { field: 'price_fils', message: 'price_missing' },
      { field: 'price_unit', message: 'choice_required' },
    ]);
    const tour = await create(guide, LISTING);
    expect((await owner.get(contentPath(tour))).body?.record).toMatchObject({
      kind: 'guided_tour',
      provider: 'Test tour_guide',
      price_fils: 12500,
      price_unit: 'person',
      duration_min: 90,
      hours: WEEK,
    });

    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const noKind = await send(host, 'POST', '/account/listings', { data: LISTING });
    expect(noKind.body?.fields).toEqual([{ field: 'kind', message: 'choice_required' }]);
    const notTheirs = await send(host, 'POST', '/account/listings', { data: { ...LISTING, kind: 'guided_tour' } });
    expect(notTheirs.status).toBe(400);
    const cooking = await create(host, { ...LISTING, kind: 'cooking' });
    expect((await owner.get(contentPath(cooking))).body?.record).toMatchObject({ kind: 'cooking' });

    // A driver needs no pin; the service can be published without one (it shows in the Transportation list).
    const driver = await approvedProvider(api, owner, 'transport', 'driver@example.test');
    const transfer = await create(driver, { ...LISTING, price_unit: 'trip' });
    const shown = await owner.get(contentPath(transfer));
    expect(shown.body).toMatchObject({
      record: { type: 'transport', lng: null, notes: { en: 'Test description.' }, website: 'https://example.test' },
      problems: [],
    });
    const published = await owner.post(`${contentPath(transfer)}/publish`, { revision: 1 });
    expect(published.body?.record).toMatchObject({ status: 'published' });
  });
});

describe('provider contact (Q89)', () => {
  it('stays with Petra City: never in the content pack, and never in the listing text', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const driver = await approvedProvider(api, owner, 'transport');
    const inText = await send(driver, 'POST', '/account/listings', {
      data: { ...LISTING, price_unit: 'trip', description: 'Call 079 000 0000 to book.' },
    });
    expect(inText.body?.fields).toEqual([{ field: 'description', message: 'contact_in_text' }]);

    const transfer = await create(driver, { ...LISTING, price_unit: 'trip' });
    // The dashboard still sees it all.
    expect((await owner.get(contentPath(transfer))).body?.record).toMatchObject({
      phone: '+000 00 000 0000',
      website: 'https://example.test',
    });
    const published = await owner.post(`${contentPath(transfer)}/publish`, { revision: 1 });
    expect(published.body?.pack).toMatchObject({ ok: true });
    const version = (published.body?.pack as { version: number }).version;
    const bytes = api.content.files.get(`content/v${version}/amenities.json`);
    const { records } = JSON.parse(new TextDecoder().decode(bytes)) as { records: Record<string, unknown>[] };
    expect(records[0]).toMatchObject({ name: { en: 'Test Listing' }, price_fils: 12500, price_unit: 'trip' });
    for (const field of ['phone', 'whatsapp', 'website', 'review_note']) expect(records[0]).not.toHaveProperty(field);

    // A contact typed into the text in the dashboard stops publishing too.
    const detail = (await owner.get(contentPath(transfer))).body as { record: { revision: number } };
    const edited = await owner.post(contentPath(transfer), {
      revision: detail.record.revision,
      data: {
        type: 'transport',
        name: { en: 'Test Listing' },
        notes: { en: 'Book at www.example.test' },
        lng: null,
        lat: null,
        hours: null,
        recommended: false,
        phone: '+000 00 000 0000',
        whatsapp: null,
        website: null,
        price_fils: 12500,
        price_unit: 'trip',
      },
    });
    expect(edited.body?.problems).toContainEqual({ field: 'notes', message: 'contact_in_text' });
  });
});

describe('provider offers (step M2.1)', () => {
  it('come from the provider’s own listing, and wait for review', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const p = await approvedProvider(api, owner, 'accommodation');
    const stay = await create(p, { ...LISTING, ...INSIDE, price_unit: 'night' });
    // The test clock is 2026-11-03 (startApi).
    const offer = { listing_id: stay.id, title: 'Test offer', details: '', starts_on: '', ends_on: '2026-11-30' };

    const unknown = await send(p, 'POST', '/account/offers', {
      data: { ...offer, listing_id: '01JBZZZZZZZZZZZZZZZZZZZZZZ' },
    });
    expect(unknown.body?.fields).toEqual([{ field: 'listing_id', message: 'listing_unknown' }]);
    const ended = await send(p, 'POST', '/account/offers', { data: { ...offer, ends_on: '2026-11-01' } });
    expect(ended.body?.fields).toEqual([{ field: 'ends_on', message: 'offer_ended' }]);

    const made = await send(p, 'POST', '/account/offers', { data: offer });
    expect(made.status).toBe(201);
    const view = made.body as unknown as ProviderOfferView;
    expect(view).toMatchObject({ state: 'waiting', listing_name: 'Test Listing', offer: { title: 'Test offer' } });
    expect((await owner.get(`/content/offers/${view.id}`)).body).toMatchObject({
      provider: { business_name: 'Test accommodation' },
      record: { place_id: stay.id, activity_id: null, status: 'in_review' },
    });
    const changed = await send(p, 'POST', `/account/offers/${view.id}`, {
      revision: 1,
      data: { ...offer, title: 'Test offer, changed' },
    });
    expect(changed.body).toMatchObject({ revision: 2, offer: { title: 'Test offer, changed' } });

    // Drivers make no offers (offers come from restaurants, places to stay and experiences).
    const driver = await approvedProvider(api, owner, 'transport', 'driver@example.test');
    const transfer = await create(driver, { ...LISTING, price_unit: 'trip' });
    const refused = await send(driver, 'POST', '/account/offers', { data: { ...offer, listing_id: transfer.id } });
    expect(refused.status).toBe(403);
  });
});

describe('deleting a provider account, or withdrawing the approval (Q90)', () => {
  it('deletes their listings and offers permanently', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const p = await approvedProvider(api, owner, 'accommodation');
    const stay = await create(p, { ...LISTING, ...INSIDE, price_unit: 'night' });
    await send(p, 'POST', '/account/offers', {
      data: { listing_id: stay.id, title: 'Test offer', details: '', starts_on: '', ends_on: '2026-11-30' },
    });
    expect((await send(p, 'POST', '/account/delete', { password: 'visitor-pass-1' })).status).toBe(204);
    expect((await owner.get(contentPath(stay))).status).toBe(404);
    expect(await api.db('offers').count({ n: '*' }).first()).toMatchObject({ n: 0 });

    // Withdrawing an approval does the same.
    const driver = await approvedProvider(api, owner, 'transport', 'driver@example.test');
    const transfer = await create(driver, { ...LISTING, price_unit: 'trip' });
    await owner.post(`${contentPath(transfer)}/publish`, { revision: 1 });
    const list = await owner.get('/providers?status=approved');
    const item = (list.body?.items as { id: string; submitted_at: string }[])[0]!;
    // The dashboard says what withdrawing would delete before it is done, and what was deleted after.
    expect((await owner.get(`/providers/${item.id}`)).body?.provider).toMatchObject({
      owned: { listings: 1, offers: 0 },
    });
    const withdrawn = await owner.post(`/providers/${item.id}/reject`, {
      submitted_at: item.submitted_at,
      note: 'Test reason.',
    });
    expect(withdrawn.status).toBe(200);
    expect(withdrawn.body).toMatchObject({
      provider: { status: 'rejected', owned: { listings: 0, offers: 0 } },
      deleted: { listings: 1, offers: 0 },
    });
    expect((await owner.get(contentPath(transfer))).status).toBe(404);
  });
});

describe("a provider's page in the dashboard (A4, 2026-11-08)", () => {
  it('lists their listings with where each stands and its quality, and their offers', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const p = await approvedProvider(api, owner, 'accommodation');
    const stay = await create(p, { ...LISTING, ...INSIDE, price_unit: 'night' });
    await send(p, 'POST', '/account/offers', {
      data: { listing_id: stay.id, title: 'Test offer', details: '', starts_on: '', ends_on: '2026-11-30' },
    });
    const list = await owner.get('/providers?status=approved');
    const id = (list.body?.items as { id: string }[])[0]!.id;
    const page = await owner.get(`/providers/${id}`);
    expect(page.body?.provider).toMatchObject({
      owned: { listings: 1, offers: 1 },
      items: {
        // A short description and no photos yet: Needs work (Q94).
        listings: [{ type: 'places', id: stay.id, title: 'Test Listing', state: 'waiting', quality: 'needs_work' }],
        offers: [
          {
            type: 'offers',
            title: 'Test offer',
            state: 'waiting',
            quality: null,
            ends_on: '2026-11-30',
            listing_name: 'Test Listing',
          },
        ],
      },
    });
  });
});
