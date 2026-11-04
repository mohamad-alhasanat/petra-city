// Heights from our district elevation file (Q57: Copernicus DEM GLO-30, built by `pnpm elevation:build`), and the
// ascent and descent along a line. Every figure from it is `needs_check` until Mohamad confirms it (Q12).
import type { Position } from './geo.ts';
import { distanceM, interpolate } from './geo-math.ts';

/** A height grid: values[row * width + col] × scale = meters; row 0 is the north edge. */
export interface ElevationGrid {
  readonly width: number;
  readonly height: number;
  /** West edge of the first column and north edge of the first row, in degrees. */
  readonly west: number;
  readonly north: number;
  /** Size of one cell, in degrees. */
  readonly dx: number;
  readonly dy: number;
  readonly scale: number;
  readonly nodata: number;
  readonly values: Int16Array;
}

/** The header stored next to the grid file (elevation.json). */
export interface ElevationHeader {
  readonly file: string;
  readonly width: number;
  readonly height: number;
  readonly west: number;
  readonly north: number;
  readonly dx: number;
  readonly dy: number;
  readonly scale: number;
  readonly nodata: number;
}

/** The grid from its header and the file's bytes (little-endian 16-bit integers). */
export function elevationGrid(header: ElevationHeader, bytes: ArrayBuffer | Uint8Array): ElevationGrid {
  const buffer = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const count = header.width * header.height;
  if (buffer.byteLength !== count * 2)
    throw new Error(`Elevation file has ${buffer.byteLength} bytes, expected ${count * 2}`);
  const values = new Int16Array(count);
  for (let i = 0; i < count; i++) values[i] = view.getInt16(i * 2, true);
  return { ...header, values };
}

function cell(grid: ElevationGrid, col: number, row: number): number | null {
  if (col < 0 || row < 0 || col >= grid.width || row >= grid.height) return null;
  const value = grid.values[row * grid.width + col] as number;
  return value === grid.nodata ? null : value * grid.scale;
}

/** The height at a position (meters), blended from the four nearest cells; null outside the grid. */
export function heightAt(grid: ElevationGrid, [lng, lat]: Position): number | null {
  // Cell centers sit half a cell in from the edges.
  const x = (lng - grid.west) / grid.dx - 0.5;
  const y = (grid.north - lat) / grid.dy - 0.5;
  const col = Math.floor(x);
  const row = Math.floor(y);
  const fx = x - col;
  const fy = y - row;
  const corners = [
    cell(grid, col, row),
    cell(grid, col + 1, row),
    cell(grid, col, row + 1),
    cell(grid, col + 1, row + 1),
  ];
  if (corners.some((c) => c === null)) {
    // At the very edge: the nearest cell, if there is one.
    return cell(grid, Math.round(x), Math.round(y));
  }
  const [a, b, c, d] = corners as number[];
  return (
    (a as number) * (1 - fx) * (1 - fy) +
    (b as number) * fx * (1 - fy) +
    (c as number) * (1 - fx) * fy +
    (d as number) * fx * fy
  );
}

/** Heights along a line, at every vertex and every `stepM` meters between them. */
export function heightsAlong(grid: ElevationGrid, coordinates: readonly Position[], stepM = 10): number[] {
  const heights: number[] = [];
  const add = (p: Position) => {
    const h = heightAt(grid, p);
    if (h !== null) heights.push(h);
  };
  for (let i = 0; i < coordinates.length; i++) {
    const a = coordinates[i] as Position;
    add(a);
    const b = coordinates[i + 1];
    if (!b) break;
    const steps = Math.floor(distanceM(a, b) / stepM);
    for (let s = 1; s <= steps; s++) add(interpolate(a, b, (s * stepM) / distanceM(a, b)));
  }
  return heights;
}

/**
 * Total climb and drop along a series of heights. Changes smaller than `thresholdM` are ignored, so the grid's small
 * ups and downs do not add up to climb that is not there.
 */
export function climb(heights: readonly number[], thresholdM = 2): { ascentM: number; descentM: number } {
  let ascent = 0;
  let descent = 0;
  let reference = heights[0];
  for (const h of heights) {
    if (reference === undefined) break;
    if (h - reference >= thresholdM) {
      ascent += h - reference;
      reference = h;
    } else if (reference - h >= thresholdM) {
      descent += reference - h;
      reference = h;
    }
  }
  // What is left at the end is real climb or drop too (counted once, so wobbles cannot add up).
  const last = heights.at(-1);
  if (reference !== undefined && last !== undefined) {
    if (last > reference) ascent += last - reference;
    else descent += reference - last;
  }
  return { ascentM: Math.round(ascent * 10) / 10, descentM: Math.round(descent * 10) / 10 };
}

/** Ascent and descent of a line from the grid; null without a grid or heights. */
export function lineClimb(
  grid: ElevationGrid | null,
  coordinates: readonly Position[],
): { ascentM: number; descentM: number } | null {
  if (!grid) return null;
  const heights = heightsAlong(grid, coordinates);
  return heights.length >= 2 ? climb(heights) : null;
}
