// SYSTEM → Trip planner (Stage G1; Mohamad approved the plan on 2026-12-11): the numbers the app's planner uses to build
// visitors' plans on their phones (Q283, Q290–Q300), and the tours and Things To Do listings plans leave out because
// they have no How long (Q292), and the official ticket site a plan's ticket line links to (Q302). Saving builds the
// content pack; phones use the numbers after their next content update. Owner only.
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PACES, TRIP_PLANNER_DEFAULTS, TRIP_PLANNER_LIMITS } from '@petra-city/shared';
import type { PackResult, Pace, TripPlannerLimit, TripPlannerSettings, TripPlannerView } from '@petra-city/shared';
import { ApiError, api, post } from '../api.ts';
import { recordPath, sectionByType } from '../router.ts';
import { ErrorNotice, Field, Notice, fieldCode, fieldMessage } from '../ui.tsx';
import { PackResultNotice } from './PackNotices.tsx';

/** The form's values as typed: numbers stay words until saved, so a half-typed box never jumps. */
type Form = Record<string, string>;

const PACE_FIELDS = ['stops', 'km', 'min_per_km'] as const;
const MEALS = ['lunch', 'dinner'] as const;
const NUMBERS = ['climb_min', 'after_stop_min', 'between_bookings_min', 'site_min', 'viewpoint_min'] as const;
const CLOCKS = ['day_start', 'day_end'] as const;

function formOf(settings: TripPlannerSettings): Form {
  const form: Form = {};
  for (const pace of PACES) {
    for (const field of PACE_FIELDS) form[`paces.${pace}.${field}`] = String(settings.paces[pace][field]);
  }
  for (const key of NUMBERS) form[key] = String(settings[key]);
  for (const key of CLOCKS) form[key] = settings[key];
  for (const meal of MEALS) {
    form[`${meal}.min`] = String(settings[meal].min);
    form[`${meal}.from`] = settings[meal].from;
    form[`${meal}.to`] = settings[meal].to;
  }
  form.ticket_url = settings.ticket_url ?? '';
  return form;
}

/** A box's number, or null when it is not one (the API then names the box). */
const numberOf = (value: string | undefined): number | null => {
  const n = Number(value?.trim());
  return value?.trim() && Number.isFinite(n) ? n : null;
};

function settingsOf(form: Form): unknown {
  const pace = (p: Pace) =>
    Object.fromEntries(PACE_FIELDS.map((field) => [field, numberOf(form[`paces.${p}.${field}`])]));
  const meal = (m: (typeof MEALS)[number]) => ({
    min: numberOf(form[`${m}.min`]),
    from: form[`${m}.from`] ?? '',
    to: form[`${m}.to`] ?? '',
  });
  return {
    paces: Object.fromEntries(PACES.map((p) => [p, pace(p)])),
    ...Object.fromEntries(NUMBERS.map((key) => [key, numberOf(form[key])])),
    ...Object.fromEntries(CLOCKS.map((key) => [key, form[key] ?? ''])),
    lunch: meal('lunch'),
    dinner: meal('dinner'),
    // An empty box: plans show the ticket line without a link.
    ticket_url: form.ticket_url?.trim() ? form.ticket_url.trim() : null,
  };
}

/** A number box's range ("paces.easy.stops" → stops, "lunch.min" → a meal's minutes), or null for a time box. */
function limitOf(key: string): readonly [number, number] | null {
  const parts = key.split('.');
  const last = parts.at(-1) ?? key;
  const name = parts[0] === 'paces' ? last : last === 'min' ? 'meal_min' : key;
  return name in TRIP_PLANNER_LIMITS ? TRIP_PLANNER_LIMITS[name as TripPlannerLimit] : null;
}

/** A number box refused for any reason (empty, not whole, too small, too big) is told its range. */
const NUMBER_CODES = new Set(['number_invalid', 'number_too_small', 'number_too_big']);

