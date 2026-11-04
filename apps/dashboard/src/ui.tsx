// Small building blocks shared by the dashboard's screens.
import { createContext, useContext, useEffect, useState } from 'react';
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

/** The message for one field (or anything inside it, like "name.en"), from the API's field problems. */
export function fieldError(error: unknown, field: string): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const problem = error.fields.find((f) => f.field === field || f.field.startsWith(`${field}.`));
  return problem ? fieldMessage(problem.message) : undefined;
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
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

export function Notice({ kind, children }: { kind: 'error' | 'success'; children: ReactNode }) {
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
