// The trail editor's map (task 1.5a): the shared network (muted), this trail's saved route, and an imported walk whose
// points can be selected and dragged. Points flagged by "Clean trail" show in the attention colour; the places where the
// walk will join the network show as rings.
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  GeoJSONSource,
  Map as MapLibreMap,
  MapLayerMouseEvent,
  MapLayerTouchEvent,
  MapMouseEvent,
} from 'maplibre-gl';
import type { NetworkView, Position, ThemeName, TrailRoute } from '@petra-city/shared';
import { themes } from '@petra-city/shared';
import { createDistrictMap } from './base.ts';
import { mapStyle } from './style.ts';

interface Props {
  readonly theme: ThemeName;
  readonly label: string;
  readonly network: NetworkView | null;
  readonly saved: TrailRoute | null;
  readonly working: readonly Position[] | null;
  readonly flagged: ReadonlySet<number>;
  readonly junctions: readonly Position[];
  readonly selected: number | null;
  readonly editable: boolean;
  readonly onSelect: (index: number | null) => void;
  readonly onMove: (index: number, position: Position) => void;
}

type Data = Props;
const EMPTY = { type: 'FeatureCollection' as const, features: [] };
const line = (coordinates: readonly Position[]) => ({
  type: 'Feature' as const,
  properties: {},
  geometry: { type: 'LineString' as const, coordinates: coordinates.map((p) => [p[0], p[1]]) },
});
const collection = (features: unknown[]) => ({ type: 'FeatureCollection' as const, features });

function addLayers(map: MapLibreMap, theme: ThemeName) {
  if (map.getSource('route-network')) return;
  const c = themes[theme];
  for (const id of ['route-network', 'route-saved', 'route-working', 'route-junctions', 'route-points']) {
    map.addSource(id, { type: 'geojson', data: EMPTY });
  }
  const round = { 'line-cap': 'round', 'line-join': 'round' } as const;
  map.addLayer({
    id: 'route-network',
    type: 'line',
    source: 'route-network',
    layout: round,
    paint: { 'line-color': c.textMuted, 'line-width': 3 },
  });
  map.addLayer({
    id: 'route-saved',
    type: 'line',
    source: 'route-saved',
    layout: round,
    paint: { 'line-color': c.highlight, 'line-width': 5 },
  });
  map.addLayer({
    id: 'route-working',
    type: 'line',
    source: 'route-working',
    layout: round,
    paint: { 'line-color': c.text, 'line-width': 3, 'line-dasharray': [2, 1] },
  });
  map.addLayer({
    id: 'route-junctions',
    type: 'circle',
    source: 'route-junctions',
    paint: {
      'circle-radius': 9,
      'circle-color': 'rgba(0,0,0,0)',
      'circle-stroke-color': c.highlight,
      'circle-stroke-width': 3,
    },
  });
  map.addLayer({
    id: 'route-points',
    type: 'circle',
    source: 'route-points',
    paint: {
      'circle-radius': ['case', ['get', 'selected'], 8, ['get', 'flagged'], 7, 5],
      'circle-color': ['case', ['get', 'flagged'], c.attention, ['get', 'selected'], c.highlightFill, c.surface],
      'circle-stroke-color': ['case', ['get', 'flagged'], c.onAttention, c.text],
      'circle-stroke-width': 2,
    },
  });
}

function sync(map: MapLibreMap, data: Data, working: readonly Position[] | null) {
  const set = (id: string, value: unknown) => (map.getSource(id) as GeoJSONSource | undefined)?.setData(value as never);
  set('route-network', collection((data.network?.edges ?? []).map((e) => line(e.coordinates))));
  set('route-saved', collection((data.saved?.segments ?? []).map((s) => line(s.coordinates))));
  set('route-working', working && working.length > 1 ? collection([line(working)]) : EMPTY);
  set(
    'route-junctions',
    collection(
      data.junctions.map((p) => ({
        type: 'Feature',
        properties: {},
        geometry: { type: 'Point', coordinates: [p[0], p[1]] },
      })),
    ),
  );
  set(
    'route-points',
    collection(
      (working ?? []).map((p, i) => ({
        type: 'Feature',
        properties: { i, flagged: data.flagged.has(i), selected: data.selected === i },
        geometry: { type: 'Point', coordinates: [p[0], p[1]] },
      })),
    ),
  );
}

