// The provider's replies and reports (D2, Q126–Q128). Test values only: no real business, person, place, price or
// phone number. The test clock starts on Tuesday 3 November 2026 at 10:00 UTC, 13:00 in Petra; the test listing
// starts at 18:30.
import { afterEach, describe, expect, it } from 'vitest';
import type {
  BookingView,
  MyReviewView,
  MyReviewsView,
  PackManifest,
  PackReviews,
  ProviderListing,
  ProviderReviewView,
  ProviderReviewsView,
} from '@petra-city/shared';
import type { TestApi } from '../testing/api.ts';
import { setUpOwner, startApi, stopApis } from '../testing/api.ts';
import { HOUR, approvedProvider, book, inbox, liveListing, send, visitor } from '../testing/bookings.ts';
import type { Person } from '../testing/bookings.ts';

afterEach(stopApis);

const RESTAURANT = { kind: null, lng: 35.44, lat: 30.32, price_fils: null, price_unit: null, duration_min: null };

const json = (bytes: Uint8Array | undefined) =>
  bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>) : null;
/** The pack's reviews file, as phones read it. */
function reviewsFile(api: TestApi): PackReviews[] {
  const manifest = json(api.content.files.get('content/manifest.json')) as unknown as PackManifest;
  const entry = manifest.files.find((f) => f.name === 'reviews')!;
  const key = entry.url.replace(/^.*?\/(content\/v\d+\/reviews-[0-9a-f]{16}\.json)$/, '$1');
  return (json(api.content.files.get(key)) as { records: PackReviews[] }).records;
}

const list = async (p: Person) =>
  (await send(p, 'GET', '/account/provider/reviews')).body as unknown as ProviderReviewsView;
const reply = (p: Person, id: string, text: string) =>
  send(p, 'POST', `/account/provider/reviews/${id}/reply`, { text });
const report = (p: Person, id: string, reason: string) =>
  send(p, 'POST', `/account/provider/reviews/${id}/report`, { reason });
const fields = (answer: { body: Record<string, unknown> | null }) => answer.body?.fields;
const kinds = async (p: Person) => (await inbox(p)).map((n) => `${n.kind}:${n.target_type}:${n.target_id}`);

/**
 * The owner, an approved Things To Do provider with a live listing confirmed at once, a visitor "Sara Test" checked in
 * for it who reviews it (5 stars), and an approved restaurant provider with a live restaurant.
 */
async function setUp() {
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
  return { api, owner, host, live, guest, review, cook, food };
}

