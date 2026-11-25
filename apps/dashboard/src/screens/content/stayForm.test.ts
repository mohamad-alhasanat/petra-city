import { describe, expect, it } from 'vitest';
import { NO_STAY, newRoom, stayEditOf, stayHasRooms, stayText, typedTime } from './stayForm.ts';

describe("a place to stay's answers in the form (Stage F8)", () => {
  it('read nothing as nothing, and write nothing as an empty form', () => {
    expect(stayEditOf('')).toEqual(NO_STAY);
    expect(stayEditOf('not json')).toEqual(NO_STAY);
    expect(stayEditOf(JSON.stringify({ transport: { service: 'one_way' } }))).toEqual(NO_STAY);
    expect(stayText(NO_STAY)).toBe('');
    expect(stayText({ ...NO_STAY, facilities: [], rooms: [] })).toBe('');
  });

  it('keep what is typed, and drop values that are not the built-in ones', () => {
    const room = { ...newRoom(), name: { en: 'Test room' }, price_fils: 45000, breakfast: 'included' as const };
    const stay = { ...NO_STAY, check_in_from: '14:00', pets: 'not_allowed' as const, rooms: [room] };
    const back = stayEditOf(stayText(stay));
    expect(back).toEqual(stay);
    expect(stayHasRooms(back)).toBe(true);
    const odd = stayEditOf(
      JSON.stringify({ stay: { pets: 'dragons', rooms: [{ id: 'roomone', breakfast: 'cake' }] } }),
    );
    expect(odd.pets).toBeNull();
    expect(odd.rooms?.[0]).toMatchObject({ id: 'roomone', breakfast: null, count: 1, whole_place: false });
  });

  it('starts a room type with one room, and reads a time box', () => {
    expect(newRoom()).toMatchObject({ count: 1, extra_beds: 0, cribs: false, price_fils: null });
    expect(newRoom().id).toMatch(/^[a-z0-9]{4,16}$/);
    expect(typedTime(' 14:00 ')).toBe('14:00');
    expect(typedTime('')).toBeNull();
  });
});
