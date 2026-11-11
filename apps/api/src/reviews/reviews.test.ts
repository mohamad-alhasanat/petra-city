// Reviews (D1, Q122–Q125). Test values only: no real business, person, place, price or phone number. The test clock
// starts on Tuesday 3 November 2026 at 10:00 UTC, 13:00 in Petra; the test listing starts at 18:30.
import { afterEach, describe, expect, it } from 'vitest';
import type {
  BookingView,
  MyReviewView,
  MyReviewsView,
  PackManifest,
  PackReviews,
  ProviderListing,
} from '@petra-city/shared';
import type { Browser, TestApi } from '../testing/api.ts';
import { addPhoto, setUpOwner, startApi, stopApis } from '../testing/api.ts';
import { HOUR, approvedProvider, book, liveListing, send, visitor } from '../testing/bookings.ts';
import type { Person } from '../testing/bookings.ts';
import { packReviews } from './pack.ts';

afterEach(stopApis);

const RESTAURANT = { kind: null, lng: 35.44, lat: 30.32, price_fils: null, price_unit: null, duration_min: null };

const json = (bytes: Uint8Array | undefined) =>
  bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>) : null;
const manifestOf = (api: TestApi) => json(api.content.files.get('content/manifest.json')) as unknown as PackManifest;
/** The pack's reviews file, as phones read it. */
function reviewsFile(api: TestApi): PackReviews[] {
  const entry = manifestOf(api).files.find((f) => f.name === 'reviews')!;
  const key = entry.url.replace(/^.*?\/(content\/v\d+\/reviews-[0-9a-f]{16}\.json)$/, '$1');
  return (json(api.content.files.get(key)) as { records: PackReviews[] }).records;
}

const write = (p: Person, body: Record<string, unknown>) => send(p, 'POST', '/account/reviews', body);
const mine = async (p: Person) => (await send(p, 'GET', '/account/reviews')).body as unknown as MyReviewsView;
const fields = (reply: { body: Record<string, unknown> | null }) => reply.body?.fields;

/** The owner, an approved Things To Do provider with a live listing confirmed at once, and a visitor "Sara Test". */
async function setUp() {
  const api = await startApi();
  const owner = await setUpOwner(api);
  const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
  const live = await liveListing(host, owner, { instant_confirm: true });
  const guest = await visitor(api);
  return { api, owner, host, live, guest };
}

/** A booking of today's 18:30, checked in by the provider. */
async function checkedIn(host: Person, guest: Person, live: ProviderListing): Promise<BookingView> {
  const booking = (await book(guest, live, '2026-11-03', '18:30', 2)).body as unknown as BookingView;
  await send(host, 'POST', '/account/provider/check-ins', {
    check_ins: [{ code: booking.code, at: '2026-11-03T10:00:00.000Z' }],
  });
  return booking;
}

/** A landmark of Petra City's own (no provider): never reviewed (Q122). */
async function landmark(owner: Browser): Promise<string> {
  const created = await owner.post('/content/places', {
    data: {
      name: { en: 'Test landmark' },
      summary: null,
      description: null,
      category: 'landmark',
      lng: 35.44,
      lat: 30.32,
      official_url: null,
      hours: null,
      ticket_info: null,
    },
  });
  const id = (created.body as { record: { id: string } }).record.id;
  await addPhoto(owner, id, 7);
  const fresh = (await owner.get(`/content/places/${id}`)).body as { record: { revision: number } };
  expect((await owner.post(`/content/places/${id}/publish`, { revision: fresh.record.revision })).status).toBe(200);
  return id;
}

