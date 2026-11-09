import { afterEach, describe, expect, it } from 'vitest';
import type { PackManifest, ProviderDetail, ProviderProfileView } from '@petra-city/shared';
import type { Browser, TestApi } from '../testing/api.ts';
import { setUpOwner, startApi, stopApis, testWebp, verifiedVisitor } from '../testing/api.ts';

afterEach(stopApis);

// Test values only: no real business, person, phone number or language.
interface Provider {
  auth: Record<string, string>;
  app: Browser;
  id: string;
}

async function approvedProvider(api: TestApi, owner: Browser, email = 'host@example.test'): Promise<Provider> {
  const app = api.browser();
  const { auth } = await verifiedVisitor(api, { name: 'Visitor Test', email, password: 'visitor-pass-1' });
  await app.send(
    'POST',
    '/account/provider',
    {
      category: 'experience',
      business_name: 'Test Business',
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
  await owner.post(`/providers/${item.id}/approve`, { submitted_at: item.submitted_at });
  return { app, auth, id: item.id };
}

const send = (p: Provider, method: 'GET' | 'POST', path: string, body?: unknown) =>
  p.app.send(method, path, body, p.auth);
const view = (body: unknown) => body as ProviderProfileView;

async function photo(p: Provider, slot: 'logo' | 'cover', seed: number): Promise<ProviderProfileView> {
  const res = await fetch(`${p.app.base}/api/account/provider/profile/photos/${slot}?width=800&height=600`, {
    method: 'POST',
    headers: { 'content-type': 'image/webp', ...p.auth },
    body: testWebp(seed),
  });
  expect(res.status).toBe(201);
  return (await res.json()) as ProviderProfileView;
}

const PROFILE = { display_name: 'Test Host', about: 'Test about the business.', languages: ['test_language_a'] };

/** The owner adds a test option to the Languages list (it starts empty). */
async function languageOption(owner: Browser) {
  expect((await owner.post('/options', { list: 'language', label: 'Test language A' })).status).toBe(201);
}

const detailOf = async (owner: Browser, p: Provider) =>
  ((await owner.get(`/providers/${p.id}`)).body as { provider: ProviderDetail }).provider;
const json = (bytes: Uint8Array | undefined) => JSON.parse(new TextDecoder().decode(bytes)) as unknown;
function hostsOf(api: TestApi) {
  const manifest = json(api.content.files.get('content/manifest.json')) as PackManifest;
  const entry = manifest.files.find((f) => f.name === 'hosts')!;
  const file = json(api.content.files.get(entry.url.slice(entry.url.indexOf('content/')))) as {
    records: Record<string, unknown>[];
  };
  return { records: file.records, media: manifest.media.map((m) => m.id) };
}

describe('the business profile (B3, Q95)', () => {
  it('is written by the provider, sent for review, and published by the owner', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    await languageOption(owner);
    const p = await approvedProvider(api, owner);

    // Not started: the name to start from is the business name.
    expect(view((await send(p, 'GET', '/account/provider/profile')).body)).toMatchObject({
      category: 'experience',
      state: 'none',
      live: false,
      revision: 0,
      profile: { display_name: 'Test Business', about: '', languages: [] },
      logo: null,
      cover: null,
    });

    // Saved while written: only the name is needed.
    const saved = await send(p, 'POST', '/account/provider/profile', {
      revision: 0,
      data: { display_name: 'Test Host', about: '', languages: [] },
    });
    expect(view(saved.body)).toMatchObject({ state: 'draft', revision: 1, profile: { display_name: 'Test Host' } });

    // Sending checks it: an about, no phone number, link or email (Q89), and languages from the list.
    const sendIt = (revision: number, data: unknown) =>
      send(p, 'POST', '/account/provider/profile', { revision, data, send: true });
    expect((await sendIt(1, { ...PROFILE, about: '' })).body?.fields).toEqual([
      { field: 'about', message: 'text_required' },
    ]);
    expect((await sendIt(1, { ...PROFILE, about: 'Call 079 000 0000.' })).body?.fields).toEqual([
      { field: 'about', message: 'contact_in_text' },
    ]);
    expect((await sendIt(1, { ...PROFILE, languages: ['test_other'] })).body?.fields).toEqual([
      { field: 'languages', message: 'choice_required' },
    ]);

    // Their logo and cover, which they can see.
    await photo(p, 'logo', 1);
    const withPhotos = await photo(p, 'cover', 2);
    expect(withPhotos).toMatchObject({ state: 'draft', revision: 3, logo: { width: 800 }, cover: { width: 800 } });
    expect((await fetch(`${p.app.base}/api${withPhotos.logo!.url}`, { headers: p.auth })).status).toBe(200);

    const sent = await sendIt(3, PROFILE);
    expect(view(sent.body)).toMatchObject({ state: 'waiting', review_note: null, revision: 4 });
    // Saving nothing new while it waits leaves it waiting.
    expect(view((await sendIt(4, PROFILE)).body)).toMatchObject({ state: 'waiting', revision: 4 });

    // The dashboard: counted, and shown on the provider's page.
    const list = (await owner.get('/providers?status=approved')).body as {
      items: { profile_waiting: boolean }[];
      profiles: number;
    };
    expect(list).toMatchObject({ profiles: 1, items: [{ profile_waiting: true }] });
    const detail = await detailOf(owner, p);
    expect(detail.profile).toMatchObject({
      state: 'waiting',
      revision: 4,
      current: { display_name: 'Test Host', about: 'Test about the business.', languages: ['test_language_a'] },
      live: null,
      problems: [],
    });

    // Published: live, the provider is told, and the app gets it with its photos.
    const published = await owner.post(`/providers/${p.id}/profile/publish`, { revision: 4 });
    expect(published.status).toBe(200);
    expect((published.body as { provider: ProviderDetail }).provider.profile).toMatchObject({ state: 'live' });
    expect(api.mails.at(-1)).toMatchObject({ subject: 'Your Petra City business profile is live' });
    expect(view((await send(p, 'GET', '/account/provider/profile')).body)).toMatchObject({ state: 'live', live: true });
    const { records, media } = hostsOf(api);
    expect(records).toEqual([
      {
        id: p.id,
        category: 'experience',
        name: 'Test Host',
        about: { en: 'Test about the business.' },
        languages: ['test_language_a'],
        logo: withPhotos.logo!.id,
        cover: withPhotos.cover!.id,
      },
    ]);
    expect(media).toEqual(expect.arrayContaining([withPhotos.logo!.id, withPhotos.cover!.id]));
    expect(
      await api.db('audit_log').whereIn('action', ['profile.send', 'profile.publish']).count({ n: '*' }).first(),
    ).toMatchObject({ n: 2 });
  });

  it('keeps the approved profile in the app while a change waits, and can be sent back with a reason', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    await languageOption(owner);
    const p = await approvedProvider(api, owner);
    await send(p, 'POST', '/account/provider/profile', { revision: 0, data: PROFILE, send: true });
    await owner.post(`/providers/${p.id}/profile/publish`, { revision: 1 });

    const changed = await send(p, 'POST', '/account/provider/profile', {
      revision: 2,
      data: { ...PROFILE, about: 'Test about, changed.' },
      send: true,
    });
    expect(view(changed.body)).toMatchObject({ state: 'change_waiting', live: true, revision: 3 });
    expect(hostsOf(api).records[0]).toMatchObject({ about: { en: 'Test about the business.' } });
    expect((await detailOf(owner, p)).profile).toMatchObject({
      current: { about: 'Test about, changed.' },
      live: { about: 'Test about the business.' },
    });

    // An old revision, or no reason, is refused; with a reason, the provider sees it and is told by email.
    expect((await owner.post(`/providers/${p.id}/profile/send_back`, { revision: 2, note: 'Test.' })).status).toBe(409);
    expect((await owner.post(`/providers/${p.id}/profile/send_back`, { revision: 3 })).status).toBe(400);
    const back = await owner.post(`/providers/${p.id}/profile/send_back`, { revision: 3, note: 'Test reason.' });
    expect(back.status).toBe(200);
    expect(api.mails.at(-1)).toMatchObject({
      subject: 'Your Petra City business profile needs a change',
      text: expect.stringContaining('What to change: Test reason.'),
    });
    expect(view((await send(p, 'GET', '/account/provider/profile')).body)).toMatchObject({
      state: 'sent_back',
      review_note: 'Test reason.',
      live: true,
    });
    // Nothing waits now: nothing to publish.
    expect((await owner.post(`/providers/${p.id}/profile/publish`, { revision: 4 })).body).toMatchObject({
      error: 'not_allowed_now',
    });
  });

  it('keeps a replaced photo while the approved copy shows it, and deletes it once replaced there too', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    await languageOption(owner);
    const p = await approvedProvider(api, owner);
    const first = await photo(p, 'logo', 1);
    await send(p, 'POST', '/account/provider/profile', { revision: 1, data: PROFILE, send: true });
    await owner.post(`/providers/${p.id}/profile/publish`, { revision: 2 });
    const oldLogo = first.logo!.id;

    const replaced = await photo(p, 'logo', 2);
    expect(replaced).toMatchObject({ state: 'draft', live: true });
    expect(await api.db('media').where({ id: oldLogo }).first('id')).toBeTruthy();
    await send(p, 'POST', '/account/provider/profile', { revision: replaced.revision, data: PROFILE, send: true });
    await owner.post(`/providers/${p.id}/profile/publish`, { revision: replaced.revision + 1 });
    expect(await api.db('media').where({ id: oldLogo }).first('id')).toBeUndefined();
    expect(hostsOf(api).records[0]).toMatchObject({ logo: replaced.logo!.id });

    // Removing the cover that was never added: nothing to remove.
    expect((await send(p, 'POST', '/account/provider/profile/photos/cover/remove', {})).status).toBe(404);
    expect((await send(p, 'POST', '/account/provider/profile/photos/banner/remove', {})).status).toBe(404);
  });

  it('goes with the approval or the account, with its photos', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    await languageOption(owner);
    const p = await approvedProvider(api, owner);
    const logo = (await photo(p, 'logo', 1)).logo!.id;
    await send(p, 'POST', '/account/provider/profile', { revision: 1, data: PROFILE, send: true });
    await owner.post(`/providers/${p.id}/profile/publish`, { revision: 2 });

    const detail = await detailOf(owner, p);
    const withdrawn = await owner.post(`/providers/${p.id}/reject`, {
      submitted_at: detail.submitted_at,
      note: 'Test reason.',
    });
    expect(withdrawn.status).toBe(200);
    expect((withdrawn.body as { provider: ProviderDetail }).provider.profile).toBeNull();
    expect(await api.db('media').where({ id: logo }).first('id')).toBeUndefined();
    expect(hostsOf(api).records).toEqual([]);

    // A provider deleting their account takes their profile photos with it.
    const other = await approvedProvider(api, owner, 'other@example.test');
    const otherLogo = (await photo(other, 'logo', 3)).logo!.id;
    expect((await send(other, 'POST', '/account/delete', { password: 'visitor-pass-1' })).status).toBe(204);
    expect(await api.db('media').where({ id: otherLogo }).first('id')).toBeUndefined();
  });

  it('is only for an approved provider', async () => {
    const api = await startApi();
    await setUpOwner(api);
    const { auth } = await verifiedVisitor(api);
    const app = api.browser();
    expect((await app.send('GET', '/account/provider/profile', undefined, auth)).status).toBe(403);
    expect((await app.send('POST', '/account/provider/profile', { revision: 0, data: PROFILE }, auth)).status).toBe(
      403,
    );
  });
});
