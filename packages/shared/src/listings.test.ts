import { describe, expect, it } from 'vitest';
import {
  COMMISSION_PERCENT,
  ListingDraftSchema,
  ListingInputSchema,
  PHOTOS_TO_SEND,
  providerShareFils,
  sendProblems,
} from './listings.ts';

// Test values only: no real business, place, price or phone number.
const LISTING = {
  name: 'Test Listing',
  description: 'Test description.',
  phone: '+000 00 000 0000',
  price_fils: 25000,
  price_unit: 'person',
};

describe('a listing written in steps (B1, 2026-11-09)', () => {
  it('is saved as a draft with only its name; sending needs the rest', () => {
    const draft = ListingDraftSchema.parse({ name: 'Test Listing' });
    expect(draft).toMatchObject({ name: 'Test Listing', description: '', phone: '', included: [], wheelchair: null });
    expect(ListingDraftSchema.safeParse({ name: ' ' }).success).toBe(false);
    expect(ListingInputSchema.safeParse({ name: 'Test Listing' }).success).toBe(false);
  });

  it('names what stops it from being sent, photos included (Q94)', () => {
    const draft = ListingDraftSchema.parse({ name: 'Test Listing' });
    expect(sendProblems('transport', draft, 0)).toEqual([
      { field: 'description', message: 'text_required' },
      { field: 'phone', message: 'text_required' },
      { field: 'price_fils', message: 'price_missing' },
      { field: 'price_unit', message: 'choice_required' },
      { field: 'photos', message: 'photos_needed' },
    ]);
    const full = ListingInputSchema.parse(LISTING);
    expect(sendProblems('transport', full, PHOTOS_TO_SEND - 1)).toEqual([
      { field: 'photos', message: 'photos_needed' },
    ]);
    expect(sendProblems('transport', full, PHOTOS_TO_SEND)).toEqual([]);
  });

  it('shows what the provider is paid: the listed price less the commission (Provider Agreement §4)', () => {
    expect(COMMISSION_PERCENT).toBe(20);
    expect(providerShareFils(25000)).toBe(20000);
    expect(providerShareFils(12500)).toBe(10000);
    expect(providerShareFils(0)).toBe(0);
  });
});
