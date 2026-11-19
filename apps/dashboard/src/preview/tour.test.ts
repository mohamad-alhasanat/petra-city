import { describe, expect, it } from 'vitest';
import { previewTourOf, sketchPositions } from './tour.ts';

/** Test spots inside Petra District. */
const A: [number, number] = [35.44, 30.32];
const B: [number, number] = [35.45, 30.33];

describe("the preview's tour (Stage F3)", () => {
  it('reads nothing from a listing without answers', () => {
    expect(previewTourOf({ details: null })).toBeNull();
    expect(previewTourOf({})).toBeNull();
  });

  it('leaves out a stop until its name and spot are complete, and says which', () => {
    const tour = previewTourOf({
      details: {
        tour: {
          private: true,
          stops: [
            { name: { en: 'Test stop' }, location: A, minutes: 30 },
            { name: { en: 'Test half stop' }, location: null, minutes: null },
            { name: { en: '' }, location: B, minutes: null },
          ],
        },
      },
    });
    expect(tour?.private).toBe(true);
    expect(tour?.stops).toEqual([{ name: 'Test stop', location: A, minutes: 30 }]);
    expect(tour?.waiting).toEqual([2, 3]);
  });

  it('keeps pickup words with a pickup only, and the end’s words and spot with an end elsewhere only (Q184)', () => {
    const answers = {
      pickup: false,
      pickup_info: { en: 'Test hotels' },
      end_info: { en: 'Test end' },
      end_location: A,
    };
    expect(previewTourOf({ details: { tour: { ...answers, end: 'meeting_point' } } })).toMatchObject({
      pickupInfo: '',
      endInfo: '',
      endLocation: null,
    });
    expect(previewTourOf({ details: { tour: { ...answers, pickup: true, end: 'elsewhere' } } })).toMatchObject({
      pickupInfo: 'Test hotels',
      endInfo: 'Test end',
      endLocation: A,
    });
  });

  it('spreads the spots over the sketch, north up, and puts one spot in the middle', () => {
    expect(sketchPositions([A])).toEqual([{ x: 50, y: 50 }]);
    const [west, east] = sketchPositions([A, B]);
    expect(west).toEqual({ x: 12, y: 88 });
    expect(east).toEqual({ x: 88, y: 12 });
  });
});
