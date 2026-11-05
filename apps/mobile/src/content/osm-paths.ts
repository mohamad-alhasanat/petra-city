// OpenStreetMap's walking paths in the district (pnpm paths:build → data/paths/osm-paths.json), carried inside the app
// like the map, never downloaded. Go joins them to the recorded paths (packages/shared/src/osm-paths.ts).
import { decodeOsmPaths } from '@petra-city/shared';
import type { OsmPathsFile, WalkNetwork } from '@petra-city/shared';
import file from '../../../../data/paths/osm-paths.json';

let decoded: WalkNetwork | null = null;

/** The paths as network points and segments, decoded once. */
export function osmPaths(): WalkNetwork {
  decoded ??= decodeOsmPaths(file as unknown as OsmPathsFile);
  return decoded;
}
