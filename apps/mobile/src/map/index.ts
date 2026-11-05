// The offline map uses MapLibre's native code, which Expo Go does not contain: it runs in the Petra City development
// build (task 2.8) and in release builds. In Expo Go these are null, and the app shows a note and the route drawing.
import { isRunningInExpoGo } from 'expo';
import type { ComponentType } from 'react';
import type { DistrictMapProps } from './DistrictMap';
import type { Walk } from '@petra-city/shared';

interface MapModule {
  readonly DistrictMap: ComponentType<DistrictMapProps>;
  readonly TrailMap: ComponentType<{ walk: Walk; closed: ReadonlySet<string> }>;
}

const maps: MapModule | null = isRunningInExpoGo()
  ? null
  : // Required only here: loading MapLibre where its native code is missing would stop the app.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('./DistrictMap') as MapModule);

export const DistrictMap = maps?.DistrictMap ?? null;
export const TrailMap = maps?.TrailMap ?? null;
export type { DistrictMapHandle, LocateResult } from './DistrictMap';
