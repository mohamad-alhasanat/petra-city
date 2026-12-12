import { afterEach, describe, expect, it } from 'vitest';
import { addDays } from '@petra-city/shared';
import type { PackManifest, ProviderCategory, ProviderDetail, ProviderListing } from '@petra-city/shared';
import type { Browser, TestApi } from '../testing/api.ts';
import {
  TEST_BOOKING,
  checkDocumentFor,
  setUpOwner,
  startApi,
  stopApis,
  testWebp,
  verifiedVisitor,
} from '../testing/api.ts';

afterEach(stopApis);

// Test values only: no real business, place, price or phone number. The test clock is 2026-11-03 in Petra.
const TODAY = '2026-11-03';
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

interface Provider {
  auth: Record<string, string>;
  app: Browser;
}

async function approvedProvider(api: TestApi, owner: Browser, category: ProviderCategory, email: string) {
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
  return { app, auth } satisfies Provider;
}

const send = (p: Provider, method: 'GET' | 'POST', path: string, body?: unknown) =>
  p.app.send(method, path, body, p.auth);

/** A listing written, given its 3 photos and sent; published by the owner when `publish`. */
async function listing(p: Provider, owner: Browser, data: Record<string, unknown>, publish: boolean) {
  let made = (await send(p, 'POST', '/account/listings', { data })).body as unknown as ProviderListing;
  for (const seed of [1, 2, 3]) {
    const res = await fetch(`${p.app.base}/api/account/listings/${made.type}/${made.id}/photos?width=800&height=600`, {
      method: 'POST',
      headers: { 'content-type': 'image/webp', ...p.auth },
      body: testWebp(seed),
    });
    made = (await res.json()) as ProviderListing;
  }
  const sent = (
    await send(p, 'POST', `/account/listings/${made.type}/${made.id}`, {
      revision: made.revision,
      data,
      send: true,
    })
  ).body as unknown as ProviderListing;
  if (!publish) return sent;
  const published = await owner.post(`/content/${sent.type}/${sent.id}/publish`, { revision: sent.revision });
  expect(published.status).toBe(200);
  return sent;
}

const path = (l: ProviderListing) => `/account/listings/${l.type}/${l.id}/availability`;
const json = (bytes: Uint8Array | undefined) => JSON.parse(new TextDecoder().decode(bytes)) as unknown;
const manifestOf = (api: TestApi) => json(api.content.files.get('content/manifest.json')) as PackManifest;
/** The calendar file the manifest points to, by its key in the public store. */
function calendarOf(api: TestApi) {
  const entry = manifestOf(api).files.find((f) => f.name === 'availability');
  if (!entry) return null;
  const key = entry.url.slice(entry.url.indexOf('content/'));
  return { key, file: json(api.content.files.get(key)) as { records: Record<string, unknown>[] } };
}

