import { afterEach, describe, expect, it } from 'vitest';
import type { Browser, Reply } from '../testing/api.ts';
import { EDITOR, OWNER, addEditor, addPhoto, setUpOwner, startApi, stopApis } from '../testing/api.ts';

afterEach(stopApis);

// Test values only: none of these are facts about Petra.
const EMPTY_PROVENANCE = {
  source_id: null,
  source_url: null,
  verified_by: null,
  last_verified: null,
  confidence: 'needs_check',
};
const PLACE = {
  name: { en: 'Test place' },
  summary: null,
  description: null,
  category: 'landmark',
  lng: null,
  lat: null,
  official_url: null,
  ticket_info: null,
  recommended: false,
  ...EMPTY_PROVENANCE,
};

interface Detail {
  record: Record<string, unknown> & { id: string; status: string; revision: number };
  live: boolean;
  created_by_name: string | null;
  updated_by_name: string | null;
  problems: { field: string; message: string }[];
  actions: string[];
  can_delete: boolean;
  editable: boolean;
}
const detail = (reply: Reply) => reply.body as unknown as Detail;

async function team() {
  const api = await startApi();
  const owner = await setUpOwner(api);
  const { editor } = await addEditor(api, owner);
  return { api, owner, editor };
}

async function create(browser: Browser, type: string, data: unknown): Promise<Detail> {
  const res = await browser.post(`/content/${type}`, { data });
  expect(res.status).toBe(201);
  return detail(res);
}

async function save(browser: Browser, type: string, d: Detail, changes: Record<string, unknown>): Promise<Reply> {
  const { record } = d;
  const data = Object.fromEntries(
    Object.keys(type === 'places' ? PLACE : changes).map((key) => [key, key in changes ? changes[key] : record[key]]),
  );
  return browser.post(`/content/${type}/${record.id}`, { revision: record.revision, data });
}

/** The place with a gallery photo (task 1.6: a place opens with a real photo), as it is now. */
async function withPhoto(browser: Browser, d: Detail): Promise<Detail> {
  await addPhoto(browser, d.record.id);
  return detail(await browser.get(`/content/places/${d.record.id}`));
}

const act = (browser: Browser, type: string, d: Detail, action: string, note?: string) =>
  browser.post(`/content/${type}/${d.record.id}/${action}`, { revision: d.record.revision, ...(note ? { note } : {}) });

async function addSource(browser: Browser, type = 'official'): Promise<string> {
  const res = await browser.post('/sources', {
    data: { name: `Test source (${type})`, type, url: null, terms_reviewed_at: null, notes: null },
  });
  expect(res.status).toBe(201);
  return (res.body?.source as { id: string }).id;
}

