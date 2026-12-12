import { describe, expect, it } from 'vitest';
import { freeUntilOf, startsAtOf, visitorRefundFor } from './bookings.ts';
import { ListingInputSchema, listingColumns, listingFromRecord, listingProblems } from './listings.ts';
import {
  VersionsInputSchema,
  asksAges,
  cancellationOf,
  childAgesOf,
  lowestPrice,
  newVersionId,
  partyProblem,
  priceCountOf,
  quoteOf,
  versionLengths,
  versionProblems,
  versionReady,
  versionsOf,
} from './versions.ts';
import type { Party, Version } from './versions.ts';

// Test values only: no real business, price or time.
const PERSON: Version = {
  id: null,
  name: 'Test morning',
  duration_min: 180,
  price_fils: 25000,
  price_unit: 'person',
  child_price_fils: 15000,
  group_size: null,
  start_times: ['09:00'],
  places: 12,
  max_guests: 8,
};
const GROUP: Version = {
  ...PERSON,
  id: 'vtestgrp',
  name: 'Test private',
  price_fils: 120000,
  price_unit: 'group',
  child_price_fils: null,
  group_size: 6,
  places: 2,
  max_guests: null,
};
const party = (adults: number, children = 0, infants = 0): Party => ({ adults, children, infants });

describe('versions, who is coming and the price (Stage F5, Q157, Q194–Q197)', () => {
  it('counts per person and per hour as before, every other unit as one price for the party (Q195)', () => {
    expect(['person', null, 'hour', 'night', 'group', 'family', 'trip'].map(priceCountOf)).toEqual([
      'person',
      'person',
      'hour',
      'night',
      'group',
      'group',
      'group',
    ]);
  });

  it('prices adults, children (their own price) and free infants, each using a place (Q157, Q197)', () => {
    expect(quoteOf(PERSON, party(2, 1, 1), true)).toEqual({
      lines: [
        { kind: 'adult', count: 2, price_fils: 25000, amount_fils: 50000 },
        { kind: 'child', count: 1, price_fils: 15000, amount_fils: 15000 },
        { kind: 'infant', count: 1, price_fils: 0, amount_fils: 0 },
      ],
      total_fils: 65000,
      places: 4,
      people: 4,
    });
    // A version without a child price, where ages are asked for another: children pay the adult price.
    expect(quoteOf({ ...PERSON, child_price_fils: null }, party(2, 1, 1), true)?.total_fils).toBe(75000);
    // Ages not asked: everyone counts as a person.
    expect(quoteOf({ ...PERSON, child_price_fils: null }, party(3), false)).toMatchObject({
      lines: [{ kind: 'person', count: 3, price_fils: 25000, amount_fils: 75000 }],
      total_fils: 75000,
      places: 3,
    });
  });

  it('charges a group once and uses one place whatever its size (Q160, Q196)', () => {
    expect(quoteOf(GROUP, party(2, 1, 1), true)).toEqual({
      lines: [{ kind: 'group', count: 1, price_fils: 120000, amount_fils: 120000 }],
      total_fils: 120000,
      places: 1,
      people: 4,
    });
  });

  it('charges per hour by the length and never per night (Q146)', () => {
    const hourly = { ...PERSON, price_unit: 'hour', price_fils: 10000, duration_min: 90 };
    expect(quoteOf(hourly, party(3), false)).toMatchObject({ total_fils: 15000, places: 3 });
    expect(quoteOf({ ...hourly, duration_min: null }, party(1), false)).toBeNull();
    expect(quoteOf({ ...PERSON, price_unit: 'night' }, party(1), false)).toBeNull();
    expect(quoteOf({ ...PERSON, price_fils: null }, party(1), false)).toBeNull();
  });

  it('needs an adult, keeps a group to its size and a booking to its most (Q195, Q197)', () => {
    expect(partyProblem(PERSON, party(0, 2), true)).toBe('adult_needed');
    expect(partyProblem(PERSON, party(1, 1), false)).toBe('value_invalid');
    expect(partyProblem(PERSON, party(9), false)).toBe('too_many_guests');
    expect(partyProblem(PERSON, party(5, 2, 1), true)).toBeNull();
    expect(partyProblem(GROUP, party(4, 2, 1), true)).toBe('group_too_big');
    expect(partyProblem(GROUP, party(4, 2), true)).toBeNull();
    // A group price without its group size waits until the provider sets it.
    expect(partyProblem({ ...GROUP, group_size: null }, party(2), false)).toBe('group_size_missing');
  });

  it('books a version only with its places, a price that gives a total, and its limit (Q195)', () => {
    expect([PERSON, GROUP].map(versionReady)).toEqual([true, true]);
    // A group price without its group size, or a per-person one without its most per booking: not yet.
    expect(versionReady({ ...GROUP, group_size: null })).toBe(false);
    expect(versionReady({ ...PERSON, max_guests: null })).toBe(false);
    expect(versionReady({ ...PERSON, places: null })).toBe(false);
    expect(versionReady({ ...PERSON, price_unit: 'night' })).toBe(false);
  });

  it("reads a listing's versions, its own first, and asks ages only with a child price and the ages", () => {
    const record = {
      version_name: { en: 'Test morning' },
      price_fils: 25000,
      price_unit: 'person',
      child_price_fils: 15000,
      group_size: 4,
      duration_min: 180,
      start_times: ['09:00'],
      places: 12,
      max_guests: 8,
      child_age_from: 3,
      child_age_to: 11,
      versions: JSON.stringify([
        { id: 'vtestgrp', name: { en: 'Test private' }, price_fils: 120000, price_unit: 'group', group_size: 6 },
        { id: 'BAD ID', name: { en: 'Never read' } },
      ]),
    };
    const versions = versionsOf(record);
    expect(versions.map((v) => [v.id, v.name])).toEqual([
      [null, 'Test morning'],
      ['vtestgrp', 'Test private'],
    ]);
    // A field that does not fit how the price counts is read as empty.
    expect(versions[0]?.group_size).toBeNull();
    expect(versions[1]?.max_guests).toBeNull();
    expect(childAgesOf(record)).toEqual({ from: 3, to: 11 });
    expect(asksAges(versions, childAgesOf(record))).toBe(true);
    expect(asksAges(versions, null)).toBe(false);
    expect(asksAges([GROUP], { from: 3, to: 11 })).toBe(false);
    expect(lowestPrice(versions)).toEqual({ fils: 25000, unit: 'person' });
    expect(versionLengths([PERSON, { ...GROUP, duration_min: 420 }])).toEqual([180, 420]);
    // A listing made before F5: one version, free cancellation (Q198).
    expect(versionsOf({ price_fils: 1000, price_unit: 'person' })).toHaveLength(1);
    expect(cancellationOf({})).toBe('free_24h');
    expect(cancellationOf({ cancellation: 'non_refundable' })).toBe('non_refundable');
  });

  it('refunds by the booking’s rule: free until 24 hours before, or nothing (Q156)', () => {
    const starts = startsAtOf('2026-12-04', '09:00');
    const early = new Date('2026-12-02T10:00:00Z');
    expect(visitorRefundFor('free_24h', starts, early)).toBe('full');
    expect(visitorRefundFor('non_refundable', starts, early)).toBe('none');
    expect(visitorRefundFor('free_24h', starts, new Date('2026-12-03T08:00:00Z'))).toBe('none');
    expect(freeUntilOf('free_24h', starts)?.toISOString()).toBe('2026-12-03T06:00:00.000Z');
    expect(freeUntilOf('non_refundable', starts)).toBeNull();
  });

  it('makes version ids bookings can name, and refuses two versions with one id', () => {
    const id = newVersionId();
    expect(id).toMatch(/^[a-z0-9]{4,16}$/);
    const v = { id: 'vtest1', name: 'Test', start_times: [] };
    expect(VersionsInputSchema.safeParse([v, v]).success).toBe(false);
    expect(VersionsInputSchema.safeParse([v, { ...v, id: 'vtest2' }, { ...v, id: 'vtest3' }]).success).toBe(false);
  });
});

