// Loads the district elevation file (data/elevation, built by `pnpm elevation:build`, Q57) for trail ascent and descent.
// On the server it sits next to server.cjs (~/petra-api/elevation/); locally it is read from the repository.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { elevationGrid } from '@petra-city/shared';
import type { ElevationGrid, ElevationHeader } from '@petra-city/shared';

function candidates(): string[] {
  const dirs: (string | undefined)[] = [process.env.ELEVATION_DIR];
  if (typeof __dirname !== 'undefined') dirs.push(join(__dirname, 'elevation'));
  dirs.push(join(process.cwd(), 'elevation'), join(process.cwd(), '..', '..', 'data', 'elevation'));
  return dirs.filter((d): d is string => Boolean(d));
}

/** The elevation grid, or null when the file is not there (ascent and descent then stay empty). */
export function loadElevation(): ElevationGrid | null {
  for (const dir of candidates()) {
    const headerFile = join(dir, 'elevation.json');
    if (!existsSync(headerFile)) continue;
    const header = JSON.parse(readFileSync(headerFile, 'utf8')) as ElevationHeader;
    return elevationGrid(header, readFileSync(join(dir, header.file)));
  }
  return null;
}
