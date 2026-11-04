// Records to check again (task 1.9). Test records only.
import { afterEach, describe, expect, it } from 'vitest';
import { daysSince, isStale } from '@petra-city/shared';
import type { StaleReport } from '@petra-city/shared';
import type { Browser } from '../testing/api.ts';
import { addPhoto, setUpOwner, startApi, stopApis } from '../testing/api.ts';
import { recordWeeklyCheck, staleRecords } from './stale.ts';

afterEach(stopApis);

const DAY = 86_400_000;

async function fieldSource(browser: Browser): Promise<string> {
  const res = await browser.post('/sources', {
    data: { name: 'Test field recording', type: 'field', url: null, terms_reviewed_at: null, notes: null },
  });
  return (res.body?.source as { id: string }).id;
}

const provenance = (sourceId: string, lastVerified: string) => ({
  source_id: sourceId,
  source_url: null,
  verified_by: 'Test Owner',
  last_verified: lastVerified,
  confidence: 'needs_check',
});

const PLACE = {
  name: { en: 'Test place' },
  summary: null,
  description: null,
  category: 'landmark',
  lng: 35.44,
  lat: 30.32,
  official_url: null,
  hours: null,
  ticket_info: null,
};

const EVENT = {
  title: { en: 'Test event' },
  description: null,
  starts_at: '2026-12-01T18:00:00.000Z',
  ends_at: null,
  recurrence: null,
  place_id: null,
  lng: null,
  lat: null,
  booking_url: null,
  price_info: null,
};

async function publish(browser: Browser, type: string, data: Record<string, unknown>) {
  const created = await browser.post(`/content/${type}`, { data });
  const record = (created.body as { record: { id: string } }).record;
  if (type === 'places') await addPhoto(browser, record.id);
  const fresh = ((await browser.get(`/content/${type}/${record.id}`)).body as { record: { revision: number } }).record;
  const published = await browser.post(`/content/${type}/${record.id}/publish`, { revision: fresh.revision });
  expect(published.status).toBe(200);
  return record.id;
}

describe('records to check again', () => {
  it('count whole days between dates', () => {
    expect(daysSince('2026-08-01', new Date('2026-11-04T23:59:00Z'))).toBe(95);
    expect(isStale('places', '2026-08-06', new Date('2026-11-04T10:00:00Z'))).toBe(false);
    expect(isStale('places', '2026-08-05', new Date('2026-11-04T10:00:00Z'))).toBe(true);
    expect(isStale('events', '2026-10-04', new Date('2026-11-04T10:00:00Z'))).toBe(true);
    expect(isStale('places', null, new Date())).toBe(true);
  });

  it('are the records in the app last verified more than 90 days ago (events: 30), and a weekly check logs them', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const sourceId = await fieldSource(owner);
    // The test clock starts on 2026-11-03.
    const placeId = await publish(owner, 'places', { ...PLACE, ...provenance(sourceId, '2026-11-01') });
    const eventId = await publish(owner, 'events', { ...EVENT, ...provenance(sourceId, '2026-11-01') });
    // A draft is not in the app: never on the list.
    await owner.post('/content/places', {
      data: { ...PLACE, name: { en: 'Draft place' }, ...provenance(sourceId, '2020-01-01') },
    });

    const report = async () => (await owner.get('/stale-records')).body as unknown as StaleReport;
    expect((await report()).items).toEqual([]);

    // Later dates (moving the test clock this far would end the session, so the check is asked directly).
    const day40 = new Date(Date.parse('2026-11-03T10:00:00Z') + 40 * DAY);
    const day100 = new Date(Date.parse('2026-11-03T10:00:00Z') + 100 * DAY);
    expect(await staleRecords(api.db, day40)).toEqual([
      expect.objectContaining({ type: 'events', id: eventId, last_verified: '2026-11-01', days: 42, limit: 30 }),
    ]);

    expect((await staleRecords(api.db, day100)).map((i) => i.type)).toEqual(['events', 'places']);

    // Checked again and saved: the app still has the old date until it is published.
    const place = ((await owner.get(`/content/places/${placeId}`)).body as { record: { revision: number } }).record;
    await owner.post(`/content/places/${placeId}`, {
      revision: place.revision,
      data: { ...PLACE, ...provenance(sourceId, '2027-02-11') },
    });
    expect((await staleRecords(api.db, day100)).find((i) => i.id === placeId)).toMatchObject({
      checked_again: '2027-02-11',
      status: 'draft',
    });

    // The weekly check writes its result to the change log; Home shows when it last ran.
    const logged = await recordWeeklyCheck(api.db, new Date('2027-02-11T04:00:00Z'));
    expect(logged).toHaveLength(2);
    expect((await report()).last_weekly).toEqual({ at: '2027-02-11T04:00:00.000Z', count: 2 });
    const changes = (await owner.get('/audit')).body as { entries: { action: string; user_name: string | null }[] };
    expect(changes.entries[0]).toMatchObject({ action: 'stale.weekly', user_name: null });
  });
});
