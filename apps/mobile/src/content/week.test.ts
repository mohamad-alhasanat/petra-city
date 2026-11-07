import { describe, expect, it } from 'vitest';
import { HoursInputSchema, formatJod, parseJod } from '@petra-city/shared';
import { emptyWeek, hoursFromWeek, weekFromHours, weekProblem } from './week';

// Test times only: none of these are a real business's hours.
describe("a provider's week (Q85)", () => {
  it('gives no hours when the provider gives none', () => {
    expect(hoursFromWeek(false, emptyWeek(), 'ignored')).toBeNull();
  });

  it('becomes one period for the whole year that the API accepts, and comes back the same', () => {
    const week = {
      ...emptyWeek(),
      mon: { open: true, from: '09:00', to: '17:00' },
      fri: { open: false, from: '', to: '' },
    };
    const hours = hoursFromWeek(true, week, ' Test note ');
    expect(HoursInputSchema.safeParse(hours).success).toBe(true);
    expect(hours?.periods).toHaveLength(1);
    expect(hours?.periods[0]?.days).toMatchObject({ mon: { open: '09:00', close: '17:00' }, fri: 'closed', tue: null });
    expect(hours?.note).toEqual({ en: 'Test note' });
    expect(weekFromHours(hours)).toEqual({ on: true, week, note: 'Test note' });
  });

  it('names the first open day whose times are missing or not like 09:00', () => {
    const week = { ...emptyWeek(), mon: { open: true, from: '09:00', to: '17:00' } };
    expect(weekProblem(true, week)).toBe('tue');
    const closedRest = Object.fromEntries(
      Object.entries(week).map(([day, d]) => [day, day === 'mon' ? d : { ...d, open: false }]),
    ) as typeof week;
    expect(weekProblem(true, closedRest)).toBeNull();
    expect(weekProblem(true, { ...closedRest, mon: { open: true, from: '9', to: '17:00' } })).toBe('mon');
    expect(weekProblem(false, emptyWeek())).toBeNull();
  });
});

describe('prices in JOD (Q83)', () => {
  it('are kept in fils and shown in JOD', () => {
    expect(parseJod('12.5')).toBe(12500);
    expect(parseJod('12,5')).toBe(12500);
    expect(parseJod(' 7 ')).toBe(7000);
    expect(parseJod('0.125')).toBe(125);
    expect(parseJod('')).toBeNull();
    expect(parseJod('twelve')).toBeNull();
    expect(parseJod('-1')).toBeNull();
    expect(formatJod(12500)).toBe('12.5');
    expect(formatJod(12000)).toBe('12');
    expect(formatJod(12345)).toBe('12.345');
  });
});
