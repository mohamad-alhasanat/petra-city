// A driver's meeting and drop-off points on a map (Stage H, design approved 2026-12-24): each route's meeting point A
// in gold and its drop-off point B in the primary colour, numbered by route ("2A", "2B"). On our street map of Jordan
// when it can be reached (Q330 A), else the district map, with a note that points outside the district are not shown.
// Clicking the map places the point being set, when one is.
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LngLatBounds, Marker } from 'maplibre-gl';
import type { Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
import type { ThemeName } from '@petra-city/shared';
import { JORDAN_BOUNDS, PETRA_DISTRICT, containsPosition } from '@petra-city/shared';
import { createDistrictMap, createJordanMap } from './base.ts';
import { pointsMapStyle } from './places.ts';
import { jordanMapBase } from './where.ts';

export interface RoutePointMark {
  readonly lng: number;
  readonly lat: number;
  /** "1A", "1B"… */
  readonly label: string;
  readonly end: 'meeting' | 'dropoff';
  /** Its name for screen readers: "Route 1, meeting point: Arrivals exit". */
  readonly name: string;
  /** Its route is the one open below the table: drawn above the others, which may share its place. */
  readonly open?: boolean;
}

interface Props {
  readonly theme: ThemeName;
  readonly points: readonly RoutePointMark[];
  readonly label: string;
  /** A click on the map: the point being set goes there. Without it the map is view-only. */
  readonly onPick?: (lng: number, lat: number) => void;
}

type Which =
  { readonly kind: 'checking' } | { readonly kind: 'jordan'; readonly base: string } | { readonly kind: 'district' };

/** Brings every point into view (or the whole country, or the district, when there is none). */
function fit(map: MapLibreMap, points: readonly RoutePointMark[]) {
  if (points.length === 0) return;
  const bounds = new LngLatBounds();
  for (const p of points) bounds.extend([p.lng, p.lat]);
  map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 0 });
}

export function PointsMap({ theme, points, label, onPick }: Props) {
  const { t } = useTranslation();
  const [which, setWhich] = useState<Which>({ kind: 'checking' });

  useEffect(() => {
    let active = true;
    void jordanMapBase().then((base) => {
      if (active) setWhich(base ? { kind: 'jordan', base } : { kind: 'district' });
    });
    return () => {
      active = false;
    };
  }, []);

  if (which.kind === 'checking') return <div className="district-map" aria-busy="true" />;
  const outside = which.kind === 'district' && points.some((p) => !containsPosition(PETRA_DISTRICT, [p.lng, p.lat]));
  return (
    <>
      <PointsMapView
        key={which.kind}
        theme={theme}
        points={
          which.kind === 'district' ? points.filter((p) => containsPosition(PETRA_DISTRICT, [p.lng, p.lat])) : points
        }
        label={label}
        onPick={onPick}
        jordan={which.kind === 'jordan' ? which.base : null}
      />
      {which.kind === 'district' && (
        <p className={outside ? 'field-error map-warning' : 'hint block'} role={outside ? 'alert' : undefined}>
          {t('transport.jordanOffline')}
        </p>
      )}
    </>
  );
}

function PointsMapView({ theme, points, label, onPick, jordan }: Props & { readonly jordan: string | null }) {
  const { t } = useTranslation();
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const pick = useRef(onPick);
  pick.current = onPick;
  const styled = useRef(theme);
  const opening = useRef(points);
  // Counts the maps made, so the marks are drawn on each new one.
  const [made, setMade] = useState(0);

  useEffect(() => {
    if (!container.current) return;
    // The places around the points, each with its icon (Q342 A).
    const m = jordan
      ? createJordanMap(container.current, styled.current, t, jordan, { places: true })
      : createDistrictMap(container.current, styled.current, t, { places: true });
    m.on('click', (event: MapMouseEvent) => pick.current?.(event.lngLat.lng, event.lngLat.lat));
    fit(m, opening.current);
    map.current = m;
    setMade((n) => n + 1);
    return () => {
      markers.current = [];
      m.remove();
      map.current = null;
    };
  }, [t, jordan]);

  useEffect(() => {
    if (styled.current === theme) return;
    styled.current = theme;
    map.current?.setStyle(pointsMapStyle(theme, jordan));
  }, [theme, jordan]);

  // The marks follow the points (by what they say, not by each new list made while typing); a new point out of view
  // is brought into it.
  const shown = JSON.stringify(points);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const list = JSON.parse(shown) as RoutePointMark[];
    for (const old of markers.current) old.remove();
    // Drawn in order, so the open route's points come last, on top.
    const drawn = [...list].sort((a, b) => Number(a.open ?? false) - Number(b.open ?? false));
    markers.current = drawn.map((point) => {
      const element = document.createElement('span');
      element.className = `map-mark route-point ${point.end === 'meeting' ? 'point-a' : 'point-b'}`;
      element.textContent = point.label;
      element.setAttribute('role', 'img');
      element.setAttribute('aria-label', point.name);
      return new Marker({ element }).setLngLat([point.lng, point.lat]).addTo(m);
    });
    const [w, s, e, n] = JORDAN_BOUNDS;
    const view = m.getBounds();
    const unseen = list.filter(
      (p) => !view.contains([p.lng, p.lat]) && p.lng >= w && p.lng <= e && p.lat >= s && p.lat <= n,
    );
    if (unseen.length > 0) fit(m, list);
  }, [shown, made]);

  return (
    <div
      ref={container}
      className={onPick ? 'district-map points-map picking' : 'district-map points-map'}
      role="region"
      aria-label={label}
    />
  );
}
