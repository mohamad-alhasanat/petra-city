import { afterEach, describe, expect, it } from 'vitest';
import type {
  NotificationsView,
  OptionLists,
  OptionSuggestionView,
  OptionView,
  ProviderCategory,
  ProviderListing,
  ProviderListings,
} from '@petra-city/shared';
import type { Browser, TestApi } from '../testing/api.ts';
import { addEditor, checkDocumentFor, setUpOwner, startApi, stopApis, verifiedVisitor } from '../testing/api.ts';

afterEach(stopApis);

// Test options and listings only (Part 4: providers' own options, Q143 A).

interface Provider {
  auth: Record<string, string>;
  app: Browser;
}

/** A visitor who applied in this category and whom the owner approved. */
async function approvedProvider(
  api: TestApi,
  owner: Browser,
  category: ProviderCategory,
  email: string,
): Promise<Provider> {
  const app = api.browser();
  const { auth } = await verifiedVisitor(api, { name: 'Visitor Test', email, password: 'visitor-pass-1' });
  const applied = await app.send(
    'POST',
    '/account/provider',
    {
      category,
      business_name: `Test ${category} ${email.split('@')[0]}`,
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
  return { app, auth };
}

const send = (p: Provider, method: 'GET' | 'POST', path: string, body?: unknown) =>
  p.app.send(method, path, body, p.auth);

const listOf = (body: unknown, list: keyof OptionLists) =>
  ((body as { lists: OptionLists }).lists[list] ?? []) as OptionView[];

const suggest = (p: Provider, list: string, label: string) => send(p, 'POST', '/account/options', { list, label });

async function draft(p: Provider, data: Record<string, unknown>): Promise<ProviderListing> {
  const res = await send(p, 'POST', '/account/listings', { data });
  expect(res.status).toBe(201);
  return res.body as unknown as ProviderListing;
}

async function suggestions(owner: Browser): Promise<OptionSuggestionView[]> {
  const res = await owner.get('/options/suggestions');
  expect(res.status).toBe(200);
  return res.body?.suggestions as OptionSuggestionView[];
}

const inbox = async (p: Provider) =>
  (await send(p, 'GET', '/account/notifications')).body as unknown as NotificationsView;

describe("providers' own options (Part 4, Q143 A)", () => {
  it('go on the provider’s listing at once, wait for the owner, and reach every provider once approved', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { editor } = await addEditor(api, owner);
    const p = await approvedProvider(api, owner, 'restaurant', 'first@example.test');
    const other = await approvedProvider(api, owner, 'restaurant', 'second@example.test');

    // Their category's types, what is included and the languages only; never price units.
    expect((await suggest(p, 'activity_kind', 'Test kind')).body?.error).toBe('not_allowed_now');
    expect((await suggest(p, 'price_unit', 'Test unit')).body?.error).toBe('not_allowed_now');
    // No phone numbers, links or emails (Q89).
    expect((await suggest(p, 'restaurant_type', 'Call +000 00 000 0000')).body?.fields).toEqual([
      { field: 'label', message: 'contact_in_text' },
    ]);
    // Words of an option the list already has: that one, nothing new.
    await owner.post('/options', { list: 'restaurant_type', label: 'Test Grill' });
    const same = await suggest(p, 'restaurant_type', '  test   grill ');
    expect(same.status).toBe(200);
    expect(same.body?.option).toMatchObject({ value: 'test_grill', waiting: false });

    const made = await suggest(p, 'restaurant_type', 'Test Vegan Kitchen');
    expect(made.status).toBe(201);
    const option = made.body?.option as OptionView;
    expect(option).toMatchObject({ value: 'test_vegan_kitchen', label: 'Test Vegan Kitchen', waiting: true });
    // The provider can choose it; another provider cannot see it or use it.
    expect(listOf(made.body, 'restaurant_type').map((o) => o.value)).toEqual(['test_grill', 'test_vegan_kitchen']);
    const theirs = await send(other, 'GET', '/account/options');
    expect(listOf(theirs.body, 'restaurant_type').map((o) => o.value)).toEqual(['test_grill']);
    const refused = await send(other, 'POST', '/account/listings', {
      data: { name: 'Test Other', kind: 'test_vegan_kitchen' },
    });
    expect(refused.body?.fields).toEqual([{ field: 'kind', message: 'choice_required' }]);
    const listing = await draft(p, { name: 'Test Kitchen', kind: 'test_vegan_kitchen' });
    expect(listing.listing.kind).toBe('test_vegan_kitchen');

    // The owner sees it waiting, with who typed it and where it is used; an editor does not.
    expect((await editor.get('/options/suggestions')).status).toBe(403);
    const waiting = await suggestions(owner);
    expect(waiting).toEqual([
      expect.objectContaining({
        id: option.id,
        list: 'restaurant_type',
        label: 'Test Vegan Kitchen',
        provider: expect.objectContaining({ name: 'Test restaurant first' }),
        listings: [{ type: 'places', id: listing.id, name: 'Test Kitchen' }],
      }),
    ]);
    expect(listOf((await owner.get('/options')).body, 'restaurant_type').at(-1)).toMatchObject({ waiting: true });

    // Rename and approve: every provider can choose it now, and the provider is told.
    const approved = await owner.post(`/options/${option.id}/approve`, {
      updated_at: waiting[0]!.updated_at,
      label: 'Test Vegan Restaurant',
    });
    expect(approved.status).toBe(200);
    expect(approved.body?.suggestions).toEqual([]);
    expect(listOf(approved.body, 'restaurant_type').at(-1)).toMatchObject({
      value: 'test_vegan_kitchen',
      label: 'Test Vegan Restaurant',
      waiting: false,
    });
    expect(listOf((await send(other, 'GET', '/account/options')).body, 'restaurant_type').at(-1)?.label).toBe(
      'Test Vegan Restaurant',
    );
    expect((await inbox(p)).items[0]).toMatchObject({
      kind: 'option_renamed',
      subject: 'Test Vegan Kitchen',
      note: 'Test Vegan Restaurant',
      target_type: 'places',
      target_id: listing.id,
    });
    // Approving twice, or an old version, is refused.
    expect(
      (await owner.post(`/options/${option.id}/approve`, { updated_at: waiting[0]!.updated_at })).body?.error,
    ).toBe('not_allowed_now');
  });

  it('can be swapped for one of the owner’s, on the listing and in its published copy', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    await owner.post('/options', { list: 'included_item', label: 'Test tea' });
    const henna = (await suggest(host, 'included_item', 'Test henna')).body?.option as OptionView;
    const language = (await suggest(host, 'language', 'Test language')).body?.option as OptionView;
    expect([henna.waiting, language.waiting]).toEqual([true, true]);
    const listing = await draft(host, {
      name: 'Test Evening',
      kind: 'cooking',
      included: [henna.value, 'test_tea'],
      languages: [language.value],
    });

    const waiting = await suggestions(owner);
    expect(waiting.map((s) => s.label)).toEqual(['Test henna', 'Test language']);
    const tea = listOf((await owner.get('/options')).body, 'included_item').find((o) => o.value === 'test_tea')!;
    // Only one of the owner's options of the same list.
    expect(
      (await owner.post(`/options/${henna.id}/swap`, { updated_at: waiting[0]!.updated_at, to: language.id })).body
        ?.fields,
    ).toEqual([{ field: 'to', message: 'choice_required' }]);
    const swapped = await owner.post(`/options/${henna.id}/swap`, { updated_at: waiting[0]!.updated_at, to: tea.id });
    expect(swapped.status).toBe(200);
    expect((swapped.body?.suggestions as OptionSuggestionView[]).map((s) => s.label)).toEqual(['Test language']);
    expect(listOf(swapped.body, 'included_item').map((o) => o.value)).toEqual(['test_tea']);

    // The listing holds the owner's option once, with a new revision; the provider is told.
    const mine = (await send(host, 'GET', '/account/listings')).body as unknown as ProviderListings;
    const now = mine.listings.find((l) => l.id === listing.id)!;
    expect(now.listing.included).toEqual(['test_tea']);
    expect(now.revision).toBe(listing.revision + 1);
    expect((await inbox(host)).items[0]).toMatchObject({
      kind: 'option_swapped',
      subject: 'Test henna',
      note: 'Test tea',
      target_type: 'activities',
      target_id: listing.id,
    });
  });

  it('go when no listing of the provider uses them any more (Q90)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const p = await approvedProvider(api, owner, 'restaurant', 'first@example.test');
    const first = (await suggest(p, 'restaurant_type', 'Test First Type')).body?.option as OptionView;
    const second = (await suggest(p, 'restaurant_type', 'Test Second Type')).body?.option as OptionView;
    // A new listing uses the first; the second, chosen by none, goes with the save.
    let listing = await draft(p, { name: 'Test Kitchen', kind: first.value });
    expect((await suggestions(owner)).map((s) => s.label)).toEqual(['Test First Type']);

    // Chosen again, then left for another: it goes too.
    const again = (await suggest(p, 'restaurant_type', 'Test Second Type')).body?.option as OptionView;
    expect(again.id).not.toBe(second.id);
    const saved = await send(p, 'POST', `/account/listings/${listing.type}/${listing.id}`, {
      revision: listing.revision,
      data: { name: 'Test Kitchen', kind: again.value },
    });
    expect(saved.status).toBe(200);
    listing = saved.body as unknown as ProviderListing;
    expect((await suggestions(owner)).map((s) => s.label)).toEqual(['Test Second Type']);

    // The listing deleted from the dashboard takes it with it.
    const record = await owner.get(`/content/places/${listing.id}`);
    const revision = (record.body as { record: { revision: number } }).record.revision;
    expect((await owner.post(`/content/places/${listing.id}/delete`, { revision })).status).toBe(200);
    expect(await suggestions(owner)).toEqual([]);
  });
});