describe("the provider's reviews (D2)", () => {
  it('lists the reviews of their own listings, with the numbers, the first name and the listing', async () => {
    const { api, host, live, guest, review, cook, food } = await setUp();
    const mine = await list(host);
    expect(mine).toMatchObject({ count: 1, average: 5, bars: [1, 0, 0, 0, 0], not_replied: 1 });
    expect(mine.reviews).toEqual([
      expect.objectContaining({
        id: review.id,
        listing_type: 'activities',
        listing_id: live.id,
        listing_name: review.listing_name,
        name: 'Sara',
        stars: 5,
        text: 'A warm evening.',
        booked: true,
        changed_after_reply: false,
        reply: null,
        reported_at: null,
      }),
    ]);
    // Another provider sees none of them, and cannot reach them.
    expect(await list(cook)).toMatchObject({ count: 0, not_replied: 0, reviews: [] });
    expect((await reply(cook, review.id, 'Thank you.')).status).toBe(404);
    expect((await report(cook, review.id, 'Not ours.')).status).toBe(404);
    // A visitor who is not a provider is refused.
    const other = await visitor(api, 'other@example.test', 'Ali Test');
    expect((await send(other, 'GET', '/account/provider/reviews')).status).toBe(403);
    // A restaurant is reviewed once by any signed-in visitor (Q122): its provider sees it too.
    expect(
      (await send(guest, 'POST', '/account/reviews', { listing_type: 'places', listing_id: food.id, stars: 2 })).status,
    ).toBe(201);
    expect(await list(cook)).toMatchObject({ count: 1, average: 2, not_replied: 1 });
  });

  it('a new review tells the provider in Notifications and by email', async () => {
    const { api, host, review } = await setUp();
    expect(await kinds(host)).toContain(`review_new:review:${review.id}`);
    const mail = api.mails.filter((m) => m.to === 'host@example.test').at(-1);
    expect(mail?.subject).toMatch(/^New review of .+: 5 stars$/);
    expect(mail?.text).toContain('Sara gave');
    expect(mail?.text).toContain('A warm evening.');
  });

  it('a reply shows under the review at once, can be changed or removed, and the visitor is told once (Q126)', async () => {
    const { api, host, guest, review } = await setUp();
    const first = await reply(host, review.id, '  Thank you, Sara.  ');
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ id: review.id, reply: 'Thank you, Sara.', changed_after_reply: false });
    expect((first.body as unknown as ProviderReviewView).replied_at).not.toBeNull();
    expect(reviewsFile(api)[0]?.reviews[0]?.reply).toBe('Thank you, Sara.');
    expect((await list(host)).not_replied).toBe(0);
    expect(await kinds(guest)).toContain(`review_replied:review:${review.id}`);
    const told = api.mails.filter((m) => m.to === 'guest@example.test' && m.subject.includes('replied to your review'));
    expect(told).toHaveLength(1);
    expect(told[0]?.text).toContain('Thank you, Sara.');

    // A change: shown at once, the visitor is not told again.
    expect((await reply(host, review.id, 'Thank you again, Sara.')).status).toBe(200);
    expect(reviewsFile(api)[0]?.reviews[0]?.reply).toBe('Thank you again, Sara.');
    const own = (await send(guest, 'GET', '/account/reviews')).body as unknown as MyReviewsView;
    expect(own.reviews[0]?.reply).toBe('Thank you again, Sara.');

    // Removed: gone from the app, waiting for a reply again; a new reply is not announced a second time.
    const removed = await send(host, 'POST', `/account/provider/reviews/${review.id}/reply/remove`, {});
    expect(removed.status).toBe(200);
    expect(removed.body).toMatchObject({ reply: null, replied_at: null });
    expect(reviewsFile(api)[0]?.reviews[0]?.reply).toBeNull();
    expect((await list(host)).not_replied).toBe(1);
    expect((await reply(host, review.id, 'Thank you.')).status).toBe(200);
    expect((await kinds(guest)).filter((k) => k.startsWith('review_replied'))).toHaveLength(1);
    expect(api.mails.filter((m) => m.subject.includes('replied to your review'))).toHaveLength(1);

    // Each step is in the change log, as the provider's, on the listing.
    const lines = (
      await api.db('audit_log').where('action', 'like', 'review.%').orderBy('id').select('action', 'note')
    ).map((l: { action: string; note: string }) => `${l.action} ${l.note}`);
    expect(lines).toEqual([
      'review.reply By the provider Test Experiences',
      'review.reply_change By the provider Test Experiences',
      'review.reply_remove By the provider Test Experiences',
      'review.reply By the provider Test Experiences',
    ]);
  });

  it('a reply follows the rules: words required, at most 1,000 characters, no phone numbers, links or emails', async () => {
    const { host, review } = await setUp();
    expect(fields(await reply(host, review.id, '   '))).toEqual([{ field: 'text', message: 'text_required' }]);
    expect(fields(await reply(host, review.id, 'x'.repeat(1001)))).toEqual([
      { field: 'text', message: 'text_too_long' },
    ]);
    expect(fields(await reply(host, review.id, 'Call us on +000 00 000 0000'))).toEqual([
      { field: 'text', message: 'contact_in_text' },
    ]);
    expect((await reply(host, '01KTEST0000000000000000000', 'Thank you.')).status).toBe(404);
    expect((await list(host)).reviews[0]?.reply).toBeNull();
  });

  it('"Changed after your reply" when the visitor changes the review after it', async () => {
    const { api, host, guest, review } = await setUp();
    await reply(host, review.id, 'Thank you.');
    api.advance(HOUR);
    expect((await send(guest, 'POST', `/account/reviews/${review.id}`, { stars: 4, text: 'Changed.' })).status).toBe(
      200,
    );
    expect((await list(host)).reviews[0]).toMatchObject({ stars: 4, text: 'Changed.', changed_after_reply: true });
    // The reply stays under the changed review until the provider changes it.
    expect(reviewsFile(api)[0]?.reviews[0]).toMatchObject({ stars: 4, reply: 'Thank you.' });
    api.advance(HOUR);
    await reply(host, review.id, 'Thank you for the update.');
    expect((await list(host)).reviews[0]?.changed_after_reply).toBe(false);
  });

  it("a report keeps the review in the app, once, with the provider's reason (Q127)", async () => {
    const { api, host, review } = await setUp();
    expect(fields(await report(host, review.id, ''))).toEqual([{ field: 'reason', message: 'text_required' }]);
    expect(fields(await report(host, review.id, 'Write to test@example.test'))).toEqual([
      { field: 'reason', message: 'contact_in_text' },
    ]);
    const reported = await report(host, review.id, 'The guests came after the start time.');
    expect(reported.status).toBe(200);
    expect(reported.body).toMatchObject({ report_reason: 'The guests came after the start time.' });
    expect((reported.body as unknown as ProviderReviewView).reported_at).not.toBeNull();
    // Still in the app until Petra City decides (D3); a second report waits for that decision.
    expect(reviewsFile(api)[0]?.reviews.map((r) => r.id)).toEqual([review.id]);
    expect((await report(host, review.id, 'Again.')).body?.error).toBe('not_allowed_now');
    // The provider can still reply publicly.
    expect((await reply(host, review.id, 'Thank you.')).status).toBe(200);
    const line = await api.db('audit_log').where({ action: 'review.report' }).first('entity_type', 'note');
    expect(line).toMatchObject({ entity_type: 'activities', note: 'By the provider Test Experiences' });
  });
});
