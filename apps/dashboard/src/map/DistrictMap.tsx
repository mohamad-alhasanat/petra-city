// The district map with one pin, for a record's location: placed by clicking, moved by dragging.
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Marker } from 'maplibre-gl';
import type { Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
import type { ThemeName } from '@petra-city/shared';
import { themes } from '@petra-city/shared';
import { createDistrictMap } from './base.ts';
import { mapStyle } from './style.ts';
import { mapBase } from './where.ts';

export interface Pin {
  readonly lng: number;
  readonly lat: number;
  /** Outside the district: shown in the attention colour. */
  readonly outside: boolean;
}

interface Props {
  readonly theme: ThemeName;
  readonly pin: Pin | null;
  /** Click or drag on the map: the new position. Without it the map is view-only. */
  readonly onPick?: (lng: number, lat: number) => void;
  readonly label: string;
}

const pinColor = (theme: ThemeName, outside: boolean) => (outside ? themes[theme].attention : themes[theme].primary);

export function DistrictMap({ theme, pin, onPick, label }: Props) {
  const { t } = useTranslation();
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  /** The theme the map's style was made for. */
  const styled = useRef(theme);
  /** Where the map opens: on the record's pin, or the whole district. */
  const opening = useRef(pin);

  // Create the map once; the theme changes its style below.
  useEffect(() => {
    if (!container.current) return;
    const start = opening.current;
    const m = createDistrictMap(container.current, styled.current, t, start ? { center: [start.lng, start.lat] } : {});
    m.on('click', (event: MapMouseEvent) => pick.current?.(event.lngLat.lng, event.lngLat.lat));
    map.current = m;
    return () => {
      marker.current = null;
      m.remove();
      map.current = null;
    };
  }, [t]);

  useEffect(() => {
    if (styled.current === theme) return;
    styled.current = theme;
    map.current?.setStyle(mapStyle(theme, mapBase()));
  }, [theme]);

  // The pin follows the record's location.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!pin) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    const color = pinColor(theme, pin.outside);
    if (!marker.current || marker.current.getElement().dataset.color !== color) {
      marker.current?.remove();
      const next = new Marker({ color, draggable: Boolean(pick.current) });
      next.getElement().dataset.color = color;
      next.getElement().setAttribute('aria-label', t('map.pin'));
      next.on('dragend', () => {
        const at = next.getLngLat();
        pick.current?.(at.lng, at.lat);
      });
      marker.current = next.setLngLat([pin.lng, pin.lat]).addTo(m);
    } else {
      marker.current.setLngLat([pin.lng, pin.lat]);
    }
    // A point typed in the boxes may lie off screen: bring it into view.
    if (!m.getBounds().contains([pin.lng, pin.lat])) m.easeTo({ center: [pin.lng, pin.lat], duration: 400 });
  }, [pin, theme, t]);

  return <div ref={container} className="district-map" role="region" aria-label={label} />;
}
