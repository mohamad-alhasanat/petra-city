// The dashboard's search box (E1, Q135). Test values only: no real business, person, place or phone number.
import { afterEach, describe, expect, it } from 'vitest';
import type { SearchResults } from '@petra-city/shared';
import type { Browser } from '../testing/api.ts';
import { addEditor, stopApis } from '../testing/api.ts';
import { reviewedListing } from '../testing/reviews.ts';

afterEach(stopApis);

const search = async (who: Browser, q: string) =>
  (await who.get(`/search?q=${encodeURIComponent(q)}`)).body as unknown as SearchResults;

describe('GET /search (E1)', () => {
  it('finds records by name, providers by business, applicant or email, and bookings by code, visitor or listing', async () => {
    const { owner, food, booking } = await reviewedListing();

    const byName = await search(owner, 'test restaurant');
    expect(byName.records.find((r) => r.id === food.id)).toMatchObject({
      type: 'places',
      name: 'Test Restaurant',
      group: 'food',
    });

    const byBusiness = await search(owner, 'Test Experiences');
    expect(byBusiness.providers?.map((p) => p.business_name)).toContain('Test Experiences');
    const byEmail = await search(owner, 'cook@example');
    expect(byEmail.providers).toHaveLength(1);
    expect(byEmail.providers?.[0]).toMatchObject({ category: 'restaurant', status: 'approved' });

    const byCode = await search(owner, booking.code.toLowerCase());
    expect(byCode.bookings?.map((b) => b.code)).toEqual([booking.code]);
    expect(byCode.bookings?.[0]).toMatchObject({ visitor: 'Sara Test', day: '2026-11-03' });
    const byVisitor = await search(owner, 'sara');
    expect(byVisitor.bookings?.map((b) => b.id)).toContain(booking.id);
    const byListing = await search(owner, booking.listing_name);
    expect(byListing.bookings?.map((b) => b.id)).toContain(booking.id);
  });

  it('gives an editor records only, and nothing for a single letter', async () => {
    const { api, owner, food } = await reviewedListing();
    const { editor } = await addEditor(api, owner);
    const found = await search(editor, 'Test Restaurant');
    expect(found.records.map((r) => r.id)).toContain(food.id);
    expect(found.providers).toBeNull();
    expect(found.bookings).toBeNull();
    expect(await search(owner, 't')).toEqual({ q: 't', records: [], providers: [], bookings: [] });
  });

  it('takes the LIKE signs as plain characters', async () => {
    const { owner } = await reviewedListing();
    const percent = await search(owner, '%%');
    expect(percent.providers).toEqual([]);
    expect(percent.bookings).toEqual([]);
    expect((await search(owner, '__')).providers).toEqual([]);
  });

  it('needs a signed-in dashboard user', async () => {
    const { api } = await reviewedListing();
    const res = await api.browser().get('/search?q=test');
    expect(res.status).toBe(401);
  });
});
