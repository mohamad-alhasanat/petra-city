// The offline district map (task 2.8), drawn by MapLibre from the map file inside the app: no internet needed.
// Loaded only where MapLibre's native code exists (the development and release builds), never in Expo Go (./index.ts).
import {
  Camera,
  GeoJSONSource,
  Layer,
  LocationManager,
  Map as MapView,
  NativeUserLocation,
  useCurrentPosition,
} from '@maplibre/maplibre-react-native';
import type { CameraRef, FilterSpecification } from '@maplibre/maplibre-react-native';
import type { Ref } from 'react';
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View, useWindowDimensions } from 'react-native';
import { DISTRICT_MAP, PETRA_DISTRICT, containsPosition, districtMapBounds, radius, space } from '@petra-city/shared';
import type { Position, Walk } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText } from '../ui';
import { layerColors } from './colors';
import { useDistrictStyle } from './files';
import { LABEL_FONT } from './files.generated';
import { boundsOf } from './layers';
import type { MapLine, MapLines, MapPoint, MapPoints } from './layers';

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
  const palette = layerColors(colors);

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

  const pointColour = useMemo(
    () =>
      [
        'match',
        ['get', 'layer'],
        'landmarks',
        palette.landmarks,
        'food',
        palette.food,
        'accommodation',
        palette.accommodation,
        'services',
        palette.services,
        palette.safe,
      ] as unknown as string,
    [palette.landmarks, palette.food, palette.accommodation, palette.services, palette.safe],
  );
  const isSelected: FilterSpecification = selected
    ? ['all', ['==', ['get', 'id'], selected.id], ['==', ['get', 'layer'], selected.layer]]
    : ['==', ['get', 'id'], ''];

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
            paint={{ 'line-color': palette.trails, 'line-width': 4 }}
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
            id="point-selected"
            type="circle"
            filter={isSelected}
            paint={{ 'circle-radius': 15, 'circle-color': colors.bg, 'circle-opacity': 0.6 }}
          />
          <Layer
            id="point-dots"
            type="circle"
            paint={{
              'circle-radius': 8,
              'circle-color': pointColour,
              'circle-stroke-width': 2,
              'circle-stroke-color': colors.bg,
            }}
          />
          <Layer
            id="point-names"
            type="symbol"
            minzoom={13}
            layout={{
              'text-field': ['get', 'title'],
              'text-font': [LABEL_FONT],
              'text-size': 13,
              'text-anchor': 'top',
              'text-offset': [0, 1.1],
              'text-optional': true,
            }}
            paint={{ 'text-color': colors.text, 'text-halo-color': colors.bg, 'text-halo-width': 1.5 }}
          />
        </GeoJSONSource>
        {showMe && <NativeUserLocation mode="heading" />}
      </MapView>
      <Credits />
      <View style={styles.gpsSpot} pointerEvents="none">
        <GpsStatus enabled={showMe} />
      </View>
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

const styles = StyleSheet.create({
  fill: { flex: 1 },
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
  gpsSpot: { position: 'absolute', top: space['3'], start: space['3'] },
  gps: {
    paddingHorizontal: space['3'],
    paddingVertical: space['1'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