describe('content records', () => {
  it('are drafts when created, and need a signed-in user', async () => {
    const { api, editor } = await team();
    expect((await api.browser().get('/content/places')).status).toBe(401);
    expect((await editor.get('/content/unicorns')).status).toBe(404);

    const created = await create(editor, 'places', PLACE);
    expect(created.record).toMatchObject({
      status: 'draft',
      revision: 1,
      name: { en: 'Test place' },
      published_data: null,
    });
    expect(created).toMatchObject({ live: false, created_by_name: EDITOR.name, actions: ['submit'], editable: true });

    const list = await editor.get('/content/places');
    expect(list.body?.items).toEqual([
      expect.objectContaining({
        id: created.record.id,
        title: 'Test place',
        status: 'draft',
        live: false,
        photo_id: null,
        quality: null,
      }),
    ]);
    expect((await editor.get('/content/places?status=published')).body?.items).toEqual([]);
  });

  it('check every field and name the problems', async () => {
    const { editor } = await team();
    const fieldsOf = async (data: unknown) => {
      const res = await editor.post('/content/places', { data });
      expect(res.status).toBe(400);
      return res.body?.fields;
    };
    expect(await fieldsOf({ ...PLACE, name: { en: '  ' } })).toContainEqual({
      field: 'name.en',
      message: 'text_required',
    });
    expect(await fieldsOf({ ...PLACE, lng: 35.1 })).toContainEqual({ field: 'lat', message: 'location_incomplete' });
    expect(await fieldsOf({ ...PLACE, official_url: 'not a link' })).toContainEqual({
      field: 'official_url',
      message: 'url_invalid',
    });
    expect(await fieldsOf({ ...PLACE, category: 'castle' })).toContainEqual({
      field: 'category',
      message: 'choice_required',
    });
    expect(await fieldsOf({ ...PLACE, status: 'published' })).toHaveLength(1);
    expect(await fieldsOf({ ...PLACE, source_id: '01JB0000000000000000000000' })).toContainEqual({
      field: 'source_id',
      message: 'source_unknown',
    });

    const event = {
      title: { en: 'Test event' },
      description: null,
      lng: null,
      lat: null,
      booking_url: null,
      price_info: null,
    };
    const bad = await editor.post('/content/events', {
      data: { ...event, ...EMPTY_PROVENANCE, starts_at: '2026-12-02T18:00:00Z', ends_at: '2026-12-01T18:00:00Z' },
    });
    expect(bad.body?.fields).toContainEqual({ field: 'ends_at', message: 'ends_before_start' });
    const good = await create(editor, 'events', {
      ...event,
      ...EMPTY_PROVENANCE,
      starts_at: '2026-12-01T18:00:00Z',
      ends_at: null,
    });
    expect(good.record.starts_at).toBe('2026-12-01T18:00:00.000Z');
  });

  it('store empty text and links as empty, not as blank strings', async () => {
    const { editor } = await team();
    const created = await create(editor, 'places', {
      ...PLACE,
      summary: { en: '' },
      official_url: '  ',
      verified_by: '',
    });
    expect(created.record).toMatchObject({ summary: null, official_url: null, verified_by: null });
  });

  it('are not recommended unless ticked (Q67: the Home row)', async () => {
    const { editor } = await team();
    const created = await create(editor, 'places', PLACE);
    expect(created.record.recommended).toBe(false);
    const ticked = await save(editor, 'places', created, { recommended: true });
    expect(detail(ticked).record).toMatchObject({ recommended: true, revision: 2 });
    const bad = await editor.post('/content/amenities', {
      data: { type: 'water', name: { en: 'Test water' }, notes: null, recommended: 'yes', ...EMPTY_PROVENANCE },
    });
    expect(bad.body?.fields).toContainEqual({ field: 'recommended', message: 'choice_required' });
  });

  it('save only from the version the person saw', async () => {
    const { owner, editor } = await team();
    const created = await create(editor, 'places', PLACE);
    const first = await save(editor, 'places', created, { name: { en: 'Renamed' } });
    expect(first.status).toBe(200);
    expect(detail(first).record).toMatchObject({ revision: 2, name: { en: 'Renamed' } });
    expect(detail(first).updated_by_name).toBe(EDITOR.name);

    // The owner still has revision 1 open.
    const stale = await save(owner, 'places', created, { name: { en: 'Other name' } });
    expect(stale).toMatchObject({ status: 409, body: { error: 'revision_conflict' } });

    const unchanged = await save(editor, 'places', detail(first), {});
    expect(detail(unchanged).record.revision).toBe(2);
  });
});

