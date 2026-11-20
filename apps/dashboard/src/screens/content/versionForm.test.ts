import { describe, expect, it } from 'vitest';
import { dataFromForm, formFromRecord } from './fields.ts';
import { versionBoxesOf, versionBoxesText, versionsData, versionsFormText } from './versionForm.ts';

// Test values only: no real business, price or time.
const RECORD = {
  title: { en: 'Test class' },
  version_name: { en: 'Test morning' },
  price_fils: 25000,
  price_unit: 'person',
  child_price_fils: 15000,
  child_age_from: 3,
  child_age_to: 11,
  cancellation: 'non_refundable',
  versions: [
    {
      id: 'vtestgrp',
      name: { en: 'Test private' },
      duration_min: 180,
      price_fils: 120500,
      price_unit: 'group',
      group_size: 6,
      start_times: ['09:00', '17:00'],
      places: 2,
      max_guests: null,
      child_price_fils: null,
    },
  ],
};

describe("a listing's versions in the dashboard's form (Stage F5)", () => {
  it('shows the further versions as typed boxes and sends them as the API takes them', () => {
    const text = versionsFormText(RECORD);
    expect(versionBoxesOf(text)).toEqual([
      {
        id: 'vtestgrp',
        name: 'Test private',
        duration: '180',
        unit: 'group',
        price: '120.5',
        child: '',
        group: '6',
        times: '09:00, 17:00',
        places: '2',
        most: '',
      },
    ]);
    expect(versionsData(text)).toEqual([
      {
        id: 'vtestgrp',
        name: 'Test private',
        duration_min: 180,
        price_fils: 120500,
        price_unit: 'group',
        child_price_fils: null,
        group_size: 6,
        start_times: ['09:00', '17:00'],
        places: 2,
        max_guests: null,
      },
    ]);
    expect(versionsFormText({ title: { en: 'Test' } })).toBe('');
    expect(versionsData('')).toBeNull();
  });

  it('keeps what is half typed, and sends what is not a number as typed so the API names it', () => {
    const [boxes] = versionBoxesOf(versionsFormText(RECORD));
    const typing = versionBoxesText([{ ...boxes!, price: '12.', times: '09:00, ', places: 'two' }]);
    expect(versionBoxesOf(typing)[0]).toMatchObject({ price: '12.', times: '09:00, ', places: 'two' });
    expect(versionsData(typing)?.[0]).toMatchObject({ price_fils: 12000, start_times: ['09:00'], places: 'two' });
  });

  it("round-trips the first version's own boxes, the ages and the rule through the form", () => {
    const values = formFromRecord('activities', RECORD);
    expect(values).toMatchObject({
      version_name: 'Test morning',
      child_price_fils: '15',
      child_age_from: '3',
      child_age_to: '11',
      cancellation: 'non_refundable',
    });
    const data = dataFromForm('activities', values, RECORD);
    expect(data).toMatchObject({
      version_name: { en: 'Test morning' },
      child_price_fils: 15000,
      child_age_from: 3,
      cancellation: 'non_refundable',
    });
    expect((data.versions as { name: string }[])[0]?.name).toBe('Test private');
  });
});
