// The offline district map (task 2.8), drawn by MapLibre from the map file inside the app: no internet needed.
// Loaded only where MapLibre's native code exists (the development and release builds), never in Expo Go (./index.ts).
import {
  Camera,
  GeoJSONSource,
  Images,
  Layer,
  LocationManager,
  Map as MapView,
  NativeUserLocation,
  useCurrentPosition,
} from '@maplibre/maplibre-react-native';
import type { CameraRef, FilterSpecification } from '@maplibre/maplibre-react-native';
import type { Ref } from 'react';
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { MapPin } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View, useWindowDimensions } from 'react-native';
import {
  DISTRICT_MAP,
  JORDAN_BOUNDS,
  JORDAN_MAP,
  PETRA_DISTRICT,
  containsPosition,
  districtMapBounds,
  radius,
  space,
  withRidePlaces,
} from '@petra-city/shared';
import type { StyleSpecification } from '@maplibre/maplibre-react-native';
import type { Position, Walk } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText } from '../ui';
import { pinColors, trailColor } from './colors';
import { useDistrictStyle } from './files';
import { LABEL_FONT } from './files.generated';
import { boundsOf } from './layers';
import type { MapLine, MapLines, MapPoint, MapPoints } from './layers';
import { PIN_IMAGES } from './pins.generated';

/** Where the visitor is, when asked: shown on the map, outside the district, not allowed, or not known yet. */
export type LocateResult = 'shown' | 'outside' | 'denied' | 'unknown';

export interface DistrictMapHandle {
  locate(): Promise<LocateResult>;
}

export interface DistrictMapProps {
  readonly points: MapPoints;
  readonly lines: MapLines;
  /** What the view first fits: the content, or the district when there is none. */
  readonly bounds: [number, number, number, number] | null;
  readonly selected: MapPoint | MapLine | null;
  readonly onSelect: (item: MapPoint | MapLine | null) => void;
  readonly ref?: Ref<DistrictMapHandle>;
}

const MAX_ZOOM = 18;
const HIT = { top: 12, right: 12, bottom: 12, left: 12 };

/** Pin sizes in points: the round pin's radius, and the glyph's scale (1 = 16 pt, scripts/map/pins.ts). */
const PIN = {
  place: { radius: 14, glyph: 1 },
  service: { radius: 11, glyph: 0.75 },
  safe: { radius: 12, glyph: 0.85 },
  selected: { radius: 18, glyph: 1.25 },
  ring: 26,
} as const;

/** A map style value that depends on the pin: the chosen one first, then by its look (place, service, safe). */
function byPin<T>(selectedKey: string, values: { selected: T; place: T; service: T; safe: T }): T {
  return [
    'case',
    ['==', ['get', 'key'], selectedKey],
    values.selected,
    ['match', ['get', 'look'], 'service', values.service, 'safe', values.safe, values.place],
  ] as unknown as T;
}

/** "Preparing the map…", or why it could not open. */
function Waiting({ failed }: { failed: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.waiting, { backgroundColor: colors.surface }]}>
      {!failed && <ActivityIndicator color={colors.highlight} />}
      <AppText tone={failed ? 'text' : 'muted'}>{failed ? t('map.failed') : t('map.preparing')}</AppText>
    </View>
  );
}

/** OpenStreetMap's licence asks for this line wherever its map shows. */
function Credits() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" style={[styles.credits, { backgroundColor: colors.bg }]}>
      <AppText variant="small" tone="muted">
        {t('map.credits')}
      </AppText>
    </View>
  );
}