describe('the status workflow', () => {
  it('lets editors send for review, and only the owner publish or send back', async () => {
    const { owner, editor } = await team();
    const created = await create(editor, 'places', PLACE);
    const submitted = await act(editor, 'places', created, 'submit');
    expect(detail(submitted).record.status).toBe('in_review');
    expect(detail(submitted).actions).toEqual(['withdraw']);

    expect(await act(editor, 'places', detail(submitted), 'publish')).toMatchObject({
      status: 403,
      body: { error: 'forbidden' },
    });
    const asOwner = detail(await owner.get(`/content/places/${created.record.id}`));
    expect(asOwner.actions).toEqual(['send_back', 'publish']);

    const sentBack = await act(owner, 'places', asOwner, 'send_back', 'Please add the source.');
    expect(detail(sentBack).record.status).toBe('draft');
    const log = await owner.get('/audit');
    expect(log.body?.entries).toContainEqual(
      expect.objectContaining({ action: 'content.send_back', note: 'Please add the source.', title: 'Test place' }),
    );
  });

  it('refuses an action from the wrong status or an old version', async () => {
    const { editor } = await team();
    const created = await create(editor, 'places', PLACE);
    const submitted = detail(await act(editor, 'places', created, 'submit'));
    expect(await act(editor, 'places', submitted, 'submit')).toMatchObject({
      status: 409,
      body: { error: 'not_allowed_now' },
    });
    expect(await act(editor, 'places', created, 'withdraw')).toMatchObject({
      status: 409,
      body: { error: 'revision_conflict' },
    });
  });

  it('publishes only with a location, a photo and no [TBD]; no source or verification (Q84)', async () => {
    const { owner } = await team();
    const created = await create(owner, 'places', PLACE);
    const blocked = await act(owner, 'places', created, 'publish');
    expect(blocked).toMatchObject({ status: 422, body: { error: 'publish_blocked' } });
    expect((blocked.body?.problems as { message: string }[]).map((p) => p.message)).toEqual([
      'location_missing',
      'photo_missing',
    ]);
    expect(created.problems).toEqual(blocked.body?.problems);

    const withTbd = await withPhoto(
      owner,
      detail(
        await save(owner, 'places', created, {
          summary: { en: 'Opening hours [TBD]' },
          lng: 35.44,
          lat: 30.32,
        }),
      ),
    );
    expect(withTbd.problems).toEqual([{ field: 'summary.en', message: 'tbd_present' }]);
    expect((await act(owner, 'places', withTbd, 'publish')).status).toBe(422);

    const ready = detail(await save(owner, 'places', withTbd, { summary: { en: 'A short summary' } }));
    expect(ready.problems).toEqual([]);
    const published = detail(await act(owner, 'places', await withPhoto(owner, ready), 'publish'));
    expect(published).toMatchObject({ live: true, record: { status: 'published' } });
    expect(published.record.published_data).toMatchObject({
      id: created.record.id,
      status: 'published',
      summary: { en: 'A short summary' },
    });
    expect(published.record.published_data).not.toHaveProperty('published_data');
  });

  it('needs no source link for a field recording', async () => {
    const { owner } = await team();
    const sourceId = await addSource(owner, 'field');
    const created = await create(owner, 'places', {
      ...PLACE,
      lng: 35.44,
      lat: 30.32,
      source_id: sourceId,
      verified_by: OWNER.name,
      last_verified: '2026-11-04',
    });
    expect(created.problems).toEqual([{ field: 'gallery', message: 'photo_missing' }]);
    expect((await withPhoto(owner, created)).problems).toEqual([]);
  });

  it('refuses to publish a location outside Petra District', async () => {
    const { owner } = await team();
    const sourceId = await addSource(owner, 'field');
    const outside = await create(owner, 'places', {
      ...PLACE,
      lng: 35.2,
      lat: 30.32,
      source_id: sourceId,
      verified_by: OWNER.name,
      last_verified: '2026-11-04',
    });
    expect(outside.problems).toContainEqual({ field: 'lng', message: 'outside_boundary' });
    const refused = await act(owner, 'places', await withPhoto(owner, outside), 'publish');
    expect(refused).toMatchObject({ status: 422, body: { problems: [{ field: 'lng', message: 'outside_boundary' }] } });
  });

  it('keeps the published version live while a change waits, and can discard the change', async () => {
    const { owner, editor } = await team();
    const sourceId = await addSource(owner, 'field');
    const ready = await create(owner, 'places', {
      ...PLACE,
      lng: 35.44,
      lat: 30.32,
      source_id: sourceId,
      verified_by: OWNER.name,
      last_verified: '2026-11-04',
    });
    const published = detail(await act(owner, 'places', await withPhoto(owner, ready), 'publish'));

    const changed = detail(await save(editor, 'places', published, { name: { en: 'New name' } }));
    expect(changed).toMatchObject({ live: true, record: { status: 'draft', name: { en: 'New name' } } });
    expect(changed.record.published_data).toMatchObject({ name: { en: 'Test place' } });
    expect(changed.actions).toEqual(['submit', 'discard']);
    const list = await owner.get('/content/places');
    expect(list.body?.items).toEqual([expect.objectContaining({ status: 'draft', live: true, title: 'New name' })]);

    const discarded = detail(await act(editor, 'places', changed, 'discard'));
    expect(discarded).toMatchObject({ live: true, record: { status: 'published', name: { en: 'Test place' } } });

    const again = detail(await save(editor, 'places', discarded, { name: { en: 'New name' } }));
    const republished = detail(await act(owner, 'places', again, 'publish'));
    expect(republished.record.published_data).toMatchObject({ name: { en: 'New name' } });
  });

  it('deletes permanently, by the owner only, with what belongs only to the record (Q90)', async () => {
    const { api, owner, editor } = await team();
    const ready = await create(owner, 'places', { ...PLACE, category: 'food', lng: 35.44, lat: 30.32 });
    const published = detail(await act(owner, 'places', await withPhoto(owner, ready), 'publish'));
    expect(published.can_delete).toBe(true);
    const offer = detail(
      await owner.post('/content/offers', {
        data: { title: { en: 'Test offer' }, place_id: published.record.id, ends_on: '2026-12-31' },
      }),
    );
    const id = published.record.id;
    expect(detail(await editor.get(`/content/places/${id}`)).can_delete).toBe(false);
    expect((await editor.post(`/content/places/${id}/delete`, { revision: published.record.revision })).status).toBe(
      403,
    );
    // The version the owner saw.
    expect((await owner.post(`/content/places/${id}/delete`, { revision: 1 })).status).toBe(409);

    const deleted = await owner.post(`/content/places/${id}/delete`, { revision: published.record.revision });
    expect(deleted.status).toBe(200);
    expect(deleted.body?.deleted).toEqual([
      { type: 'offers', id: offer.record.id, title: 'Test offer', live: false },
      { type: 'places', id, title: 'Test place', live: true },
    ]);
    expect((await owner.get(`/content/places/${id}`)).status).toBe(404);
    expect((await owner.get(`/content/offers/${offer.record.id}`)).status).toBe(404);
    // Its photo is gone too (nothing else used it), and its change log, but for one line saying who deleted it.
    expect(await owner.get(`/places/${id}/media`)).toMatchObject({ status: 404 });
    expect(await api.db('media').count({ n: '*' }).first()).toMatchObject({ n: 0 });
    expect(api.uploads.files.size).toBe(0);
    const log = (await owner.get('/audit')).body?.entries as { action: string; entity_id: string }[];
    expect(log.filter((e) => e.entity_id === id).map((e) => e.action)).toEqual(['content.delete']);
  });

  it('never blocks a safety alert with content rules', async () => {
    const { owner } = await team();
    const alert = await create(owner, 'alerts', {
      type: 'other',
      severity: 'info',
      title: { en: 'Test alert' },
      message: { en: 'Test message' },
      starts_at: null,
      ends_at: null,
      ...EMPTY_PROVENANCE,
    });
    expect(alert.record.scope).toEqual({ district: true });
    expect(alert.problems).toEqual([]);
    expect(detail(await act(owner, 'alerts', alert, 'publish')).record.status).toBe('published');
  });

  it('does not publish a trail without segments', async () => {
    const { owner } = await team();
    const sourceId = await addSource(owner, 'field');
    const trail = await create(owner, 'trails', {
      name: { en: 'Test trail' },
      summary: null,
      difficulty: 'easy',
      needs_guide: null,
      needs_extra_ticket: false,
      source_id: sourceId,
      source_url: null,
      verified_by: OWNER.name,
      last_verified: '2026-11-04',
      confidence: 'needs_check',
    });
    expect(trail.record).toMatchObject({ needs_guide: null, needs_extra_ticket: false, length_m: null });
    expect(trail.problems).toEqual([{ field: 'segments', message: 'segments_missing' }]);
  });

  it('counts records per status, and places per category (the dashboard pages)', async () => {
    const { editor } = await team();
    const first = await create(editor, 'places', PLACE);
    await create(editor, 'places', PLACE);
    await create(editor, 'places', { ...PLACE, category: 'food' });
    await act(editor, 'places', first, 'submit');
    const summary = await editor.get('/content/summary');
    expect(summary.body).toMatchObject({
      types: { places: { draft: 2, in_review: 1 }, events: {}, trails: {} },
      groups: { places: { [PLACE.category]: { draft: 1, in_review: 1 }, food: { draft: 1 } }, amenities: {} },
    });
    const list = (await editor.get('/content/places')).body as { items: { group: string | null }[] };
    expect(list.items.map((item) => item.group).sort()).toEqual([PLACE.category, PLACE.category, 'food'].sort());
  });
});

