// A transport trip's answers in the dashboard (Stage F7; Mohamad, 2026-11-21, Q212–Q218; canvas board 9, approved the
// same day). The trip: what it offers, its two ends and drive time or its area and hours, the same answers as the
// driver's step in the app. Price and times: its vehicles, a table of up to 3 with the chosen one's boxes below it.
// Both edit the listing's `details` (transportForm.ts); the API checks every answer and keeps what the service uses.
// From Stage H the new Driver's rides (RoutesEditor.tsx) replace the four services booked here before (Q317 A): a
// listing offers them, or something not booked in the app; one still on an old service keeps it until changed.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PlusIcon } from 'lucide-react';
import {
  MAX_TRIP_HOURS,
  MAX_VEHICLES,
  TRANSPORT_SERVICES,
  TRIP_WORDS_MAX,
  VERSION_NAME_MAX,
  formatJod,
  isBookedService,
  isTransfer,
} from '@petra-city/shared';
import { ApiError } from '../../api.ts';
import { CheckField, Field, RemoveAsk, fieldError, fieldMessage } from '../../ui.tsx';
import type { TripEdit, VehicleEdit } from './transportForm.ts';
import { newVehicle, numberText, priceText, tripEditOf, tripText, typedNumber, typedPrice } from './transportForm.ts';

const AT = 'details.transport';

interface EditorProps {
  readonly id: string;
  /** The form's `details` text. */
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly error: unknown;
  readonly disabled?: boolean;
}

/** "6 h", "2 h 30 min", "45 min" (the versions' words). */
function useDuration(): (minutes: number) => string {
  const { t } = useTranslation();
  return (minutes) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h === 0 ? t('versions.minutes', { m }) : m === 0 ? t('versions.hours', { h }) : t('versions.hm', { h, m });
  };
}

/** A problem with exactly this field (not one of the fields inside it). */
function exactError(error: unknown, field: string): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const problem = error.fields.find((f) => f.field === field);
  return problem ? fieldMessage(problem.message) : undefined;
}

const positive = (value: TripEdit['drive_min']): number | null =>
  typeof value === 'number' && value > 0 ? value : null;

/** The trip step: what it offers, then its ends and drive time, or its area and hours (canvas board 9). */
export function TripEditor({ id, value, onChange, error, disabled = false }: EditorProps) {
  const { t } = useTranslation();
  const duration = useDuration();
  const trip = tripEditOf(value);
  const set = (patch: Partial<TripEdit>) => onChange(tripText({ ...trip, ...patch }));
  const errorOf = (key: string) => fieldError(error, `${AT}.${key}`);
  const service = trip.service;
  const transfer = service !== null && isTransfer(service);
  const hired = service === 'by_hour' || service === 'full_day';
  type WordsKey = 'from' | 'to' | 'area';
  const words = (key: WordsKey) => trip[key]?.en ?? '';
  const setWords = (key: WordsKey, text: string) =>
    set({ [key]: text === '' ? null : { ...(trip[key] ?? {}), en: text } });
  const drive = positive(trip.drive_min);
  const day = positive(trip.day_hours);
  // How long each booking keeps a vehicle (Q216): what a second visitor's free times follow.
  const kept =
    service === 'one_way'
      ? drive
        ? t('transport.keptOneWay', { time: duration(2 * drive) })
        : t('transport.keptTwice')
      : service === 'return'
        ? t('transport.keptReturn')
        : service === 'by_hour'
          ? t('transport.keptByHour')
          : service === 'full_day'
            ? day
              ? t('transport.keptFullDay', { time: duration(day * 60) })
              : t('transport.keptDay')
            : null;
  const serviceError = errorOf('service');
  const wordsBox = (key: WordsKey, label: string, hint?: string) => (
    <Field
      id={`${id}-${key}`}
      label={label}
      hint={hint}
      error={errorOf(key)}
      maxLength={TRIP_WORDS_MAX}
      value={words(key)}
      onChange={(e) => setWords(key, e.target.value)}
    />
  );
  const numberBox = (key: 'drive_min' | 'min_hours' | 'day_hours', label: string, hint: string) => (
    <Field
      id={`${id}-${key}`}
      label={label}
      hint={hint}
      error={errorOf(key)}
      inputMode="numeric"
      value={numberText(trip[key])}
      onChange={(e) => set({ [key]: typedNumber(e.target.value) })}
    />
  );

  return (
    <fieldset className="card tour-card" id={id} disabled={disabled}>
      <legend className="visually-hidden">{t('steps.trip')}</legend>
      <div
        className="cancel-choices trip-services"
        role="radiogroup"
        aria-labelledby={`${id}-service-label`}
        aria-describedby={serviceError ? `${id}-service-error` : undefined}
      >
        <p id={`${id}-service-label`} className="field-label">
          {t('transport.service')}
        </p>
        {TRANSPORT_SERVICES.filter((s) => s === 'routes' || s === 'not_booked' || s === service).map((s) => (
          <label key={s} className="cancel-choice">
            <input
              type="radio"
              name={`${id}-service`}
              value={s}
              checked={service === s}
              aria-invalid={serviceError ? true : undefined}
              onChange={() => set({ service: s })}
            />
            <span>
              <strong>{t(`transport.services.${s}`)}</strong>
              <span className="hint block">{t(`transport.serviceHints.${s}`)}</span>
            </span>
          </label>
        ))}
        {serviceError && (
          <p id={`${id}-service-error`} className="field-error">
            {serviceError}
          </p>
        )}
      </div>

      {transfer && (
        <div className="trip-part">
          <div className="tour-grid">
            {wordsBox('from', t('transport.from'), t('transport.endsHint'))}
            {wordsBox('to', t('transport.to'))}
            {numberBox('drive_min', t('transport.driveMin'), t('transport.driveHint'))}
          </div>
          {service === 'one_way' && (
            <CheckField
              id={`${id}-both-ways`}
              label={t('transport.bothWays')}
              hint={t('transport.bothWaysHint')}
              error={errorOf('both_ways')}
              checked={trip.both_ways === true}
              onChange={(on) => set({ both_ways: on })}
            />
          )}
        </div>
      )}
      {hired && (
        <div className="trip-part">
          <div className="tour-grid">
            {wordsBox('area', t('transport.area'), t('transport.areaHint'))}
            {service === 'by_hour'
              ? numberBox('min_hours', t('transport.minHours'), t('transport.minHoursHint', { max: MAX_TRIP_HOURS }))
              : numberBox('day_hours', t('transport.dayHours'), t('transport.dayHoursHint'))}
          </div>
        </div>
      )}
      {kept && <p className="hint block">{kept}</p>}
      {service !== null && isBookedService(service) && <p className="hint block">{t('transport.oldService')}</p>}
      {service === 'not_booked' && <p className="hint block">{t('transport.notBooked')}</p>}
    </fieldset>
  );
}

