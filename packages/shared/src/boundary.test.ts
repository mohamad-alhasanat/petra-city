import { describe, expect, it } from 'vitest';
import { boundingBox, containsAllPositions, containsPosition, positionsOutside } from './boundary.ts';
import type { MultiPolygonGeometry, PolygonGeometry, Position } from './geo.ts';

// A 10 x 10 square with a 2 x 2 hole in the middle.
const square: PolygonGeometry = {
  type: 'Polygon',
  coordinates: [
    [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [0, 0],
    ],
    [
      [4, 4],
      [6, 4],
      [6, 6],
      [4, 6],
      [4, 4],
    ],
  ],
};

const twoIslands: MultiPolygonGeometry = {
  type: 'MultiPolygon',
  coordinates: [
    square.coordinates,
    [
      [
        [20, 20],
        [22, 20],
        [22, 22],
        [20, 22],
      ],
    ],
  ],
};

describe('containsPosition', () => {
  it('is true inside the outer ring', () => {
    expect(containsPosition(square, [2, 2])).toBe(true);
  });

  it('is false inside a hole', () => {
    expect(containsPosition(square, [5, 5])).toBe(false);
  });

  it('is false outside', () => {
    expect(containsPosition(square, [11, 5])).toBe(false);
    expect(containsPosition(square, [-0.001, 5])).toBe(false);
  });

  it('counts the outer edge and corners as inside', () => {
    expect(containsPosition(square, [0, 5])).toBe(true);
    expect(containsPosition(square, [10, 10])).toBe(true);
  });

  it("counts a hole's edge as inside (it is on the boundary)", () => {
    expect(containsPosition(square, [4, 5])).toBe(true);
  });

  it('works for any polygon of a multipolygon, and handles unclosed rings', () => {
    expect(containsPosition(twoIslands, [21, 21])).toBe(true);
    expect(containsPosition(twoIslands, [2, 2])).toBe(true);
    expect(containsPosition(twoIslands, [15, 15])).toBe(false);
  });

  it('rejects invalid positions', () => {
    expect(containsPosition(square, [Number.NaN, 2])).toBe(false);
    expect(containsPosition(square, [200, 2] as unknown as Position)).toBe(false);
  });
});

describe('positionsOutside and containsAllPositions', () => {
  it('lists only the positions outside, in order', () => {
    const points: Position[] = [
      [1, 1],
      [12, 1],
      [5, 5],
      [9, 9],
    ];
    expect(positionsOutside(square, points)).toEqual([
      [12, 1],
      [5, 5],
    ]);
    expect(containsAllPositions(square, points)).toBe(false);
    expect(
      containsAllPositions(square, [
        [1, 1],
        [9, 9],
      ]),
    ).toBe(true);
    expect(containsAllPositions(square, [])).toBe(true);
  });
});

describe('boundingBox', () => {
  it('covers every ring of every polygon', () => {
    expect(boundingBox(twoIslands)).toEqual([0, 0, 22, 22]);
  });
});
