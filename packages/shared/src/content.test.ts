import { describe, expect, it } from 'vitest';
import { PERMISSIONS } from './auth.ts';
import {
  CONTENT_TYPES,
  PlaceInputSchema,
  TRANSITIONS,
  allowedActions,
  canEdit,
  locationInDistrict,
  publishProblems,
} from './content.ts';
import { TABLES } from './model.ts';

describe('the status workflow (Q52)', () => {
  it('lets editors submit and withdraw, never publish, send back or archive', () => {
    expect(allowedActions('editor', 'draft', false)).toEqual(['submit']);
    expect(allowedActions('editor', 'in_review', false)).toEqual(['withdraw']);
    expect(allowedActions('editor', 'published', true)).toEqual([]);
    expect(allowedActions('editor', 'archived', false)).toEqual([]);
  });

  it('lets the owner publish, send back, archive and restore', () => {
    expect(allowedActions('owner', 'draft', false)).toEqual(['submit', 'publish', 'archive']);
    expect(allowedActions('owner', 'in_review', false)).toEqual(['send_back', 'publish', 'archive']);
    expect(allowedActions('owner', 'published', true)).toEqual(['archive']);
    expect(allowedActions('owner', 'archived', false)).toEqual(['restore']);
  });

  it('offers to discard a change only when a published version exists', () => {
    expect(allowedActions('editor', 'draft', true)).toEqual(['submit', 'discard']);
    expect(allowedActions('owner', 'in_review', true)).toContain('discard');
  });

  it('keeps archived records read-only', () => {
    expect(canEdit('owner', 'archived')).toBe(false);
    expect(canEdit('editor', 'published')).toBe(true);
  });

  it('uses only permissions that exist', () => {
    for (const transition of Object.values(TRANSITIONS)) expect(PERMISSIONS).toHaveProperty(transition.permission);
  });
});

describe('form fields', () => {
  it('are columns of their table', () => {
    for (const [type, { input }] of Object.entries(CONTENT_TYPES)) {
      const columns = Object.keys(TABLES[type as keyof typeof CONTENT_TYPES].schema.shape);
      for (const field of Object.keys(input.shape)) expect(columns).toContain(field);
    }
  });

  it('turn empty answers into null', () => {
    const parsed = PlaceInputSchema.parse({
      name: { en: ' Name ' },
      summary: { en: '' },
      description: undefined,
      category: 'landmark',
      lng: '',
      lat: null,
      official_url: ' ',
      ticket_info: null,
      source_id: '',
      source_url: '',
      verified_by: '  ',
      last_verified: '',
      confidence: 'needs_check',
    });
    expect(parsed).toMatchObject({
      name: { en: 'Name' },
      summary: null,
      description: null,
      lng: null,
      official_url: null,
    });
  });
});

describe('publish checks', () => {
  const complete = {
    source_id: '01JB0000000000000000000000',
    source_url: 'https://example.test',
    verified_by: 'Test',
    last_verified: '2026-11-04',
    lng: 35.44,
    lat: 30.32,
    name: { en: 'Test' },
  };

  it('pass a complete record', () => {
    expect(publishProblems('places', complete, { sourceType: 'official' })).toEqual([]);
  });

  it('find [TBD] in any text field', () => {
    expect(
      publishProblems('places', { ...complete, ticket_info: { en: 'Price [TBD]' } }, { sourceType: 'official' }),
    ).toEqual([{ field: 'ticket_info.en', message: 'tbd_present' }]);
  });

  it('refuse a location outside Petra District, for every type with a location', () => {
    const outside = { ...complete, lng: 35.2, lat: 30.32 };
    for (const type of ['places', 'amenities', 'events', 'activities'] as const) {
      expect(
        publishProblems(type, { ...outside, starts_at: '2026-12-01T18:00:00.000Z' }, { sourceType: 'official' }),
      ).toEqual([{ field: 'lng', message: 'outside_boundary' }]);
    }
    expect(locationInDistrict({ lng: null, lat: null })).toBe(true);
  });

  it('never block an alert (safety)', () => {
    expect(publishProblems('alerts', { title: { en: '[TBD]' } }, { sourceType: null })).toEqual([]);
  });

  it('need an event time unless it repeats', () => {
    const event = { ...complete, starts_at: null, recurrence: null };
    expect(publishProblems('events', event, { sourceType: 'official' })).toEqual([
      { field: 'starts_at', message: 'starts_at_missing' },
    ]);
  });
});
