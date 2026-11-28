import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { dishField, dishLine, dishPriceWords, movedItem, saveSection, sectionField, takeSectionResult } from './menu';

// Test words only: the key and its values, so each line says what it asks for.
const t = ((key: string, values?: Record<string, unknown>) =>
  values ? `${key} ${JSON.stringify(values)}` : key) as unknown as TFunction;

describe("a restaurant's menu in Provider Mode (Stage F10)", () => {
  it('hands a section back once', () => {
    saveSection(2, { name: 'Test', dishes: [] });
    expect(takeSectionResult()).toEqual({ index: 2, section: { name: 'Test', dishes: [] } });
    expect(takeSectionResult()).toBeNull();
    saveSection(0, null);
    expect(takeSectionResult()).toEqual({ index: 0, section: null });
  });

  it('names the API fields of a section and its dishes', () => {
    expect(sectionField(1, 'dishes')).toBe('restaurant.menu.1.dishes');
    expect(dishField(1, 3, 'price_fils')).toBe('restaurant.menu.1.dishes.3.price_fils');
  });

  it('moves a dish, and words its price and line', () => {
    expect(movedItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(dishPriceWords(t, '9.5')).toBe('provider.menu.priceJod {"price":"9.5"}');
    expect(dishPriceWords(t, '')).toBe('provider.menu.noPrice');
    expect(dishPriceWords(t, 'nine')).toBe('nine');
    const dish = { name: 'Test', description: ' Test lentils ', price: '', dietary: ['vegan', 'halal'] };
    expect(dishLine(dish, (v) => v.toUpperCase())).toBe('Test lentils · VEGAN · HALAL');
  });
});
