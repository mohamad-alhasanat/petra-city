// The new Driver's answers in the dashboard (Stage H; design approved 2026-12-24, Q303–Q339): the same answers as the
// driver's steps in the app, on the step Rides and routes. The rides offered; up to 20 routes in a table, the chosen
// one's boxes below it (its two places, its prices in whole JOD, its time and its two points: clicked on the map,
// pasted or typed, anywhere in Jordan); then the car (passengers, bags) and its features. Like the other editors it
// edits the listing's `details` (transportForm.ts); the API checks every answer (questions/transport.ts).
import { Suspense, lazy, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapPinIcon, PlusIcon } from 'lucide-react';
import type { OptionLists, Position } from '@petra-city/shared';
import {
  MAX_CAR_BAGS,
  MAX_CAR_PASSENGERS,
  MAX_ROUTES,
  MAX_ROUTE_MINUTES,
  MIN_ROUTE_MINUTES,
  PETRA_DISTRICT,
  POINT_WORDS_MAX,
  ROUTE_MINUTES_STEP,
  boundingBox,
  formatJod,
  inJordan,
} from '@petra-city/shared';
import type { RoutePointMark } from '../../map/PointsMap.tsx';
import { MapFallback } from '../../map/MapFallback.tsx';
import { CheckField, Field, RemoveAsk, SelectField, fieldError, useCurrentTheme } from '../../ui.tsx';
import { PastePlace } from './PastePlace.tsx';
import type { PointEdit, RouteEdit, TripEdit } from './transportForm.ts';
import {
  newRoute,
  numberText,
  pointSet,
  priceText,
  routeName,
  tripEditOf,
  tripText,
  typedCoordinate,
  typedNumber,
  typedPrice,
} from './transportForm.ts';

/** The map code (MapLibre) loads only when a map is shown, so the rest of the dashboard stays light. */
const PointsMap = lazy(() => import('../../map/PointsMap.tsx').then((m) => ({ default: m.PointsMap })));

const AT = 'details.transport';
/** Map points are kept to 6 decimals, as the Location card's boxes are. */
const DECIMALS = 6;
/** Where a short Plus Code is read when a route has no point yet: the middle of Petra District's box. */
const DISTRICT_NEAR: Position = (() => {
  const [w, s, e, n] = boundingBox(PETRA_DISTRICT);
  return [(w + e) / 2, (s + n) / 2];
})();

type End = 'meeting' | 'dropoff';
const ENDS: readonly End[] = ['meeting', 'dropoff'];
const ROUTE_KEYS = ['from', 'to', 'car_fils', 'seat_fils', 'minutes', 'meeting', 'dropoff'] as const;

interface EditorProps {
  readonly id: string;
  /** The form's `details` text. */
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly error: unknown;
  readonly lists: OptionLists | null;
  readonly disabled?: boolean;
}

/** "6 h", "2 h 30 min", "30 min" (the versions' words). */
function useDuration(): (minutes: number) => string {
  const { t } = useTranslation();
  return (minutes) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h === 0 ? t('versions.minutes', { m }) : m === 0 ? t('versions.hours', { h }) : t('versions.hm', { h, m });
  };
}

/** A point's pin, when both its numbers are set. */
const pinOf = (point: PointEdit | null): Position | null =>
  point && typeof point.lng === 'number' && typeof point.lat === 'number' ? [point.lng, point.lat] : null;

