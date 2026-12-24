// Small building blocks shared by the dashboard's screens.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from './i18n.ts';
import { ApiError } from './api.ts';

export type Theme = 'dark' | 'light';
const THEME_KEY = 'petra-city-dashboard-theme';

function readSavedTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

/** Dark by default; the choice is remembered on this computer. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(readSavedTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Storage may be blocked; the theme still applies for this visit.
    }
  }, [theme]);
  return [theme, () => setTheme(theme === 'dark' ? 'light' : 'dark')];
}

/** The theme in use, for parts that draw their own colours (the map). App.tsx provides it. */
export const ThemeContext = createContext<Theme>('dark');
export const useCurrentTheme = () => useContext(ThemeContext);

export function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" className="ghost" onClick={onToggle}>
      {theme === 'dark' ? t('app.themeLight') : t('app.themeDark')}
    </button>
  );
}

/** A form error: the API's message for the code, or a general one. */
export function errorMessage(error: unknown): string {
  const code = error instanceof ApiError ? error.code : 'unknown';
  return i18n.t(`errors.${code}`, { defaultValue: i18n.t('errors.unknown') });
}

/** The words for a field message code (from the API or a publish check). */
export const fieldMessage = (code: string): string => i18n.t(`fields.${code}`, { defaultValue: code });

/** The label of the field a problem belongs to ("name.en" → "Name"), or null when it has no label to show. */
/** A route's parts, by the words of the dashboard's route boxes (Stage H). */
const ROUTE_PARTS: Readonly<Record<string, string>> = {
  from: 'transport.from',
  to: 'transport.to',
  car_fils: 'transport.carLabel',
  seat_fils: 'transport.seatLabel',
  minutes: 'transport.minutesLabel',
  meeting: 'transport.meeting',
  dropoff: 'transport.dropoff',
};

export function fieldLabel(path: string): string | null {
  // A tour's or a Things To Do listing's answers (Stages F3, F4): "The tour", or its stop ("The tour, stop 2").
  const answers = /^details\.(tour|experience)(?:\.stops\.(\d+))?/.exec(path);
  if (answers) {
    const set = answers[1] === 'experience' ? 'experience' : 'tour';
    return answers[2] === undefined
      ? i18n.t(`${set}.label`)
      : i18n.t(`${set}.stopLabel`, { n: Number(answers[2]) + 1 });
  }
  // A place to stay's answers (Stage F8): "The stay", its room types as a whole ("Room types", a booked one kept,
  // Stage F9), or one room type ("Room type 2").
  const stay = /^details\.stay(\.rooms)?(?:\.(\d+))?/.exec(path);
  if (stay) {
    if (stay[2] !== undefined) return i18n.t('stay.roomNumber', { n: Number(stay[2]) + 1 });
    return stay[1] ? i18n.t('stay.rooms') : i18n.t('stay.label');
  }
  // A restaurant's answers (Stage F10): "The restaurant", its menu as a whole ("Menu"), a section ("Menu, section 2")
  // or a dish ("Menu, section 2, dish 3").
  const restaurant = /^details\.restaurant(\.menu)?(?:\.(\d+))?(?:\.dishes\.(\d+))?/.exec(path);
  if (restaurant) {
    if (restaurant[3] !== undefined) {
      return i18n.t('restaurant.dishLabel', { section: Number(restaurant[2]) + 1, n: Number(restaurant[3]) + 1 });
    }
    if (restaurant[2] !== undefined) return i18n.t('restaurant.sectionLabel', { n: Number(restaurant[2]) + 1 });
    return restaurant[1] ? i18n.t('restaurant.menu') : i18n.t('restaurant.label');
  }
  // The new Driver's answers (Stage H): a route's part ("Route 2 · Meeting point"), a route, or the rides and the car.
  const ride = /^details\.transport\.routes\.(\d+)(?:\.([a-z_]+))?/.exec(path);
  if (ride) {
    const n = Number(ride[1]) + 1;
    const part = ride[2] ? ROUTE_PARTS[ride[2]] : undefined;
    return part ? i18n.t('transport.routeField', { n, field: i18n.t(part) }) : i18n.t('transport.routeNumber', { n });
  }
  const answer =
    /^details\.transport\.(private_rides|shared_rides|routes|passengers|large_bags|small_bags|features)$/.exec(path);
  if (answer) return i18n.t(`field.${answer[1]}`);
  // A listing's second or third version (Stage F5): "Version 2".
  const version = /^versions\.(\d+)/.exec(path);
  if (version) return i18n.t('versions.number', { n: Number(version[1]) + 2 });
  const key = path.split('.')[0] ?? path;
  if (key === 'lng' || key === 'lat') return i18n.t('edit.location');
  return i18n.exists(`field.${key}`) ? i18n.t(`field.${key}`) : null;
}

export interface Reason {
  readonly key: string;
  readonly label: string | null;
  readonly text: string;
}