describe('reviews (D1)', () => {
  it('of a listing that can be booked: after a checked-in booking, one per booking (Q122)', async () => {
    const { api, host, live, guest } = await setUp();
    const listing = { listing_type: 'activities', listing_id: live.id };

    // Not before a checked-in booking.
    expect(fields(await write(guest, { ...listing, stars: 5 }))).toEqual([
      { field: 'booking_id', message: 'review_needs_booking' },
    ]);
    const booking = (await book(guest, live, '2026-11-03', '18:30', 2)).body as unknown as BookingView;
    expect(booking.status).toBe('confirmed');
    expect(fields(await write(guest, { ...listing, booking_id: booking.id, stars: 5 }))).toEqual([
      { field: 'booking_id', message: 'review_needs_booking' },
    ]);
    expect(await mine(guest)).toEqual({ reviews: [], waiting: [] });

    // Checked in: it waits in My reviews.
    await send(host, 'POST', '/account/provider/check-ins', {
      check_ins: [{ code: booking.code, at: '2026-11-03T10:00:00.000Z' }],
    });
    expect((await mine(guest)).waiting).toEqual([
      {
        booking_id: booking.id,
        listing_type: 'activities',
        listing_id: live.id,
        listing_name: 'Test Listing',
        day: '2026-11-03',
        start_time: '18:30',
      },
    ]);
    // Someone else's booking is not theirs to review.
    const other = await visitor(api, 'other@example.test', 'Omar Test');
    expect(fields(await write(other, { ...listing, booking_id: booking.id, stars: 1 }))).toEqual([
      { field: 'booking_id', message: 'review_needs_booking' },
    ]);

    const written = await write(guest, {
      ...listing,
      booking_id: booking.id,
      stars: 5,
      text: '  Test review words.  ',
    });
    expect(written.status).toBe(201);
    expect(written.body).toEqual({
      id: expect.any(String),
      listing_type: 'activities',
      listing_id: live.id,
      listing_name: 'Test Listing',
      booking_id: booking.id,
      stars: 5,
      text: 'Test review words.',
      reply: null,
      replied_at: null,
      created_at: '2026-11-03T10:00:00.000Z',
      updated_at: '2026-11-03T10:00:00.000Z',
    } satisfies MyReviewView);
    expect(await mine(guest)).toEqual({ reviews: [written.body], waiting: [] });
    // One review per booking.
    expect(fields(await write(guest, { ...listing, booking_id: booking.id, stars: 4 }))).toEqual([
      { field: 'booking_id', message: 'already_reviewed' },
    ]);
    // A second checked-in booking may have its own review.
    const again = await checkedIn(host, guest, live);
    expect((await write(guest, { ...listing, booking_id: again.id, stars: 3 })).status).toBe(201);
  });

  it('of a restaurant, place to stay or transport: once per visitor (Q122); never a site, a draft or a service', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const cook = await approvedProvider(api, owner, 'restaurant', 'cook@example.test');
    const food = await liveListing(cook, owner, { name: 'Test Restaurant', ...RESTAURANT });
    expect(food.type).toBe('places');
    const guest = await visitor(api);
    const listing = { listing_type: 'places', listing_id: food.id };

    const written = await write(guest, { ...listing, stars: 4, text: ' ' });
    expect(written.status).toBe(201);
    expect(written.body).toMatchObject({ listing_name: 'Test Restaurant', booking_id: null, stars: 4, text: null });
    expect(fields(await write(guest, { ...listing, stars: 5 }))).toEqual([
      { field: 'listing_id', message: 'already_reviewed' },
    ]);
    const other = await visitor(api, 'other@example.test', 'Omar Test');
    expect((await write(other, { ...listing, booking_id: '01JZZZZZZZZZZZZZZZZZZZZZZZ', stars: 2 })).status).toBe(201);
    // Its booking, if one is sent, is not kept.
    expect((await mine(other)).reviews[0]).toMatchObject({ booking_id: null });
    // Its own provider never reviews it (no fake reviews: Provider Agreement).
    expect(fields(await write(cook, { ...listing, stars: 5 }))).toEqual([
      { field: 'listing_id', message: 'own_listing' },
    ]);

    // Not reviewed: Petra City's own places, a listing not in the app, the wrong table, an unknown listing.
    const site = await landmark(owner);
    const draft = (
      await send(cook, 'POST', '/account/listings', {
        data: { name: 'Test Draft', description: 'Test.', ...RESTAURANT },
      })
    ).body as unknown as ProviderListing;
    for (const target of [
      { listing_type: 'places', listing_id: site },
      { listing_type: 'places', listing_id: draft.id },
      { listing_type: 'amenities', listing_id: food.id },
      { listing_type: 'places', listing_id: '01JZZZZZZZZZZZZZZZZZZZZZZZ' },
    ]) {
      expect(fields(await write(guest, { ...target, stars: 3 }))).toEqual([
        { field: 'listing_id', message: 'not_reviewable' },
      ]);
    }

    // Stars 1 to 5, and words without a phone number, a link or an email (Q89); signed in only.
    expect(fields(await write(guest, { ...listing, stars: 0 }))).toEqual([
      { field: 'stars', message: 'stars_required' },
    ]);
    expect(fields(await write(guest, { ...listing, stars: 4, text: 'Call +962 7 0000 0000' }))).toEqual([
      { field: 'text', message: 'contact_in_text' },
    ]);
    expect((await api.browser().post('/account/reviews', { ...listing, stars: 4 })).status).toBe(401);
  });

  it('show at once in the reviews file with the first name only (Q123, Q125), changed or deleted by their writer', async () => {
    const { api, host, live, guest } = await setUp();
    const before = manifestOf(api);
    expect(reviewsFile(api)).toEqual([]);

    const booking = await checkedIn(host, guest, live);
    const written = (
      await write(guest, {
        listing_type: 'activities',
        listing_id: live.id,
        booking_id: booking.id,
        stars: 5,
        text: 'Test review words.',
      })
    ).body as unknown as MyReviewView;
    // No new version: only the reviews file changes.
    expect(manifestOf(api).version).toBe(before.version);
    expect(reviewsFile(api)).toEqual([
      {
        id: `activities:${live.id}`,
        type: 'activities',
        listing_id: live.id,
        count: 1,
        average: 5,
        bars: [1, 0, 0, 0, 0],
        reviews: [
          {
            id: written.id,
            stars: 5,
            text: 'Test review words.',
            name: 'Sara',
            at: '2026-11-03T10:00:00.000Z',
            booked: true,
            reply: null,
          },
        ],
      },
    ] satisfies PackReviews[]);
    const file = JSON.stringify(reviewsFile(api));
    expect(file).not.toContain('Sara Test');
    expect(file).not.toContain(guest.email);

    // Changed by its writer only; the file follows.
    api.advance(HOUR);
    const other = await visitor(api, 'other@example.test', 'Omar Test');
    expect((await send(other, 'POST', `/account/reviews/${written.id}`, { stars: 1 })).status).toBe(404);
    expect((await send(other, 'POST', `/account/reviews/${written.id}/delete`, {})).status).toBe(404);
    const changed = await send(guest, 'POST', `/account/reviews/${written.id}`, { stars: 3, text: null });
    expect(changed.body).toMatchObject({
      id: written.id,
      stars: 3,
      text: null,
      created_at: '2026-11-03T10:00:00.000Z',
      updated_at: '2026-11-03T11:00:00.000Z',
    });
    expect(reviewsFile(api)[0]).toMatchObject({ count: 1, average: 3, bars: [0, 0, 1, 0, 0] });
    expect((await mine(guest)).reviews[0]).toMatchObject({ stars: 3, text: null });

    // Deleted for good (Q90).
    expect((await send(guest, 'POST', `/account/reviews/${written.id}/delete`, {})).status).toBe(204);
    expect(reviewsFile(api)).toEqual([]);
    expect(await api.db('reviews').count({ n: '*' }).first()).toEqual({ n: 0 });
    expect((await mine(guest)).waiting.map((w) => w.booking_id)).toEqual([booking.id]);
  });

  it('leave with the visitor’s account and with the listing (Q90)', async () => {
    const { api, owner, host, live, guest } = await setUp();
    const cook = await approvedProvider(api, owner, 'restaurant', 'cook@example.test');
    const food = await liveListing(cook, owner, { name: 'Test Restaurant', ...RESTAURANT });
    const other = await visitor(api, 'other@example.test', 'Omar Test');
    const booking = await checkedIn(host, guest, live);
    await write(guest, { listing_type: 'activities', listing_id: live.id, booking_id: booking.id, stars: 5 });
    await write(guest, { listing_type: 'places', listing_id: food.id, stars: 4 });
    await write(other, { listing_type: 'places', listing_id: food.id, stars: 2 });
    expect(reviewsFile(api).map((r) => [r.type, r.count])).toEqual([
      ['places', 2],
      ['activities', 1],
    ]);

    // The visitor deletes their account: their reviews go with it, at once.
    expect((await send(guest, 'POST', '/account/delete', { password: 'visitor-pass-1' })).status).toBe(204);
    expect(reviewsFile(api)).toEqual([
      expect.objectContaining({ type: 'places', listing_id: food.id, count: 1, average: 2 }),
    ]);

    // Petra City deletes the restaurant: its reviews go with it.
    const detail = (await owner.get(`/content/places/${food.id}`)).body as { record: { revision: number } };
    expect((await owner.post(`/content/places/${food.id}/delete`, { revision: detail.record.revision })).status).toBe(
      200,
    );
    expect(await api.db('reviews').count({ n: '*' }).first()).toEqual({ n: 0 });
    expect(reviewsFile(api)).toEqual([]);
  });

  it('keep the newest 50 per listing in the file, with the numbers of them all', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const cook = await approvedProvider(api, owner, 'restaurant', 'cook@example.test');
    const food = await liveListing(cook, owner, { name: 'Test Restaurant', ...RESTAURANT });
    const guest = await visitor(api);
    const account = (await api.db('accounts').where({ email: guest.email }).first('id')) as { id: string };
    // 51 made-up rows straight into the table (the API allows one per visitor here).
    const rows = Array.from({ length: 51 }, (_, i) => ({
      id: `01JTEST${String(i).padStart(19, '0')}`,
      account_id: account.id,
      listing_type: 'places',
      listing_id: food.id,
      provider_id: null,
      booking_id: null,
      stars: i < 50 ? 5 : 1,
      text: null,
      created_at: `2026-11-03 10:${String(i).padStart(2, '0')}:00.000`,
      updated_at: `2026-11-03 10:${String(i).padStart(2, '0')}:00.000`,
    }));
    await api.db('reviews').insert(rows);
    const [record] = await packReviews(api.db);
    expect(record).toMatchObject({ count: 51, average: 4.9, bars: [50, 0, 0, 0, 1] });
    expect(record!.reviews).toHaveLength(50);
    // Newest first: the 1-star one (10:50) leads; the oldest (10:00) is left out.
    expect(record!.reviews[0]).toMatchObject({ stars: 1, name: 'Sara', booked: false });
    expect(record!.reviews.map((r) => r.id)).not.toContain(rows[0]!.id);
  });
});
