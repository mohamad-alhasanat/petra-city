// Editors for structured fields (task 1.6): a linked place or experience, opening hours, an event's repeats, and where an alert
// applies. Each keeps its value in the form as JSON text ('' = not set), so the form's save and "unsaved" logic stay
// the same. Every time and date is typed by an editor from a source (CLAUDE.md: invent nothing).
import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { WEEK_DAYS } from '@petra-city/shared';
import type { ContentListItem, HoursInput, NetworkView, RecurrenceInput, WeekDay } from '@petra-city/shared';
import { api } from '../../api.ts';
import { MapFallback } from '../../map/MapFallback.tsx';
import { Field, SelectField, TextAreaField, useCurrentTheme } from '../../ui.tsx';

const NetworkPicker = lazy(() => import('../../map/NetworkPicker.tsx').then((m) => ({ default: m.NetworkPicker })));

type Change = (e: { target: { value: string } }) => void;
const emit = (onChange: Change, value: unknown) =>
  onChange({ target: { value: value === null ? '' : JSON.stringify(value) } });
const parse = <T,>(value: string): T | null => {
  try {
    return value ? (JSON.parse(value) as T) : null;
  } catch {
    return null;
  }
};

// ── A linked place or experience ──────────────────────────────────────────────────────────────────────────────

const listsOnce = new Map<string, Promise<ContentListItem[]>>();
/** The records of a table, by name, loaded once per visit. */
function useRecords(type: 'places' | 'activities'): ContentListItem[] {
  const [records, setRecords] = useState<ContentListItem[]>([]);
  useEffect(() => {
    let once = listsOnce.get(type);
    if (!once) {
      once = api<{ items: ContentListItem[] }>(`/content/${type}`).then((r) =>
        [...r.items].sort((a, b) => a.title.localeCompare(b.title)),
      );
      listsOnce.set(type, once);
    }
    once.then(setRecords, () => setRecords([]));
  }, [type]);
  return records;
}

/** A place to link to; only places of `categories` when given (an offer: restaurants and places to stay). */
export function PlaceSelect({
  id,
  label,
  hint,
  value,
  onChange,
  error,
  categories,
}: FieldProps & { readonly categories?: readonly string[] }) {
  const { t } = useTranslation();
  const places = useRecords('places').filter(
    (p) => !categories || p.id === value || categories.includes(p.group ?? ''),
  );
  return (
    <SelectField
      id={id}
      label={label}
      hint={hint ?? t('structured.placeHint')}
      value={value}
      onChange={onChange}
      error={error}
      options={[
        { value: '', label: t('structured.noPlace') },
        ...places.map((p) => ({ value: p.id, label: p.title || t('list.untitled') })),
      ]}
    />
  );
}

/** An experience to link to (an offer from an experience, Q75). */
export function ExperienceSelect({ id, label, hint, value, onChange, error }: FieldProps) {
  const { t } = useTranslation();
  const experiences = useRecords('activities');
  return (
    <SelectField
      id={id}
      label={label}
      hint={hint}
      value={value}
      onChange={onChange}
      error={error}
      options={[
        { value: '', label: t('structured.noExperience') },
        ...experiences.map((p) => ({ value: p.id, label: p.title || t('list.untitled') })),
      ]}
    />
  );
}

interface FieldProps {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly value: string;
  readonly onChange: Change;
  readonly error?: string;
}

// ── Opening hours ───────────────────────────────────────────────────────────────────────────────

type Hours = HoursInput;
type Period = Hours['periods'][number];
type DayValue = Period['days'][WeekDay];

const emptyPeriod = (): Period => ({
  label: null,
  from: null,
  to: null,
  days: Object.fromEntries(WEEK_DAYS.map((d) => [d, null])) as Period['days'],
});

