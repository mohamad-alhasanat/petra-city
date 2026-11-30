import { afterEach, describe, expect, it } from 'vitest';
import type { ProviderCategory, ProviderListing, ProviderListings, ProviderOfferView } from '@petra-city/shared';
import type { Browser, TestApi } from '../testing/api.ts';
import {
  TEST_BOOKING,
  addEditor,
  checkDocumentFor,
  setUpOwner,
  startApi,
  stopApis,
  testWebp,
  verifiedVisitor,
} from '../testing/api.ts';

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

/** A place to stay's answers (Stage F8): check-in, check-out and one room type, priced as LISTING. */
const STAY = {
  check_in_from: '14:00',
  check_out_until: '11:00',
  rooms: [{ id: 'doubleroom', name: 'Test room', count: 1, sleeps: 2, max_adults: 2, price_fils: 12500 }],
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
  await checkDocumentFor(api.db, item!.id);
  expect((await owner.post(`/providers/${item!.id}/approve`, { submitted_at: item!.submitted_at })).status).toBe(200);
  // Their phone for visitors (C4, Q263): a bookable listing is sent only with one.
  await api.db('providers').where({ id: item!.id }).update({ visitor_phone: '+447700900456' });
  return { app, auth };
}

const send = (p: Provider, method: 'GET' | 'POST', path: string, body?: unknown) =>
  p.app.send(method, path, body, p.auth);

/** A photo added from the provider's phone (a test WebP; M2.4). */
async function addProviderPhoto(p: Provider, l: ProviderListing, seed: number): Promise<ProviderListing> {
  const res = await fetch(`${p.app.base}/api/account/listings/${l.type}/${l.id}/photos?width=800&height=600`, {
    method: 'POST',
    headers: { 'content-type': 'image/webp', ...p.auth },
    body: testWebp(seed),
  });
  expect(res.status).toBe(201);
  return (await res.json()) as ProviderListing;
}

/** A new listing's draft (B1). */
async function draft(p: Provider, data: Record<string, unknown>): Promise<ProviderListing> {
  const res = await send(p, 'POST', '/account/listings', { data });
  expect(res.status).toBe(201);
  return res.body as unknown as ProviderListing;
}

/** Sends a listing for review (B1) with these fields. */
const sendListing = (p: Provider, l: ProviderListing, revision: number, data: Record<string, unknown>) =>
  send(p, 'POST', `/account/listings/${l.type}/${l.id}`, { revision, data, send: true });

/** A listing written, given its 3 photos (Q94) and sent for review: waiting for the owner. */
async function create(p: Provider, data: Record<string, unknown>): Promise<ProviderListing> {
  let made = await draft(p, data);
  for (const seed of [1, 2, 3]) made = await addProviderPhoto(p, made, seed);
  const sent = await sendListing(p, made, made.revision, data);
  expect(sent.status).toBe(200);
  return sent.body as unknown as ProviderListing;
}

