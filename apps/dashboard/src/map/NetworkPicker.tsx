// The path network on the district map, where segments are clicked to choose them (an alert's segments, task 1.6).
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
  readonly selected: ReadonlySet<string>;
  readonly onToggle: (edgeId: string) => void;
}

function addLayers(map: MapLibreMap, theme: ThemeName) {
  if (map.getSource('picker')) return;
  const c = themes[theme];
  map.addSource('picker', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({
    id: 'picker-lines',
    type: 'line',
    source: 'picker',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      // Every segment can be clicked, so even unchosen ones are drawn clearly; chosen ones stand out.
      'line-color': ['case', ['get', 'selected'], c.attention, c.text],
      'line-opacity': ['case', ['get', 'selected'], 1, 0.75],
      'line-width': ['case', ['get', 'selected'], 7, 4],
    },
  });
}

function sync(map: MapLibreMap, props: Props) {
  (map.getSource('picker') as GeoJSONSource | undefined)?.setData({
    type: 'FeatureCollection',
    features: (props.network?.edges ?? []).map((e) => ({
      type: 'Feature',
      properties: { id: e.id, selected: props.selected.has(e.id) },
      geometry: { type: 'LineString', coordinates: e.coordinates.map((p) => [p[0], p[1]]) },
    })),
  });
}

/** Zooms to the path network, so short segments can be seen and clicked. Returns whether it did. */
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

export function NetworkPicker(props: Props) {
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
        [e.point.x - 6, e.point.y - 6],
        [e.point.x + 6, e.point.y + 6],
      ];
      const hit = m.queryRenderedFeatures(box, { layers: ['picker-lines'] })[0];
      if (hit) latest.current.onToggle(String(hit.properties?.id));
    });
    m.on('mouseenter', 'picker-lines', () => (m.getCanvas().style.cursor = 'pointer'));
    m.on('mouseleave', 'picker-lines', () => (m.getCanvas().style.cursor = ''));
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
    if (!m?.getSource('picker')) return;
    sync(m, props);
    if (!fitted.current) fitted.current = fitToNetwork(m, props.network);
  }, [props]);

  return <div ref={container} className="district-map" role="region" aria-label={props.label} />;
}