export function DistrictMap({ points, lines, bounds, selected, onSelect, ref }: DistrictMapProps) {
  const { colors } = useTheme();
  const { style, failed } = useDistrictStyle();
  const camera = useRef<CameraRef>(null);
  const [showMe, setShowMe] = useState(false);
  /** After "Show where I am" the map keeps the visitor in view until they move the map themselves. */
  const [tracking, setTracking] = useState(false);
  const pins = pinColors(colors);

  useImperativeHandle(ref, () => ({
    async locate() {
      if (!(await LocationManager.requestPermissions())) return 'denied';
      setShowMe(true);
      const here = await LocationManager.getCurrentPosition();
      if (!here) return 'unknown';
      const position: [number, number] = [here.coords.longitude, here.coords.latitude];
      if (!containsPosition(PETRA_DISTRICT, position)) return 'outside';
      camera.current?.flyTo({ center: position, zoom: 16 });
      setTracking(true);
      return 'shown';
    },
  }));

  const selectedKey = selected?.key ?? '';
  const isSelected: FilterSpecification = ['==', ['get', 'key'], selectedKey];

  if (!style) return <Waiting failed={failed} />;
  return (
    <View style={styles.fill}>
      <MapView
        style={styles.fill}
        mapStyle={style}
        attribution={false}
        logo={false}
        compassPosition={{ top: space['20'], right: space['4'] }}
        onPress={() => onSelect(null)}
      >
        <Camera
          ref={camera}
          initialViewState={{
            bounds: bounds ?? districtMapBounds(),
            padding: { top: space['20'], right: space['8'], bottom: space['20'], left: space['8'] },
          }}
          minZoom={DISTRICT_MAP.minViewZoom}
          maxZoom={MAX_ZOOM}
          maxBounds={districtMapBounds()}
          trackUserLocation={tracking ? 'default' : undefined}
          onTrackUserLocationChange={(event) => {
            if (event.nativeEvent.trackUserLocation === null) setTracking(false);
          }}
        />
        <GeoJSONSource
          id="trails"
          data={lines}
          hitbox={HIT}
          onPress={(event) => {
            event.stopPropagation();
            const item = event.nativeEvent.features[0]?.properties as MapLine | undefined;
            if (item) onSelect(item);
          }}
        >
          <Layer
            id="trail-open"
            type="line"
            filter={['!=', ['get', 'closed'], true]}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': trailColor(colors), 'line-width': 4 }}
          />
          <Layer
            id="trail-closed"
            type="line"
            filter={['==', ['get', 'closed'], true]}
            paint={{ 'line-color': colors.attention, 'line-width': 4, 'line-dasharray': [1.5, 1.5] }}
          />
        </GeoJSONSource>
        <GeoJSONSource
          id="points"
          data={points}
          hitbox={HIT}
          onPress={(event) => {
            event.stopPropagation();
            const item = event.nativeEvent.features[0]?.properties as MapPoint | undefined;
            if (item) onSelect(item);
          }}
        >
          <Layer
            id="pin-ring"
            type="circle"
            filter={isSelected}
            paint={{ 'circle-radius': PIN.ring, 'circle-color': pins.ring, 'circle-opacity': 0.35 }}
          />
          <Layer
            id="pin-disc"
            type="circle"
            layout={{ 'circle-sort-key': byPin(selectedKey, { selected: 2, place: 1, service: 0, safe: 1 }) }}
            paint={{
              'circle-radius': byPin(selectedKey, {
                selected: PIN.selected.radius,
                place: PIN.place.radius,
                service: PIN.service.radius,
                safe: PIN.safe.radius,
              }),
              'circle-color': byPin(selectedKey, {
                selected: pins.selected.fill,
                place: pins.place.fill,
                service: pins.service.fill,
                safe: pins.safe.fill,
              }),
              'circle-stroke-width': 1.5,
              'circle-stroke-color': pins.outline,
            }}
          />
          <Layer
            id="pin-glyph"
            type="symbol"
            layout={{
              'icon-image': ['get', 'glyph'],
              'icon-size': byPin(selectedKey, {
                selected: PIN.selected.glyph,
                place: PIN.place.glyph,
                service: PIN.service.glyph,
                safe: PIN.safe.glyph,
              }),
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
              'symbol-sort-key': byPin(selectedKey, { selected: 2, place: 1, service: 0, safe: 1 }),
            }}
            paint={{
              'icon-color': byPin(selectedKey, {
                selected: pins.selected.glyph,
                place: pins.place.glyph,
                service: pins.service.glyph,
                safe: pins.safe.glyph,
              }),
            }}
          />
          <Layer
            id="pin-names"
            type="symbol"
            minzoom={14}
            layout={{
              'text-field': ['get', 'title'],
              'text-font': [LABEL_FONT],
              'text-size': 13,
              'text-anchor': 'top',
              'text-offset': [0, 1.7],
              'text-optional': true,
            }}
            paint={{ 'text-color': colors.text, 'text-halo-color': colors.bg, 'text-halo-width': 1.5 }}
          />
        </GeoJSONSource>
        <Images images={PIN_IMAGES} />
        {showMe && <NativeUserLocation mode="heading" />}
      </MapView>
      <Credits />
    </View>
  );
}

/** One position fix for Go (task 3.2): where the visitor is, or why it is not known. */
export async function locateOnce(): Promise<{ position: Position; accuracyM: number | null } | 'denied' | 'unknown'> {
  if (!(await LocationManager.requestPermissions())) return 'denied';
  const here = await LocationManager.getCurrentPosition();
  if (!here) return 'unknown';
  return { position: [here.coords.longitude, here.coords.latitude], accuracyM: here.coords.accuracy ?? null };
}

/** "GPS ±8 m · 2 s ago": what the phone's location gives, so a weak or silent GPS can be seen. */
export function GpsStatus({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const fix = useCurrentPosition({ enabled, minDisplacement: 0 });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [enabled]);
  if (!enabled) return null;
  const seconds = fix ? Math.max(0, Math.round((now - fix.timestamp) / 1000)) : null;
  const accuracy = fix?.coords.accuracy;
  const weak = !fix || seconds === null || seconds > 15 || (accuracy ?? 0) > 30;
  return (
    <View
      pointerEvents="none"
      style={[styles.gps, { backgroundColor: weak ? colors.attention : colors.surface, borderColor: colors.border }]}
    >
      <AppText variant="small" tone={weak ? 'onAttention' : 'text'}>
        {!fix
          ? t('map.gpsWaiting')
          : t('map.gps', {
              accuracy: accuracy === undefined || accuracy === null ? '?' : Math.round(accuracy),
              age: seconds !== null && seconds < 2 ? t('map.gpsNow') : t('map.gpsAgo', { count: seconds ?? 0 }),
            })}
      </AppText>
    </View>
  );
}

/** Live position fixes while following a route (task 3.3); null until the first one. */
export function useLiveFix(enabled: boolean): { position: Position; accuracyM: number | null; at: number } | null {
  const here = useCurrentPosition({ enabled, minDisplacement: 0 });
  return useMemo(
    () =>
      here
        ? {
            position: [here.coords.longitude, here.coords.latitude] as Position,
            accuracyM: here.coords.accuracy ?? null,
            at: here.timestamp,
          }
        : null,
    [here],
  );
}

