// The Safe points page's map (Q139, Q22): every safe point as a pin, the ones marked on the page filled, the trails'
// ones outlined. Clicking a pin picks it; clicking the map places a new point; the picked point marked on the page is
// moved by dragging its pin.
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Marker } from 'maplibre-gl';
import type { Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
import type { ThemeName } from '@petra-city/shared';
import { createDistrictMap } from './base.ts';
import { mapStyle } from './style.ts';
import { mapBase } from './where.ts';

export interface SafeMapPoint {
  readonly key: string;
  readonly lng: number;
  readonly lat: number;
  readonly title: string;
  /** A trail's point: outlined, picked but never dragged here. */
  readonly onTrail: boolean;
  /** Outside the district: shown in the attention colour. */
  readonly outside: boolean;
}

interface Props {
  readonly theme: ThemeName;
  readonly points: readonly SafeMapPoint[];
  readonly selected: string | null;
  /** The picked point may be dragged (a point of the page's own, with editing allowed). */
  readonly draggable: boolean;
  /** A click on the map (not on a pin): where. Without it nothing is placed. */
  readonly onPlace?: (lng: number, lat: number) => void;
  /** The picked point was dragged here. */
  readonly onMove?: (lng: number, lat: number) => void;
  readonly onSelect: (key: string) => void;
  readonly label: string;
}

const MOUNTAIN =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 3 4 8 5-5 5 15H2L8 3z"></path></svg>';

export function SafePointsMap({ theme, points, selected, draggable, onPlace, onMove, onSelect, label }: Props) {
  const { t } = useTranslation();
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const handlers = useRef({ onPlace, onMove, onSelect });
  handlers.current = { onPlace, onMove, onSelect };
  const styled = useRef(theme);

  // Create the map once; the theme changes its style below.
  useEffect(() => {
    if (!container.current) return;
    const m = createDistrictMap(container.current, styled.current, t, {});
    m.on('click', (event: MapMouseEvent) => handlers.current.onPlace?.(event.lngLat.lng, event.lngLat.lat));
    map.current = m;
    return () => {
      markers.current = [];
      m.remove();
      map.current = null;
    };
  }, [t]);

  useEffect(() => {
    if (styled.current === theme) return;
    styled.current = theme;
    map.current?.setStyle(mapStyle(theme, mapBase()));
  }, [theme]);

  // The pins follow the points: drawn again whenever they, the picked one or the theme change (a few dozen at most).
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    for (const marker of markers.current) marker.remove();
    markers.current = points.map((point) => {
      const picked = point.key === selected;
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = [
        'safe-pin',
        point.onTrail ? 'on-trail' : 'own',
        picked ? 'picked' : '',
        point.outside ? 'outside' : '',
      ]
        .filter(Boolean)
        .join(' ');
      pin.innerHTML = MOUNTAIN;
      pin.setAttribute('aria-label', point.onTrail ? t('safePoints.pinOnTrail', { name: point.title }) : point.title);
      pin.setAttribute('aria-pressed', picked ? 'true' : 'false');
      pin.addEventListener('click', (event) => {
        event.stopPropagation();
        handlers.current.onSelect(point.key);
      });
      const marker = new Marker({ element: pin, draggable: picked && draggable && !point.onTrail })
        .setLngLat([point.lng, point.lat])
        .addTo(m);
      marker.on('dragend', () => {
        const at = marker.getLngLat();
        handlers.current.onMove?.(at.lng, at.lat);
      });
      return marker;
    });
    // The picked point may lie off screen (picked in the list): bring it into view.
    const picked = points.find((p) => p.key === selected);
    if (picked && !m.getBounds().contains([picked.lng, picked.lat])) {
      m.easeTo({ center: [picked.lng, picked.lat], duration: 400 });
    }
  }, [points, selected, draggable, theme, t]);

  return <div ref={container} className="district-map safe-points-map" role="region" aria-label={label} />;
}
