// The district map: our own map file (Q54), the district line always shown, OpenStreetMap credit always visible.
// Optionally one pin that can be placed by clicking and moved by dragging (record locations).
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AttributionControl,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  addProtocol,
  setWorkerUrl,
} from 'maplibre-gl';
import type { MapMouseEvent } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre finds its worker next to its own file, which Vite moves; the worker is served from our build instead.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { Protocol } from 'pmtiles';
import type { ThemeName } from '@petra-city/shared';
import { DISTRICT_MAP, PETRA_DISTRICT, boundingBox, districtMapBounds, themes } from '@petra-city/shared';
import { mapStyle } from './style.ts';

let protocolAdded = false;
function setUpMapLibre() {
  if (protocolAdded) return;
  setWorkerUrl(workerUrl);
  addProtocol('pmtiles', new Protocol().tile);
  protocolAdded = true;
}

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

/** A record's pin opens at street level. */
const PIN_ZOOM = 14;
/** How far past the map file's extent the view may go, in degrees. */
const BOUNDS_ROOM = { lng: 0.35, lat: 0.1 };
/** The district line's own box. */
const DISTRICT_BOX = boundingBox(PETRA_DISTRICT);

/** MapLibre's own words (buttons, hints), from our English locale like every other label. */
const mapLocale = (t: (key: string) => string): Record<string, string> => ({
  'AttributionControl.ToggleAttribution': t('map.ui.toggleAttribution'),
  'AttributionControl.MapFeedback': t('map.ui.mapFeedback'),
  'Map.Title': t('map.ui.title'),
  'Marker.Title': t('map.ui.marker'),
  'NavigationControl.ZoomIn': t('map.ui.zoomIn'),
  'NavigationControl.ZoomOut': t('map.ui.zoomOut'),
  'NavigationControl.ResetBearing': t('map.ui.resetBearing'),
  'CooperativeGesturesHandler.WindowsHelpText': t('map.ui.windowsHelp'),
  'CooperativeGesturesHandler.MacHelpText': t('map.ui.macHelp'),
  'CooperativeGesturesHandler.MobileHelpText': t('map.ui.mobileHelp'),
});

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

  // Create the map once.
  useEffect(() => {
    if (!container.current) return;
    setUpMapLibre();
    const [w, s, e, n] = districtMapBounds();
    const start = opening.current;
    const m = new MapLibreMap({
      container: container.current,
      style: mapStyle(theme),
      ...(start ? { center: [start.lng, start.lat] as [number, number], zoom: PIN_ZOOM } : {}),
      // Room around the map file's extent, so a wide box can still show the whole (tall) district.
      maxBounds: [
        [w - BOUNDS_ROOM.lng, s - BOUNDS_ROOM.lat],
        [e + BOUNDS_ROOM.lng, n + BOUNDS_ROOM.lat],
      ],
      minZoom: DISTRICT_MAP.minViewZoom,
      maxZoom: 19,
      attributionControl: false,
      // The map sits in a long form: plain scrolling scrolls the page; Ctrl + scroll (two fingers on a phone) moves the map.
      cooperativeGestures: true,
      locale: mapLocale(t),
      dragRotate: false,
      pitchWithRotate: false,
    });
    m.touchZoomRotate.disableRotation();
    m.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    // The OpenStreetMap credit stays visible (never folded into an "i" button).
    m.addControl(new AttributionControl({ compact: false }), 'bottom-right');
    m.on('click', (event: MapMouseEvent) => pick.current?.(event.lngLat.lng, event.lngLat.lat));
    if (!start) m.fitBounds(DISTRICT_BOX, { padding: 24, animate: false });
    map.current = m;
    return () => {
      marker.current = null;
      m.remove();
      map.current = null;
    };
    // The map is made once; the theme changes its style below.
  }, []);

  // Theme: the dark or the light map.
  useEffect(() => {
    if (styled.current === theme) return;
    styled.current = theme;
    map.current?.setStyle(mapStyle(theme));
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