/** Following a route (task 3.3): the whole screen, the map following the visitor, the route, and where they are on it. */
export function FollowMap({
  line,
  marks,
  shown,
}: {
  line: readonly Position[];
  marks: readonly Position[];
  shown: Position | null;
}) {
  const { colors } = useTheme();
  const { style, failed } = useDistrictStyle();
  const route = useMemo(
    () => ({
      type: 'Feature' as const,
      geometry: { type: 'LineString' as const, coordinates: line.map((p) => [...p]) },
      properties: {},
    }),
    [line],
  );
  const points = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: marks.map((p) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [...p] },
        properties: {},
      })),
    }),
    [marks],
  );
  const me = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: shown
        ? [{ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [...shown] }, properties: {} }]
        : [],
    }),
    [shown],
  );
  if (!style) return <Waiting failed={failed} />;
  return (
    <View style={styles.fill}>
      <MapView style={styles.fill} mapStyle={style} attribution={false} logo={false} compass>
        <Camera
          trackUserLocation="default"
          initialViewState={{ zoom: 17 }}
          maxZoom={19}
          minZoom={DISTRICT_MAP.minViewZoom}
          maxBounds={districtMapBounds()}
        />
        <GeoJSONSource id="follow-route" data={route}>
          <Layer
            id="follow-line"
            type="line"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': colors.highlight, 'line-width': 6 }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="follow-marks" data={points}>
          <Layer
            id="follow-dots"
            type="circle"
            paint={{
              'circle-radius': 5,
              'circle-color': colors.text,
              'circle-stroke-width': 2,
              'circle-stroke-color': colors.bg,
            }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="follow-me" data={me}>
          <Layer
            id="follow-me-dot"
            type="circle"
            paint={{
              'circle-radius': 9,
              'circle-color': colors.highlightFill,
              'circle-stroke-width': 3,
              'circle-stroke-color': colors.bg,
            }}
          />
        </GeoJSONSource>
        <NativeUserLocation mode="heading" />
      </MapView>
      <Credits />
      <View style={styles.gpsSpot} pointerEvents="none">
        <GpsStatus enabled />
      </View>
    </View>
  );
}

/** Go's map (task 3.2): the route to follow, its start and end, the instructions' points, and the visitor. */
export function RouteMap({
  line,
  marks,
  showMe,
}: {
  line: readonly Position[];
  marks: readonly Position[];
  showMe: boolean;
}) {
  const { colors } = useTheme();
  const { width: screen } = useWindowDimensions();
  const { style, failed } = useDistrictStyle();
  const width = screen - space['5'] * 2;
  const height = Math.round(width * 0.75);
  const bounds = boundsOf(line);
  const route = useMemo(
    () => ({
      type: 'Feature' as const,
      geometry: { type: 'LineString' as const, coordinates: line.map((p) => [...p]) },
      properties: {},
    }),
    [line],
  );
  const points = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: marks.map((p, i) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [...p] },
        properties: { end: i === 0 || i === marks.length - 1 },
      })),
    }),
    [marks],
  );
  if (line.length < 2 || !bounds) return null;
  return (
    <View style={[styles.trail, { width, height, backgroundColor: colors.surface }]}>
      {style ? (
        <>
          <MapView
            style={styles.fill}
            mapStyle={style}
            androidView="texture"
            attribution={false}
            logo={false}
            compass={false}
            dragPan={false}
            touchZoom={false}
            doubleTapZoom={false}
            doubleTapHoldZoom={false}
            touchRotate={false}
            touchPitch={false}
          >
            <Camera
              initialViewState={{
                bounds,
                padding: { top: space['8'], right: space['8'], bottom: space['8'], left: space['8'] },
              }}
              maxZoom={18}
            />
            <GeoJSONSource id="go-route" data={route}>
              <Layer
                id="go-line"
                type="line"
                layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                paint={{ 'line-color': colors.highlight, 'line-width': 5 }}
              />
            </GeoJSONSource>
            <GeoJSONSource id="go-marks" data={points}>
              <Layer
                id="go-dots"
                type="circle"
                paint={{
                  'circle-radius': ['case', ['get', 'end'], 8, 5] as unknown as number,
                  'circle-color': colors.text,
                  'circle-stroke-width': 2,
                  'circle-stroke-color': colors.bg,
                }}
              />
            </GeoJSONSource>
            {showMe && <NativeUserLocation mode="heading" />}
          </MapView>
          <Credits />
        </>
      ) : (
        <Waiting failed={failed} />
      )}
    </View>
  );
}

/**
 * One point on the real map, fixed in place (Stage F1: a listing's meeting point on its page, canvas screen 9): the
 * district map around it, its pin, and OpenStreetMap's line. Walking there is Go's job.
 */
export function PinMap({ position }: { position: Position }) {
  const { colors } = useTheme();
  const { style, failed } = useDistrictStyle();
  const [lng, lat] = position;
  const point = useMemo(
    () => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [lng, lat] },
      properties: {},
    }),
    [lng, lat],
  );
  return (
    <View style={[styles.pinMap, { backgroundColor: colors.surface }]}>
      {style ? (
        <>
          <MapView
            style={styles.fill}
            mapStyle={style}
            androidView="texture"
            attribution={false}
            logo={false}
            compass={false}
            dragPan={false}
            touchZoom={false}
            doubleTapZoom={false}
            doubleTapHoldZoom={false}
            touchRotate={false}
            touchPitch={false}
          >
            <Camera initialViewState={{ center: [lng, lat], zoom: 16 }} />
            <GeoJSONSource id="pin-point" data={point}>
              <Layer
                id="pin-dot"
                type="circle"
                paint={{
                  'circle-radius': 9,
                  'circle-color': colors.primary,
                  'circle-stroke-width': 3,
                  'circle-stroke-color': colors.highlight,
                }}
              />
            </GeoJSONSource>
          </MapView>
          <Credits />
        </>
      ) : (
        <Waiting failed={failed} />
      )}
    </View>
  );
}

