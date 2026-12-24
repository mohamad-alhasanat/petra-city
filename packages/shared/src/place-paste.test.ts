import { describe, expect, it } from 'vitest';
import { inJordan } from './jordan-check.ts';
import { plusCodeArea, readPlace } from './place-paste.ts';
import { APP_VISUAL_SLOTS, BUILT_IN_VISUALS } from './visuals.ts';

/** Mohamad's example (2026-11-14), as Google Maps shows a Plus Code in Wadi Musa. */
const WADI_MUSA_CODE = '8F9J+QH وادي موسى';
const WADI_MUSA: readonly [number, number] = [35.481438, 30.319438];

describe('Plus Codes (Open Location Code)', () => {
  it('decodes a full code into its area, as the specification’s test data', () => {
    const area = plusCodeArea('7FG49QCJ+2V')!;
    expect(area.south).toBeCloseTo(20.37, 9);
    expect(area.west).toBeCloseTo(2.782125, 9);
    expect(area.north).toBeCloseTo(20.370125, 9);
    expect(area.east).toBeCloseTo(2.78225, 9);
    // A character after the pairs splits the area into 5 rows and 4 columns.
    const finer = plusCodeArea('7fg49qcj+2vx')!;
    expect(finer.south).toBeCloseTo(20.3701, 9);
    expect(finer.west).toBeCloseTo(2.78221875, 9);
    expect(finer.north).toBeCloseTo(20.370125, 9);
    expect(finer.east).toBeCloseTo(2.78225, 9);
  });

  it('refuses what is not a full code', () => {
    for (const text of [
      '8F9J+QH',
      '7FG49QCJ+2',
      '7FG49QCJ2V',
      'XFG49QCJ+2V',
      '7XG49QCJ+2V',
      '7FG49QCJ+2V+',
      '7FG4AQCJ+2V',
    ])
      expect(plusCodeArea(text), text).toBeNull();
  });
});

describe('pasting a place (Part 3)', () => {
  it('reads a short Plus Code as the one in Petra District, whatever town follows it', () => {
    expect(readPlace(WADI_MUSA_CODE)).toEqual({ ok: true, position: WADI_MUSA, from: 'plus_code' });
    expect(readPlace('8F9J+QH Wadi Musa, Jordan')).toMatchObject({ position: WADI_MUSA });
    // The full code of the same square, in small letters.
    expect(readPlace('8g2q8f9j+qh')).toMatchObject({ position: WADI_MUSA });
    // A code with only 2 characters before its "+" repeats every 5 km or so: not read.
    expect(readPlace('9J+QH')).toEqual({ ok: false, problem: 'unreadable' });
  });

  it('reads coordinates, latitude or longitude first, and in degrees, minutes and seconds', () => {
    for (const text of ['30.319438, 35.481438', '35.481438, 30.319438', '30.319438 35.481438', '٣٠٫٣١٩٤٣٨، ٣٥٫٤٨١٤٣٨'])
      expect(readPlace(text), text).toEqual({ ok: true, position: WADI_MUSA, from: 'coordinates' });
    expect(readPlace('30°19\'10.0"N 35°28\'53.2"E')).toMatchObject({ position: [35.481444, 30.319444] });
    expect(readPlace('30.3194° N, 35.4814° E')).toMatchObject({ position: [35.4814, 30.3194] });
  });

  it('reads a map link with the numbers in it, the place itself before the middle of the map', () => {
    const place =
      'https://www.google.com/maps/place/Some+Place/@30.3194,35.4814,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d30.3196!4d35.4816!16s';
    expect(readPlace(place)).toEqual({ ok: true, position: [35.4816, 30.3196], from: 'link' });
    for (const link of [
      'https://www.google.com/maps/@30.3194,35.4814,15z',
      'https://maps.google.com/?q=30.3194,35.4814',
      'https://www.google.com/maps/search/?api=1&query=30.3194%2C35.4814',
      'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3387.9!2d35.4814!3d30.3194!2m3',
      'geo:30.3194,35.4814?z=16',
    ])
      expect(readPlace(link), link).toEqual({ ok: true, position: [35.4814, 30.3194], from: 'link' });
    expect(readPlace('https://www.google.com/maps/place/8F9J%2BQH+Wadi+Musa/')).toMatchObject({ position: WADI_MUSA });
  });

  it('says why nothing was read: a link without numbers, a place outside the district, or no place at all', () => {
    expect(readPlace('https://maps.app.goo.gl/AbCdEf123')).toEqual({ ok: false, problem: 'link_without_numbers' });
    expect(readPlace('https://www.google.com/maps/place/Petra')).toEqual({
      ok: false,
      problem: 'link_without_numbers',
    });
    // Amman, and a full Plus Code in Zurich.
    expect(readPlace('31.9539, 35.9106')).toEqual({ ok: false, problem: 'outside' });
    expect(readPlace('8FVC9G8F+6X')).toEqual({ ok: false, problem: 'outside' });
    for (const text of ['', '  ', 'hello', '8G3Q', '30, 35'])
      expect(readPlace(text), text).toEqual({ ok: false, problem: 'unreadable' });
  });

  it('reads a driver’s point anywhere in Jordan, a short Plus Code near where the map is (Stage H)', () => {
    const jordan = { within: inJordan };
    expect(readPlace('31.9539, 35.9106', jordan)).toEqual({
      ok: true,
      position: [35.9106, 31.9539],
      from: 'coordinates',
    });
    // Near Petra, the same short code as above.
    expect(readPlace(WADI_MUSA_CODE, jordan)).toMatchObject({ position: WADI_MUSA });
    // The full code of a square in Amman, then its short form read near the map's middle in Amman.
    const full = readPlace('8G3QXW3C+HG', jordan);
    expect(full).toMatchObject({ ok: true, from: 'plus_code' });
    const amman = full.ok ? full.position : WADI_MUSA;
    expect(readPlace('XW3C+HG Amman', { ...jordan, near: [35.9, 31.95] })).toEqual(full);
    // Read near Petra instead, the short code lands in the wrong place: still in Jordan, never in Amman.
    expect(readPlace('XW3C+HG', jordan)).not.toEqual({ ok: true, position: amman, from: 'plus_code' });
    // Outside Jordan (Damascus).
    expect(readPlace('33.5138, 36.2765', jordan)).toEqual({ ok: false, problem: 'outside' });
  });
});

describe('the time-of-day photos in App visuals (Q145 A)', () => {
  it('has a slot for each moment, showing the image built into the app until Mohamad gives it a photo', () => {
    expect(APP_VISUAL_SLOTS.filter((slot) => slot.startsWith('moment.'))).toEqual([
      'moment.morning',
      'moment.sunset',
      'moment.night',
    ]);
    expect(BUILT_IN_VISUALS['moment.morning']).toBe('home-morning');
    expect(BUILT_IN_VISUALS['moment.sunset']).toBe('home-sunset');
    expect(BUILT_IN_VISUALS['moment.night']).toBe('home-night');
  });
});