export function RoutesEditor({ id, value, onChange, error, lists, disabled = false }: EditorProps) {
  const { t } = useTranslation();
  const theme = useCurrentTheme();
  const duration = useDuration();
  const trip = tripEditOf(value);
  const set = (patch: Partial<TripEdit>) => onChange(tripText({ ...trip, ...patch }));
  const routes = trip.routes ?? [];
  const [open, setOpen] = useState(0);
  // A price or coordinate box's words while they are typed (12. on the way to 12.5), by box.
  const [typed, setTyped] = useState<Readonly<Record<string, string>>>({});
  // The point a click on the map places.
  const [placing, setPlacing] = useState<{ readonly route: string; readonly end: End } | null>(null);
  const [outside, setOutside] = useState(false);
  const chosen = Math.min(open, routes.length - 1);
  const route = routes[chosen] ?? null;
  const privateRides = trip.private_rides === true;
  const sharedRides = trip.shared_rides === true;

  const setRoutes = (next: RouteEdit[]) => set({ routes: next.length > 0 ? next : null });
  const setRoute = (i: number, patch: Partial<RouteEdit>) =>
    setRoutes(routes.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const setPoint = (i: number, end: End, patch: Partial<PointEdit>) => {
    const r = routes[i];
    if (!r) return;
    setRoute(i, { [end]: { words: null, lng: null, lat: null, ...(r[end] ?? {}), ...patch } });
  };
  const errorOf = (i: number, key: string) => fieldError(error, `${AT}.routes.${i}.${key}`);
  const rowHasError = (i: number) => ROUTE_KEYS.some((key) => errorOf(i, key));
  const typedBox = (key: string, shown: string) => typed[key] ?? shown;
  const keepTyped = (key: string, text: string) => setTyped((all) => ({ ...all, [key]: text }));
  const dropTyped = (key: string) =>
    setTyped((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== key)));

  // Every point set, numbered by route, for the map.
  const marks = useMemo<RoutePointMark[]>(
    () =>
      routes.flatMap((r, i) =>
        ENDS.flatMap((end) => {
          const pin = pinOf(r[end]);
          if (!pin) return [];
          const letter = end === 'meeting' ? 'A' : 'B';
          return [
            {
              lng: pin[0],
              lat: pin[1],
              label: `${i + 1}${letter}`,
              end,
              open: i === open,
              name: t('transport.pointName', {
                n: i + 1,
                point: t(`transport.${end}`),
                words: r[end]?.words?.en.trim() || '—',
              }),
            },
          ];
        }),
      ),
    [routes, open, t],
  );

  const pick = (lng: number, lat: number) => {
    if (!placing) return;
    const i = routes.findIndex((r) => r.id === placing.route);
    if (i < 0) return;
    if (!inJordan([lng, lat])) {
      setOutside(true);
      return;
    }
    setOutside(false);
    setPoint(i, placing.end, { lng: Number(lng.toFixed(DECIMALS)), lat: Number(lat.toFixed(DECIMALS)) });
    for (const axis of ['lng', 'lat']) dropTyped(`${placing.route}-${placing.end}-${axis}`);
    setPlacing(null);
  };

  const priceWords = (fils: RouteEdit['car_fils']) =>
    typeof fils === 'number' ? t('transport.jodAmount', { price: formatJod(fils) }) : fils === null ? '—' : fils;
  const minuteOptions = (current: RouteEdit['minutes']) => {
    const steps: number[] = [];
    for (let m = MIN_ROUTE_MINUTES; m <= MAX_ROUTE_MINUTES; m += ROUTE_MINUTES_STEP) steps.push(m);
    if (typeof current === 'number' && !steps.includes(current)) steps.push(current);
    return steps.sort((a, b) => a - b).map((m) => ({ value: String(m), label: duration(m) }));
  };

  const pointBox = (i: number, r: RouteEdit, end: End) => {
    const point = r[end];
    const key = (axis: string) => `${r.id}-${end}-${axis}`;
    const here = placing?.route === r.id && placing.end === end;
    const other = pinOf(r[end === 'meeting' ? 'dropoff' : 'meeting']);
    return (
      <div className="route-point-box" key={end}>
        <p className="version-box-title">
          <span className={`map-mark route-point ${end === 'meeting' ? 'point-a' : 'point-b'}`} aria-hidden="true">
            {end === 'meeting' ? 'A' : 'B'}
          </span>
          {t(`transport.${end}`)}
          {pointSet(point) && <span className="muted"> · {t('transport.pointSet')}</span>}
        </p>
        <Field
          id={`${id}-${chosen}-${end}-words`}
          label={t('transport.pointWords')}
          hint={t('transport.pointWordsHint')}
          error={errorOf(i, end)}
          maxLength={POINT_WORDS_MAX}
          value={point?.words?.en ?? ''}
          onChange={(e) =>
            setPoint(i, end, { words: e.target.value === '' ? null : { ...(point?.words ?? {}), en: e.target.value } })
          }
        />
        <div className="actions wrap">
          <button
            type="button"
            className={here ? 'ghost strong' : 'ghost'}
            aria-pressed={here}
            onClick={() => {
              setOutside(false);
              setPlacing(here ? null : { route: r.id, end });
            }}
          >
            <MapPinIcon size={16} aria-hidden="true" />
            {here ? t('transport.placing') : t('transport.placeOnMap')}
          </button>
        </div>
        <PastePlace
          jordan={{ near: pinOf(point) ?? other ?? DISTRICT_NEAR }}
          onPlace={(lng, lat) => {
            setPoint(i, end, { lng: Number(lng.toFixed(DECIMALS)), lat: Number(lat.toFixed(DECIMALS)) });
            for (const axis of ['lng', 'lat']) dropTyped(key(axis));
          }}
        />
        <div className="row location-numbers">
          {(['lng', 'lat'] as const).map((axis) => (
            <Field
              key={axis}
              id={`${id}-${chosen}-${end}-${axis}`}
              label={t(`field.${axis}`)}
              inputMode="decimal"
              value={typedBox(
                key(axis),
                point?.[axis] === null || point?.[axis] === undefined ? '' : String(point[axis]),
              )}
              onChange={(e) => {
                keepTyped(key(axis), e.target.value);
                setPoint(i, end, { [axis]: typedCoordinate(e.target.value) });
              }}
              onBlur={() => dropTyped(key(axis))}
            />
          ))}
        </div>
      </div>
    );
  };

  return (
    <>
      <fieldset className="card tour-card" id={`${id}-rides`} disabled={disabled}>
        <legend className="card-title">{t('transport.rides')}</legend>
        <p className="hint block">{t('transport.ridesHint')}</p>
        <div className="tour-grid">
          <CheckField
            id={`${id}-private`}
            label={t('transport.privateRides')}
            hint={t('transport.privateHint')}
            checked={privateRides}
            onChange={(on) => set({ private_rides: on })}
          />
          <CheckField
            id={`${id}-shared`}
            label={t('transport.sharedRides')}
            hint={t('transport.sharedHint')}
            checked={sharedRides}
            onChange={(on) => set({ shared_rides: on })}
          />
        </div>
        {fieldError(error, `${AT}.private_rides`) && (
          <p className="field-error">{fieldError(error, `${AT}.private_rides`)}</p>
        )}
      </fieldset>

      <fieldset className="card tour-card" id={`${id}-routes`} disabled={disabled}>
        <legend className="card-title">{t('transport.routes')}</legend>
        <p className="hint block">{t('transport.routesHint', { max: MAX_ROUTES })}</p>
        {routes.length === 0 ? (
          <p className="hint block">{t('transport.routeNone')}</p>
        ) : (
          <div className="tour-stops-room">
            <table className="tour-stops versions-table">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">{t('transport.routeCol')}</th>
                  {privateRides && <th scope="col">{t('transport.carCol')}</th>}
                  {sharedRides && <th scope="col">{t('transport.seatCol')}</th>}
                  <th scope="col">{t('transport.timeCol')}</th>
                  <th scope="col">{t('transport.pointsCol')}</th>
                  <th scope="col">
                    <span className="visually-hidden">{t('versions.change')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {routes.map((r, i) => (
                  <tr key={r.id} data-target={i === chosen ? 'true' : undefined}>
                    <th scope="row" className="tour-stop-number">
                      <span>{i + 1}</span>
                    </th>
                    <td data-label={t('transport.routeCol')}>
                      <strong>{routeName(r) || t('transport.routeUnnamed')}</strong>
                      {rowHasError(i) && <span className="field-error block">{t('versions.toFix')}</span>}
                    </td>
                    {privateRides && <td data-label={t('transport.carCol')}>{priceWords(r.car_fils)}</td>}
                    {sharedRides && <td data-label={t('transport.seatCol')}>{priceWords(r.seat_fils)}</td>}
                    <td data-label={t('transport.timeCol')}>
                      {typeof r.minutes === 'number' ? duration(r.minutes) : '—'}
                    </td>
                    <td data-label={t('transport.pointsCol')}>
                      {pointSet(r.meeting) && pointSet(r.dropoff)
                        ? t('transport.pointsBoth')
                        : t('transport.pointsMissing')}
                    </td>
                    <td>
                      <button
                        type="button"
                        className={i === chosen ? 'ghost strong' : 'ghost'}
                        aria-pressed={i === chosen}
                        onClick={() => {
                          setOpen(i);
                          setPlacing(null);
                        }}
                      >
                        {i === chosen ? t('versions.changing') : t('versions.change')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {route && (
          <div className="version-box">
            <p className="version-box-title">{t('transport.routeNumber', { n: chosen + 1 })}</p>
            <div className="tour-grid">
              {(['from', 'to'] as const).map((key) => (
                <Field
                  key={key}
                  id={`${id}-${chosen}-${key}`}
                  label={t(`transport.${key}`)}
                  error={errorOf(chosen, key)}
                  maxLength={POINT_WORDS_MAX}
                  value={route[key]?.en ?? ''}
                  onChange={(e) =>
                    setRoute(chosen, {
                      [key]: e.target.value === '' ? null : { ...(route[key] ?? {}), en: e.target.value },
                    })
                  }
                />
              ))}
              {(
                [
                  ['car_fils', privateRides, 'transport.carLabel'],
                  ['seat_fils', sharedRides, 'transport.seatLabel'],
                ] as const
              ).map(
                ([key, offered, label]) =>
                  offered && (
                    <Field
                      key={key}
                      id={`${id}-${chosen}-${key}`}
                      label={t(label)}
                      hint={t('transport.wholeJodHint')}
                      error={errorOf(chosen, key)}
                      inputMode="numeric"
                      value={typedBox(`${route.id}-${key}`, priceText(route[key]))}
                      onChange={(e) => {
                        keepTyped(`${route.id}-${key}`, e.target.value);
                        setRoute(chosen, { [key]: typedPrice(e.target.value) });
                      }}
                      onBlur={() => dropTyped(`${route.id}-${key}`)}
                    />
                  ),
              )}
              <SelectField
                id={`${id}-${chosen}-minutes`}
                label={t('transport.minutesLabel')}
                hint={t('transport.minutesHint')}
                error={errorOf(chosen, 'minutes')}
                value={numberText(route.minutes)}
                options={minuteOptions(route.minutes)}
                onChange={(e) => setRoute(chosen, { minutes: typedNumber(e.target.value) })}
              />
            </div>
            <p className="hint block">{t('transport.pointsHint')}</p>
            <div className="route-points">{ENDS.map((end) => pointBox(chosen, route, end))}</div>
            <RemoveAsk
              key={chosen}
              label={t('transport.removeRoute', { n: chosen + 1 })}
              question={t('transport.removeRouteAsk', { n: chosen + 1 })}
              onRemove={() => {
                setRoutes(routes.filter((_, i) => i !== chosen));
                setOpen(Math.max(0, chosen - 1));
                setPlacing(null);
              }}
            />
          </div>
        )}

        <div className="actions wrap">
          <button
            type="button"
            className="ghost strong tour-add"
            disabled={routes.length >= MAX_ROUTES}
            onClick={() => {
              setRoutes([...routes, newRoute()]);
              setOpen(routes.length);
              setPlacing(null);
            }}
          >
            <PlusIcon size={16} aria-hidden="true" />
            {t('transport.addRoute')}
          </button>
          {routes.length >= MAX_ROUTES && (
            <span className="muted">{t('transport.routesFull', { max: MAX_ROUTES })}</span>
          )}
        </div>
        {fieldError(error, `${AT}.routes`) && !routes.some((_, i) => rowHasError(i)) && (
          <p className="field-error">{fieldError(error, `${AT}.routes`)}</p>
        )}

        <h3 className="card-subtitle">{t('transport.pointsMap')}</h3>
        <p className="hint block" aria-live="polite">
          {placing
            ? t(`transport.placingHint.${placing.end}`, { n: routes.findIndex((r) => r.id === placing.route) + 1 })
            : t('transport.pointsMapHint')}
        </p>
        <MapFallback>
          <Suspense fallback={<div className="district-map" aria-busy="true" />}>
            <PointsMap
              theme={theme}
              points={marks}
              label={t('transport.pointsMap')}
              onPick={placing && !disabled ? pick : undefined}
            />
          </Suspense>
        </MapFallback>
        {outside && (
          <p className="field-error map-warning" role="alert">
            {t('transport.outsideJordan')}
          </p>
        )}
      </fieldset>

      <fieldset className="card tour-card" id={`${id}-car`} disabled={disabled}>
        <legend className="card-title">{t('transport.car')}</legend>
        <p className="hint block">{t('transport.carHint')}</p>
        <div className="tour-grid">
          {(
            [
              ['passengers', 'transport.passengers', 'transport.passengersHint', MAX_CAR_PASSENGERS],
              ['large_bags', 'transport.largeBags', 'transport.bagsMax', MAX_CAR_BAGS],
              ['small_bags', 'transport.smallBags', 'transport.bagsMax', MAX_CAR_BAGS],
            ] as const
          ).map(([key, label, hint, max]) => (
            <Field
              key={key}
              id={`${id}-${key}`}
              label={t(label)}
              hint={t(hint, { max })}
              error={fieldError(error, `${AT}.${key}`)}
              inputMode="numeric"
              value={numberText(trip[key])}
              onChange={(e) => set({ [key]: typedNumber(e.target.value) })}
            />
          ))}
        </div>
        <div className="field">
          <p className="field-label" id={`${id}-features-label`}>
            {t('transport.vehicleFeatures')}
          </p>
          <p className="hint">{t('transport.vehicleFeaturesHint')}</p>
          <div className="tour-grid" role="group" aria-labelledby={`${id}-features-label`}>
            {(lists?.vehicle_feature ?? []).map((option) => (
              <CheckField
                key={option.value}
                id={`${id}-feature-${option.value}`}
                label={option.waiting ? t('transport.waitingOption', { label: option.label }) : option.label}
                checked={(trip.features ?? []).includes(option.value)}
                onChange={(on) => {
                  const now = trip.features ?? [];
                  set({ features: on ? [...now, option.value] : now.filter((v) => v !== option.value) });
                }}
              />
            ))}
            {/* A feature no longer in the list stays until it is unticked. */}
            {(trip.features ?? [])
              .filter((value) => !(lists?.vehicle_feature ?? []).some((o) => o.value === value))
              .map((value) => (
                <CheckField
                  key={value}
                  id={`${id}-feature-${value}`}
                  label={value.replaceAll('_', ' ')}
                  checked
                  onChange={() => set({ features: (trip.features ?? []).filter((v) => v !== value) })}
                />
              ))}
          </div>
          {fieldError(error, `${AT}.features`) && <p className="field-error">{fieldError(error, `${AT}.features`)}</p>}
        </div>
      </fieldset>
    </>
  );
}