/**
 * A tour's stops on the real map, fixed in place (Stage F3, canvas screen 4): the meeting point, the numbered stops and
 * where it ends (a flag), joined in their order by a dashed line. The line only shows the order, never a path: Go finds
 * the way on the recorded paths.
 */
export function TourMap({
  meeting,
  stops,
  end,
  label,
}: {
  meeting: Position | null;
  stops: readonly Position[];
  end: Position | null;
  label: string;
}) {
  const { colors } = useTheme();
  const { style, failed } = useDistrictStyle();
  const spots = useMemo(() => [...(meeting ? [meeting] : []), ...stops, ...(end ? [end] : [])], [meeting, stops, end]);
  const order = useMemo(
    () => ({
      type: 'Feature' as const,
      geometry: { type: 'LineString' as const, coordinates: spots.map((p) => [...p]) },
      properties: {},
    }),
    [spots],
  );
  // The meeting point and the numbered stops, drawn above the end so a stop close to it stays visible.
  const points = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: [
        ...(meeting
          ? [
              {
                type: 'Feature' as const,
                geometry: { type: 'Point' as const, coordinates: [...meeting] },
                properties: { kind: 'meeting', n: '' },
              },
            ]
          : []),
        ...stops.map((p, i) => ({
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [...p] },
          properties: { kind: 'stop', n: String(i + 1) },
        })),
      ],
    }),
    [meeting, stops],
  );
  const endPoint = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: end
        ? [{ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [...end] }, properties: {} }]
        : [],
    }),
    [end],
  );
  const bounds = boundsOf(spots);
  if (!bounds) return null;
  const [west, south, east, north] = bounds;
  const one = west === east && south === north;
  return (
    <View
      style={[styles.tourMap, { backgroundColor: colors.surface }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      {style ? (
        <>
          <MapView
            style={styles.fill}
            mapStyle={style}
            androidView="texture"
            attribution={false}
            logo={false}
            compass={false}
            dragPan={false}
            touchZoom={false}
            doubleTapZoom={false}
            doubleTapHoldZoom={false}
            touchRotate={false}
            touchPitch={false}
          >
            <Camera
              initialViewState={
                one
                  ? { center: [west, south], zoom: 16 }
                  : {
                      bounds,
                      // The bottom keeps clear of OpenStreetMap's line over the map.
                      padding: {
                        top: space['8'],
                        right: space['8'],
                        bottom: space['8'] + space['6'],
                        left: space['8'],
                      },
                    }
              }
              maxZoom={17}
            />
            {spots.length > 1 && (
              <GeoJSONSource id="tour-order" data={order}>
                <Layer
                  id="tour-order-line"
                  type="line"
                  layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                  paint={{ 'line-color': colors.highlight, 'line-width': 2.5, 'line-dasharray': [2, 2] }}
                />
              </GeoJSONSource>
            )}
            <GeoJSONSource id="tour-end" data={endPoint}>
              <Layer
                id="tour-end-dot"
                type="circle"
                paint={{
                  'circle-radius': 12,
                  'circle-color': colors.surface,
                  'circle-stroke-width': 2.5,
                  'circle-stroke-color': colors.highlight,
                }}
              />
              <Layer
                id="tour-end-flag"
                type="symbol"
                layout={{
                  'icon-image': 'guide',
                  'icon-size': 0.8,
                  'icon-allow-overlap': true,
                  'icon-ignore-placement': true,
                }}
                paint={{ 'icon-color': colors.highlight }}
              />
            </GeoJSONSource>
            <GeoJSONSource id="tour-spots" data={points}>
              <Layer
                id="tour-spot-dots"
                type="circle"
                paint={{
                  'circle-radius': ['match', ['get', 'kind'], 'stop', 11, 9] as unknown as number,
                  'circle-color': [
                    'match',
                    ['get', 'kind'],
                    'stop',
                    colors.highlightFill,
                    colors.primary,
                  ] as unknown as string,
                  'circle-stroke-width': ['match', ['get', 'kind'], 'stop', 1.5, 2.5] as unknown as number,
                  'circle-stroke-color': [
                    'match',
                    ['get', 'kind'],
                    'stop',
                    colors.bg,
                    colors.highlight,
                  ] as unknown as string,
                }}
              />
              <Layer
                id="tour-spot-numbers"
                type="symbol"
                filter={['==', ['get', 'kind'], 'stop'] as FilterSpecification}
                layout={{
                  'text-field': ['get', 'n'],
                  'text-font': [LABEL_FONT],
                  'text-size': 12,
                  'text-allow-overlap': true,
                  'text-ignore-placement': true,
                }}
                paint={{ 'text-color': colors.onHighlightFill }}
              />
            </GeoJSONSource>
            <Images images={{ guide: PIN_IMAGES.guide }} />
          </MapView>
          <Credits />
        </>
      ) : (
        <Waiting failed={failed} />
      )}
    </View>
  );
}

/**
 * Where pins at one spot go on screen, in points from it: the first place is a pin alone at its spot; two or more at one
 * spot (a restaurant on two days, a stop at the stay) take the next places, side by side, then above and below.
 */
const SPREAD: [number, number][] = [
  [0, 0],
  [-13, 0],
  [13, 0],
  [0, -24],
  [0, 24],
];

/** A stop of a trip plan on its map (Stage G1): its number in its day's colour. */
export interface PlanMapStop {
  readonly id: string;
  readonly n: string;
  readonly at: Position;
  readonly color: string;
  readonly onColor: string;
}

/** A walk between two stops of a plan, on the paths; parts not checked in the field dashed, as in Go. */
export interface PlanMapLeg {
  readonly line: readonly Position[];
  readonly color: string;
  readonly unchecked: boolean;
}

/**
 * A trip plan on the real map (Stage G1, canvas boards 5–7): numbered pins in each day's colour and the walks between
 * them. Fixed in place on the plan's page; full screen, it moves and zooms, and a pin tapped is chosen.
 */
export function PlanMap({
  stops,
  legs,
  label,
  full = false,
  selected = null,
  onSelect,
}: {
  stops: readonly PlanMapStop[];
  legs: readonly PlanMapLeg[];
  label: string;
  full?: boolean;
  selected?: string | null;
  onSelect?: (id: string | null) => void;
}) {
  const { colors, name } = useTheme();
  const { style, failed } = useDistrictStyle();
  const camera = useRef<CameraRef>(null);
  const points = useMemo(() => {
    // Pins at one spot (a restaurant on two days, a stop at the stay) each take a place of SPREAD around it.
    const spotOf = (at: Position) => `${at[0].toFixed(5)},${at[1].toFixed(5)}`;
    const atSpot = new Map<string, number>();
    for (const stop of stops) atSpot.set(spotOf(stop.at), (atSpot.get(spotOf(stop.at)) ?? 0) + 1);
    const taken = new Map<string, number>();
    return {
      type: 'FeatureCollection' as const,
      features: stops.map((stop) => {
        const spot = spotOf(stop.at);
        const n = (taken.get(spot) ?? 0) + 1;
        taken.set(spot, n);
        const slot = (atSpot.get(spot) ?? 0) > 1 ? Math.min(n, SPREAD.length - 1) : 0;
        return {
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [...stop.at] },
          properties: {
            id: stop.id,
            n: stop.n,
            color: stop.color,
            on: stop.onColor,
            chosen: stop.id === selected,
            slot,
          },
        };
      }),
    };
  }, [stops, selected]);
  const lines = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: legs
        .filter((leg) => leg.line.length > 1)
        .map((leg) => ({
          type: 'Feature' as const,
          geometry: { type: 'LineString' as const, coordinates: leg.line.map((p) => [...p]) },
          properties: { color: leg.color, unchecked: leg.unchecked },
        })),
    }),
    [legs],
  );
  const bounds = boundsOf([...stops.map((s) => s.at), ...legs.flatMap((l) => l.line)]);
  const moving = full;
  // Full screen, the day tabs and the close button sit over the map's top: the stops stay below them.
  const padding = {
    top: full ? space['20'] * 2 + space['4'] : space['8'],
    right: space['8'],
    bottom: full ? space['16'] * 4 : space['8'] + space['6'],
    left: space['8'],
  };
  // The plan changed (a stop swapped, moved or added, another day chosen): the map shows its stops again. Only a change
  // of the stops' area moves it; the first view is the camera's own.
  const boundsKey = bounds ? bounds.join(',') : '';
  const shownBounds = useRef(boundsKey);
  useEffect(() => {
    if (!bounds || boundsKey === shownBounds.current) return;
    shownBounds.current = boundsKey;
    if (bounds[0] === bounds[2] && bounds[1] === bounds[3]) {
      camera.current?.easeTo({ center: [bounds[0], bounds[1]], zoom: 16, duration: 400 });
    } else {
      camera.current?.fitBounds(bounds, { padding, duration: 400 });
    }
  }, [boundsKey]);
  return (
    <View
      style={[full ? styles.fill : styles.planMap, { backgroundColor: colors.surface }]}
      accessible={!full}
      accessibilityRole={full ? undefined : 'image'}
      accessibilityLabel={full ? undefined : label}
    >
      {style && bounds ? (
        <>
          <MapView
            style={styles.fill}
            mapStyle={style}
            androidView={full ? undefined : 'texture'}
            attribution={false}
            logo={false}
            compass={false}
            dragPan={moving}
            touchZoom={moving}
            doubleTapZoom={moving}
            doubleTapHoldZoom={moving}
            touchRotate={false}
            touchPitch={false}
            onPress={() => onSelect?.(null)}
          >
            <Camera
              ref={camera}
              initialViewState={
                bounds[0] === bounds[2] && bounds[1] === bounds[3]
                  ? { center: [bounds[0], bounds[1]], zoom: 16 }
                  : { bounds, padding }
              }
              maxZoom={17}
              minZoom={moving ? DISTRICT_MAP.minViewZoom : undefined}
              maxBounds={moving ? districtMapBounds() : undefined}
            />
            <GeoJSONSource id="plan-legs" data={lines}>
              {/* On the light map the gold of day 1 is pale: a dark edge keeps every day's walk in view. */}
              {name === 'light' ? (
                <Layer
                  id="plan-leg-edge"
                  type="line"
                  layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                  paint={{ 'line-color': colors.text, 'line-width': 6 }}
                />
              ) : null}
              <Layer
                id="plan-leg-checked"
                type="line"
                filter={['!=', ['get', 'unchecked'], true] as FilterSpecification}
                layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                paint={{ 'line-color': ['get', 'color'] as unknown as string, 'line-width': 3.5 }}
              />
              <Layer
                id="plan-leg-unchecked"
                type="line"
                filter={['==', ['get', 'unchecked'], true] as FilterSpecification}
                paint={{
                  'line-color': ['get', 'color'] as unknown as string,
                  'line-width': 3.5,
                  'line-dasharray': [1.5, 1.5],
                }}
              />
            </GeoJSONSource>
            <GeoJSONSource
              id="plan-stops"
              data={points}
              hitbox={HIT}
              onPress={(event) => {
                if (!onSelect) return;
                event.stopPropagation();
                const id = (event.nativeEvent.features[0]?.properties as { id?: string } | undefined)?.id;
                if (id) onSelect(id);
              }}
            >
              {/* Each place of SPREAD has its own layers (an offset on screen cannot come from the data); every ring
                  under every dot, every dot under every number. */}
              {SPREAD.map((offset, slot) => (
                <Layer
                  key={`ring-${slot}`}
                  id={`plan-stop-ring-${slot}`}
                  type="circle"
                  filter={
                    ['all', ['==', ['get', 'slot'], slot], ['==', ['get', 'chosen'], true]] as FilterSpecification
                  }
                  paint={{
                    'circle-radius': 20,
                    'circle-color': colors.text,
                    'circle-opacity': 0.3,
                    'circle-translate': offset,
                  }}
                />
              ))}
              {SPREAD.map((offset, slot) => (
                <Layer
                  key={`dots-${slot}`}
                  id={`plan-stop-dots-${slot}`}
                  type="circle"
                  filter={['==', ['get', 'slot'], slot] as FilterSpecification}
                  paint={{
                    // The stay or the starting point has no number: a smaller dot.
                    'circle-radius': ['case', ['==', ['get', 'n'], ''], 7, 12] as unknown as number,
                    'circle-color': ['get', 'color'] as unknown as string,
                    'circle-stroke-width': 1.5,
                    'circle-stroke-color': ['get', 'on'] as unknown as string,
                    'circle-translate': offset,
                  }}
                />
              ))}
              {SPREAD.map((offset, slot) => (
                <Layer
                  key={`numbers-${slot}`}
                  id={`plan-stop-numbers-${slot}`}
                  type="symbol"
                  filter={['==', ['get', 'slot'], slot] as FilterSpecification}
                  layout={{
                    'text-field': ['get', 'n'] as unknown as string,
                    'text-font': [LABEL_FONT],
                    'text-size': 12,
                    'text-allow-overlap': true,
                    'text-ignore-placement': true,
                  }}
                  paint={{ 'text-color': ['get', 'on'] as unknown as string, 'text-translate': offset }}
                />
              ))}
            </GeoJSONSource>
          </MapView>
          <Credits />
        </>
      ) : (
        <Waiting failed={failed} />
      )}
    </View>
  );
}

