import { afterEach, describe, expect, it } from 'vitest';
import { ACTIVITY_KINDS, categoryOf } from '@petra-city/shared';
import type { OptionLists, OptionView } from '@petra-city/shared';
import { addEditor, setUpOwner, startApi, stopApis, verifiedVisitor } from '../testing/api.ts';

afterEach(stopApis);

// Test options only.
const listOf = (body: unknown, list: keyof OptionLists) =>
  ((body as { lists: OptionLists }).lists[list] ?? []) as OptionView[];

describe('choice lists (Q88)', () => {
  it('are edited by the owner: add, rename, reorder, and delete an unused option of his own', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const { editor } = await addEditor(api, owner);

    const all = await editor.get('/options');
    // Tour Guides does not depend on the experience types (Q149): its mark is not in the list.
    expect(listOf(all.body, 'activity_kind').map((o) => o.value)).toEqual([...ACTIVITY_KINDS]);
    expect(listOf(all.body, 'accommodation_type')).toEqual([]);
    expect((await editor.post('/options', { list: 'activity_kind', label: 'Test kind' })).status).toBe(403);

    const added = await owner.post('/options', { list: 'activity_kind', label: 'Test Kind-One' });
    expect(added.status).toBe(201);
    const option = listOf(added.body, 'activity_kind').at(-1)!;
    expect(option).toEqual({
      id: option.id,
      value: 'test_kind_one',
      label: 'Test Kind-One',
      system: false,
      waiting: false,
      // Only Trip interests say what they include (Stage G1).
      rules: null,
      updated_at: option.updated_at,
    });
    // The same words again make a second value.
    const again = await owner.post('/options', { list: 'activity_kind', label: 'Test Kind One' });
    expect(listOf(again.body, 'activity_kind').at(-1)?.value).toBe('test_kind_one_2');
    // Built-in lists take no new options.
    expect((await owner.post('/options', { list: 'node_type', label: 'Test point' })).status).toBe(409);

    api.advance(1000);
    // There is no "Providers can choose it" any more (Q150): only the words change.
    const withBox = await owner.post(`/options/${option.id}`, {
      updated_at: option.updated_at,
      label: 'Test kind renamed',
      providers: false,
    });
    expect(withBox.status).toBe(400);
    const renamed = await owner.post(`/options/${option.id}`, {
      updated_at: option.updated_at,
      label: 'Test kind renamed',
    });
    expect(listOf(renamed.body, 'activity_kind').find((o) => o.id === option.id)).toMatchObject({
      label: 'Test kind renamed',
      value: 'test_kind_one',
    });
    const stale = await owner.post(`/options/${option.id}`, { updated_at: option.updated_at, label: 'Old' });
    expect(stale.status).toBe(409);

    const ids = listOf(renamed.body, 'activity_kind').map((o) => o.id);
    const reordered = await owner.post('/options/order', { list: 'activity_kind', ids: [...ids].reverse() });
    expect(listOf(reordered.body, 'activity_kind')[0]?.label).toBe('Test Kind One');

    // An experience of the new kind is in Things To Do; the kind cannot go while it is used.
    const made = await owner.post('/content/activities', {
      data: { title: { en: 'Test experience' }, kind: 'test_kind_one', recommended: false },
    });
    expect(made.status).toBe(201);
    expect(categoryOf('activities', { kind: 'test_kind_one' })).toBe('things_to_do');
    const unknown = await owner.post('/content/activities', {
      data: { title: { en: 'Test' }, kind: 'no_such_kind', recommended: false },
    });
    expect(unknown.body?.fields).toEqual([{ field: 'kind', message: 'choice_required' }]);
    // A record made on the Tour Guides page carries the Tour Guides mark, which is not an experience type (Q149).
    const tour = await owner.post('/content/activities', {
      data: { title: { en: 'Test tour' }, kind: 'guided_tour', recommended: false },
    });
    expect(tour.status).toBe(201);
    expect(categoryOf('activities', { kind: 'guided_tour' })).toBe('tour_guides');
    const inUse = await owner.post(`/options/${option.id}/delete`, {});
    expect(inUse).toMatchObject({ status: 409, body: { error: 'option_in_use', count: 1 } });

    // An open list's built-in option goes like any other once no record uses it (Q142)…
    const builtIn = listOf(all.body, 'activity_kind').find((o) => o.value === 'cooking')!;
    const gone = await owner.post(`/options/${builtIn.id}/delete`, {});
    expect(gone.status).toBe(200);
    expect(listOf(gone.body, 'activity_kind').some((o) => o.value === 'cooking')).toBe(false);
    const trip = listOf(all.body, 'price_unit').find((o) => o.value === 'trip')!;
    expect((await owner.post(`/options/${trip.id}/delete`, {})).status).toBe(200);
    // …except the price units bookings count with, and a built-in list's values.
    for (const unit of ['person', 'hour', 'night']) {
      const needed = listOf(all.body, 'price_unit').find((o) => o.value === unit)!;
      expect((await owner.post(`/options/${needed.id}/delete`, {})).body?.error).toBe('option_needed');
    }
    const point = listOf(all.body, 'node_type').find((o) => o.value === 'junction')!;
    expect((await owner.post(`/options/${point.id}/delete`, {})).body?.error).toBe('option_built_in');
    const second = listOf(again.body, 'activity_kind').at(-1)!;
    const deleted = await owner.post(`/options/${second.id}/delete`, {});
    expect(listOf(deleted.body, 'activity_kind').some((o) => o.id === second.id)).toBe(false);

    // The change log names an option by its words while it exists.
    const log = (await owner.get('/audit')).body?.entries as { action: string; entity_id: string; title: string }[];
    expect(log.find((e) => e.action === 'option.update' && e.entity_id === option.id)?.title).toBe('Test kind renamed');
    expect(log.find((e) => e.action === 'option.delete')?.title).toBeNull();
  });

  it('give providers every option of their lists (Q150), and types for places and transport', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    await owner.post('/options', { list: 'accommodation_type', label: 'Test camp' });
    const { auth } = await verifiedVisitor(api);
    const res = await api.browser().send('GET', '/account/options', undefined, auth);
    expect(res.status).toBe(200);
    expect(listOf(res.body, 'activity_kind').map((o) => o.value)).toEqual([...ACTIVITY_KINDS]);
    expect(listOf(res.body, 'accommodation_type').map((o) => o.label)).toEqual(['Test camp']);
    expect(listOf(res.body, 'price_unit')).toHaveLength(5);
  });
});
