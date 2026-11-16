import { describe, expect, it } from 'vitest';
import { BUILT_IN_VISUALS } from '@petra-city/shared';
import { MOMENT_VISUALS, dayPart, momentSlot } from './moment';

// Petra keeps UTC+3 all year (Asia/Amman): 02:00 UTC is 05:00 in Petra.
const at = (utc: string) => new Date(`2026-11-08T${utc}:00Z`);

describe('momentSlot', () => {
  it('is morning from 5:00 to 14:59 in Petra', () => {
    expect(momentSlot(at('02:00'))).toBe('home-morning');
    expect(momentSlot(at('11:59'))).toBe('home-morning');
  });

  it('is sunset from 15:00 to 18:59', () => {
    expect(momentSlot(at('12:00'))).toBe('home-sunset');
    expect(momentSlot(at('15:59'))).toBe('home-sunset');
  });

  it('is night otherwise, midnight included', () => {
    expect(momentSlot(at('16:00'))).toBe('home-night');
    expect(momentSlot(at('21:00'))).toBe('home-night');
    expect(momentSlot(at('01:59'))).toBe('home-night');
  });
});

describe('the moment’s photo in App visuals (Q145 A)', () => {
  it('has a slot for each moment, whose built-in image is the moment’s own', () => {
    for (const [moment, slot] of Object.entries(MOMENT_VISUALS)) expect(BUILT_IN_VISUALS[slot], slot).toBe(moment);
  });
});

describe('dayPart', () => {
  it('greets the morning from 5:00, the afternoon from 12:00 and the evening from 18:00 in Petra', () => {
    expect(dayPart(at('02:00'))).toBe('morning');
    expect(dayPart(at('08:59'))).toBe('morning');
    expect(dayPart(at('09:00'))).toBe('afternoon');
    expect(dayPart(at('14:59'))).toBe('afternoon');
    expect(dayPart(at('15:00'))).toBe('evening');
    expect(dayPart(at('01:59'))).toBe('evening');
  });
});
