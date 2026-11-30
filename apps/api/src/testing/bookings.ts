// Test helpers for bookings (C2.1, C2.2): an approved provider, a visitor, a live bookable listing, and booking it,
// paid on the sandbox's payment page as the app does (Part 6).
// Test values only: no real business, person, place, price or phone number. The test clock starts on Tuesday
// 3 November 2026 at 10:00 UTC, 13:00 in Petra.
import { expect } from 'vitest';
import type { NotificationsView, ProviderCategory, ProviderListing } from '@petra-city/shared';
import type { Browser, TestApi } from './api.ts';
import { TEST_BOOKING, checkDocumentFor, testWebp, verifiedVisitor } from './api.ts';

export const HOUR = 60 * 60 * 1000;

export interface Person {
  auth: Record<string, string>;
  app: Browser;
  email: string;
}

export async function approvedProvider(
  api: TestApi,
  owner: Browser,
  category: ProviderCategory,
  email: string,
): Promise<Person> {
  const app = api.browser();
  const { auth } = await verifiedVisitor(api, { name: 'Provider Test', email, password: 'provider-pass-1' });
  await app.send(
    'POST',
    '/account/provider',
    {
      category,
      business_name: 'Test Experiences',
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
  await api.db('providers').where({ id: item.id }).update({ visitor_phone: TEST_PROVIDER_PHONE });
  return { app, auth, email };
}

/** A test visitor's phone: a number set aside for fiction (Ofcom's 07700 900xxx). */
export const TEST_VISITOR_PHONE = '+447700900123';
/** A test provider's phone for visitors, from the same range. */
export const TEST_PROVIDER_PHONE = '+447700900456';

export async function visitor(api: TestApi, email = 'guest@example.test', name = 'Sara Test'): Promise<Person> {
  const app = api.browser();
  const { auth } = await verifiedVisitor(api, { name, email, password: 'visitor-pass-1' });
  // A phone for their bookings' contact details (C4, Q266), as the app keeps it after their first booking.
  await api.db('accounts').where({ email }).update({ phone: TEST_VISITOR_PHONE });
  return { app, auth, email };
}

export const send = (p: Person, method: 'GET' | 'POST', path: string, body?: unknown) =>
  p.app.send(method, path, body, p.auth);
export const inbox = async (p: Person) =>
  ((await send(p, 'GET', '/account/notifications')).body as unknown as NotificationsView).items;

export const LISTING = {
  name: 'Test Listing',
  description: 'Test description.',
  phone: '+000 00 000 0000',
  price_fils: 12500,
  price_unit: 'person',
  kind: 'cooking',
  duration_min: 90,
  ...TEST_BOOKING,
};

/** A listing written, given its 3 photos, sent for review and published by the owner (any category). */
export async function liveListing(
  p: Person,
  owner: Browser,
  data: Record<string, unknown> = {},
): Promise<ProviderListing> {
  const listing = { ...LISTING, ...data };
  let made = (await send(p, 'POST', '/account/listings', { data: listing })).body as unknown as ProviderListing;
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
      data: listing,
      send: true,
    })
  ).body as unknown as ProviderListing;
  const published = await owner.post(`/content/${sent.type}/${sent.id}/publish`, { revision: sent.revision });
  expect(published.status).toBe(200);
  return sent;
}

/** Books without paying: the booking waits for its payment, its places kept for 15 minutes (Q152 A). */
export const bookOnly = (v: Person, listing: ProviderListing, day: string, start_time: string, guests: number) =>
  send(v, 'POST', '/account/bookings', { listing_id: listing.id, day, start_time, guests });

/** The sandbox's payment page for a booking, as the app opens it (POST …/pay): its address under the API. */
export async function payPage(v: Person, bookingId: string): Promise<string> {
  const started = await send(v, 'POST', `/account/bookings/${bookingId}/pay`, {});
  expect(started.status).toBe(201);
  return `${v.app.base}/api${String(started.body?.url)}`;
}

/** Presses one of the payment page's buttons, as the phone's browser does; the page's answer (a redirect). */
export const pressOnPage = (page: string, outcome: string, origin: string | null = new URL(page).origin) =>
  fetch(page, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...(origin ? { origin } : {}) },
    body: `outcome=${outcome}`,
    redirect: 'manual',
  });

/**
 * Books and pays in the sandbox (Part 6), as the app does: the reply of booking, with the booking as it stands once
 * paid. A refusal is the booking's own reply.
 */
export async function book(v: Person, listing: ProviderListing, day: string, start_time: string, guests: number) {
  const made = await bookOnly(v, listing, day, start_time, guests);
  if (made.status !== 201) return made;
  const id = String(made.body?.id);
  const paid = await pressOnPage(await payPage(v, id), 'paid');
  expect(paid.status).toBe(303);
  return { ...made, body: (await send(v, 'GET', `/account/bookings/${id}`)).body };
}
