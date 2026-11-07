import { describe, expect, it, vi } from 'vitest';
import type { TFunction } from 'i18next';

// The API's address comes from the app's settings (Expo); a made-up one is enough here.
vi.mock('../config', () => ({ apiUrl: 'http://api.test/api' }));

const { AccountApiError } = await import('./api');
const { checkAbove } = await import('./errors');

/** Puts the key and the fields together, so the test sees what would be said. */
const t = ((key: string, options?: { fields?: string }) =>
  options?.fields ? `${key}: ${options.fields}` : key) as unknown as TFunction;

const LABELS = { description: 'Description', price_unit: 'The price is', hours: 'Opening hours' };

describe('a refusal about boxes higher up a long form (Mohamad, 2026-11-07)', () => {
  it('names those boxes next to the button, once each, nested ones by their first part', () => {
    const error = new AccountApiError(400, 'invalid_request', [
      { field: 'description', message: 'contact_in_text' },
      { field: 'price_unit', message: 'choice_required' },
      { field: 'hours.periods.0.days.mon', message: 'value_invalid' },
      { field: 'hours.note', message: 'text_too_long' },
    ]);
    expect(checkAbove(t, error, LABELS)).toBe('accountErrors.checkAbove: Description, The price is, Opening hours');
  });

  it('says nothing for other refusals, unnamed boxes or no error', () => {
    expect(checkAbove(t, new AccountApiError(409, 'revision_conflict'), LABELS)).toBeNull();
    expect(
      checkAbove(t, new AccountApiError(400, 'invalid_request', [{ field: 'other', message: 'x' }]), LABELS),
    ).toBeNull();
    expect(checkAbove(t, new Error('offline'), LABELS)).toBeNull();
    expect(checkAbove(t, null, LABELS)).toBeNull();
  });
});
