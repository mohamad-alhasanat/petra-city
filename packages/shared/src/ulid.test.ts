import { describe, expect, it } from 'vitest';
import { ULID_PATTERN, isUlid, monotonicIds, newId } from './ulid.ts';

describe('newId', () => {
  it('makes 26-character ULIDs', () => {
    const id = newId();
    expect(id).toMatch(ULID_PATTERN);
    expect(isUlid(id)).toBe(true);
  });

  it('starts with the time, so IDs sort by creation time', () => {
    const zeros = () => new Uint8Array(16);
    expect(newId(0, zeros)).toBe('00000000000000000000000000');
    expect(newId(1, zeros) < newId(2, zeros)).toBe(true);
    expect(newId(Date.UTC(2026, 10, 3), zeros).slice(0, 10) < newId(Date.UTC(2026, 10, 4), zeros).slice(0, 10)).toBe(
      true,
    );
  });

  it('does not repeat', () => {
    const ids = new Set(Array.from({ length: 2000 }, () => newId()));
    expect(ids.size).toBe(2000);
  });

  it('rejects other strings', () => {
    expect(isUlid('01ARZ3NDEKTSV4RRFFQ69G5FAI')).toBe(false); // I is not in the alphabet
    expect(isUlid('short')).toBe(false);
    expect(isUlid(42)).toBe(false);
  });
});

describe('monotonicIds', () => {
  it('sorts in the order made, also within one millisecond', () => {
    const next = monotonicIds();
    const ids = Array.from({ length: 50 }, () => next(1_700_000_000_000));
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(50);
    expect(ids.every((id) => isUlid(id) && id.slice(0, 10) === ids[0]!.slice(0, 10))).toBe(true);
    // A later millisecond starts afresh, still after the others.
    const later = next(1_700_000_000_001);
    expect(later > ids.at(-1)!).toBe(true);
  });

  it('carries over when a character is at its highest', () => {
    const next = monotonicIds((length) => new Uint8Array(length).fill(31));
    const first = next(0);
    expect(first.slice(10)).toBe('Z'.repeat(16));
    // All the random part at its highest: a fresh id (the random source gives the same again).
    expect(next(0)).toBe(first);
    const counting = monotonicIds((length) => Uint8Array.from({ length }, (_, i) => (i === length - 1 ? 31 : 0)));
    const a = counting(0);
    const b = counting(0);
    expect(a.slice(10)).toBe(`${'0'.repeat(15)}Z`);
    expect(b.slice(10)).toBe(`${'0'.repeat(14)}10`);
  });
});