type NumberKey = 'seats' | 'bags' | 'child_seats' | 'count';
const VEHICLE_KEYS = ['name', 'seats', 'bags', 'child_seats', 'air_con', 'wheelchair', 'count', 'price_fils'] as const;

/** Price and times, for a service visitors book: its vehicles, up to 3 (canvas board 9). */
export function VehiclesEditor({ id, value, onChange, error, disabled = false }: EditorProps) {
  const { t } = useTranslation();
  const trip = tripEditOf(value);
  const vehicles = trip.vehicles ?? [];
  const [open, setOpen] = useState(0);
  // A price box's words while they are typed (12. on the way to 12.5), by vehicle.
  const [typed, setTyped] = useState<Readonly<Record<string, string>>>({});
  const chosen = Math.min(open, vehicles.length - 1);
  const vehicle = vehicles[chosen] ?? null;
  const setVehicles = (next: VehicleEdit[]) => onChange(tripText({ ...trip, vehicles: next.length > 0 ? next : null }));
  const setVehicle = (i: number, patch: Partial<VehicleEdit>) =>
    setVehicles(vehicles.map((v, n) => (n === i ? { ...v, ...patch } : v)));
  const errorOf = (i: number, key: (typeof VEHICLE_KEYS)[number]) => fieldError(error, `${AT}.vehicles.${i}.${key}`);
  const rowHasError = (i: number) => VEHICLE_KEYS.some((key) => errorOf(i, key));
  const unit = isBookedService(trip.service) ? trip.service : 'none';
  const priceWords = (v: VehicleEdit) =>
    typeof v.price_fils === 'number'
      ? t(`transport.priceIn.${unit}`, { price: formatJod(v.price_fils) })
      : v.price_fils === null
        ? '—'
        : v.price_fils;
  const features = (v: VehicleEdit) =>
    [v.air_con ? t('transport.airCon') : null, v.wheelchair ? t('transport.wheelchair') : null]
      .filter(Boolean)
      .join(' · ') || '—';
  const listError = exactError(error, `${AT}.vehicles`);

  const numberBox = (key: NumberKey, label: string, hint?: string) =>
    vehicle && (
      <Field
        id={`${id}-${chosen}-${key}`}
        label={label}
        hint={hint}
        error={errorOf(chosen, key)}
        inputMode="numeric"
        value={numberText(vehicle[key])}
        onChange={(e) => setVehicle(chosen, { [key]: typedNumber(e.target.value) })}
      />
    );

  return (
    <fieldset className="card tour-card" id={id} disabled={disabled}>
      <legend className="card-title">{t('transport.vehicles')}</legend>
      <p className="hint block">{t('transport.vehiclesHint', { max: MAX_VEHICLES })}</p>
      {vehicles.length === 0 ? (
        <p className="hint block">{t('transport.none')}</p>
      ) : (
        <div className="tour-stops-room">
          <table className="tour-stops versions-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">{t('transport.name')}</th>
                <th scope="col">{t('transport.seats')}</th>
                <th scope="col">{t('transport.bags')}</th>
                <th scope="col">{t('transport.childSeats')}</th>
                <th scope="col">{t('transport.features')}</th>
                <th scope="col">{t('transport.count')}</th>
                <th scope="col">{t('transport.price')}</th>
                <th scope="col">
                  <span className="visually-hidden">{t('versions.change')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {vehicles.map((v, i) => (
                <tr key={v.id} data-target={i === chosen ? 'true' : undefined}>
                  <th scope="row" className="tour-stop-number">
                    <span>{i + 1}</span>
                  </th>
                  <td data-label={t('transport.name')}>
                    <strong>{v.name?.en.trim() || t('transport.unnamed')}</strong>
                    {rowHasError(i) && <span className="field-error block">{t('versions.toFix')}</span>}
                  </td>
                  <td data-label={t('transport.seats')}>{numberText(v.seats) || '—'}</td>
                  <td data-label={t('transport.bags')}>{numberText(v.bags) || '—'}</td>
                  <td data-label={t('transport.childSeats')}>{numberText(v.child_seats) || '—'}</td>
                  <td data-label={t('transport.features')}>{features(v)}</td>
                  <td data-label={t('transport.count')}>{numberText(v.count) || '—'}</td>
                  <td data-label={t('transport.price')}>{priceWords(v)}</td>
                  <td>
                    <button
                      type="button"
                      className={i === chosen ? 'ghost strong' : 'ghost'}
                      aria-pressed={i === chosen}
                      onClick={() => setOpen(i)}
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

      {vehicle && (
        <div className="version-box">
          <p className="version-box-title">{t('transport.vehicleNumber', { n: chosen + 1 })}</p>
          <div className="tour-grid">
            <Field
              id={`${id}-${chosen}-name`}
              label={t('transport.nameLabel')}
              hint={t('transport.nameHint')}
              error={errorOf(chosen, 'name')}
              maxLength={VERSION_NAME_MAX}
              value={vehicle.name?.en ?? ''}
              onChange={(e) =>
                setVehicle(chosen, {
                  name: e.target.value === '' ? null : { ...(vehicle.name ?? {}), en: e.target.value },
                })
              }
            />
            {numberBox('seats', t('transport.seats'), t('transport.seatsHint'))}
            {numberBox('bags', t('transport.bags'), t('transport.bagsHint'))}
            {numberBox('child_seats', t('transport.childSeats'), t('transport.childSeatsHint'))}
            {numberBox('count', t('transport.countLabel'), t('transport.countHint'))}
            <Field
              id={`${id}-${chosen}-price`}
              label={t(`transport.priceLabel.${unit}`)}
              hint={t('transport.priceHint')}
              error={errorOf(chosen, 'price_fils')}
              inputMode="decimal"
              value={typed[vehicle.id] ?? priceText(vehicle.price_fils)}
              onChange={(e) => {
                const text = e.target.value;
                setTyped((all) => ({ ...all, [vehicle.id]: text }));
                setVehicle(chosen, { price_fils: typedPrice(text) });
              }}
              onBlur={() =>
                setTyped((all) => Object.fromEntries(Object.entries(all).filter(([key]) => key !== vehicle.id)))
              }
            />
          </div>
          <div className="tour-grid">
            <CheckField
              id={`${id}-${chosen}-air-con`}
              label={t('transport.airCon')}
              error={errorOf(chosen, 'air_con')}
              checked={vehicle.air_con}
              onChange={(on) => setVehicle(chosen, { air_con: on })}
            />
            <CheckField
              id={`${id}-${chosen}-wheelchair`}
              label={t('transport.wheelchair')}
              hint={t('transport.wheelchairHint')}
              error={errorOf(chosen, 'wheelchair')}
              checked={vehicle.wheelchair}
              onChange={(on) => setVehicle(chosen, { wheelchair: on })}
            />
          </div>
          <RemoveAsk
            key={chosen}
            label={t('transport.remove', { n: chosen + 1 })}
            question={t('transport.removeAsk', { n: chosen + 1 })}
            onRemove={() => {
              setVehicles(vehicles.filter((_, i) => i !== chosen));
              setOpen(Math.max(0, chosen - 1));
            }}
          />
        </div>
      )}

      <div className="actions wrap">
        <button
          type="button"
          className="ghost strong tour-add"
          disabled={vehicles.length >= MAX_VEHICLES}
          onClick={() => {
            setVehicles([...vehicles, newVehicle()]);
            setOpen(vehicles.length);
          }}
        >
          <PlusIcon size={16} aria-hidden="true" />
          {t('transport.add')}
        </button>
        {vehicles.length >= MAX_VEHICLES && <span className="muted">{t('transport.full', { max: MAX_VEHICLES })}</span>}
      </div>
      {listError && <p className="field-error">{listError}</p>}
    </fieldset>
  );
}
