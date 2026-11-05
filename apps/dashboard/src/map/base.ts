// What every district map in the dashboard shares: our own map file and fonts (Q54), the district line, the bounds and
// zoom limits, the controls, and MapLibre's words from our English locale.
import { AttributionControl, Map as MapLibreMap, NavigationControl, addProtocol, setWorkerUrl } from 'maplibre-gl';
import type { LngLatBoundsLike } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre finds its worker next to its own file, which Vite moves; the worker is served from our build instead.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { Protocol } from 'pmtiles';
import type { Position, ThemeName } from '@petra-city/shared';
import { DISTRICT_MAP, PETRA_DISTRICT, boundingBox, districtMapBounds } from '@petra-city/shared';
import { mapStyle } from './style.ts';
import { mapBase } from './where.ts';

let ready = false;
function setUpMapLibre() {
  if (ready) return;
  setWorkerUrl(workerUrl);
  addProtocol('pmtiles', new Protocol().tile);
  ready = true;
}

/** How far past the map file's extent the view may go, in degrees (so a wide box can show the whole tall district). */
const BOUNDS_ROOM = { lng: 0.35, lat: 0.1 };
/** The district line's own box. */
export const DISTRICT_BOX = boundingBox(PETRA_DISTRICT);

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

export interface MapOpening {
  /** Open on this point at street level… */
  readonly center?: Position;
  /** …or fit these bounds; otherwise the whole district. */
  readonly bounds?: LngLatBoundsLike;
}

/** A district map in the container, with zoom buttons and the OpenStreetMap credit always visible. */
export function createDistrictMap(
  container: HTMLElement,
  theme: ThemeName,
  t: (key: string) => string,
  opening: MapOpening = {},
): MapLibreMap {
  setUpMapLibre();
  const [w, s, e, n] = districtMapBounds();
  const map = new MapLibreMap({
    container,
    style: mapStyle(theme, mapBase()),
    ...(opening.center ? { center: [opening.center[0], opening.center[1]] as [number, number], zoom: 14 } : {}),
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
  map.touchZoomRotate.disableRotation();
  map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new AttributionControl({ compact: false }), 'bottom-right');
  if (!opening.center) map.fitBounds(opening.bounds ?? DISTRICT_BOX, { padding: 24, animate: false });
  return map;
}
