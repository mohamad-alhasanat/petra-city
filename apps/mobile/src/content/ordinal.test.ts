import { describe, expect, it } from 'vitest';
import { ordinalForm } from './ordinal';

describe('a place in the list in words', () => {
  it('uses the English ordinal forms', () => {
    expect([1, 2, 3, 4, 10].map(ordinalForm)).toEqual(['one', 'two', 'few', 'other', 'other']);
    expect([11, 12, 13, 14].map(ordinalForm)).toEqual(['other', 'other', 'other', 'other']);
    expect([21, 22, 23, 101, 111, 112].map(ordinalForm)).toEqual(['one', 'two', 'few', 'one', 'other', 'other']);
  });
});