/** A trail's route on the real map (trail page): fixed in place, closed parts dashed in ember, its points marked. */
export function TrailMap({ walk, closed }: { walk: Walk; closed: ReadonlySet<string> }) {
  const { colors } = useTheme();
  const { width: screen } = useWindowDimensions();
  const { style, failed } = useDistrictStyle();
  const width = screen - space['5'] * 2;
  const height = Math.round(width * 0.62);
  const lines = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: walk.segments.map((s) => ({
        type: 'Feature' as const,
        geometry: { type: 'LineString' as const, coordinates: s.edge.geometry.coordinates.map((p) => [...p]) },
        properties: { closed: closed.has(s.edge.id) },
      })),
    }),
    [walk, closed],
  );
  const stops = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: walk.points
        .filter((p) => p.node.type !== 'junction')
        .map((p) => ({
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [...p.node.location] },
          properties: {},
        })),
    }),
    [walk],
  );
  const bounds = boundsOf(walk.line);
  if (walk.line.length < 2 || !bounds) return null;
  return (
    <View style={[styles.trail, { width, height, backgroundColor: colors.surface }]}>
      {style ? (
        <>
          <MapView
            style={styles.fill}
            mapStyle={style}
            androidView="texture"
            attribution={false}
            logo={false}
            compass={false}
            dragPan={false}
            touchZoom={false}
            doubleTapZoom={false}
            doubleTapHoldZoom={false}
            touchRotate={false}
            touchPitch={false}
          >
            <Camera
              initialViewState={{
                bounds,
                padding: { top: space['6'], right: space['6'], bottom: space['6'], left: space['6'] },
              }}
              maxZoom={17}
            />
            <GeoJSONSource id="route" data={lines}>
              <Layer
                id="route-open"
                type="line"
                filter={['!=', ['get', 'closed'], true]}
                layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                paint={{ 'line-color': colors.highlight, 'line-width': 4 }}
              />
              <Layer
                id="route-closed"
                type="line"
                filter={['==', ['get', 'closed'], true]}
                paint={{ 'line-color': colors.attention, 'line-width': 4, 'line-dasharray': [1.5, 1.5] }}
              />
            </GeoJSONSource>
            <GeoJSONSource id="stops" data={stops}>
              <Layer
                id="stop-dots"
                type="circle"
                paint={{
                  'circle-radius': 5,
                  'circle-color': colors.text,
                  'circle-stroke-width': 2,
                  'circle-stroke-color': colors.bg,
                }}
              />
            </GeoJSONSource>
          </MapView>
          <Credits />
        </>
      ) : (
        <Waiting failed={failed} />
      )}
    </View>
  );
}