describe('sources', () => {
  it('are added and saved by editors, from the version they saw', async () => {
    const { editor } = await team();
    const id = await addSource(editor);
    const { source } = (await editor.get(`/sources/${id}`)).body as { source: { updated_at: string } };
    const data = {
      name: 'Renamed source',
      type: 'official',
      url: 'https://example.test',
      terms_reviewed_at: null,
      notes: null,
    };
    const saved = await editor.post(`/sources/${id}`, { updated_at: source.updated_at, data });
    expect(saved).toMatchObject({ status: 200, body: { source: { name: 'Renamed source' } } });
    // Saving again from the old version is refused when something changed in between.
    const stale = await editor.post(`/sources/${id}`, { updated_at: '2020-01-01T00:00:00.000Z', data });
    expect(stale).toMatchObject({ status: 409, body: { error: 'revision_conflict' } });
    const bad = await editor.post('/sources', { data: { ...data, type: 'blog' } });
    expect(bad.body?.fields).toContainEqual({ field: 'type', message: 'choice_required' });
    expect(((await editor.get('/sources')).body?.sources as unknown[]).length).toBe(1);
  });
});

describe('the change log', () => {
  it('shows content changes to everyone and user management to the owner only', async () => {
    const { owner, editor } = await team();
    const created = await create(editor, 'places', PLACE);
    await save(editor, 'places', created, { name: { en: 'Renamed' }, summary: { en: 'Short' } });

    const forEditor = (await editor.get('/audit')).body?.entries as { action: string }[];
    expect(forEditor.map((e) => e.action)).toEqual(['content.update', 'content.create']);
    expect(forEditor[0]).toMatchObject({
      user_name: EDITOR.name,
      entity_type: 'places',
      title: 'Renamed',
      fields: ['name', 'summary'],
    });

    const forOwner = (await owner.get('/audit')).body?.entries as { action: string }[];
    expect(forOwner.map((e) => e.action)).toEqual([
      'content.update',
      'content.create',
      'user.invitation_accepted',
      'user.invited',
      'user.setup_owner',
    ]);
  });

  it('comes in pages', async () => {
    const { editor } = await team();
    for (let i = 0; i < 52; i++) await create(editor, 'places', PLACE);
    const first = (await editor.get('/audit')).body as { entries: { id: number }[]; next: number | null };
    expect(first.entries).toHaveLength(50);
    expect(first.next).toBe(first.entries.at(-1)?.id);
    const second = (await editor.get(`/audit?before=${first.next}`)).body as { entries: unknown[]; next: null };
    expect(second).toMatchObject({ next: null });
    expect(second.entries).toHaveLength(2);
  });
});

