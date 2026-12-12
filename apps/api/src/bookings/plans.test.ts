// Checking a trip plan's bookings (Stage G1): one request, no account (Q280), the same rules as booking each.
// Test values only: no real business, place, price or phone number.
import { afterEach, describe, expect, it } from 'vitest';
import type { PlanCheckView } from '@petra-city/shared';
import { setUpOwner, startApi, stopApis } from '../testing/api.ts';
import { approvedProvider, liveListing } from '../testing/bookings.ts';

afterEach(stopApis);

const UNKNOWN = '01JTEST0000000000000000099';

describe('POST /plans/check (Stage G1)', () => {
  it('answers every booking of a plan at once, without an account, even while booking is closed', async () => {
    const api = await startApi({ bookings: false });
    const owner = await setUpOwner(api);
    const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
    const listing = await liveListing(host, owner);
    const anyone = api.browser();
    const activity = { kind: 'activity', id: listing.id, version_id: null, adults: 2, children: 0, infants: 0 };
    const res = await anyone.post('/plans/check', {
      items: [
        { ...activity, day: '2026-11-10' },
        { ...activity, id: UNKNOWN, day: '2026-11-10' },
        // A day already gone.
        { ...activity, day: '2026-11-01' },
        // More than one booking holds.
        { ...activity, day: '2026-11-10', adults: 11 },
      ],
    });
    expect(res.status).toBe(200);
    const view = res.body as unknown as PlanCheckView;
    expect(view.checked_at).toBe(api.now().toISOString());
    // 12.500 JOD a person for two; each person takes a place.
    expect(view.items[0]).toEqual({
      kind: 'times',
      times: [{ time: '18:30', left: 4, closed: null }],
      places: 2,
      price_fils: 25000,
    });
    expect(view.items.slice(1)).toEqual([{ kind: 'gone' }, { kind: 'closed' }, { kind: 'gone' }]);
  });

  it('refuses a request without bookings or with a wrong one', async () => {
    const api = await startApi();
    const anyone = api.browser();
    expect((await anyone.post('/plans/check', { items: [] })).status).toBe(400);
    expect(
      (await anyone.post('/plans/check', { items: [{ kind: 'activity', id: 'x', day: '2026-11-10' }] })).status,
    ).toBe(400);
  });
});