/** The pin's size in points; its tip marks the spot (the centre of the map). */
const PICK_PIN = 44;

/**
 * Choose a spot (a provider's listing, M2.3): the district map with a pin fixed in the middle; the person moves the map
 * under it. `onChange` gets the centre each time the map stops moving.
 */
export function PinPicker({ start, onChange }: { start: Position | null; onChange: (center: Position) => void }) {
  const { colors } = useTheme();
  const { style, failed } = useDistrictStyle();
  if (!style) return <Waiting failed={failed} />;
  return (
    <View style={styles.fill}>
      <MapView
        style={styles.fill}
        mapStyle={style}
        attribution={false}
        logo={false}
        onRegionDidChange={(event) => onChange(event.nativeEvent.center as Position)}
      >
        <Camera
          initialViewState={
            start
              ? { center: start as [number, number], zoom: 16 }
              : {
                  bounds: districtMapBounds(),
                  padding: { top: space['8'], right: space['8'], bottom: space['8'], left: space['8'] },
                }
          }
          minZoom={DISTRICT_MAP.minViewZoom}
          maxZoom={MAX_ZOOM}
          maxBounds={districtMapBounds()}
        />
      </MapView>
      <View pointerEvents="none" style={styles.pickPin}>
        <MapPin color={colors.primary} fill={colors.highlight} size={PICK_PIN} strokeWidth={2} />
      </View>
      <Credits />
    </View>
  );
}

