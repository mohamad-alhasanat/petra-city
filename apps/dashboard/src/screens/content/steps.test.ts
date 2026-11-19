import { describe, expect, it } from 'vitest';
import { FIELDS } from './fields.ts';
import { STEPS, stepFrom, stepOfField, stepPageOf } from './steps.ts';
import type { StepType } from './steps.ts';

const TYPES: readonly StepType[] = ['activities', 'places', 'amenities'];

describe("a listing's steps (Stage F2, Q178, Q179)", () => {
  it("holds every field of today's form in exactly one step: nothing added, nothing removed", () => {
    for (const type of TYPES) {
      const inSteps = STEPS[type].flatMap((step) => step.fields);
      expect(new Set(inSteps).size, type).toBe(inSteps.length);
      expect([...inSteps].sort(), type).toEqual(FIELDS[type].map((f) => f.key).sort());
    }
  });

  it('starts with Basics and ends with Publish, with Booking only for experiences', () => {
    for (const type of TYPES) {
      const ids = STEPS[type].map((step) => step.id);
      expect(ids[0]).toBe('basics');
      expect(ids.at(-1)).toBe('publish');
      expect(ids.includes('booking')).toBe(type === 'activities');
    }
  });

  it('is for the listings of the five provider pages only', () => {
    expect(stepPageOf('activities', { kind: 'cooking' })).toBe('things_to_do');
    expect(stepPageOf('activities', { kind: 'guided_tour' })).toBe('tour_guides');
    expect(stepPageOf('places', { category: 'food' })).toBe('restaurants');
    expect(stepPageOf('places', { category: 'accommodation' })).toBe('accommodation');
    expect(stepPageOf('amenities', { type: 'transport' })).toBe('transportation');
    expect(stepPageOf('places', { category: 'landmark' })).toBeNull();
    expect(stepPageOf('places', {})).toBeNull();
    expect(stepPageOf('amenities', { type: 'toilet' })).toBeNull();
    expect(stepPageOf('events', {})).toBeNull();
    expect(stepPageOf('trails', {})).toBeNull();
  });

  it('finds the step where a problem is fixed', () => {
    expect(stepOfField('activities', 'start_times')).toBe('booking');
    expect(stepOfField('activities', 'title.en')).toBe('basics');
    expect(stepOfField('places', 'lng')).toBe('location');
    expect(stepOfField('amenities', 'gallery')).toBe('photos');
    expect(stepOfField('places', 'recommended')).toBe('publish');
    expect(stepOfField('places', 'no_such_field')).toBeNull();
  });

  it('opens the step in the address, else Basics', () => {
    expect(stepFrom('activities', 'booking')).toBe('booking');
    expect(stepFrom('places', 'booking')).toBe('basics');
    expect(stepFrom('places', null)).toBe('basics');
  });
});
