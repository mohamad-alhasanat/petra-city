// The offline map uses MapLibre's native code, which Expo Go does not contain: it runs in the Petra City development
// build (task 2.8) and in release builds. In Expo Go these are null, and the app shows a note and the route drawing.
import { isRunningInExpoGo } from 'expo';
import type { ComponentType } from 'react';
import type { DistrictMapProps, PlanMapLeg, PlanMapStop, RidePoint } from './DistrictMap';
import type { Position, Walk } from '@petra-city/shared';
import type { StyleSpecification } from '@maplibre/maplibre-react-native';

interface MapModule {
  readonly DistrictMap: ComponentType<DistrictMapProps>;
  readonly TrailMap: ComponentType<{ walk: Walk; closed: ReadonlySet<string> }>;
  readonly RouteMap: ComponentType<{ line: readonly Position[]; marks: readonly Position[]; showMe: boolean }>;
  readonly locateOnce: () => Promise<{ position: Position; accuracyM: number | null } | 'denied' | 'unknown'>;
  readonly useLiveFix: (enabled: boolean) => { position: Position; accuracyM: number | null; at: number } | null;
  readonly FollowMap: ComponentType<{ line: readonly Position[]; marks: readonly Position[]; shown: Position | null }>;
  readonly GpsStatus: ComponentType<{ enabled: boolean }>;
  readonly PinPicker: ComponentType<{ start: Position | null; onChange: (center: Position) => void }>;
  readonly PointPicker: ComponentType<{
    jordan: StyleSpecification | null;
    start: Position | null;
    /** The route's other point, where the map opens when this one is not set yet. */
    near?: Position | null;
    pin: Position | null;
    letter: 'A' | 'B';
    onPress: (position: Position) => void;
    onMove: (centre: Position) => void;
  }>;
  readonly RidePointsMap: ComponentType<{
    jordan: StyleSpecification | null;
    points: readonly RidePoint[];
    focus?: 'A' | 'B' | null;
    still?: boolean;
    label: string;
  }>;
  readonly PlanMap: ComponentType<{
    stops: readonly PlanMapStop[];
    legs: readonly PlanMapLeg[];
    label: string;
    full?: boolean;
    selected?: string | null;
    onSelect?: (id: string | null) => void;
  }>;
}

const maps: MapModule | null = isRunningInExpoGo()
  ? null
  : // Required only here: loading MapLibre where its native code is missing would stop the app.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('./DistrictMap') as MapModule);

export const DistrictMap = maps?.DistrictMap ?? null;
export const TrailMap = maps?.TrailMap ?? null;
export const RouteMap = maps?.RouteMap ?? null;
/** Null in Expo Go, where the position comes with the test app only. */
export const locateOnce = maps?.locateOnce ?? null;
export const useLiveFix = maps?.useLiveFix ?? null;
export const FollowMap = maps?.FollowMap ?? null;
export const GpsStatus = maps?.GpsStatus ?? null;
/** Choose a spot by moving the map under a pin (Provider Mode, M2.3). */
export const PinPicker = maps?.PinPicker ?? null;
/** A route's meeting or drop-off point, tapped on the map (Stage H). */
export const PointPicker = maps?.PointPicker ?? null;
/** A trip plan's map (Stage G1). */
export const PlanMap = maps?.PlanMap ?? null;
/** A ride's meeting and drop-off points (Stage H2). */
export const RidePointsMap = maps?.RidePointsMap ?? null;
export type { DistrictMapHandle, LocateResult, PlanMapLeg, PlanMapStop, RidePoint } from './DistrictMap';
