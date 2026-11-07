// Photos and audio (task 1.6). The files are made-up test bytes, not photos or recordings of anything.
import { afterEach, describe, expect, it } from 'vitest';
import type { MediaView, PlaceMediaView } from '@petra-city/shared';
import type { Browser } from '../testing/api.ts';
import { addEditor, setUpOwner, startApi, stopApis, testWebp } from '../testing/api.ts';

afterEach(stopApis);

const PLACE = {
  name: { en: 'Test place' },
  summary: null,
  description: null,
  category: 'landmark',
  lng: null,
  lat: null,
  official_url: null,
  hours: null,
  ticket_info: null,
  source_id: null,
  source_url: null,
  verified_by: null,
  last_verified: null,
  confidence: 'needs_check',
};

/** A tiny made-up MP3 (an ID3 header). */
const testMp3 = () => {
  const bytes = new Uint8Array(64);
  bytes.set(new TextEncoder().encode('ID3'), 0);
  return bytes;
};

const media = (reply: { body: Record<string, unknown> | null }) => reply.body?.media as MediaView;

async function newPlace(browser: Browser) {
  const res = await browser.post('/content/places', { data: PLACE });
  return (res.body as { record: { id: string } }).record.id;
}

describe('uploads', () => {
  it('store a converted photo once, by its fingerprint, for signed-in editors only', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { editor } = await addEditor(api, owner);
    const first = await editor.upload('/media/upload?kind=image&width=1600&height=1200', testWebp(1), 'image/webp');
    expect(first.status).toBe(201);
    expect(media(first)).toMatchObject({
      kind: 'image',
      mime: 'image/webp',
      width: 1600,
      height: 1200,
      origin: 'real_photo',
      alt: '',
    });
    const again = await owner.upload('/media/upload?kind=image&width=1600&height=1200', testWebp(1), 'image/webp');
    expect(again).toMatchObject({ status: 200, body: { reused: true } });
    expect(media(again).id).toBe(media(first).id);

    const file = await fetch(`${owner.base}${media(first).url}`, { headers: { cookie: owner.cookie ?? '' } });
    expect(file.status).toBe(200);
    expect(file.headers.get('content-type')).toBe('image/webp');
    expect(file.headers.get('cache-control')).toContain('private');
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(testWebp(1));
    expect((await fetch(`${owner.base}${media(first).url}`)).status).toBe(401);
  });

  it('refuse other sites, other file types and files that are not what they claim', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const url = '/media/upload?kind=image&width=10&height=10';
    expect((await owner.upload(url, testWebp(), 'image/webp', null)).status).toBe(403);
    expect((await owner.upload(url, testWebp(), 'image/webp', 'https://elsewhere.test')).status).toBe(403);
    expect((await owner.upload(url, testWebp(), 'image/png')).status).toBe(415);
    expect((await owner.upload(url, testMp3(), 'image/webp')).body?.fields).toEqual([
      { field: 'file', message: 'file_type' },
    ]);
    expect((await owner.upload('/media/upload?kind=image', testWebp(), 'image/webp')).status).toBe(400);
    expect((await api.browser().upload(url, testWebp(), 'image/webp')).status).toBe(401);
  });

  it('take audio as recorded, with its length', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const up = await owner.upload('/media/upload?kind=audio&duration=95.5', testMp3(), 'audio/mpeg');
    expect(up.status).toBe(201);
    expect(media(up)).toMatchObject({ kind: 'audio', mime: 'audio/mpeg', duration_s: 95.5 });
  });
});