/** Why something was refused: the API's publish problems and field problems, each once. */
export function reasonsOf(error: unknown): Reason[] {
  if (!(error instanceof ApiError)) return [];
  const seen = new Set<string>();
  const reasons: Reason[] = [];
  for (const problem of [...error.problems, ...error.fields]) {
    const key = `${problem.field}:${problem.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    reasons.push({ key, label: fieldLabel(problem.field), text: fieldMessage(problem.message) });
  }
  return reasons;
}

/** Refusals that are followed by their reasons ("Not published, for these reasons:"). */
const REFUSALS_WITH_REASONS = new Set(['invalid_request', 'publish_blocked', 'point_in_use']);

/**
 * An error as every screen shows it: what happened, then each reason as "Field: reason", so the person always knows
 * why and what to change. `children` adds a button such as Reload.
 */
export function ErrorNotice({ error, children }: { error: unknown; children?: ReactNode }) {
  const reasons = reasonsOf(error);
  const code = error instanceof ApiError ? error.code : 'unknown';
  // A refusal whose reasons did not come with it is worded on its own.
  const headline =
    reasons.length === 0 && REFUSALS_WITH_REASONS.has(code) ? i18n.t(`errors.${code}_plain`) : errorMessage(error);
  return (
    <Notice kind="error">
      <p>{headline}</p>
      {reasons.length > 0 && (
        <ul className="problems">
          {reasons.map((reason) => (
            <li key={reason.key}>
              {reason.label && <strong>{reason.label}: </strong>}
              {reason.text}
            </li>
          ))}
        </ul>
      )}
      {children}
    </Notice>
  );
}

/** The message code for one field (or anything inside it, like "name.en"), from the API's field problems. */
export function fieldCode(error: unknown, field: string): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  return error.fields.find((f) => f.field === field || f.field.startsWith(`${field}.`))?.message;
}

/** The message for one field (or anything inside it, like "name.en"), from the API's field problems. */
export function fieldError(error: unknown, field: string): string | undefined {
  const code = fieldCode(error, field);
  return code === undefined ? undefined : fieldMessage(code);
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
}

/** A moment's date without its time ("Nov 11, 2026"): a category's cards (E3). */
export function formatDateOnly(iso: string): string {
  return new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(new Date(iso));
}

/** A calendar date (YYYY-MM-DD) in words, without moving it across time zones. */
export function formatDay(day: string): string {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  return new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

interface Labels {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly error?: string;
}

/** The label, hint and error around a form control, linked for screen readers. */
function Labelled({ id, label, hint, error, children }: Labels & { children: (describedBy?: string) => ReactNode }) {
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ');
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(described || undefined)}
      {hint && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

/** A tick box with its label beside it, an optional hint and an error. */
export function CheckField({
  id,
  label,
  hint,
  error,
  checked,
  onChange,
}: Labels & { readonly checked: boolean; readonly onChange: (checked: boolean) => void }) {
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ');
  return (
    <div className="field">
      <label className="day-check" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={described || undefined}
        />
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

type FieldProps = Labels & InputHTMLAttributes<HTMLInputElement>;

/** A labelled input with an optional hint and error. */
export function Field({ id, label, hint, error, ...input }: FieldProps) {
  return (
    <Labelled id={id} label={label} hint={hint} error={error}>
      {(described) => <input id={id} aria-invalid={error ? true : undefined} aria-describedby={described} {...input} />}
    </Labelled>
  );
}

type TextAreaProps = Labels & TextareaHTMLAttributes<HTMLTextAreaElement>;

export function TextAreaField({ id, label, hint, error, ...textarea }: TextAreaProps) {
  return (
    <Labelled id={id} label={label} hint={hint} error={error}>
      {(described) => (
        <textarea id={id} aria-invalid={error ? true : undefined} aria-describedby={described} {...textarea} />
      )}
    </Labelled>
  );
}

type SelectProps = Labels &
  SelectHTMLAttributes<HTMLSelectElement> & {
    readonly options: readonly { readonly value: string; readonly label: string }[];
  };

export function SelectField({ id, label, hint, error, options, ...select }: SelectProps) {
  return (
    <Labelled id={id} label={label} hint={hint} error={error}>
      {(described) => (
        <select id={id} aria-invalid={error ? true : undefined} aria-describedby={described} {...select}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Labelled>
  );
}

/** error: ember (refusals, strong warnings); warning: sand (a first warning); success: sand. */
export function Notice({ kind, children }: { kind: 'error' | 'warning' | 'success'; children: ReactNode }) {
  return (
    <div className={`notice ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

/** A record's status as a coloured label. */
export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return <span className={`badge status-${status}`}>{t(`options.status.${status}`)}</span>;
}

/**
 * A room type's, a vehicle's or a version's Remove (Stages F5, F7, F8) asks once more before the row leaves the form,
 * as the app does (F8 try-out, 2026-11-26): nothing is lost until Save, but one click no longer drops a filled-in row.
 * Focus moves to "Keep it", the safe answer.
 */
export function RemoveAsk({ label, question, onRemove }: { label: string; question: string; onRemove: () => void }) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  const remove = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);
  useEffect(() => {
    if (asking) {
      asked.current = true;
      keep.current?.focus();
    } else if (asked.current) {
      // Back from "Keep it": focus returns to the Remove it came from.
      remove.current?.focus();
    }
  }, [asking]);
  return (
    <div className="actions wrap remove-ask">
      {asking ? (
        <>
          <p className="remove-question" role="status">
            {question}
          </p>
          <button
            type="button"
            className="danger"
            onClick={() => {
              setAsking(false);
              onRemove();
            }}
          >
            {t('edit.removeYes')}
          </button>
          <button ref={keep} type="button" className="ghost" onClick={() => setAsking(false)}>
            {t('edit.removeNo')}
          </button>
        </>
      ) : (
        <button ref={remove} type="button" className="ghost" onClick={() => setAsking(true)}>
          {label}
        </button>
      )}
    </div>
  );
}