/** How close a point's map opens around the route's other point: a town and its streets. */
const NEAR_ZOOM = 12;

/**
 * A route's meeting or drop-off point (Stage H, design board 2): the person taps the map where it is, and its A or B
 * pin shows there. On the map of Jordan when it answers (`jordan`, Q330 A), else on the district map. It opens on the
 * point, else around the route's other point (`near`), else on the district, where drivers work; the other point shows
 * too, smaller and faded (H1 try-out, 2026-12-24). `onMove` gets the map's middle each time it stops moving (a short
 * Plus Code is read near it).
 */
export function PointPicker({
  jordan,
  start,
  near = null,
  pin,
  letter,
  onPress,
  onMove,
}: {
  jordan: StyleSpecification | null;
  start: Position | null;
  near?: Position | null;
  pin: Position | null;
  letter: 'A' | 'B';
  onPress: (position: Position) => void;
  onMove: (centre: Position) => void;
}) {
  const { colors, name } = useTheme();
  const district = useDistrictStyle();
  const base = jordan ?? district.style;
  // The places around the point, each with its icon (Q342 A).
  const style = useMemo(() => (base ? withRidePlaces(base, name) : null), [base, name]);
  const points = useMemo(() => {
    const dot = (at: Position, which: 'A' | 'B', other: boolean) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [at[0], at[1]] },
      properties: { letter: which, other },
    });
    // The other point first, so this one is drawn over it.
    const features = [
      ...(near ? [dot(near, letter === 'A' ? 'B' : 'A', true)] : []),
      ...(pin ? [dot(pin, letter, false)] : []),
    ];
    return features.length > 0 ? { type: 'FeatureCollection' as const, features } : null;
  }, [pin, near, letter]);
  if (!style) return <Waiting failed={district.failed} />;
  const bounds = jordan ? JORDAN_BOUNDS : districtMapBounds();
  // A little room around the country's outline, so a pin on the border can sit in the middle of the screen.
  const room = jordan ? 0.5 : 0;
  const padding = { top: space['8'], right: space['8'], bottom: space['8'], left: space['8'] };
  return (
    <View style={styles.fill}>
      <MapView
        style={styles.fill}
        mapStyle={style}
        attribution={false}
        logo={false}
        onPress={(event) => onPress(event.nativeEvent.lngLat as Position)}
        onRegionDidChange={(event) => onMove(event.nativeEvent.center as Position)}
      >
        <Camera
          initialViewState={
            start
              ? { center: start as [number, number], zoom: jordan ? 15 : 16 }
              : near
                ? { center: near as [number, number], zoom: NEAR_ZOOM }
                : { bounds: districtMapBounds(), padding }
          }
          minZoom={jordan ? JORDAN_MAP.minViewZoom : DISTRICT_MAP.minViewZoom}
          maxZoom={MAX_ZOOM}
          maxBounds={[bounds[0] - room, bounds[1] - room, bounds[2] + room, bounds[3] + room]}
        />
        {points && (
          <GeoJSONSource id="route-point" data={points}>
            <Layer
              id="route-point-dot"
              type="circle"
              paint={{
                'circle-radius': ['case', ['get', 'other'], 12, 16],
                'circle-color': ['case', ['==', ['get', 'letter'], 'A'], colors.highlightFill, colors.primary],
                'circle-opacity': ['case', ['get', 'other'], 0.6, 1],
                'circle-stroke-width': ['case', ['get', 'other'], 2, 3],
                'circle-stroke-color': colors.bg,
                'circle-stroke-opacity': ['case', ['get', 'other'], 0.6, 1],
              }}
            />
            <Layer
              id="route-point-letter"
              type="symbol"
              layout={{
                'text-field': ['get', 'letter'],
                'text-font': [LABEL_FONT],
                'text-size': ['case', ['get', 'other'], 12, 15],
                'text-allow-overlap': true,
                'text-ignore-placement': true,
              }}
              paint={{
                'text-color': ['case', ['==', ['get', 'letter'], 'A'], colors.onHighlightFill, colors.onPrimary],
                'text-opacity': ['case', ['get', 'other'], 0.8, 1],
              }}
            />
          </GeoJSONSource>
        )}
        <Images images={PIN_IMAGES} />
      </MapView>
      <Credits />
    </View>
  );
}

/** One of a ride's points on its map: A, the meeting point, or B, the drop-off point. */
export interface RidePoint {
  readonly letter: 'A' | 'B';
  readonly at: Position;
}

/**
 * A ride's two points (Stage H2, design board 16): the meeting point A and the drop-off point B, as the driver set them
 * or as a booking keeps them (1A, Q329). On the map of Jordan when it answers (`jordan`, Q330 A), else on the district
 * map, which shows only the points inside the district (the screen says so). In a card it stays still (`still`); on a
 * point's own screen it can be moved, opening on that point (`focus`) with the other one faded.
 */
