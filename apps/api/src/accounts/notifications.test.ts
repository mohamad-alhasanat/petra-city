import { afterEach, describe, expect, it } from 'vitest';
import type {
  NotificationsView,
  ProviderCategory,
  ProviderListing,
  ProviderUpdateMessage,
  ProviderUpdatesView,
} from '@petra-city/shared';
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
interface Provider {
  auth: Record<string, string>;
  app: Browser;
  id: string;
  email: string;
}

async function approvedProvider(
  api: TestApi,
  owner: Browser,
  category: ProviderCategory,
  email: string,
): Promise<Provider> {
  const app = api.browser();
  const { auth } = await verifiedVisitor(api, { name: 'Visitor Test', email, password: 'visitor-pass-1' });
  await app.send(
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
  const items = (await owner.get('/providers')).body?.items as {
    id: string;
    submitted_at: string;
    account_email: string;
  }[];
  const item = items.find((i) => i.account_email === email)!;
  await checkDocumentFor(api.db, item.id);
  await owner.post(`/providers/${item.id}/approve`, { submitted_at: item.submitted_at });
  // Their phone for visitors (C4, Q263): a bookable listing is sent only with one.
  await api.db('providers').where({ id: item.id }).update({ visitor_phone: '+447700900456' });
  return { app, auth, id: item.id, email };
}

const send = (p: Provider, method: 'GET' | 'POST', path: string, body?: unknown) =>
  p.app.send(method, path, body, p.auth);
const inbox = async (p: Provider) =>
  (await send(p, 'GET', '/account/notifications')).body as unknown as NotificationsView;

const LISTING = {
  name: 'Test Listing',
  description: 'Test description.',
  phone: '+000 00 000 0000',
  price_fils: 12500,
  price_unit: 'person',
  kind: 'cooking',
  // How long: needed to send and publish (Q292).
  duration_min: 90,
  ...TEST_BOOKING,
};

/** A listing written, given its 3 photos and sent for review. */
async function sentListing(p: Provider): Promise<ProviderListing> {
  let made = (await send(p, 'POST', '/account/listings', { data: LISTING })).body as unknown as ProviderListing;
  for (const seed of [1, 2, 3]) {
    const res = await fetch(`${p.app.base}/api/account/listings/${made.type}/${made.id}/photos?width=800&height=600`, {
      method: 'POST',
      headers: { 'content-type': 'image/webp', ...p.auth },
      body: testWebp(seed),
    });
    made = (await res.json()) as ProviderListing;
  }
  return (
    await send(p, 'POST', `/account/listings/${made.type}/${made.id}`, {
      revision: made.revision,
      data: LISTING,
      send: true,
    })
  ).body as unknown as ProviderListing;
}

describe('the inbox (B4, Q98)', () => {
  it('gets every decision on the application, the listings and the profile, newest first, and can be read', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const p = await approvedProvider(api, owner, 'experience', 'host@example.test');
    expect((await inbox(p)).items).toMatchObject([
      { kind: 'application_approved', subject: 'Test experience', target_type: 'application', read: false },
    ]);

    // A listing sent back with a reason, then published.
    const listing = await sentListing(p);
    await owner.post(`/content/activities/${listing.id}/send_back`, {
      revision: listing.revision,
      note: 'Test reason.',
    });
    const again = (
      await send(p, 'POST', `/account/listings/activities/${listing.id}`, {
        revision: listing.revision + 1,
        data: LISTING,
        send: true,
      })
    ).body as unknown as ProviderListing;
    await owner.post(`/content/activities/${listing.id}/publish`, { revision: again.revision });

    // The business profile published.
    await send(p, 'POST', '/account/provider/profile', {
      revision: 0,
      data: { display_name: 'Test Host', about: 'Test about.', languages: [] },
      send: true,
    });
    await owner.post(`/providers/${p.id}/profile/publish`, { revision: 1 });

    // The clock does not move in these tests: the newest is the last one made.
    const view = await inbox(p);
    expect(view.unread).toBe(4);
    expect(view.items).toMatchObject([
      { kind: 'profile_live', subject: 'Test Host', target_type: 'profile' },
      { kind: 'listing_live', subject: 'Test Listing', target_type: 'activities', target_id: listing.id },
      { kind: 'listing_sent_back', note: 'Test reason.', target_type: 'activities', target_id: listing.id },
      { kind: 'application_approved' },
    ]);

    // Read one, then all; another account sees and reads none of them.
    const other = await approvedProvider(api, owner, 'experience', 'other@example.test');
    expect((await send(other, 'POST', '/account/notifications/read', { ids: [view.items[0]!.id] })).body).toMatchObject(
      { unread: 1 },
    );
    expect((await inbox(p)).unread).toBe(4);
    expect((await send(p, 'POST', '/account/notifications/read', { ids: [view.items[0]!.id] })).body).toEqual({
      unread: 3,
    });
    expect((await send(p, 'POST', '/account/notifications/read', {})).body).toEqual({ unread: 0 });
    expect((await inbox(p)).items.every((n) => n.read)).toBe(true);
    expect((await inbox(other)).items.map((n) => n.kind)).toEqual(['application_approved']);
  });

  it('tells a refused applicant and a provider whose approval is withdrawn, and goes with the account', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const p = await approvedProvider(api, owner, 'transport', 'driver@example.test');
    const detail = (await owner.get(`/providers/${p.id}`)).body?.provider as { submitted_at: string };
    await owner.post(`/providers/${p.id}/reject`, { submitted_at: detail.submitted_at, note: 'Test reason.' });
    expect((await inbox(p)).items[0]).toMatchObject({
      kind: 'approval_withdrawn',
      note: 'Test reason.',
      target_type: 'application',
    });

    expect((await send(p, 'POST', '/account/delete', { password: 'visitor-pass-1' })).status).toBe(204);
    expect(await api.db('account_notifications').count({ n: '*' }).first()).toMatchObject({ n: 0 });
  });
});