/** What the checks answer when a new listing is sent with these fields (they run when it is sent, B1). */
async function sendNew(p: Provider, data: Record<string, unknown>) {
  const made = await draft(p, { name: 'Test Listing' });
  return sendListing(p, made, made.revision, data);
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

  it('are drafts until sent, then wait for review, carry the provider, and go live only when the owner publishes', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const p = await approvedProvider(api, owner, 'restaurant');

    // Written in steps (B1): a draft needs only its name, and only the provider sees it (never the review queue).
    expect((await send(p, 'POST', '/account/listings', { data: { name: ' ' } })).body?.fields).toEqual([
      { field: 'name', message: 'text_required' },
    ]);
    const started = await draft(p, { name: 'Test Listing' });
    expect(started).toMatchObject({ type: 'places', state: 'draft', live: false, revision: 1, photos: [] });
    expect((await owner.get('/marketplace/listings')).body?.items).toEqual([]);
    // The dashboard sees it, but nothing can be decided until the provider sends it.
    expect((await owner.get(contentPath(started))).body).toMatchObject({ record: { status: 'draft' }, actions: [] });
    expect(await owner.post(`${contentPath(started)}/publish`, { revision: 1 })).toMatchObject({
      status: 409,
      body: { error: 'not_allowed_now' },
    });

    // Finish later: saved, still a draft.
    const saved = await send(p, 'POST', `/account/listings/places/${started.id}`, { revision: 1, data: LISTING });
    expect(saved.body).toMatchObject({ state: 'draft', revision: 2, listing: { description: 'Test description.' } });

    // Sending checks it all: a restaurant needs its pin inside Petra District, and 3 photos (Q94).
    expect((await sendListing(p, started, 2, LISTING)).body?.fields).toEqual([
      { field: 'lng', message: 'location_missing' },
    ]);
    expect((await sendListing(p, started, 2, { ...LISTING, ...OUTSIDE })).body?.fields).toEqual([
      { field: 'lng', message: 'outside_boundary' },
    ]);
    expect((await sendListing(p, started, 2, { ...LISTING, ...INSIDE })).body?.fields).toEqual([
      { field: 'photos', message: 'photos_needed' },
    ]);
    let withPhotos = started;
    for (const seed of [1, 2, 3]) withPhotos = await addProviderPhoto(p, withPhotos, seed);
    expect(withPhotos).toMatchObject({ state: 'draft', revision: 5 });
    const sent = await sendListing(p, started, 5, { ...LISTING, ...INSIDE });
    expect(sent.status).toBe(200);
    const made = sent.body as unknown as ProviderListing;
    expect(made).toMatchObject({ state: 'waiting', live: false, revision: 6 });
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
    // The list shows the first of its photos (a category's page, E3).
    expect(list.body?.items).toEqual([
      expect.objectContaining({ id: made.id, provider_name: 'Test restaurant', photo_id: made.photos[0]?.id }),
    ]);
    expect(made.photos).toHaveLength(3);
    // The review queue (owner only); an editor sees the provider but not their contact.
    const queue = await owner.get('/marketplace/listings');
    // Nothing of the provider's is live yet (Home's figure, E2).
    expect(queue.body?.live).toBe(0);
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
    const sentBack = await owner.post(`${contentPath(made)}/send_back`, { revision: 6, note: 'Test reason.' });
    expect(sentBack.status).toBe(200);
    expect(api.mails.at(-1)).toMatchObject({
      to: 'visitor@example.test',
      subject: 'Your Petra City listing needs a change',
      text: expect.stringContaining('What to change: Test reason.'),
    });
    const mine = (await send(p, 'GET', '/account/listings')).body as unknown as ProviderListings;
    expect(mine.listings[0]).toMatchObject({ state: 'sent_back', review_note: 'Test reason.', revision: 7 });

    // Changed and saved: the reason stays in view until it is sent again.
    const changed = { ...LISTING, ...INSIDE, description: 'Test description, changed.' };
    const kept = await send(p, 'POST', `/account/listings/places/${made.id}`, { revision: 7, data: changed });
    expect(kept.body).toMatchObject({ state: 'sent_back', review_note: 'Test reason.', revision: 8 });
    // Sent again: back in review, the reason cleared.
    const again = await sendListing(p, made, 8, changed);
    expect(again.body).toMatchObject({ state: 'waiting', review_note: null, revision: 9 });

    // The owner publishes (the provider's photos count as a place's real photos, Q81): live, and the provider is told.
    const detail = await owner.get(contentPath(made));
    const published = await owner.post(`${contentPath(made)}/publish`, { revision: revisionOf(detail.body) });
    expect(published.status).toBe(200);
    expect(api.mails.at(-1)).toMatchObject({ subject: 'Your Petra City listing is live' });
    const live = (await send(p, 'GET', '/account/listings')).body as unknown as ProviderListings;
    expect(live.listings[0]).toMatchObject({ state: 'live', live: true });
  });

  it('keep the published version in the app while a change is written or waits (Q86)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const p = await approvedProvider(api, owner, 'restaurant');
    const made = await create(p, { ...LISTING, ...INSIDE });
    await owner.post(`${contentPath(made)}/publish`, { revision: made.revision });
    const live = (await send(p, 'GET', '/account/listings')).body as unknown as ProviderListings;

    // Saved, not sent: the provider's draft; the published version stays.
    const renamed = { ...LISTING, ...INSIDE, name: 'Test Listing, new name' };
    const saved = await send(p, 'POST', `/account/listings/places/${made.id}`, {
      revision: live.listings[0]!.revision,
      data: renamed,
    });
    expect(saved.body).toMatchObject({ state: 'draft', live: true, listing: { name: 'Test Listing, new name' } });
    const queueNow = (await owner.get('/marketplace/listings')).body;
    expect(queueNow?.items).toEqual([]);
    // The published version counts as live while a change is written (Home's figure, E2).
    expect(queueNow?.live).toBe(1);

    const changed = await sendListing(p, made, (saved.body as unknown as ProviderListing).revision, renamed);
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
    const noPrice = await sendNew(guide, { ...LISTING, ...TEST_BOOKING, price_fils: null, price_unit: null });
    expect(noPrice.body?.fields).toEqual([
      { field: 'price_fils', message: 'price_missing' },
      { field: 'price_unit', message: 'choice_required' },
    ]);
    const tour = await create(guide, { ...LISTING, ...TEST_BOOKING });
    expect((await owner.get(contentPath(tour))).body?.record).toMatchObject({
      kind: 'guided_tour',
      provider: 'Test tour_guide',
      price_fils: 12500,
      price_unit: 'person',
      duration_min: 90,
      hours: WEEK,
    });

    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    // An experience's kind is chosen with its name, in the first step.
    const noKind = await send(host, 'POST', '/account/listings', { data: { name: 'Test Listing' } });
    expect(noKind.body?.fields).toEqual([{ field: 'kind', message: 'choice_required' }]);
    // The Tour Guides mark is not an experience type (Q149): refused, even in a draft.
    const notTheirs = await send(host, 'POST', '/account/listings', { data: { ...LISTING, kind: 'guided_tour' } });
    expect(notTheirs.status).toBe(400);
    const cooking = await create(host, { ...LISTING, ...TEST_BOOKING, kind: 'cooking' });
    expect((await owner.get(contentPath(cooking))).body?.record).toMatchObject({ kind: 'cooking' });
    // Every experience type can be chosen, the ones that were Petra City's own too (Q150).
    const night = await create(host, { ...LISTING, ...TEST_BOOKING, kind: 'petra_by_night' });
    expect((await owner.get(contentPath(night))).body?.record).toMatchObject({ kind: 'petra_by_night' });

    // A driver needs no pin; the service can be published without one (it shows in the Transportation list).
    const driver = await approvedProvider(api, owner, 'transport', 'driver@example.test');
    const transfer = await create(driver, { ...LISTING, price_unit: 'trip' });
    const shown = await owner.get(contentPath(transfer));
    expect(shown.body).toMatchObject({
      record: { type: 'transport', lng: null, notes: { en: 'Test description.' }, website: 'https://example.test' },
      problems: [],
    });
    const published = await owner.post(`${contentPath(transfer)}/publish`, { revision: transfer.revision });
    expect(published.body?.record).toMatchObject({ status: 'published' });
  });

  it('carry what is included, the languages and who can join, from the choice lists (B1, Q96)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    // The lists start empty; Mohamad fills them (test words only).
    for (const [list, label] of [
      ['included_item', 'Test lunch'],
      ['included_item', 'Test transfer'],
      ['language', 'Test language'],
    ]) {
      expect((await owner.post('/options', { list, label })).status).toBe(201);
    }
    const host = await approvedProvider(api, owner, 'experience');
    const lists = (await send(host, 'GET', '/account/options')).body?.lists as Record<string, { value: string }[]>;
    expect(lists.included_item?.map((o) => o.value)).toEqual(['test_lunch', 'test_transfer']);
    expect(lists.language?.map((o) => o.value)).toEqual(['test_language']);

    // Only values from the lists, even in a draft.
    const unknown = await send(host, 'POST', '/account/listings', {
      data: { name: 'Test Listing', kind: 'cooking', languages: ['test_other'] },
    });
    expect(unknown.body?.fields).toEqual([{ field: 'languages', message: 'choice_required' }]);

    const details = {
      included: ['test_lunch'],
      not_included: ['test_transfer'],
      languages: ['test_language'],
      wheelchair: true,
      stroller: false,
    };
    const made = await create(host, { ...LISTING, ...TEST_BOOKING, kind: 'cooking', ...details });
    expect(made.listing).toMatchObject(details);
    expect((await owner.get(contentPath(made))).body?.record).toMatchObject(details);
    // The dashboard checks them too.
    const edited = await owner.post(contentPath(made), {
      revision: made.revision,
      data: { title: { en: 'Test Listing' }, kind: 'cooking', languages: ['test_other'] },
    });
    expect(edited.body?.fields).toEqual([{ field: 'languages', message: 'choice_required' }]);

    // In use: the option cannot be deleted.
    const all = (await owner.get('/options')).body?.lists as Record<string, { id: string; value: string }[]>;
    const lunch = all.included_item!.find((o) => o.value === 'test_lunch')!;
    expect(await owner.post(`/options/${lunch.id}/delete`, {})).toMatchObject({
      status: 409,
      body: { error: 'option_in_use', count: 1 },
    });

    // Published: the app gets them, never the draft marker.
    const published = await owner.post(`${contentPath(made)}/publish`, { revision: made.revision });
    const version = (published.body?.pack as { version: number }).version;
    const bytes = api.content.files.get(`content/v${version}/activities.json`);
    const { records } = JSON.parse(new TextDecoder().decode(bytes)) as { records: Record<string, unknown>[] };
    expect(records[0]).toMatchObject(details);
    expect(records[0]).not.toHaveProperty('provider_draft');
  });
});

