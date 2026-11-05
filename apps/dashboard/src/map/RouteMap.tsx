// The trail editor's map: the shared network (muted), this trail's saved route, and an imported walk whose points can be
// selected and dragged (1.5a). Points flagged by "Clean trail" show in the attention colour; the places where the walk
// will join the network show as rings. On a saved route, segments and points are clicked to describe them, closed
// segments show dashed in the attention colour, and in "add a point" mode a click on a segment adds a point there (1.5b).
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  GeoJSONSource,
  Map as MapLibreMap,
  MapLayerMouseEvent,
  MapLayerTouchEvent,
  MapMouseEvent,
} from 'maplibre-gl';
import type { NetworkView, Position, RouteNode, ThemeName, TrailRoute } from '@petra-city/shared';
import { themes } from '@petra-city/shared';
import { createDistrictMap } from './base.ts';
import { mapStyle } from './style.ts';
import { mapBase } from './where.ts';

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
  /** The segment or point being described (saved route). */
  readonly part?: Part | null;
  readonly onPart?: (part: Part | null) => void;
  /** "Add a point" mode: the next click on a segment adds a point there. */
  readonly addPoint?: boolean;
  readonly onAddPoint?: (edgeId: string, at: Position) => void;
  /** The words shown next to a point (its name or kind). */
  readonly nodeLabel?: (node: RouteNode) => string;
}

export interface Part {
  readonly kind: 'edge' | 'node';
  readonly id: string;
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
  for (const id of [
    'route-network',
    'route-selected',
    'route-saved',
    'route-working',
    'route-junctions',
    'route-nodes',
    'route-points',
  ]) {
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
    id: 'route-selected',
    type: 'line',
    source: 'route-selected',
    layout: round,
    paint: { 'line-color': c.highlightFill, 'line-width': 12, 'line-opacity': 0.45 },
  });
  map.addLayer({
    id: 'route-saved',
    type: 'line',
    source: 'route-saved',
    layout: round,
    filter: ['==', ['get', 'open'], true],
    paint: { 'line-color': c.highlight, 'line-width': 5 },
  });
  // A closed segment: dashed, in the attention colour.
  map.addLayer({
    id: 'route-saved-closed',
    type: 'line',
    source: 'route-saved',
    filter: ['==', ['get', 'open'], false],
    paint: { 'line-color': c.attention, 'line-width': 5, 'line-dasharray': [1.5, 1] },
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
  // Points of the saved route: junctions plain, described points (stairs, water, safe high ground…) filled.
  map.addLayer({
    id: 'route-nodes',
    type: 'circle',
    source: 'route-nodes',
    paint: {
      'circle-radius': ['case', ['get', 'selected'], 9, ['get', 'plain'], 5, 7],
      'circle-color': ['case', ['get', 'plain'], c.surface, c.highlightFill],
      'circle-stroke-color': ['case', ['get', 'selected'], c.attention, ['get', 'plain'], c.text, c.onHighlightFill],
      'circle-stroke-width': ['case', ['get', 'selected'], 3, 2],
    },
  });
  map.addLayer({
    id: 'route-node-labels',
    type: 'symbol',
    source: 'route-nodes',
    filter: ['!', ['get', 'plain']],
    layout: {
      'text-field': ['get', 'label'],
      'text-font': ['Noto Sans Regular'],
      'text-size': 12,
      'text-offset': [0, 1.2],
      'text-anchor': 'top',
    },
    paint: { 'text-color': c.text, 'text-halo-color': c.bg, 'text-halo-width': 1.5 },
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
  const segments = data.saved?.segments ?? [];
  set(
    'route-saved',
    collection(segments.map((s) => ({ ...line(s.coordinates), properties: { id: s.edge_id, open: s.open } }))),
  );
  const selectedEdge = data.part?.kind === 'edge' ? segments.find((s) => s.edge_id === data.part?.id) : undefined;
  set('route-selected', selectedEdge ? collection([line(selectedEdge.coordinates)]) : EMPTY);
  set(
    'route-nodes',
    collection(
      (data.working ? [] : (data.saved?.nodes ?? [])).map((n) => ({
        type: 'Feature',
        properties: {
          id: n.id,
          plain: n.type === 'junction' && !n.name,
          selected: data.part?.kind === 'node' && data.part.id === n.id,
          label: data.nodeLabel?.(n) ?? '',
        },
        geometry: { type: 'Point', coordinates: [n.lng, n.lat] },
      })),
    ),
  );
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
      const now = latest.current;
      if (now.working) {
        const hit = m.queryRenderedFeatures(e.point, { layers: ['route-points'] })[0];
        now.onSelect(hit ? Number(hit.properties?.i) : null);
        return;
      }
      // A little room around the click, so thin lines are easy to hit.
      const box: [[number, number], [number, number]] = [
        [e.point.x - 6, e.point.y - 6],
        [e.point.x + 6, e.point.y + 6],
      ];
      const nodeHit = now.addPoint ? undefined : m.queryRenderedFeatures(box, { layers: ['route-nodes'] })[0];
      if (nodeHit) return now.onPart?.({ kind: 'node', id: String(nodeHit.properties?.id) });
      const edgeHit = m.queryRenderedFeatures(box, { layers: ['route-saved', 'route-saved-closed'] })[0];
      if (edgeHit && now.addPoint) {
        return now.onAddPoint?.(String(edgeHit.properties?.id), [e.lngLat.lng, e.lngLat.lat]);
      }
      now.onPart?.(edgeHit ? { kind: 'edge', id: String(edgeHit.properties?.id) } : null);
    });
    for (const layer of ['route-nodes', 'route-saved', 'route-saved-closed']) {
      m.on('mouseenter', layer, () => {
        if (!latest.current.working) m.getCanvas().style.cursor = latest.current.addPoint ? 'crosshair' : 'pointer';
      });
      m.on('mouseleave', layer, () => {
        if (!latest.current.working) m.getCanvas().style.cursor = '';
      });
    }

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
    map.current?.setStyle(mapStyle(props.theme, mapBase()));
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
    if (key && box && fittedTo.current !== key && props.selected === null && !props.part) {
      fittedTo.current = key;
      m.fitBounds(box, { padding: 48, maxZoom: 17, duration: 400 });
    }
  }, [props]);

  return <div ref={container} className="district-map route-map" role="region" aria-label={props.label} />;
}