function Box({ id, title, lede, children }: { id: string; title: string; lede: string; children: ReactNode }) {
  return (
    <section className="card planner-box" aria-labelledby={`${id}-title`}>
      <h2 className="card-title" id={`${id}-title`}>
        {title}
      </h2>
      <p className="hint block">{lede}</p>
      {children}
    </section>
  );
}

export function TripPlanner() {
  const { t } = useTranslation();
  const [view, setView] = useState<TripPlannerView | null>(null);
  const [form, setForm] = useState<Form>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const [pack, setPack] = useState<PackResult | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  /** Set when a save is refused: the first box to change gets the focus once its reason shows. */
  const focusFirst = useRef(false);

  useEffect(() => {
    if (!focusFirst.current) return;
    focusFirst.current = false;
    const box = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    box?.scrollIntoView({ block: 'center' });
    box?.focus({ preventScroll: true });
  }, [error]);

  useEffect(() => {
    let active = true;
    api<TripPlannerView>('/settings/trip-planner').then(
      (found) => {
        if (!active) return;
        setView(found);
        setForm(formOf(found.settings));
      },
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, []);

  const changed = view !== null && JSON.stringify(formOf(view.settings)) !== JSON.stringify(form);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    setPack(null);
    try {
      const next = await post<TripPlannerView & { pack: PackResult | null }>('/settings/trip-planner', {
        settings: settingsOf(form),
      });
      setView(next);
      setForm(formOf(next.settings));
      setPack(next.pack);
      setSaved(true);
    } catch (e) {
      focusFirst.current = true;
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  /** A box's reason from the API (the request sends the numbers as `settings`), with its range for a number box. */
  const problemOf = (key: string): string | undefined => {
    const code = fieldCode(error, `settings.${key}`);
    if (code === undefined) return undefined;
    const limit = limitOf(key);
    return limit && NUMBER_CODES.has(code) ? t('planner.range', { min: limit[0], max: limit[1] }) : fieldMessage(code);
  };
  /** How many boxes a refused save marked; each says why, so the bar only counts them. */
  const boxesToFix =
    error instanceof ApiError
      ? new Set(error.fields.filter((f) => f.field.startsWith('settings.')).map((f) => f.field)).size
      : 0;

  /** One box of the form, with its error from the API. */
  const box = (
    key: string,
    label: string,
    options: { hint?: string; type?: 'number' | 'time' | 'url'; unit?: string } = {},
  ) => (
    <Field
      id={`planner-${key.replaceAll('.', '-')}`}
      label={options.unit ? `${label} (${options.unit})` : label}
      hint={options.hint}
      type={options.type ?? 'number'}
      inputMode={options.type === 'url' ? 'url' : options.type === 'time' ? undefined : 'numeric'}
      step={options.type === 'url' ? undefined : options.type === 'time' ? 300 : 1}
      value={form[key] ?? ''}
      disabled={busy}
      error={problemOf(key)}
      onChange={(e) => {
        setSaved(false);
        setPack(null);
        setForm({ ...form, [key]: e.target.value });
      }}
    />
  );
  const minutes = t('planner.minutes');
  const activities = sectionByType('activities');

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{t('nav.groups.settings')}</p>
          <h1>{t('planner.title')}</h1>
          <p className="lede">{t('planner.lede')}</p>
        </div>
      </div>
      {!view && error === null && <p className="muted">{t('app.loading')}</p>}
      {!view && error !== null && <ErrorNotice error={error} />}
      {view && (
        <form ref={formRef} className="planner-form" onSubmit={(e) => void save(e)} noValidate>
          {!view.saved && <Notice kind="warning">{t('planner.starting')}</Notice>}

          <Box id="planner-pace" title={t('planner.pace.title')} lede={t('planner.pace.lede')}>
            <div className="planner-paces">
              {PACES.map((pace) => (
                <fieldset key={pace} className="planner-pace">
                  <legend>{t(`planner.pace.${pace}`)}</legend>
                  {box(`paces.${pace}.stops`, t('planner.pace.stops'))}
                  {box(`paces.${pace}.km`, t('planner.pace.km'), { unit: 'km' })}
                  {box(`paces.${pace}.min_per_km`, t('planner.pace.perKm'), { unit: minutes })}
                </fieldset>
              ))}
            </div>
            <div className="row">{box('climb_min', t('planner.pace.climb'), { unit: minutes })}</div>
          </Box>

          <Box id="planner-day" title={t('planner.day.title')} lede={t('planner.day.lede')}>
            <div className="row">
              {box('day_start', t('planner.day.start'), { type: 'time' })}
              {box('day_end', t('planner.day.end'), { type: 'time' })}
            </div>
          </Box>

          <Box id="planner-free" title={t('planner.free.title')} lede={t('planner.free.lede')}>
            <div className="row">
              {box('after_stop_min', t('planner.free.afterStop'), { unit: minutes })}
              {box('between_bookings_min', t('planner.free.betweenBookings'), { unit: minutes })}
            </div>
          </Box>

          <Box id="planner-at" title={t('planner.at.title')} lede={t('planner.at.lede')}>
            <div className="row">
              {box('site_min', t('planner.at.site'), { unit: minutes })}
              {box('viewpoint_min', t('planner.at.viewpoint'), { unit: minutes })}
            </div>
          </Box>

          <Box id="planner-meals" title={t('planner.meals.title')} lede={t('planner.meals.lede')}>
            {MEALS.map((meal) => (
              <fieldset key={meal} className="planner-meal">
                <legend>{t(`planner.meals.${meal}`)}</legend>
                <div className="row">
                  {box(`${meal}.min`, t('planner.meals.length'), { unit: minutes })}
                  {box(`${meal}.from`, t('planner.meals.from'), { type: 'time' })}
                  {box(`${meal}.to`, t('planner.meals.to'), { type: 'time' })}
                </div>
              </fieldset>
            ))}
          </Box>

          <Box id="planner-ticket" title={t('planner.ticket.title')} lede={t('planner.ticket.lede')}>
            {box('ticket_url', t('planner.ticket.url'), { type: 'url', hint: t('planner.ticket.hint') })}
          </Box>

          {/* Kept in sight at the bottom of the screen while the form scrolls, as in the content editor. */}
          <div className="save-bar planner-save">
            {(saved || error !== null || pack !== null) && (
              <div className="planner-status">
                {saved && <Notice kind="success">{t('planner.saved')}</Notice>}
                {error !== null &&
                  (boxesToFix > 0 ? (
                    <Notice kind="error">{t('planner.fix', { count: boxesToFix })}</Notice>
                  ) : (
                    <ErrorNotice error={error} />
                  ))}
                <PackResultNotice result={pack} />
              </div>
            )}
            <button type="submit" className="primary" disabled={busy || !changed}>
              {busy ? t('edit.saving') : t('edit.save')}
            </button>
            <button
              type="button"
              className="ghost"
              disabled={busy || JSON.stringify(form) === JSON.stringify(formOf(TRIP_PLANNER_DEFAULTS))}
              onClick={() => {
                setSaved(false);
                setPack(null);
                setForm(formOf(TRIP_PLANNER_DEFAULTS));
              }}
            >
              {t('planner.startingAgain')}
            </button>
            {changed && !busy && <span className="muted">{t('edit.unsaved')}</span>}
          </div>
        </form>
      )}

      {view && (
        <Box id="planner-left-out" title={t('planner.leftOut.title')} lede={t('planner.leftOut.lede')}>
          {view.left_out.length === 0 ? (
            <p className="muted">{t('planner.leftOut.none')}</p>
          ) : (
            <ul className="planner-left-out">
              {view.left_out.map((listing) => (
                <li key={listing.id}>
                  {activities ? (
                    <a href={`#${recordPath(activities, listing.id)}`}>{listing.name || t('list.untitled')}</a>
                  ) : (
                    listing.name || t('list.untitled')
                  )}
                  <span className="muted"> · {listing.provider ?? t('planner.leftOut.petraCity')}</span>
                </li>
              ))}
            </ul>
          )}
        </Box>
      )}
    </>
  );
}
