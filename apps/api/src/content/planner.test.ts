// The trip planner, Petra City's part (Stage G1): its numbers, what each trip interest includes, and the listings left
// out of plans. Test values only.
import { afterEach, describe, expect, it } from 'vitest';
import { TRIP_PLANNER_DEFAULTS, TRIP_INTEREST_OPTIONS } from '@petra-city/shared';
import type { OptionView, PackResult, TripPlannerView } from '@petra-city/shared';
import type { TestApi } from '../testing/api.ts';
import { addEditor, setUpOwner, startApi, stopApis } from '../testing/api.ts';

afterEach(stopApis);

const packFile = (api: TestApi, version: number, name: string) => {
  const bytes = api.content.files.get(`content/v${version}/${name}.json`);
  return bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as { records: Record<string, unknown>[] }) : null;
};

describe('Settings → Trip planner (Stage G1)', () => {
  it('keeps the starting numbers until the owner saves his own, and the pack carries them', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { editor } = await addEditor(api, owner);
    expect((await editor.get('/settings/trip-planner')).body).toEqual({
      settings: TRIP_PLANNER_DEFAULTS,
      saved: false,
      left_out: [],
    });
    const settings = { ...TRIP_PLANNER_DEFAULTS, after_stop_min: 20 };
    expect((await editor.post('/settings/trip-planner', { settings })).status).toBe(403);
    // A day that ends before it starts.
    const wrong = await owner.post('/settings/trip-planner', { settings: { ...settings, day_end: '07:00' } });
    expect(wrong.status).toBe(400);
    // The official ticket site (Q302) is only an https link.
    const notSecure = await owner.post('/settings/trip-planner', {
      settings: { ...settings, ticket_url: 'http://tickets.example.com/' },
    });
    expect(notSecure.status).toBe(400);
    expect(notSecure.body?.fields).toContainEqual({ field: 'settings.ticket_url', message: 'url_invalid' });
    const saved = await owner.post('/settings/trip-planner', { settings });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ settings, saved: true });
    const pack = saved.body?.pack as PackResult;
    expect(packFile(api, pack.version as number, 'settings')?.records).toEqual([{ id: 'trip_planner', ...settings }]);
  });

  it('lists the tours and Things To Do listings plans leave out for having no How long (Q292)', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const made = await owner.post('/content/activities', {
      data: { title: { en: 'Test class' }, kind: 'cooking', recommended: false },
    });
    expect(made.status).toBe(201);
    const { id } = (made.body as unknown as { record: { id: string } }).record;
    // Published before How long was needed: its live copy has none.
    await api
      .db('activities')
      .where({ id })
      .update({ published_data: JSON.stringify({ id, title: { en: 'Test class' }, kind: 'cooking' }) });
    const view = (await owner.get('/settings/trip-planner')).body as unknown as TripPlannerView;
    expect(view.left_out).toEqual([{ id, name: 'Test class', provider: null }]);
  });
});

describe('Choice lists → Trip interests (Stage G1, Q284)', () => {
  it('start with the canvas options, and the owner says what each includes', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const lists = (await owner.get('/options')).body?.lists as Record<string, OptionView[]>;
    const interests = lists.trip_interest ?? [];
    expect(interests.map((o) => o.value)).toEqual([...TRIP_INTEREST_OPTIONS]);
    expect(interests[0]?.rules).toEqual({
      categories: ['archaeological_sites', 'tour_guides'],
      kinds: null,
      trails: 'none',
      trail_ids: [],
    });
    const food = interests.find((o) => o.value === 'food_cooking') as OptionView;
    const rules = { categories: ['restaurants', 'things_to_do'], kinds: ['cooking'], trails: 'none', trail_ids: [] };
    // Only the Things To Do types of their list, and trails that exist.
    const wrongKind = await owner.post(`/options/${food.id}/rules`, {
      updated_at: food.updated_at,
      rules: { ...rules, kinds: ['test_not_a_type'] },
    });
    expect(wrongKind.status).toBe(400);
    const wrongTrail = await owner.post(`/options/${food.id}/rules`, {
      updated_at: food.updated_at,
      rules: { ...rules, trails: 'chosen', trail_ids: ['01JTEST0000000000000000099'] },
    });
    expect(wrongTrail.status).toBe(400);

    api.advance(1000);
    const saved = await owner.post(`/options/${food.id}/rules`, { updated_at: food.updated_at, rules });
    expect(saved.status).toBe(200);
    const after = (saved.body?.lists as Record<string, OptionView[]>).trip_interest?.find((o) => o.id === food.id);
    expect(after?.rules).toEqual(rules);
    const pack = saved.body?.pack as PackResult;
    const options = packFile(api, pack.version as number, 'options')?.records ?? [];
    expect(options.find((r) => r.id === 'trip_interest:food_cooking')).toMatchObject({ rules });
    // Other lists carry no rules.
    expect(options.find((r) => r.list === 'meal')).not.toHaveProperty('rules');

    // The version shown is old now; another list's option has no rules.
    expect((await owner.post(`/options/${food.id}/rules`, { updated_at: food.updated_at, rules })).status).toBe(409);
    const meal = lists.meal?.[0] as OptionView;
    expect((await owner.post(`/options/${meal.id}/rules`, { updated_at: meal.updated_at, rules })).status).toBe(409);
  });
});