describe("a place's photos and audio", () => {
  it('are attached in order, described, reordered and detached; the first photo opens the place', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const placeId = await newPlace(owner);
    const a = media(await owner.upload('/media/upload?kind=image&width=10&height=10', testWebp(1), 'image/webp'));
    const b = media(await owner.upload('/media/upload?kind=image&width=10&height=10', testWebp(2), 'image/webp'));
    const voice = media(await owner.upload('/media/upload?kind=audio&duration=60', testMp3(), 'audio/mpeg'));
    await owner.post(`/places/${placeId}/media`, { media_id: a.id, role: 'gallery' });
    await owner.post(`/places/${placeId}/media`, { media_id: b.id, role: 'gallery' });
    const withAudio = (await owner.post(`/places/${placeId}/media`, { media_id: voice.id, role: 'audio_guide' }))
      .body as unknown as PlaceMediaView;
    expect(withAudio.gallery.map((m) => m.id)).toEqual([a.id, b.id]);
    expect(withAudio.audio.map((m) => m.id)).toEqual([voice.id]);
    // A photo cannot be the audio guide.
    expect(
      (await owner.post(`/places/${placeId}/media`, { media_id: a.id, role: 'audio_guide' })).body?.fields,
    ).toEqual([{ field: 'media_id', message: 'media_wrong_kind' }]);

    const problems = async () =>
      ((await owner.get(`/content/places/${placeId}`)).body as { problems: { field: string; message: string }[] })
        .problems;
    expect(await problems()).toContainEqual({ field: 'gallery', message: 'alt_missing' });
    for (const m of [a, b]) {
      await owner.post(`/media/${m.id}`, {
        revision: m.revision,
        data: {
          alt: { en: 'Test description' },
          credit: 'Test',
          source_id: null,
          source_url: null,
          verified_by: null,
          last_verified: null,
          confidence: 'needs_check',
        },
      });
    }
    expect((await problems()).filter((p) => p.field === 'gallery')).toEqual([]);

    const reordered = (await owner.post(`/places/${placeId}/media/order`, { media_ids: [b.id, a.id] }))
      .body as unknown as PlaceMediaView;
    expect(reordered.gallery.map((m) => m.id)).toEqual([b.id, a.id]);
    expect((await owner.post(`/places/${placeId}/media/order`, { media_ids: [b.id] })).status).toBe(409);

    const detached = (await owner.post(`/places/${placeId}/media/${b.id}/remove`, {}))
      .body as unknown as PlaceMediaView;
    expect(detached.gallery.map((m) => m.id)).toEqual([a.id]);
    // Nothing else used it: the photo and its file are deleted permanently (Q90).
    expect((await owner.get(`/media/${b.id}`)).status).toBe(404);
    expect((await owner.get(`/media/${a.id}`)).status).toBe(200);
  });
});

describe('links between records (task 1.6)', () => {
  it('accept an existing place for an event, and trails or segments for an alert', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const placeId = await newPlace(owner);
    const event = {
      title: { en: 'Test event' },
      description: null,
      starts_at: null,
      ends_at: null,
      recurrence: {
        freq: 'weekly',
        days: ['mon', 'wed'],
        from: null,
        until: null,
        start_time: '20:30',
        end_time: null,
      },
      lng: null,
      lat: null,
      booking_url: null,
      price_info: null,
      source_id: null,
      source_url: null,
      verified_by: null,
      last_verified: null,
      confidence: 'needs_check',
    };
    const ok = await owner.post('/content/events', { data: { ...event, place_id: placeId } });
    expect(ok.status).toBe(201);
    expect((ok.body as { record: Record<string, unknown> }).record).toMatchObject({
      place_id: placeId,
      recurrence: { days: ['mon', 'wed'] },
    });
    const missing = await owner.post('/content/events', { data: { ...event, place_id: '01JB0000000000000000000000' } });
    expect(missing.body?.fields).toEqual([{ field: 'place_id', message: 'place_unknown' }]);

    const alert = {
      type: 'other',
      severity: 'info',
      title: { en: 'Test alert' },
      message: { en: 'Test message' },
      starts_at: null,
      ends_at: null,
      source_id: null,
      source_url: null,
      verified_by: null,
      last_verified: null,
      confidence: 'needs_check',
    };
    const whole = await owner.post('/content/alerts', { data: alert });
    expect((whole.body as { record: Record<string, unknown> }).record.scope).toEqual({ district: true });
    const unknown = await owner.post('/content/alerts', {
      data: { ...alert, scope: { trails: ['01JB0000000000000000000000'], edges: [] } },
    });
    expect(unknown.body?.fields).toEqual([{ field: 'scope', message: 'scope_unknown' }]);
    const empty = await owner.post('/content/alerts', { data: { ...alert, scope: { trails: [], edges: [] } } });
    expect(empty.status).toBe(400);
  });
});

describe("an experience's or a service's photos (M2.4)", () => {
  it('are optional, but each one needs a description before publishing', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const made = await owner.post('/content/activities', {
      data: { title: { en: 'Test experience' }, kind: 'cooking', recommended: false },
    });
    const id = (made.body as { record: { id: string } }).record.id;
    const photoProblems = async () =>
      (
        (await owner.get(`/content/activities/${id}`)).body as { problems: { field: string; message: string }[] }
      ).problems.filter((p) => p.field === 'gallery');
    // No photo is fine for an experience (a place needs one).
    expect(await photoProblems()).toEqual([]);
    const photo = media(await owner.upload('/media/upload?kind=image&width=10&height=10', testWebp(3), 'image/webp'));
    await owner.post(`/activities/${id}/media`, { media_id: photo.id, role: 'gallery' });
    expect(await photoProblems()).toEqual([{ field: 'gallery', message: 'alt_missing' }]);
    await owner.post(`/media/${photo.id}`, {
      revision: photo.revision,
      data: {
        alt: { en: 'Test description' },
        credit: 'Test',
        source_id: null,
        source_url: null,
        verified_by: null,
        last_verified: null,
        confidence: 'needs_check',
      },
    });
    expect(await photoProblems()).toEqual([]);
  });
});
