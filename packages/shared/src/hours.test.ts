import { describe, expect, it } from 'vitest';
import { dayPart, petraDaysBetween } from './hours.ts';

// Petra is UTC+3 all year (Asia/Amman).
const at = (iso: string) => new Date(iso);

describe('dayPart', () => {
  it('greets the morning from 5:00, the afternoon from 12:00 and the evening from 18:00 in Petra', () => {
    expect(dayPart(at('2026-11-13T02:00:00Z'))).toBe('morning');
    expect(dayPart(at('2026-11-13T08:59:00Z'))).toBe('morning');
    expect(dayPart(at('2026-11-13T09:00:00Z'))).toBe('afternoon');
    expect(dayPart(at('2026-11-13T14:59:00Z'))).toBe('afternoon');
    expect(dayPart(at('2026-11-13T15:00:00Z'))).toBe('evening');
    expect(dayPart(at('2026-11-13T01:59:00Z'))).toBe('evening');
  });
});

describe('petraDaysBetween', () => {
  it('counts calendar days in Petra, not hours', () => {
    // 23:30 and 00:30 in Petra: the day before.
    expect(petraDaysBetween(at('2026-11-12T20:30:00Z'), at('2026-11-12T21:30:00Z'))).toBe(1);
    // Early and late on the same day in Petra.
    expect(petraDaysBetween(at('2026-11-12T22:00:00Z'), at('2026-11-13T20:00:00Z'))).toBe(0);
    expect(petraDaysBetween(at('2026-11-10T09:00:00Z'), at('2026-11-13T09:00:00Z'))).toBe(3);
  });
});
