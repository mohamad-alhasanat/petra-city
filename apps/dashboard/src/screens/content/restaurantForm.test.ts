import { describe, expect, it } from 'vitest';
import { previewMenu, previewRestaurantOf } from '../../preview/restaurant.ts';
import {
  NO_RESTAURANT,
  dishesIn,
  moved,
  newDish,
  newSection,
  restaurantEditOf,
  restaurantText,
} from './restaurantForm.ts';

describe("a restaurant's answers in the form (Stage F10)", () => {
  it('read nothing as nothing, and write nothing as an empty form', () => {
    expect(restaurantEditOf('')).toEqual(NO_RESTAURANT);
    expect(restaurantEditOf('not json')).toEqual(NO_RESTAURANT);
    expect(restaurantEditOf(JSON.stringify({ stay: { pets: 'allowed' } }))).toEqual(NO_RESTAURANT);
    expect(restaurantText(NO_RESTAURANT)).toBe('');
    expect(restaurantText({ ...NO_RESTAURANT, meals: [], features: [], dietary: [], menu: [] })).toBe('');
  });

  it('keep what is typed, and drop values that are not the built-in ones', () => {
    const dish = { ...newDish(), name: { en: 'Test soup' }, price_fils: '2,5x', dietary: ['vegan'] };
    const restaurant = {
      ...NO_RESTAURANT,
      meals: ['lunch'],
      price_level: 'budget' as const,
      menu_tax: 'added' as const,
      menu: [{ name: { en: 'Test starters' }, dishes: [dish] }],
    };
    const back = restaurantEditOf(restaurantText(restaurant));
    expect(back).toEqual(restaurant);
    const odd = restaurantEditOf(
      JSON.stringify({ restaurant: { price_level: 'cheap', alcohol: 'sometimes', menu: [{ dishes: [{}] }] } }),
    );
    expect(odd).toMatchObject({ price_level: null, alcohol: null });
    expect(odd.menu).toEqual([{ name: null, dishes: [newDish()] }]);
  });

  it('starts a section with one empty dish, counts dishes, and moves an item', () => {
    expect(newSection()).toEqual({ name: null, dishes: [newDish()] });
    expect(dishesIn([newSection(), { name: null, dishes: [newDish(), newDish()] }])).toBe(3);
    expect(dishesIn(null)).toBe(0);
    expect(moved(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moved(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'c', 'b']);
  });
});

describe('a restaurant in the preview (Stage F10, canvas board 2)', () => {
  const record = (restaurant: unknown) => ({ details: { restaurant } });

  it('shows only named sections with named dishes, and a price once typed as a number', () => {
    const preview = previewRestaurantOf(
      record({
        price_level: 'upscale',
        meals: ['dinner'],
        menu: [
          { name: { en: 'Test mains' }, dishes: [{ name: { en: 'Test lamb' }, price_fils: 9500 }, { name: null }] },
          { name: { en: 'Test drinks' }, dishes: [{ name: { en: 'Test tea' }, price_fils: '1,x' }] },
          { name: null, dishes: [{ name: { en: 'Lost' } }] },
        ],
      }),
    );
    expect(preview).toMatchObject({ priceLevel: 'upscale', meals: ['dinner'], tax: null });
    expect(preview?.menu).toEqual([
      { name: 'Test mains', dishes: [{ name: 'Test lamb', description: '', price: 9500, dietary: [] }] },
      { name: 'Test drinks', dishes: [{ name: 'Test tea', description: '', price: null, dietary: [] }] },
    ]);
    expect(previewRestaurantOf({ details: null })).toBeNull();
  });

  it('shows a short menu in full and the first dishes of a long one', () => {
    const dishes = (n: number) => Array.from({ length: n }, (_, i) => ({ name: { en: `Dish ${i}` } }));
    const short = previewRestaurantOf(record({ menu: [{ name: { en: 'S' }, dishes: dishes(6) }] }));
    expect(short && previewMenu(short)).toMatchObject({ total: 6, more: false });
    const long = previewRestaurantOf(
      record({
        menu: [
          { name: { en: 'A' }, dishes: dishes(4) },
          { name: { en: 'B' }, dishes: dishes(3) },
          { name: { en: 'C' }, dishes: dishes(1) },
        ],
      }),
    );
    const shown = long ? previewMenu(long) : null;
    expect(shown?.total).toBe(8);
    expect(shown?.more).toBe(true);
    expect(shown?.sections.map((s) => [s.name, s.dishes.length])).toEqual([
      ['A', 2],
      ['B', 2],
    ]);
  });
});