export function RidePointsMap({
  jordan,
  points,
  focus = null,
  still = false,
  label,
}: {
  jordan: StyleSpecification | null;
  points: readonly RidePoint[];
  focus?: 'A' | 'B' | null;
  still?: boolean;
  label: string;
}) {
  const { colors, name } = useTheme();
  const district = useDistrictStyle();
  const base = jordan ?? district.style;
  // The places around the points, each with its icon (Q342 A).
  const style = useMemo(() => (base ? withRidePlaces(base, name) : null), [base, name]);
  const shown = useMemo(
    () => (jordan ? points : points.filter((p) => containsPosition(PETRA_DISTRICT, [p.at[0], p.at[1]]))),
    [jordan, points],
  );
  const data = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      // The faded point first, so the one in focus is drawn over it.
      features: [...shown]
        .sort((a, b) => Number(a.letter === focus) - Number(b.letter === focus))
        .map((p) => ({
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [p.at[0], p.at[1]] },
          properties: { letter: p.letter, other: focus !== null && p.letter !== focus },
        })),
    }),
    [shown, focus],
  );
  const focused = focus ? (shown.find((p) => p.letter === focus) ?? null) : null;
  const bounds = boundsOf(shown.map((p) => p.at));
  // Room for the dots and the place names next to them; more at the bottom, over the credits.
  const padding = { top: space['12'], right: space['10'], bottom: space['12'] + space['6'], left: space['10'] };
  const one = bounds !== null && bounds[0] === bounds[2] && bounds[1] === bounds[3];
  const initial = focused
    ? { center: [focused.at[0], focused.at[1]] as [number, number], zoom: 15 }
    : bounds && !one
      ? { bounds, padding }
      : bounds
        ? { center: [bounds[0], bounds[1]] as [number, number], zoom: 14 }
        : { bounds: districtMapBounds(), padding };
  const limits = jordan ? JORDAN_BOUNDS : districtMapBounds();
  const room = jordan ? 0.5 : 0;
  return (
    <View
      style={[
        still ? [styles.rideMap, { borderColor: colors.border }] : styles.fill,
        { backgroundColor: colors.surface },
      ]}
      accessible={still}
      accessibilityRole={still ? 'image' : undefined}
      accessibilityLabel={label}
    >
      {style ? (
        <>
          <MapView
            style={styles.fill}
            mapStyle={style}
            androidView={still ? 'texture' : undefined}
            attribution={false}
            logo={false}
            compass={false}
            dragPan={!still}
            touchZoom={!still}
            doubleTapZoom={!still}
            doubleTapHoldZoom={!still}
            touchRotate={false}
            touchPitch={false}
          >
            <Camera
              initialViewState={initial}
              minZoom={jordan ? JORDAN_MAP.minViewZoom : DISTRICT_MAP.minViewZoom}
              maxZoom={MAX_ZOOM}
              maxBounds={[limits[0] - room, limits[1] - room, limits[2] + room, limits[3] + room]}
            />
            <GeoJSONSource id="ride-points" data={data}>
              <Layer
                id="ride-point-dot"
                type="circle"
                paint={{
                  'circle-radius': ['case', ['get', 'other'], 12, 16],
                  'circle-color': ['case', ['==', ['get', 'letter'], 'A'], colors.highlightFill, colors.primary],
                  'circle-opacity': ['case', ['get', 'other'], 0.6, 1],
                  'circle-stroke-width': ['case', ['get', 'other'], 2, 3],
                  'circle-stroke-color': colors.bg,
                  'circle-stroke-opacity': ['case', ['get', 'other'], 0.6, 1],
                }}
              />
              <Layer
                id="ride-point-letter"
                type="symbol"
                layout={{
                  'text-field': ['get', 'letter'],
                  'text-font': [LABEL_FONT],
                  'text-size': ['case', ['get', 'other'], 12, 15],
                  'text-allow-overlap': true,
                  'text-ignore-placement': true,
                }}
                paint={{
                  'text-color': ['case', ['==', ['get', 'letter'], 'A'], colors.onHighlightFill, colors.onPrimary],
                  'text-opacity': ['case', ['get', 'other'], 0.8, 1],
                }}
              />
            </GeoJSONSource>
            <Images images={PIN_IMAGES} />
          </MapView>
          <Credits />
        </>
      ) : (
        <Waiting failed={district.failed} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pickPin: {
    position: 'absolute',
    top: '50%',
    start: '50%',
    marginTop: -PICK_PIN,
    marginStart: -PICK_PIN / 2,
  },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space['3'], padding: space['5'] },
  credits: {
    position: 'absolute',
    bottom: 0,
    start: 0,
    paddingHorizontal: space['2'],
    paddingVertical: space['1'],
    borderTopEndRadius: radius.md,
    opacity: 0.85,
  },
  trail: { alignSelf: 'center', borderRadius: radius.xl, overflow: 'hidden' },
  pinMap: { height: space['16'] * 2 + space['8'], borderRadius: radius.xl, overflow: 'hidden' },
  tourMap: { height: space['16'] * 3, borderRadius: radius.xl, overflow: 'hidden' },
  rideMap: {
    height: space['16'] * 4,
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  planMap: { height: space['16'] * 4, overflow: 'hidden' },
  gpsSpot: { position: 'absolute', top: space['3'], start: space['3'] },
  gps: {
    paddingHorizontal: space['3'],
    paddingVertical: space['1'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