/** Opening hours, or a driver's working hours (`work`, Stage H): the same days and periods. */
export function HoursEditor({
  id,
  label,
  value,
  onChange,
  error,
  work = false,
}: FieldProps & { readonly work?: boolean }) {
  const { t } = useTranslation();
  const hours = parse<Hours>(value);
  const set = (next: Hours | null) => emit(onChange, next);

  if (!hours) {
    return (
      <div className="field structured" id={id}>
        <span className="field-label">{label}</span>
        <p className="hint">{t(work ? 'structured.noWorkHours' : 'structured.noHours')}</p>
        <button type="button" className="ghost" onClick={() => set({ periods: [emptyPeriod()], note: null })}>
          {t(work ? 'structured.addWorkHours' : 'structured.addHours')}
        </button>
      </div>
    );
  }

  const setPeriod = (i: number, period: Period) =>
    set({ ...hours, periods: hours.periods.map((p, k) => (k === i ? period : p)) });
  const setDay = (i: number, day: WeekDay, next: DayValue) => {
    const period = hours.periods[i] as Period;
    setPeriod(i, { ...period, days: { ...period.days, [day]: next } });
  };

  return (
    <div className="field structured" id={id}>
      <span className="field-label">{label}</span>
      <p className="hint">{t('structured.hoursHint')}</p>
      {error && <p className="field-error">{error}</p>}
      {hours.periods.map((period, i) => (
        <div className="period" key={i}>
          <div className="row">
            <Field
              id={`${id}-p${i}-label`}
              label={t('structured.periodLabel')}
              placeholder={t('structured.periodLabelExample')}
              value={period.label?.en ?? ''}
              onChange={(e) => setPeriod(i, { ...period, label: e.target.value ? { en: e.target.value } : null })}
            />
            <Field
              id={`${id}-p${i}-from`}
              label={t('structured.from')}
              placeholder="MM-DD"
              value={period.from ?? ''}
              onChange={(e) => setPeriod(i, { ...period, from: e.target.value || null })}
            />
            <Field
              id={`${id}-p${i}-to`}
              label={t('structured.to')}
              placeholder="MM-DD"
              value={period.to ?? ''}
              onChange={(e) => setPeriod(i, { ...period, to: e.target.value || null })}
            />
          </div>
          <p className="hint">{t('structured.monthDayHint')}</p>
          <table className="hours-table">
            <tbody>
              {WEEK_DAYS.map((day) => {
                const v = period.days[day];
                const state = v === null ? '' : v === 'closed' ? 'closed' : 'open';
                return (
                  <tr key={day}>
                    <th scope="row">{t(`structured.day.${day}`)}</th>
                    <td>
                      {/* The day's state and its times in one cell: on one line when there is room, else the times
                          under it, so a narrow column never squeezes the choice or spills past the card. */}
                      <div className="day-hours">
                        <select
                          className="inline-select"
                          aria-label={t(`structured.day.${day}`)}
                          value={state}
                          onChange={(e) =>
                            setDay(
                              i,
                              day,
                              e.target.value === 'closed'
                                ? 'closed'
                                : e.target.value === 'open'
                                  ? { open: '', close: '' }
                                  : null,
                            )
                          }
                        >
                          <option value="">{t('edit.unknown')}</option>
                          <option value="open">{t('structured.open')}</option>
                          <option value="closed">{t('structured.closed')}</option>
                        </select>
                        {v !== null && v !== 'closed' && (
                          <span className="time-range">
                            <input
                              type="time"
                              className="inline-select"
                              aria-label={t('structured.opens')}
                              value={v.open}
                              onChange={(e) => setDay(i, day, { ...v, open: e.target.value })}
                            />
                            –
                            <input
                              type="time"
                              className="inline-select"
                              aria-label={t('structured.closes')}
                              value={v.close}
                              onChange={(e) => setDay(i, day, { ...v, close: e.target.value })}
                            />
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="actions wrap">
            <button
              type="button"
              className="text-button"
              onClick={() =>
                setPeriod(i, {
                  ...period,
                  days: Object.fromEntries(WEEK_DAYS.map((d) => [d, period.days.mon])) as Period['days'],
                })
              }
            >
              {t('structured.copyMonday')}
            </button>
            {hours.periods.length > 1 && (
              <button
                type="button"
                className="text-button"
                onClick={() => set({ ...hours, periods: hours.periods.filter((_, k) => k !== i) })}
              >
                {t('structured.removePeriod')}
              </button>
            )}
          </div>
        </div>
      ))}
      <div className="actions wrap">
        {hours.periods.length < 6 && (
          <button
            type="button"
            className="ghost"
            onClick={() => set({ ...hours, periods: [...hours.periods, emptyPeriod()] })}
          >
            {t('structured.addPeriod')}
          </button>
        )}
        <button type="button" className="text-button" onClick={() => set(null)}>
          {t(work ? 'structured.removeWorkHours' : 'structured.removeHours')}
        </button>
      </div>
      <TextAreaField
        id={`${id}-note`}
        label={t('structured.hoursNote')}
        hint={t('structured.hoursNoteHint')}
        rows={2}
        value={hours.note?.en ?? ''}
        onChange={(e) => set({ ...hours, note: e.target.value ? { en: e.target.value } : null })}
      />
    </div>
  );
}

// ── An event's repeats ──────────────────────────────────────────────────────────────────────────

export function RecurrenceEditor({ id, label, value, onChange, error }: FieldProps) {
  const { t } = useTranslation();
  const rule = parse<RecurrenceInput>(value);
  const set = (next: RecurrenceInput | null) => emit(onChange, next);

  if (!rule) {
    return (
      <div className="field structured" id={id}>
        <span className="field-label">{label}</span>
        <p className="hint">{t('structured.noRepeat')}</p>
        <button
          type="button"
          className="ghost"
          onClick={() => set({ freq: 'weekly', days: [], from: null, until: null, start_time: '', end_time: null })}
        >
          {t('structured.addRepeat')}
        </button>
      </div>
    );
  }

  return (
    <div className="field structured" id={id}>
      <span className="field-label">{label}</span>
      {error && <p className="field-error">{error}</p>}
      <div className="row">
        <SelectField
          id={`${id}-freq`}
          label={t('structured.freq')}
          value={rule.freq}
          onChange={(e) => set({ ...rule, freq: e.target.value as RecurrenceInput['freq'] })}
          options={[
            { value: 'weekly', label: t('structured.weekly') },
            { value: 'daily', label: t('structured.daily') },
          ]}
        />
        <Field
          id={`${id}-start`}
          label={t('structured.startTime')}
          type="time"
          value={rule.start_time}
          onChange={(e) => set({ ...rule, start_time: e.target.value })}
        />
        <Field
          id={`${id}-end`}
          label={t('structured.endTime')}
          type="time"
          value={rule.end_time ?? ''}
          onChange={(e) => set({ ...rule, end_time: e.target.value || null })}
        />
      </div>
      {rule.freq === 'weekly' && (
        <fieldset className="days">
          <legend className="field-label">{t('structured.onDays')}</legend>
          {WEEK_DAYS.map((day) => (
            <label key={day} className="day-check">
              <input
                type="checkbox"
                checked={rule.days.includes(day)}
                onChange={(e) =>
                  set({
                    ...rule,
                    days: e.target.checked
                      ? WEEK_DAYS.filter((d) => d === day || rule.days.includes(d))
                      : rule.days.filter((d) => d !== day),
                  })
                }
              />
              {t(`structured.day.${day}`)}
            </label>
          ))}
        </fieldset>
      )}
      <div className="row">
        <Field
          id={`${id}-from`}
          label={t('structured.fromDate')}
          type="date"
          value={rule.from ?? ''}
          onChange={(e) => set({ ...rule, from: e.target.value || null })}
        />
        <Field
          id={`${id}-until`}
          label={t('structured.untilDate')}
          type="date"
          value={rule.until ?? ''}
          onChange={(e) => set({ ...rule, until: e.target.value || null })}
        />
      </div>
      <button type="button" className="text-button" onClick={() => set(null)}>
        {t('structured.removeRepeat')}
      </button>
    </div>
  );
}

// ── Where an alert applies ──────────────────────────────────────────────────────────────────────

type Scope = { district: true } | { trails: string[]; edges: string[] };

export function ScopeEditor({ id, label, value, onChange, error }: FieldProps) {
  const { t } = useTranslation();
  const theme = useCurrentTheme();
  const scope = parse<Scope>(value) ?? { district: true };
  const set = (next: Scope) => emit(onChange, next);
  const chosen = 'trails' in scope ? scope : null;
  const [trails, setTrails] = useState<ContentListItem[]>([]);
  const [network, setNetwork] = useState<NetworkView | null>(null);

  const isChosen = chosen !== null;
  // The trails and the network are loaded when "chosen trails and segments" is picked.
  useEffect(() => {
    if (!isChosen) return;
    api<{ items: ContentListItem[] }>('/content/trails').then(
      (r) => setTrails(r.items),
      () => setTrails([]),
    );
    api<NetworkView>('/network').then(setNetwork, () => setNetwork(null));
  }, [isChosen]);

  const selectedEdges = useMemo(() => new Set(chosen?.edges ?? []), [chosen]);

  return (
    <div className="field structured" id={id}>
      <span className="field-label">{label}</span>
      {error && <p className="field-error">{error}</p>}
      <div className="scope-choice" role="radiogroup" aria-label={label}>
        <label className="day-check">
          <input type="radio" checked={!chosen} onChange={() => set({ district: true })} />
          {t('structured.wholeDistrict')}
        </label>
        <label className="day-check">
          <input type="radio" checked={Boolean(chosen)} onChange={() => set({ trails: [], edges: [] })} />
          {t('structured.chosen')}
        </label>
      </div>
      {chosen && (
        <>
          <fieldset className="days">
            <legend className="field-label">{t('structured.trails')}</legend>
            {trails.length === 0 && <p className="hint">{t('structured.noTrails')}</p>}
            {trails.map((trail) => (
              <label key={trail.id} className="day-check">
                <input
                  type="checkbox"
                  checked={chosen.trails.includes(trail.id)}
                  onChange={(e) =>
                    set({
                      ...chosen,
                      trails: e.target.checked
                        ? [...chosen.trails, trail.id]
                        : chosen.trails.filter((x) => x !== trail.id),
                    })
                  }
                />
                {trail.title || t('list.untitled')}
              </label>
            ))}
          </fieldset>
          <p className="hint">{t('structured.segmentsHint', { count: chosen.edges.length })}</p>
          <MapFallback>
            <Suspense fallback={<div className="district-map" aria-busy="true" />}>
              <NetworkPicker
                theme={theme}
                label={t('structured.segmentsMap')}
                network={network}
                selected={selectedEdges}
                onToggle={(edgeId) =>
                  set({
                    ...chosen,
                    edges: selectedEdges.has(edgeId)
                      ? chosen.edges.filter((x) => x !== edgeId)
                      : [...chosen.edges, edgeId],
                  })
                }
              />
            </Suspense>
          </MapFallback>
        </>
      )}
    </div>
  );
}