function boundsOf(points: readonly Position[]): [number, number, number, number] | null {
  if (points.length === 0) return null;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

export function RouteMap(props: Props) {
  const { t } = useTranslation();
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const latest = useRef(props);
  latest.current = props;
  /** The walk as shown, including a point being dragged right now. */
  const shown = useRef<Position[] | null>(props.working ? [...props.working] : null);
  const styled = useRef(props.theme);
  const fittedTo = useRef<string | null>(null);

  // Create the map once; points are selected and dragged here, and every change is handed back through the props.
  useEffect(() => {
    if (!container.current) return;
    const first = latest.current;
    const start = boundsOf(first.working ?? first.saved?.segments.flatMap((s) => s.coordinates) ?? []);
    const m = createDistrictMap(container.current, styled.current, t, start ? { bounds: start } : {});
    m.on('style.load', () => {
      addLayers(m, styled.current);
      sync(m, latest.current, shown.current);
    });

    let dragging: number | null = null;
    const move = (lngLat: { lng: number; lat: number }) => {
      if (dragging === null || !shown.current) return;
      shown.current[dragging] = [lngLat.lng, lngLat.lat];
      sync(m, latest.current, shown.current);
    };
    const finish = () => {
      if (dragging === null || !shown.current) return;
      const index = dragging;
      dragging = null;
      m.dragPan.enable();
      m.getCanvas().style.cursor = '';
      latest.current.onMove(index, shown.current[index] as Position);
    };
    const begin = (index: number) => {
      if (!latest.current.editable) return false;
      dragging = index;
      m.dragPan.disable();
      m.getCanvas().style.cursor = 'grabbing';
      latest.current.onSelect(index);
      return true;
    };
    const indexOf = (e: MapLayerMouseEvent | MapLayerTouchEvent) => Number(e.features?.[0]?.properties?.i);

    m.on('mousedown', 'route-points', (e: MapLayerMouseEvent) => {
      if (begin(indexOf(e))) e.preventDefault();
    });
    m.on('mousemove', (e: MapMouseEvent) => move(e.lngLat));
    m.on('mouseup', finish);
    m.on('touchstart', 'route-points', (e: MapLayerTouchEvent) => {
      if (e.points.length === 1 && begin(indexOf(e))) e.preventDefault();
    });
    m.on('touchmove', (e) => move(e.lngLat));
    m.on('touchend', finish);
    m.on('mouseenter', 'route-points', () => {
      if (latest.current.editable) m.getCanvas().style.cursor = 'grab';
    });
    m.on('mouseleave', 'route-points', () => {
      if (dragging === null) m.getCanvas().style.cursor = '';
    });
    m.on('click', (e: MapMouseEvent) => {
      const hit = m.queryRenderedFeatures(e.point, { layers: ['route-points'] })[0];
      latest.current.onSelect(hit ? Number(hit.properties?.i) : null);
    });

    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, [t]);

  // Theme: restyle; the route layers are added again when the new style has loaded.
  useEffect(() => {
    if (styled.current === props.theme) return;
    styled.current = props.theme;
    map.current?.setStyle(mapStyle(props.theme));
  }, [props.theme]);

  // New data from the editor.
  useEffect(() => {
    shown.current = props.working ? [...props.working] : null;
    const m = map.current;
    if (!m || !m.getSource('route-points')) return;
    sync(m, props, shown.current);
    // Bring a newly imported walk (or a newly saved route) into view, once.
    const points = props.working ?? props.saved?.segments.flatMap((s) => s.coordinates) ?? [];
    const key = points.length > 0 ? `${points.length}:${points[0]?.join(',')}` : null;
    const box = boundsOf(points);
    if (key && box && fittedTo.current !== key && props.selected === null) {
      fittedTo.current = key;
      m.fitBounds(box, { padding: 48, maxZoom: 17, duration: 400 });
    }
  }, [props]);

  return <div ref={container} className="district-map route-map" role="region" aria-label={props.label} />;
}
