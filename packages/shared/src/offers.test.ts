import { describe, expect, it } from 'vitest';
import { offerIsOn } from './offers.ts';

// 23:30 on 30 November in Petra (UTC+3) is 20:30 UTC.
const lateOn30Nov = new Date('2026-11-30T20:30:00Z');
// 00:30 on 1 December in Petra is still 30 November in UTC.
const earlyOn1Dec = new Date('2026-11-30T21:30:00Z');

describe('offers in the app (Q75)', () => {
  it('show from the first day until the last day, in Petra', () => {
    const offer = { starts_on: '2026-11-20', ends_on: '2026-11-30' };
    expect(offerIsOn(offer, lateOn30Nov)).toBe(true);
    expect(offerIsOn(offer, earlyOn1Dec)).toBe(false);
    expect(offerIsOn(offer, new Date('2026-11-19T12:00:00Z'))).toBe(false);
  });

  it('show as soon as published when they have no first day, and never without a last day', () => {
    expect(offerIsOn({ starts_on: null, ends_on: '2026-11-30' }, lateOn30Nov)).toBe(true);
    expect(offerIsOn({ starts_on: null, ends_on: null }, lateOn30Nov)).toBe(false);
  });
});
