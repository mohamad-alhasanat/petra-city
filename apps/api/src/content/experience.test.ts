// A Things To Do listing's answers (Stage F4; Mohamad, 2026-11-19, Q185–Q193): saved from Provider Mode and the
// dashboard, checked, published to phones, and counted where their choices are used. Test values only.
import { afterEach, describe, expect, it } from 'vitest';
import type { ContentDetail, OptionLists, OptionSuggestionView, OptionView, PackManifest } from '@petra-city/shared';
import type { Browser, TestApi } from '../testing/api.ts';
import { setUpOwner, startApi, stopApis } from '../testing/api.ts';
import { LISTING, approvedProvider, liveListing, send } from '../testing/bookings.ts';

afterEach(stopApis);

/** Test spots: one inside Petra District, one outside it. */
const INSIDE: [number, number] = [35.44, 30.32];
const OUTSIDE: [number, number] = [35.2, 30.32];

const EXPERIENCE = {
  food: true,
  menu: 'Test menu: rice and salad',
  dietary: ['vegetarian', 'halal'],
  participation: 'hands_on',
  led_by: 'chef',
  venue: 'elsewhere',
  venue_info: 'Test farm',
  venue_location: INSIDE,
  private: false,
};

const json = (bytes: Uint8Array | undefined) =>
  bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>) : null;

/** The experiences file of the content pack, as phones read it. */
function packActivities(api: TestApi): Record<string, unknown>[] {
  const manifest = json(api.content.files.get('content/manifest.json')) as unknown as PackManifest;
  const entry = manifest.files.find((f) => f.name === 'activities')!;
  const key = entry.url.replace(/^.*?\/(content\/v\d+\/activities\.json)$/, '$1');
  return (json(api.content.files.get(key)) as { records: Record<string, unknown>[] }).records;
}

const listOf = (body: unknown, list: keyof OptionLists) =>
  ((body as { lists: OptionLists }).lists[list] ?? []) as OptionView[];
const detailsOf = async (owner: Browser, id: string) =>
  ((await owner.get(`/content/activities/${id}`)).body as unknown as ContentDetail).record as unknown as {
    details: unknown;
  };

async function setUp() {
  const api = await startApi();
  const owner = await setUpOwner(api);
  const host = await approvedProvider(api, owner, 'experience', 'host@example.test');
  return { api, owner, host };
}

