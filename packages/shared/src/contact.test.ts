import { describe, expect, it } from 'vitest';
import { contactInText } from './contact.ts';

// Made-up texts and numbers only.
describe('contact details in a listing text (Q89)', () => {
  it('finds phone numbers, links and email addresses', () => {
    expect(contactInText('Call us on 079 000 0000')).toBe(true);
    expect(contactInText('WhatsApp +962 7 0000 0000')).toBe(true);
    expect(contactInText('Book at www.example.test')).toBe(true);
    expect(contactInText('See https://example.test/page')).toBe(true);
    expect(contactInText('wa.me/0000000')).toBe(true);
    expect(contactInText('Write to test@example.com')).toBe(true);
    expect(contactInText('Visit example.com for more')).toBe(true);
  });

  it('leaves times, dates, prices and plain text alone', () => {
    expect(contactInText('Open 09:00–17:00, every day')).toBe(false);
    expect(contactInText('Until 2026-12-31')).toBe(false);
    expect(contactInText('From 5 to 12 JOD, groups of 10 to 20')).toBe(false);
    expect(contactInText('A 3-hour walk. Bring water.')).toBe(false);
    expect(contactInText(null)).toBe(false);
  });
});