describe('offers (Q75)', () => {
  const OFFER = {
    title: { en: 'Test deal' },
    details: null,
    place_id: null,
    activity_id: null,
    starts_on: null,
    ends_on: '2099-12-31',
    ...EMPTY_PROVENANCE,
  };
  const EXPERIENCE = {
    title: { en: 'Test experience' },
    description: null,
    kind: 'cooking',
    provider: null,
    duration_min: null,
    place_id: null,
    lng: null,
    lat: null,
    booking_url: null,
    price_info: null,
    recommended: false,
    ...EMPTY_PROVENANCE,
  };

  it('come from exactly one restaurant, place to stay or experience, and have a last day', async () => {
    const { editor } = await team();
    const fieldsOf = async (data: unknown) => {
      const res = await editor.post('/content/offers', { data });
      expect(res.status).toBe(400);
      return res.body?.fields;
    };
    const landmark = await create(editor, 'places', PLACE);
    const restaurant = await create(editor, 'places', { ...PLACE, category: 'food' });
    const experience = await create(editor, 'activities', EXPERIENCE);
    expect(await fieldsOf(OFFER)).toContainEqual({ field: 'place_id', message: 'offer_provider_missing' });
    expect(
      await fieldsOf({ ...OFFER, place_id: restaurant.record.id, activity_id: experience.record.id }),
    ).toContainEqual({ field: 'activity_id', message: 'offer_provider_both' });
    expect(await fieldsOf({ ...OFFER, place_id: restaurant.record.id, ends_on: '' })).toContainEqual({
      field: 'ends_on',
      message: 'date_required',
    });
    expect(
      await fieldsOf({ ...OFFER, place_id: restaurant.record.id, starts_on: '2099-12-31', ends_on: '2099-01-01' }),
    ).toContainEqual({ field: 'ends_on', message: 'ends_before_start' });
    expect(await fieldsOf({ ...OFFER, place_id: landmark.record.id })).toEqual([
      { field: 'place_id', message: 'offer_place_category' },
    ]);

    const made = await create(editor, 'offers', { ...OFFER, place_id: restaurant.record.id });
    expect(made.record).toMatchObject({ status: 'draft', ends_on: '2099-12-31', place_id: restaurant.record.id });
    expect(await create(editor, 'offers', { ...OFFER, activity_id: experience.record.id })).toMatchObject({
      record: { activity_id: experience.record.id, place_id: null },
    });
  });

  it('are published only while their provider is in the app, and not after their last day', async () => {
    const { owner } = await team();
    const provenance = {
      source_id: await addSource(owner),
      source_url: 'https://example.test/page',
      verified_by: OWNER.name,
      last_verified: '2026-11-06',
    };
    // How long: needed to publish (Q292).
    const experience = await create(owner, 'activities', { ...EXPERIENCE, duration_min: 120, ...provenance });
    const offer = await create(owner, 'offers', { ...OFFER, activity_id: experience.record.id, ...provenance });
    expect(offer.problems).toEqual([{ field: 'activity_id', message: 'provider_not_live' }]);

    expect((await act(owner, 'activities', experience, 'publish')).status).toBe(200);
    const ready = detail(await owner.get(`/content/offers/${offer.record.id}`));
    expect(ready.problems).toEqual([]);

    const ended = await owner.post(`/content/offers/${offer.record.id}`, {
      revision: ready.record.revision,
      data: { ...OFFER, activity_id: experience.record.id, ...provenance, ends_on: '2020-01-31' },
    });
    expect(detail(ended).problems).toEqual([{ field: 'ends_on', message: 'offer_ended' }]);
  });
});