describe("a Things To Do listing's answers (Stage F4)", () => {
  it("start with the plan's dietary options and who leads it, in open lists (migration 033)", async () => {
    const { owner } = await setUp();
    const lists = (await owner.get('/options')).body;
    expect(listOf(lists, 'dietary').map((o) => [o.value, o.label, o.system])).toEqual([
      ['vegetarian', 'Vegetarian', true],
      ['vegan', 'Vegan', true],
      ['halal', 'Halal', true],
      ['gluten_free', 'Gluten-free', true],
    ]);
    expect(listOf(lists, 'led_by').map((o) => o.value)).toEqual(['guide', 'instructor', 'chef', 'host']);
  });

  it('are saved from Provider Mode and reach phones once published; a tour asks the food questions too', async () => {
    const { api, owner, host } = await setUp();
    const live = await liveListing(host, owner, { experience: EXPERIENCE });
    expect((await detailsOf(owner, live.id)).details).toEqual({
      experience: expect.objectContaining({
        food: true,
        menu: { en: 'Test menu: rice and salad' },
        dietary: ['vegetarian', 'halal'],
        participation: 'hands_on',
        led_by: 'chef',
        venue: 'elsewhere',
        venue_info: { en: 'Test farm' },
        venue_location: INSIDE,
        private: false,
        stops: null,
      }),
    });
    const inPack = packActivities(api).find((r) => r.id === live.id);
    expect((inPack?.details as { experience: { led_by: string } }).experience.led_by).toBe('chef');

    const guide = await approvedProvider(api, owner, 'tour_guide', 'guide@example.test');
    const tour = await liveListing(guide, owner, { tour: { food: true, menu: 'Test lunch', dietary: ['vegan'] } });
    expect((await detailsOf(owner, tour.id)).details).toEqual({
      tour: expect.objectContaining({ food: true, menu: { en: 'Test lunch' }, dietary: ['vegan'] }),
    });
  });

  it('refuse a choice not in its list, and on sending a place outside the district or contact details', async () => {
    const { host } = await setUp();
    const unknown = await send(host, 'POST', '/account/listings', {
      data: { ...LISTING, experience: { food: true, dietary: ['no_such_need'], led_by: 'no_such_lead' } },
    });
    expect(unknown.status).toBe(400);
    expect(unknown.body?.fields).toEqual([
      { field: 'experience.dietary', message: 'choice_required' },
      { field: 'experience.led_by', message: 'choice_required' },
    ]);
    const data = {
      ...LISTING,
      experience: { food: true, menu: 'Write to test@example.test', venue: 'elsewhere', venue_location: OUTSIDE },
    };
    const draft = await send(host, 'POST', '/account/listings', { data });
    expect(draft.status).toBe(201);
    const { type, id, revision } = draft.body as { type: string; id: string; revision: number };
    const sent = await send(host, 'POST', `/account/listings/${type}/${id}`, { revision, data, send: true });
    expect(sent.status).toBe(400);
    expect(sent.body?.fields).toEqual(
      expect.arrayContaining([
        { field: 'experience.menu', message: 'contact_in_text' },
        { field: 'experience.venue_location', message: 'outside_boundary' },
      ]),
    );
  });

  it("are kept from the dashboard only on a Things To Do listing, and a tour keeps only a tour's", async () => {
    const { owner } = await setUp();
    const both = await owner.post('/content/activities', {
      data: {
        title: { en: 'Test cooking' },
        kind: 'cooking',
        recommended: false,
        details: {
          experience: { participation: 'watch', venue: 'elsewhere', venue_location: OUTSIDE },
          tour: { private: true },
        },
      },
    });
    expect(both.status).toBe(201);
    const made = both.body as unknown as ContentDetail;
    expect((made.record as unknown as { details: unknown }).details).toEqual({
      experience: expect.objectContaining({ participation: 'watch', venue: 'elsewhere' }),
    });
    expect(made.problems).toContainEqual({ field: 'details.experience.venue_location', message: 'outside_boundary' });

    const tour = await owner.post('/content/activities', {
      data: {
        title: { en: 'Test tour' },
        kind: 'guided_tour',
        recommended: false,
        details: { experience: { participation: 'watch' } },
      },
    });
    expect((tour.body as unknown as { record: { details: unknown } }).record.details).toBeNull();
  });

  it("keep a choice in use from being deleted, and take the owner's option when a provider's own is swapped", async () => {
    const { owner, host } = await setUp();
    await liveListing(host, owner, { experience: EXPERIENCE });
    const lists = (await owner.get('/options')).body;
    const chef = listOf(lists, 'led_by').find((o) => o.value === 'chef')!;
    expect(await owner.post(`/options/${chef.id}/delete`, {})).toMatchObject({
      status: 409,
      body: { error: 'option_in_use', count: 1 },
    });

    // A provider's own "led by" (Part 4) on a second listing, swapped for the owner's Chef.
    const own = (await send(host, 'POST', '/account/options', { list: 'led_by', label: 'Test cook' })).body
      ?.option as OptionView;
    expect(own.waiting).toBe(true);
    const second = await send(host, 'POST', '/account/listings', {
      data: { ...LISTING, name: 'Test second class', experience: { led_by: own.value } },
    });
    expect(second.status).toBe(201);
    const waiting = (await owner.get('/options/suggestions')).body?.suggestions as OptionSuggestionView[];
    const suggestion = waiting.find((s) => s.label === 'Test cook')!;
    expect(suggestion.listings.map((l) => l.name)).toEqual(['Test second class']);
    const swapped = await owner.post(`/options/${own.id}/swap`, { updated_at: suggestion.updated_at, to: chef.id });
    expect(swapped.status).toBe(200);
    const { id } = second.body as { id: string };
    expect((await detailsOf(owner, id)).details).toEqual({ experience: expect.objectContaining({ led_by: 'chef' }) });
  });
});
