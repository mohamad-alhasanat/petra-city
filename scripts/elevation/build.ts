// Builds our district elevation file (Q57, task 1.5a): data/elevation/petra-district.bin (heights) and
// data/elevation/elevation.json (its layout and provenance). The API uses it for the ascent and descent of trail
// segments; every figure from it is `needs_check` until Mohamad confirms it (Q12).
//
// Source: Copernicus DEM GLO-30 (ESA licence "COP-DEM-GLO-30-F", accepted by Mohamad on 2026-11-04), from AWS Open
// Data. Only the district's window of the 1° tile is read (HTTP range requests), never the whole file.
//
// Usage: node scripts/elevation/build.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromUrl } from 'geotiff';
import { districtMapBounds } from '../../packages/shared/src/district-map.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = join(root, 'data', 'elevation');

const TILE = 'Copernicus_DSM_COG_10_N30_00_E035_00_DEM';
const TILE_URL = `https://copernicus-dem-30m.s3.amazonaws.com/${TILE}/${TILE}.tif`;
/** Heights are stored in decimeters as 16-bit integers (up to 3276.7 m, ample for the district). */
const SCALE = 0.1;
const NODATA = -32768;

async function main() {
  const tiff = await fromUrl(TILE_URL);
  const image = await tiff.getImage();
  const [originX, originY] = image.getOrigin() as [number, number];
  const [resX, resY] = image.getResolution() as [number, number];
  // GeoTIFF "pixel is point" files give the first pixel's center; move to its corner.
  const pixelIsPoint = (image.getGeoKeys() as { GTRasterTypeGeoKey?: number }).GTRasterTypeGeoKey === 2;
  const west0 = originX - (pixelIsPoint ? resX / 2 : 0);
  const north0 = originY - (pixelIsPoint ? resY / 2 : 0);
  const dx = resX;
  const dy = -resY;

  const [w, s, e, n] = districtMapBounds();
  const col0 = Math.max(0, Math.floor((w - west0) / dx));
  const col1 = Math.min(image.getWidth(), Math.ceil((e - west0) / dx));
  const row0 = Math.max(0, Math.floor((north0 - n) / dy));
  const row1 = Math.min(image.getHeight(), Math.ceil((north0 - s) / dy));
  const width = col1 - col0;
  const height = row1 - row0;
  console.log(`Reading ${width} × ${height} cells of ${TILE} (pixel is point: ${pixelIsPoint})…`);

  const rasters = (await image.readRasters({
    window: [col0, row0, col1, row1],
    samples: [0],
  })) as unknown as ArrayLike<number>[];
  const values = rasters[0] as ArrayLike<number>;
  const noData = image.getGDALNoData();
  const bytes = Buffer.alloc(width * height * 2);
  let missing = 0;
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < width * height; i++) {
    const v = values[i] as number;
    if (!Number.isFinite(v) || (noData !== null && v === noData)) {
      bytes.writeInt16LE(NODATA, i * 2);
      missing++;
      continue;
    }
    low = Math.min(low, v);
    high = Math.max(high, v);
    bytes.writeInt16LE(Math.round(v / SCALE), i * 2);
  }

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'petra-district.bin'), bytes);
  writeFileSync(
    join(outDir, 'elevation.json'),
    `${JSON.stringify(
      {
        file: 'petra-district.bin',
        width,
        height,
        west: west0 + col0 * dx,
        north: north0 - row0 * dy,
        dx,
        dy,
        scale: SCALE,
        nodata: NODATA,
        format:
          'little-endian signed 16-bit integers, row by row from the north-west corner; height = value × scale (m)',
        vertical_datum: 'EGM2008 (heights above mean sea level)',
        model: 'Digital surface model: includes buildings and trees; 30 m cells, so narrow canyons are rough',
        confidence: 'needs_check',
        source: 'Copernicus DEM GLO-30 (AWS Open Data)',
        source_url: TILE_URL,
        tile: TILE,
        licence: 'ESA licence for Copernicus DEM instance COP-DEM-GLO-30-F (Global 30m Full, Free & Open)',
        licence_url:
          'https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf',
        licence_accepted_by: 'Mohamad Riyad',
        licence_accepted_at: '2026-11-04',
        notice:
          'produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved',
        disclaimer:
          'The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30',
        min_m: Math.round(low * 10) / 10,
        max_m: Math.round(high * 10) / 10,
        missing_cells: missing,
        retrieved_at: new Date().toISOString(),
      },
      null,
      2,
    )}\n`,
  );
  console.log(
    `Wrote ${(bytes.length / 1e6).toFixed(2)} MB; heights ${low.toFixed(0)}–${high.toFixed(0)} m; ${missing} cells missing.`,
  );
}

await main();