describe('provider contact (Q89)', () => {
  it('stays with Petra City: never in the content pack, and never in the listing text', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const driver = await approvedProvider(api, owner, 'transport');
    const inText = await sendNew(driver, { ...LISTING, price_unit: 'trip', description: 'Call 079 000 0000 to book.' });
    expect(inText.body?.fields).toEqual([{ field: 'description', message: 'contact_in_text' }]);

    const transfer = await create(driver, { ...LISTING, price_unit: 'trip' });
    // The dashboard still sees it all.
    expect((await owner.get(contentPath(transfer))).body?.record).toMatchObject({
      phone: '+000 00 000 0000',
      website: 'https://example.test',
    });
    const published = await owner.post(`${contentPath(transfer)}/publish`, { revision: transfer.revision });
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
    const stay = await create(p, { ...LISTING, ...INSIDE, price_unit: 'night', stay: STAY });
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
    const stay = await create(p, { ...LISTING, ...INSIDE, price_unit: 'night', stay: STAY });
    await send(p, 'POST', '/account/offers', {
      data: { listing_id: stay.id, title: 'Test offer', details: '', starts_on: '', ends_on: '2026-11-30' },
    });
    expect((await send(p, 'POST', '/account/delete', { password: 'visitor-pass-1' })).status).toBe(204);
    expect((await owner.get(contentPath(stay))).status).toBe(404);
    expect(await api.db('offers').count({ n: '*' }).first()).toMatchObject({ n: 0 });

    // Withdrawing an approval does the same.
    const driver = await approvedProvider(api, owner, 'transport', 'driver@example.test');
    const transfer = await create(driver, { ...LISTING, price_unit: 'trip' });
    await owner.post(`${contentPath(transfer)}/publish`, { revision: transfer.revision });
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
    const stay = await create(p, { ...LISTING, ...INSIDE, price_unit: 'night', stay: STAY });
    const unsent = await draft(p, { name: 'Test draft' });
    await send(p, 'POST', '/account/offers', {
      data: { listing_id: stay.id, title: 'Test offer', details: '', starts_on: '', ends_on: '2026-11-30' },
    });
    const list = await owner.get('/providers?status=approved');
    const id = (list.body?.items as { id: string }[])[0]!.id;
    const page = await owner.get(`/providers/${id}`);
    expect(page.body?.provider).toMatchObject({
      owned: { listings: 2, offers: 1 },
      items: {
        listings: expect.arrayContaining([
          // A short description: Needs work, even with its 3 photos (Q94).
          expect.objectContaining({ id: stay.id, title: 'Test Listing', state: 'waiting', quality: 'needs_work' }),
          // Not sent yet (B1).
          expect.objectContaining({ id: unsent.id, title: 'Test draft', state: 'draft' }),
        ]),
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
    // A category's page (E3) shows the same quality, and the first photo; Petra City's offers and records have none.
    expect((await owner.get('/content/places')).body?.items).toEqual([
      expect.objectContaining({ id: stay.id, quality: 'needs_work', photo_id: stay.photos[0]?.id }),
      expect.objectContaining({ id: unsent.id, quality: 'needs_work', photo_id: null }),
    ]);
    expect((await owner.get('/content/offers')).body?.items).toEqual([
      expect.objectContaining({ title: 'Test offer', quality: null, photo_id: null }),
    ]);
  });
});

describe('booking rules (C1, Q104–Q108)', () => {
  it('are needed to send a Things To Do or Tour Guides listing, are checked, and reach the app', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const base = { ...LISTING, kind: 'cooking' };
    // What the checks answer when a new experience is sent with these fields.
    const check = async (data: Record<string, unknown>) => {
      const made = await draft(host, { name: 'Test Listing', kind: 'cooking' });
      return sendListing(host, made, made.revision, data);
    };

    // A draft needs none of them (Finish later).
    const saved = await draft(host, base);
    expect(saved.listing).toMatchObject({ booking_timing: null, start_times: [], instant_confirm: false });

    // Sent without them: the meeting point's pin, each rule and the meeting point in words are asked.
    expect((await check(base)).body?.fields).toEqual([
      { field: 'lng', message: 'location_missing' },
      { field: 'booking_timing', message: 'choice_required' },
      { field: 'book_until_hours', message: 'number_required' },
      { field: 'meeting_point', message: 'text_required' },
      // The first version's own (Stage F5).
      { field: 'max_guests', message: 'number_required' },
      { field: 'places', message: 'number_required' },
    ]);
    // At set start times: at least one time. Any time in the opening hours: the hours.
    expect((await check({ ...base, ...TEST_BOOKING, start_times: [] })).body?.fields).toEqual([
      { field: 'start_times', message: 'times_needed' },
    ]);
    expect(
      (await check({ ...base, ...TEST_BOOKING, booking_timing: 'opening_hours', hours: null })).body?.fields,
    ).toEqual([{ field: 'hours', message: 'hours_needed' }]);
    // Times written as 18:30, and the limits approved on 2026-11-10 (0–72 hours, 1–99 guests).
    const outside = await check({
      ...base,
      ...TEST_BOOKING,
      start_times: ['6pm'],
      book_until_hours: 73,
      max_guests: 0,
    });
    expect(outside.body?.fields).toEqual([
      { field: 'start_times.0', message: 'time_invalid' },
      { field: 'book_until_hours', message: 'number_invalid' },
      { field: 'max_guests', message: 'number_invalid' },
    ]);
    // No phone number, link or email in the meeting point (Q89).
    const contact = await check({ ...base, ...TEST_BOOKING, meeting_point: 'Call 079 000 0000 to meet.' });
    expect(contact.body?.fields).toEqual([{ field: 'meeting_point', message: 'contact_in_text' }]);

    // Sent with them: kept as sent, start times in the order of the day, each once.
    const rules = { ...TEST_BOOKING, start_times: ['18:30', '10:00', '18:30'], instant_confirm: true };
    const made = await create(host, { ...base, ...rules });
    expect(made.listing).toMatchObject({ ...rules, start_times: ['10:00', '18:30'] });
    expect((await owner.get(contentPath(made))).body?.record).toMatchObject({
      booking_timing: 'start_times',
      start_times: ['10:00', '18:30'],
      book_until_hours: 2,
      max_guests: 10,
      instant_confirm: true,
      meeting_point: { en: 'Test meeting point.' },
    });

    // The dashboard keeps them when it saves the record, and checks them too.
    const detail = (await owner.get(contentPath(made))).body as { record: Record<string, unknown> };
    const { record } = detail;
    const keep = {
      title: record.title,
      kind: 'cooking',
      recommended: false,
      lng: record.lng,
      lat: record.lat,
      booking_timing: 'start_times',
      start_times: [],
      book_until_hours: 2,
      max_guests: 10,
      instant_confirm: true,
      meeting_point: { en: 'Test meeting point.' },
    };
    const noTimes = await owner.post(contentPath(made), { revision: record.revision, data: keep });
    expect(noTimes.body?.fields).toEqual([{ field: 'start_times', message: 'times_needed' }]);

    // Published: the app gets the rules with the listing.
    const published = await owner.post(`${contentPath(made)}/publish`, { revision: made.revision });
    const version = (published.body?.pack as { version: number }).version;
    const bytes = api.content.files.get(`content/v${version}/activities.json`);
    const { records } = JSON.parse(new TextDecoder().decode(bytes)) as { records: Record<string, unknown>[] };
    expect(records[0]).toMatchObject({
      booking_timing: 'start_times',
      start_times: ['10:00', '18:30'],
      book_until_hours: 2,
      max_guests: 10,
      instant_confirm: true,
      meeting_point: { en: 'Test meeting point.' },
    });

    // A restaurant takes no bookings yet (Q104): its listing is sent without any rule.
    const cook = await approvedProvider(api, owner, 'restaurant', 'cook@example.test');
    const restaurant = await create(cook, { ...LISTING, kind: null, price_fils: null, price_unit: null, ...INSIDE });
    expect(restaurant.listing).toMatchObject({ booking_timing: null, max_guests: null });
  });
});