describe('the calendar (B2, Q93)', () => {
  it('is set by the provider on their own listings, from today to a year ahead', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const made = await listing(host, owner, LISTING, true);

    expect((await send(host, 'GET', path(made))).body).toEqual({ days: [] });
    const day = addDays(TODAY, 2);
    const set = await send(host, 'POST', path(made), { day, status: 'sold_out' });
    expect(set).toMatchObject({ status: 200, body: { days: [{ day, status: 'sold_out' }] } });
    // Another state for the same day replaces it; today and a year ahead can be set, not the day before or after.
    await send(host, 'POST', path(made), { day, status: 'not_operating' });
    expect((await send(host, 'POST', path(made), { day: TODAY, status: 'sold_out' })).status).toBe(200);
    expect((await send(host, 'POST', path(made), { day: addDays(TODAY, 365), status: 'sold_out' })).status).toBe(200);
    for (const outside of [addDays(TODAY, -1), addDays(TODAY, 366)]) {
      expect((await send(host, 'POST', path(made), { day: outside, status: 'sold_out' })).body).toMatchObject({
        error: 'invalid_request',
        fields: [{ field: 'day', message: 'day_out_of_range' }],
      });
    }
    expect((await send(host, 'POST', path(made), { day: '2026-02-30', status: 'sold_out' })).status).toBe(400);
    expect((await send(host, 'POST', path(made), { day, status: 'closed' })).status).toBe(400);
    expect((await send(host, 'GET', path(made))).body).toEqual({
      days: [
        { day: TODAY, status: 'sold_out' },
        { day, status: 'not_operating' },
        { day: addDays(TODAY, 365), status: 'sold_out' },
      ],
    });

    // Available again: the day is no longer marked.
    await send(host, 'POST', path(made), { day, status: 'available' });
    expect(((await send(host, 'GET', path(made))).body?.days as unknown[]).length).toBe(2);

    // On their page in the dashboard (E4): the marked days from today, in order, with the listing's name.
    const approved = (await owner.get('/providers?status=approved')).body?.items as { id: string }[];
    const page = (await owner.get(`/providers/${approved[0]!.id}`)).body?.provider as unknown as ProviderDetail;
    const marked = { type: made.type, listing_id: made.id, listing_name: made.listing.name };
    expect(page.closed_days).toEqual([
      { day: TODAY, status: 'sold_out', ...marked },
      { day: addDays(TODAY, 365), status: 'sold_out', ...marked },
    ]);

    // In the change log as the provider's.
    expect(await api.db('audit_log').where({ action: 'listing.calendar' }).count({ n: '*' }).first()).toMatchObject({
      n: 5,
    });

    // Never another provider's listing, and only an approved provider.
    const other = await approvedProvider(api, owner, 'experience', 'other@example.test');
    expect((await send(other, 'GET', path(made))).status).toBe(404);
    expect((await send(other, 'POST', path(made), { day, status: 'sold_out' })).status).toBe(404);
    const { auth } = await verifiedVisitor(api, {
      name: 'Visitor Test',
      email: 'v@example.test',
      password: 'pass-12345',
    });
    expect((await api.browser().send('GET', path(made), undefined, auth)).status).toBe(403);
  });

  it('is not for restaurants', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const restaurant = await approvedProvider(api, owner, 'restaurant', 'food@example.test');
    const made = await listing(restaurant, owner, { ...LISTING, kind: null, lng: 35.44, lat: 30.32 }, false);
    expect((await send(restaurant, 'POST', path(made), { day: TODAY, status: 'sold_out' })).status).toBe(403);
  });

  it('can set a day for all the provider’s listings at once', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const first = await listing(host, owner, LISTING, true);
    const second = await listing(host, owner, { ...LISTING, name: 'Test Listing 2' }, false);
    const day = addDays(TODAY, 7);

    await send(host, 'POST', path(first), { day, status: 'not_operating', all: true });
    expect((await send(host, 'GET', path(second))).body).toEqual({ days: [{ day, status: 'not_operating' }] });
    await send(host, 'POST', path(second), { day, status: 'available', all: true });
    expect((await send(host, 'GET', path(first))).body).toEqual({ days: [] });
  });

  it('reaches the app at once in the calendar file, without a new version, for listings in the app only', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const live = await listing(host, owner, LISTING, true);
    const unsent = await listing(host, owner, { ...LISTING, name: 'Test Listing 2' }, false);
    const before = manifestOf(api);
    const versions = await api.db('content_versions').count({ n: '*' }).first();
    expect(calendarOf(api)?.file.records).toEqual([]);

    const day = addDays(TODAY, 1);
    await send(host, 'POST', path(live), { day, status: 'sold_out' });
    await send(host, 'POST', path(unsent), { day, status: 'sold_out' });
    const after = manifestOf(api);
    expect(after.version).toBe(before.version);
    expect(await api.db('content_versions').count({ n: '*' }).first()).toEqual(versions);
    const calendar = calendarOf(api)!;
    expect(calendar.key).toMatch(new RegExp(`^content/v${before.version}/availability-[0-9a-f]{16}\\.json$`));
    // Only the listing in the app (the other one waits for review).
    expect(calendar.file.records).toEqual([
      { id: `activities:${live.id}`, type: 'activities', listing_id: live.id, days: { [day]: 'sold_out' } },
    ]);
    // The other files stay as they were; the version's record holds the manifest phones are given.
    expect(after.files.filter((f) => f.name !== 'availability')).toEqual(
      before.files.filter((f) => f.name !== 'availability'),
    );
    const stored = (await api.db('content_versions').where({ n: after.version }).first('manifest')) as {
      manifest: string;
    };
    expect(JSON.parse(stored.manifest)).toEqual(after);

    // A day that is over is left out of the next file; a new version carries the days too.
    api.advance(2 * 24 * 60 * 60 * 1000);
    const detail = (await owner.get(`/content/activities/${unsent.id}`)).body as { record: { revision: number } };
    const published = await owner.post(`/content/activities/${unsent.id}/publish`, {
      revision: detail.record.revision,
    });
    expect(published.status).toBe(200);
    expect(manifestOf(api).version).toBe(before.version + 1);
    expect(calendarOf(api)?.file.records).toEqual([]);
    await send(host, 'POST', path(unsent), { day: addDays(TODAY, 5), status: 'not_operating' });
    expect(calendarOf(api)?.file.records).toEqual([
      {
        id: `activities:${unsent.id}`,
        type: 'activities',
        listing_id: unsent.id,
        days: { [addDays(TODAY, 5)]: 'not_operating' },
      },
    ]);
  });

  it('shows on the record page, and goes when the listing is deleted', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const made = await listing(host, owner, LISTING, true);
    const day = addDays(TODAY, 3);
    await send(host, 'POST', path(made), { day, status: 'sold_out' });

    const detail = (await owner.get(`/content/activities/${made.id}`)).body as {
      availability: unknown;
      record: { revision: number };
    };
    expect(detail.availability).toEqual([{ day, status: 'sold_out' }]);

    const deleted = await owner.post(`/content/activities/${made.id}/delete`, { revision: detail.record.revision });
    expect(deleted.status).toBe(200);
    expect(await api.db('listing_availability').count({ n: '*' }).first()).toMatchObject({ n: 0 });
  });
});
