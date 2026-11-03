import { describe, expect, it } from 'vitest';
import { ULID_PATTERN, isUlid, newId } from './ulid.ts';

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
