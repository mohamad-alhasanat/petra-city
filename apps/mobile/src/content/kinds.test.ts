import { describe, expect, it } from 'vitest';
import { kindsOf } from './kinds';

describe('a place’s or service’s types (Part 5)', () => {
  it('are its list, or its one type from a content pack made before', () => {
    expect(kindsOf({ kind: 'test_a', kinds: ['test_a', 'test_b'] })).toEqual(['test_a', 'test_b']);
    expect(kindsOf({ kind: 'test_a' })).toEqual(['test_a']);
    expect(kindsOf({ kind: null, kinds: null })).toEqual([]);
  });
});