describe('Provider updates (B4, Q100)', () => {
  it('reach the chosen providers in the app and by email, and count who has seen them', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const food = await approvedProvider(api, owner, 'restaurant', 'food@example.test');

    expect((await owner.get('/provider-updates')).body).toMatchObject({
      items: [],
      providers: { experience: 1, restaurant: 1, transport: 0 },
    });
    // Something to say, and someone to say it to.
    expect((await owner.post('/provider-updates', { title: ' ', message: 'Test.' })).status).toBe(400);
    expect(
      (await owner.post('/provider-updates', { title: 'Test', message: 'Test.', audience: ['transport'] })).body
        ?.fields,
    ).toEqual([{ field: 'audience', message: 'no_recipients' }]);

    const sent = await owner.post('/provider-updates', {
      title: 'Test update',
      message: 'Test message for the providers.',
      audience: ['experience'],
    });
    expect(sent.status).toBe(201);
    const update = (sent.body as unknown as ProviderUpdatesView).items[0]!;
    expect(update).toMatchObject({
      title: 'Test update',
      audience: ['experience'],
      recipients: 1,
      seen: 0,
      created_by_name: 'Owner Test',
    });
    expect(api.mails.at(-1)).toMatchObject({
      to: 'host@example.test',
      subject: 'Petra City: Test update',
      text: expect.stringContaining('Test message for the providers.'),
    });

    // In the chosen provider's inbox only, and readable by them only.
    const theirs = (await inbox(host)).items[0]!;
    expect(theirs).toMatchObject({
      kind: 'update',
      subject: 'Test update',
      note: 'Test message for the providers.',
      target_type: 'update',
      target_id: update.id,
    });
    expect((await inbox(food)).items.some((n) => n.kind === 'update')).toBe(false);
    const message = (await send(host, 'GET', `/account/updates/${update.id}`)).body as unknown as ProviderUpdateMessage;
    expect(message).toMatchObject({ id: update.id, title: 'Test update', message: 'Test message for the providers.' });
    expect((await send(food, 'GET', `/account/updates/${update.id}`)).status).toBe(404);

    // Seen once the provider reads it.
    await send(host, 'POST', '/account/notifications/read', { ids: [theirs.id] });
    expect(((await owner.get('/provider-updates')).body as unknown as ProviderUpdatesView).items[0]).toMatchObject({
      seen: 1,
    });

    // No category chosen: every approved provider.
    const all = await owner.post('/provider-updates', { title: 'Test for all', message: 'Test.', audience: [] });
    expect((all.body as unknown as ProviderUpdatesView).items[0]).toMatchObject({ audience: [], recipients: 2 });

    // The owner only: an editor neither sees nor sends them.
    const { editor } = await addEditor(api, owner);
    expect((await editor.get('/provider-updates')).status).toBe(403);
    expect((await editor.post('/provider-updates', { title: 'Test', message: 'Test.' })).status).toBe(403);
  });
});
