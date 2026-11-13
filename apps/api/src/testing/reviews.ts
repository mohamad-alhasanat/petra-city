// What the review tests share (D2, D3). Test values only: no real business, person, place, price or phone number. The
// test clock starts on Tuesday 3 November 2026 at 10:00 UTC, 13:00 in Petra; the test listing starts at 18:30.
import { expect } from 'vitest';
import type {
  BookingView,
  MyReviewView,
  PackManifest,
  PackReviews,
  ProviderListing,
  ProviderReviewsView,
} from '@petra-city/shared';
import type { TestApi } from './api.ts';
import { setUpOwner, startApi } from './api.ts';
import { approvedProvider, book, inbox, liveListing, send, visitor } from './bookings.ts';
import type { Person } from './bookings.ts';

export const RESTAURANT = {
  kind: null,
  lng: 35.44,
  lat: 30.32,
  price_fils: null,
  price_unit: null,
  duration_min: null,
};

const json = (bytes: Uint8Array | undefined) =>
  bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>) : null;

/** The pack's reviews file, as phones read it. */
export function reviewsFile(api: TestApi): PackReviews[] {
  const manifest = json(api.content.files.get('content/manifest.json')) as unknown as PackManifest;
  const entry = manifest.files.find((f) => f.name === 'reviews')!;
  const key = entry.url.replace(/^.*?\/(content\/v\d+\/reviews-[0-9a-f]{16}\.json)$/, '$1');
  return (json(api.content.files.get(key)) as { records: PackReviews[] }).records;
}

/** The provider's Reviews, and their reply to or report of one. */
export const providerReviews = async (p: Person) =>
  (await send(p, 'GET', '/account/provider/reviews')).body as unknown as ProviderReviewsView;
export const reply = (p: Person, id: string, text: string) =>
  send(p, 'POST', `/account/provider/reviews/${id}/reply`, { text });
export const report = (p: Person, id: string, reason: string) =>
  send(p, 'POST', `/account/provider/reviews/${id}/report`, { reason });

export const fields = (answer: { body: Record<string, unknown> | null }) => answer.body?.fields;
/** A person's notifications, newest first, as "kind:target_type:target_id". */
export const kinds = async (p: Person) => (await inbox(p)).map((n) => `${n.kind}:${n.target_type}:${n.target_id}`);

/**
 * The owner, an approved Things To Do provider with a live listing confirmed at once, a visitor "Sara Test" checked in
 * for it who reviews it (5 stars), and an approved restaurant provider with a live restaurant.
 */
export async function reviewedListing() {
  const api = await startApi();
  const owner = await setUpOwner(api);
  const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
  const live = await liveListing(host, owner, { instant_confirm: true });
  const guest = await visitor(api);
  const booking = (await book(guest, live, '2026-11-03', '18:30', 2)).body as unknown as BookingView;
  await send(host, 'POST', '/account/provider/check-ins', {
    check_ins: [{ code: booking.code, at: '2026-11-03T10:00:00.000Z' }],
  });
  const written = await send(guest, 'POST', '/account/reviews', {
    listing_type: 'activities',
    listing_id: live.id,
    booking_id: booking.id,
    stars: 5,
    text: 'A warm evening.',
  });
  expect(written.status).toBe(201);
  const review = written.body as unknown as MyReviewView;
  const cook = await approvedProvider(api, owner, 'restaurant', 'cook@example.test');
  const food: ProviderListing = await liveListing(cook, owner, { name: 'Test Restaurant', ...RESTAURANT });
  return { api, owner, host, live, guest, booking, review, cook, food };
}
