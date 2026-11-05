// The route test's map (task 3.1): the whole path network (closed segments dashed in ember), its points to click as
// start and end, and the route found, on top.
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { GeoJSONSource, Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
import type { NetworkView, ThemeName } from '@petra-city/shared';
import { themes } from '@petra-city/shared';
import { createDistrictMap } from './base.ts';
import { mapStyle } from './style.ts';
import { mapBase } from './where.ts';

interface Props {
  readonly theme: ThemeName;
  readonly label: string;
  readonly network: NetworkView | null;
  readonly start: string | null;
  readonly end: string | null;
  /** The route's segments, by id. */
  readonly route: ReadonlySet<string>;
  readonly onPick: (nodeId: string) => void;
}

function addLayers(map: MapLibreMap, theme: ThemeName) {
  if (map.getSource('test-edges')) return;
  const c = themes[theme];
  map.addSource('test-edges', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addSource('test-nodes', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({
    id: 'test-network',
    type: 'line',
    source: 'test-edges',
    filter: ['!', ['get', 'closed']],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': c.text, 'line-opacity': 0.45, 'line-width': 4 },
  });
  map.addLayer({
    id: 'test-closed',
    type: 'line',
    source: 'test-edges',
    filter: ['get', 'closed'],
    paint: { 'line-color': c.attention, 'line-width': 4, 'line-dasharray': [1.5, 1.5] },
  });
  map.addLayer({
    id: 'test-route',
    type: 'line',
    source: 'test-edges',
    filter: ['get', 'onRoute'],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': c.highlight, 'line-width': 7 },
  });
  map.addLayer({
    id: 'test-points',
    type: 'circle',
    source: 'test-nodes',
    paint: {
      'circle-radius': ['case', ['get', 'picked'], 9, 6],
      'circle-color': ['case', ['get', 'picked'], c.highlightFill, c.surface],
      'circle-stroke-color': ['case', ['get', 'picked'], c.bg, c.text],
      'circle-stroke-width': 2,
    },
  });
}

function sync(map: MapLibreMap, props: Props) {
  (map.getSource('test-edges') as GeoJSONSource | undefined)?.setData({
    type: 'FeatureCollection',
    features: (props.network?.edges ?? []).map((e) => ({
      type: 'Feature',
      properties: { id: e.id, closed: e.closed, onRoute: props.route.has(e.id) },
      geometry: { type: 'LineString', coordinates: e.coordinates.map((p) => [p[0], p[1]]) },
    })),
  });
  (map.getSource('test-nodes') as GeoJSONSource | undefined)?.setData({
    type: 'FeatureCollection',
    features: (props.network?.nodes ?? []).map((n) => ({
      type: 'Feature',
      properties: { id: n.id, picked: n.id === props.start || n.id === props.end },
      geometry: { type: 'Point', coordinates: [n.lng, n.lat] },
    })),
  });
}

function fitToNetwork(map: MapLibreMap, network: NetworkView | null): boolean {
  const points = (network?.edges ?? []).flatMap((e) => e.coordinates);
  if (points.length === 0) return false;
  const lngs = points.map((p) => p[0]);
  const lats = points.map((p) => p[1]);
  map.fitBounds(
    [
      [Math.min(...lngs), Math.min(...lats)],
      [Math.max(...lngs), Math.max(...lats)],
    ],
    { padding: 40, maxZoom: 16, duration: 0 },
  );
  return true;
}

export function RouteTestMap(props: Props) {
  const { t } = useTranslation();
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const styled = useRef(props.theme);
  const fitted = useRef(false);

  useEffect(() => {
    if (!container.current) return;
    const m = createDistrictMap(container.current, styled.current, t);
    m.on('style.load', () => {
      addLayers(m, styled.current);
      sync(m, latest.current);
      if (!fitted.current) fitted.current = fitToNetwork(m, latest.current.network);
    });
    m.on('click', (e: MapMouseEvent) => {
      const box: [[number, number], [number, number]] = [
        [e.point.x - 8, e.point.y - 8],
        [e.point.x + 8, e.point.y + 8],
      ];
      const hit = m.queryRenderedFeatures(box, { layers: ['test-points'] })[0];
      if (hit) latest.current.onPick(String(hit.properties?.id));
    });
    m.on('mouseenter', 'test-points', () => (m.getCanvas().style.cursor = 'pointer'));
    m.on('mouseleave', 'test-points', () => (m.getCanvas().style.cursor = ''));
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, [t]);

  useEffect(() => {
    if (styled.current === props.theme) return;
    styled.current = props.theme;
    map.current?.setStyle(mapStyle(props.theme, mapBase()));
  }, [props.theme]);

  useEffect(() => {
    const m = map.current;
    if (!m?.getSource('test-edges')) return;
    sync(m, props);
    if (!fitted.current) fitted.current = fitToNetwork(m, props.network);
  }, [props]);

  return <div ref={container} className="district-map" role="region" aria-label={props.label} />;
}
