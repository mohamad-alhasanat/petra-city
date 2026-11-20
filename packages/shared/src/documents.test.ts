import { describe, expect, it } from 'vitest';
import {
  DocumentPlaceSchema,
  RefuseDocumentRequestSchema,
  documentDaysLeft,
  documentReminderDue,
  documentsDueFrom,
  documentsOverdue,
  documentsSummary,
  needsDocuments,
  sniffDocument,
} from './documents.ts';

const DAY = 24 * 60 * 60 * 1000;
const bytes = (...values: (number | string)[]) =>
  new Uint8Array(values.flatMap((v) => (typeof v === 'string' ? [...v].map((c) => c.charCodeAt(0)) : [v])));

describe('licence documents (Stage F6, Q162, Q173, Q202–Q211)', () => {
  it('are needed on Tour Guides, Transportation and Places to stay only (Q173)', () => {
    expect(
      ['tour_guide', 'transport', 'accommodation', 'restaurant', 'experience'].map((c) => needsDocuments(c as never)),
    ).toEqual([true, true, true, false, false]);
  });

  it('are known by their first bytes, never by their name', () => {
    expect(sniffDocument(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffDocument(bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe('image/png');
    expect(sniffDocument(bytes('RIFF', 0, 0, 0, 0, 'WEBPVP8 '))).toBe('image/webp');
    expect(sniffDocument(bytes('%PDF-1.7'))).toBe('application/pdf');
    expect(sniffDocument(bytes('<html>'))).toBeNull();
    expect(sniffDocument(bytes('RIFF', 0, 0, 0, 0, 'WAVE'))).toBeNull();
    expect(sniffDocument(new Uint8Array())).toBeNull();
  });

  it('remind once each: the first notice, 7 days left, and the day the listings leave (Q208)', () => {
    const start = new Date('2026-11-20T08:00:00Z');
    const due = documentsDueFrom(start);
    expect(due.toISOString()).toBe('2026-12-20T08:00:00.000Z');
    expect(documentReminderDue(due, 0, start)).toBe(1);
    expect(documentReminderDue(due, 1, start)).toBeNull();
    expect(documentReminderDue(due, 1, new Date(due.getTime() - 8 * DAY))).toBeNull();
    expect(documentReminderDue(due, 1, new Date(due.getTime() - 7 * DAY))).toBe(2);
    expect(documentReminderDue(due, 2, new Date(due.getTime() - DAY))).toBeNull();
    expect(documentReminderDue(due, 2, due)).toBe(3);
    expect(documentReminderDue(due, 3, new Date(due.getTime() + DAY))).toBeNull();
    // A check that runs late sends only the reminder due now, never two.
    expect(documentReminderDue(due, 0, new Date(due.getTime() - 3 * DAY))).toBe(2);
    expect(documentReminderDue(due, 0, new Date(due.getTime() + DAY))).toBe(3);
    // No 30 days: nothing to send.
    expect(documentReminderDue(null, 0, start)).toBeNull();
  });

  it('take the listings out from the last moment of the 30 days, and count the days left', () => {
    const due = new Date('2026-12-20T08:00:00Z');
    expect(documentsOverdue(due, new Date('2026-12-20T07:59:59Z'))).toBe(false);
    expect(documentsOverdue(due, due)).toBe(true);
    expect(documentsOverdue(null, due)).toBe(false);
    expect(documentDaysLeft(due, new Date('2026-12-08T08:00:00Z'))).toBe(12);
    expect(documentDaysLeft(due, new Date('2026-12-19T20:00:00Z'))).toBe(1);
    expect(documentDaysLeft(due, new Date('2026-12-21T08:00:00Z'))).toBe(0);
  });

  it('sum up a business: checked, waiting, not accepted, its 30 days and whether its listings are out', () => {
    const docs = [{ status: 'checked' as const }, { status: 'waiting' as const }, { status: 'waiting' as const }];
    const now = new Date('2026-11-25T00:00:00Z');
    expect(documentsSummary('transport', docs, null, now)).toEqual({
      required: true,
      checked: 1,
      waiting: 2,
      refused: 0,
      due_at: null,
      paused: false,
    });
    expect(documentsSummary('restaurant', [], new Date('2026-11-24T00:00:00Z'), now)).toMatchObject({
      required: false,
      due_at: '2026-11-24T00:00:00.000Z',
      paused: true,
    });
  });

  it('take a reason without phone numbers or links, and a place that names a listing or the business', () => {
    expect(RefuseDocumentRequestSchema.safeParse({ note: 'The photo is blurred.' }).success).toBe(true);
    expect(RefuseDocumentRequestSchema.safeParse({ note: 'Call 0791234567 to fix it' }).success).toBe(false);
    expect(RefuseDocumentRequestSchema.safeParse({ note: '  ' }).success).toBe(false);
    expect(DocumentPlaceSchema.parse({})).toEqual({ type: null, listing_type: null, listing_id: null });
    expect(DocumentPlaceSchema.safeParse({ listing_type: 'events' }).success).toBe(false);
  });
});