describe("a bookable listing's versions as the provider sends them (Stage F5)", () => {
  const LISTING = {
    name: 'Test class',
    description: 'Test description.',
    kind: 'cooking',
    lng: 35.44,
    lat: 30.32,
    phone: '+000 00 000 0000',
    price_fils: 25000,
    price_unit: 'person',
    duration_min: 180,
    booking_timing: 'start_times',
    start_times: ['09:00'],
    book_until_hours: 2,
    max_guests: 8,
    meeting_point: 'Test meeting point.',
    places: 12,
  };

  it('keeps what an app made before F5 does not send, and writes what a new app sends', () => {
    const old = ListingInputSchema.parse(LISTING);
    const columns = listingColumns('experience', old);
    for (const key of ['versions', 'version_name', 'child_price_fils', 'group_size', 'cancellation']) {
      expect(columns).not.toHaveProperty(key);
    }
    const input = ListingInputSchema.parse({
      ...LISTING,
      version_name: 'Test morning',
      child_price_fils: 15000,
      child_age_from: 3,
      child_age_to: 11,
      cancellation: 'non_refundable',
      versions: [
        {
          id: 'vtestgrp',
          name: ' Test private ',
          price_fils: 120000,
          price_unit: 'group',
          group_size: 6,
          max_guests: 4,
          duration_min: 120,
          child_price_fils: 9000,
          start_times: ['17:00', '09:00'],
          places: 2,
        },
      ],
    });
    expect(listingColumns('experience', input)).toMatchObject({
      version_name: { en: 'Test morning' },
      child_price_fils: 15000,
      cancellation: 'non_refundable',
      versions: [
        {
          id: 'vtestgrp',
          name: { en: 'Test private' },
          price_unit: 'group',
          group_size: 6,
          // Fields that do not fit one price for the party are left empty.
          max_guests: null,
          child_price_fils: null,
          start_times: ['09:00', '17:00'],
          places: 2,
        },
      ],
    });
    expect(listingProblems('experience', input)).toEqual([]);
    // Read back for the form.
    const back = listingFromRecord('activities', {
      ...listingColumns('experience', input),
      title: { en: 'Test class' },
    });
    expect(back).toMatchObject({ version_name: 'Test morning', cancellation: 'non_refundable' });
    expect(back.versions?.[0]).toMatchObject({ id: 'vtestgrp', name: 'Test private', group_size: 6 });
  });

  it("names what each version still needs, and the children's ages for a child price", () => {
    const input = ListingInputSchema.parse({
      ...LISTING,
      child_price_fils: 15000,
      versions: [{ id: 'vtestgrp', name: '', price_fils: null, price_unit: 'group', start_times: [] }],
    });
    expect(listingProblems('experience', input).map((p) => `${p.field} ${p.message}`)).toEqual([
      'version_name text_required',
      'versions.0.name text_required',
      'versions.0.price_fils price_missing',
      'versions.0.group_size number_required',
      'versions.0.duration_min number_required',
      'versions.0.start_times times_needed',
      'versions.0.places number_required',
      'child_age_from number_required',
    ]);
    expect(
      versionProblems({ ...listingColumns('experience', input), child_age_from: 11, child_age_to: 3 }).at(-1),
    ).toEqual({ field: 'child_age_to', message: 'ages_order' });
  });
});
