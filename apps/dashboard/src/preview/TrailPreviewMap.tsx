// The trail's map in the phone preview (task 1.8): the route in walking order, closed parts dashed in ember, its points,
// and the walker during the Go test. Colours come from our tokens only.
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { Position, ThemeName } from '@petra-city/shared';
import { themes } from '@petra-city/shared';
import { createDistrictMap } from '../map/base.ts';
import type { Walk } from '@petra-city/shared';

interface Props {
  readonly theme: ThemeName;
  readonly label: string;
  readonly walk: Walk;
  readonly closed: ReadonlySet<string>;
  readonly walker: Position | null;
}

function routeData(walk: Walk, closed: ReadonlySet<string>) {
  return {
    type: 'FeatureCollection' as const,
    features: [
      ...walk.segments.map((s) => ({
        type: 'Feature' as const,
        properties: { closed: closed.has(s.edge.id) },
        geometry: { type: 'LineString' as const, coordinates: s.edge.geometry.coordinates.map((p) => [p[0], p[1]]) },
      })),
      ...walk.points.map((p) => ({
        type: 'Feature' as const,
        properties: { point: true, end: p === walk.points.at(-1) || p.atM === 0 },
        geometry: { type: 'Point' as const, coordinates: [p.node.location[0], p.node.location[1]] },
      })),
    ],
  };
}

const walkerData = (walker: Position | null) => ({
  type: 'FeatureCollection' as const,
  features: walker
    ? [
        {
          type: 'Feature' as const,
          properties: {},
          geometry: { type: 'Point' as const, coordinates: [walker[0], walker[1]] },
        },
      ]
    : [],
});

export function TrailPreviewMap({ theme, label, walk, closed, walker }: Props) {
  const { t } = useTranslation();
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const latest = useRef({ walk, closed, walker });
  latest.current = { walk, closed, walker };

  useEffect(() => {
    if (!container.current) return;
    const lngs = latest.current.walk.line.map((p) => p[0]);
    const lats = latest.current.walk.line.map((p) => p[1]);
    const m = createDistrictMap(container.current, theme, t, {
      bounds: lngs.length
        ? [
            [Math.min(...lngs), Math.min(...lats)],
            [Math.max(...lngs), Math.max(...lats)],
          ]
        : undefined,
    });
    const c = themes[theme];
    m.on('style.load', () => {
      m.addSource('preview-route', { type: 'geojson', data: routeData(latest.current.walk, latest.current.closed) });
      m.addSource('preview-walker', { type: 'geojson', data: walkerData(latest.current.walker) });
      m.addLayer({
        id: 'preview-line',
        type: 'line',
        source: 'preview-route',
        filter: ['all', ['==', ['geometry-type'], 'LineString'], ['!', ['get', 'closed']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': c.highlight, 'line-width': 5 },
      });
      m.addLayer({
        id: 'preview-closed',
        type: 'line',
        source: 'preview-route',
        filter: ['all', ['==', ['geometry-type'], 'LineString'], ['get', 'closed']],
        paint: { 'line-color': c.attention, 'line-width': 5, 'line-dasharray': [1.5, 1] },
      });
      m.addLayer({
        id: 'preview-points',
        type: 'circle',
        source: 'preview-route',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-radius': ['case', ['get', 'end'], 7, 5],
          'circle-color': c.surface,
          'circle-stroke-color': c.highlight,
          'circle-stroke-width': 2,
        },
      });
      m.addLayer({
        id: 'preview-walker',
        type: 'circle',
        source: 'preview-walker',
        paint: { 'circle-radius': 9, 'circle-color': c.text, 'circle-stroke-color': c.bg, 'circle-stroke-width': 3 },
      });
      if (lngs.length) {
        m.fitBounds(
          [
            [Math.min(...lngs), Math.min(...lats)],
            [Math.max(...lngs), Math.max(...lats)],
          ],
          { padding: 32, maxZoom: 17, duration: 0 },
        );
      }
    });
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, [theme, t]);

  useEffect(() => {
    (map.current?.getSource('preview-walker') as GeoJSONSource | undefined)?.setData(walkerData(walker));
    if (walker && map.current && !map.current.getBounds().contains([walker[0], walker[1]])) {
      map.current.panTo([walker[0], walker[1]], { duration: 300 });
    }
  }, [walker]);

  useEffect(() => {
    (map.current?.getSource('preview-route') as GeoJSONSource | undefined)?.setData(routeData(walk, closed));
  }, [walk, closed]);

  return <div ref={container} className="preview-map" role="region" aria-label={label} />;
}
