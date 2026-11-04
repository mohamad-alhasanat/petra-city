import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { Source } from '@petra-city/shared';
import { SOURCE_TYPES } from '@petra-city/shared';
import { ApiError, api, post } from '../api.ts';
import { go } from '../router.ts';
import { Field, Notice, SelectField, TextAreaField, errorMessage, fieldError, formatDay } from '../ui.tsx';

/** Every source, highest priority type first (docs/DATA_SOURCES.md). */
export function SourceList() {
  const { t } = useTranslation();
  const [sources, setSources] = useState<Source[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    api<{ sources: Source[] }>('/sources').then((res) => setSources(res.sources), setError);
  }, []);

  const sorted = useMemo(
    () =>
      [...(sources ?? [])].sort(
        (a, b) => SOURCE_TYPES.indexOf(a.type) - SOURCE_TYPES.indexOf(b.type) || a.name.localeCompare(b.name),
      ),
    [sources],
  );

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{t('sources.eyebrow')}</p>
          <h1>{t('sources.title')}</h1>
          <p className="lede">{t('sources.lede')}</p>
        </div>
        <a className="primary button-link" href="#/sources/new">
          {t('sources.new')}
        </a>
      </div>
      {error !== null && <Notice kind="error">{errorMessage(error)}</Notice>}
      {!sources && error === null && <p className="muted">{t('app.loading')}</p>}
      {sources?.length === 0 && (
        <section className="card empty">
          <p>{t('sources.empty')}</p>
        </section>
      )}
      {sorted.length > 0 && (
        <div className="records sources" role="table" aria-label={t('sources.title')}>
          <div className="records-head" role="row">
            <span role="columnheader">{t('list.name')}</span>
            <span role="columnheader">{t('field.type')}</span>
            <span role="columnheader">{t('field.terms_reviewed_at')}</span>
          </div>
          {sorted.map((source) => (
            <a key={source.id} className="records-row" role="row" href={`#/sources/${source.id}`}>
              <span role="cell" className="records-title">
                {source.name}
              </span>
              <span role="cell">{t(`options.source_type.${source.type}`)}</span>
              <span role="cell" className="muted">
                {source.terms_reviewed_at ? formatDay(source.terms_reviewed_at) : '—'}
              </span>
            </a>
          ))}
        </div>
      )}
    </>
  );
}

const EMPTY = { name: '', type: '', url: '', terms_reviewed_at: '', notes: '' };
type SourceForm = typeof EMPTY;

const formOf = (source: Source): SourceForm => ({
  name: source.name,
  type: source.type,
  url: source.url ?? '',
  terms_reviewed_at: source.terms_reviewed_at ?? '',
  notes: source.notes ?? '',
});

/** Add or edit one source. */
export function SourceEdit({ id }: { id: string }) {
  const { t } = useTranslation();
  const isNew = id === 'new';
  const [source, setSource] = useState<Source | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [initial, setInitial] = useState<SourceForm>(EMPTY);
  const [form, setForm] = useState<SourceForm>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const created = useRef<string | null>(null);

  useEffect(() => {
    if (created.current === id) {
      created.current = null;
      return;
    }
    setLoadError(null);
    setSaved(false);
    if (isNew) {
      setSource(null);
      setInitial(EMPTY);
      setForm(EMPTY);
      return;
    }
    let active = true;
    api<{ source: Source }>(`/sources/${id}`).then(
      (res) => {
        if (!active) return;
        setSource(res.source);
        setInitial(formOf(res.source));
        setForm(formOf(res.source));
      },
      (e: unknown) => active && setLoadError(e),
    );
    return () => {
      active = false;
    };
  }, [id, isNew]);

  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const set = (key: keyof SourceForm) => (e: { target: { value: string } }) => {
    setSaved(false);
    setForm({ ...form, [key]: e.target.value });
  };

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = { ...form, type: form.type || null };
      const res = isNew
        ? await post<{ source: Source }>('/sources', { data })
        : await post<{ source: Source }>(`/sources/${id}`, { updated_at: source?.updated_at, data });
      setSource(res.source);
      setInitial(formOf(res.source));
      setForm(formOf(res.source));
      setSaved(true);
      if (isNew) {
        created.current = res.source.id;
        go(`/sources/${res.source.id}`, { replace: true });
      }
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const back = (
    <a className="back" href="#/sources">
      ← {t('sources.title')}
    </a>
  );
  if (loadError !== null) {
    return (
      <>
        {back}
        <Notice kind="error">{errorMessage(loadError)}</Notice>
      </>
    );
  }
  if (!isNew && !source) return <p className="muted">{t('app.loading')}</p>;
  const conflict = error instanceof ApiError && error.code === 'revision_conflict';

  return (
    <>
      {back}
      <h1>{isNew ? t('sources.new') : initial.name}</h1>
      {saved && <Notice kind="success">{t('edit.saved')}</Notice>}
      {error !== null && (
        <Notice kind="error">
          <p>{errorMessage(error)}</p>
          {conflict && (
            <button type="button" className="ghost on-notice" onClick={() => window.location.reload()}>
              {t('edit.reload')}
            </button>
          )}
        </Notice>
      )}
      <form onSubmit={save} noValidate>
        <fieldset className="card" disabled={busy}>
          <legend className="card-title">{t('edit.details')}</legend>
          <Field
            id="name"
            label={`${t('field.name')} ${t('edit.required')}`}
            hint={t('sources.nameHint')}
            value={form.name}
            onChange={set('name')}
            error={fieldError(error, 'name')}
          />
          <SelectField
            id="type"
            label={t('field.type')}
            hint={t('sources.typeHint')}
            value={form.type}
            onChange={set('type')}
            error={fieldError(error, 'type')}
            options={[
              { value: '', label: t('edit.choose') },
              ...SOURCE_TYPES.map((type) => ({ value: type, label: t(`options.source_type.${type}`) })),
            ]}
          />
          <Field
            id="url"
            label={t('field.url')}
            type="url"
            inputMode="url"
            placeholder="https://"
            value={form.url}
            onChange={set('url')}
            error={fieldError(error, 'url')}
          />
          <Field
            id="terms_reviewed_at"
            label={t('field.terms_reviewed_at')}
            hint={t('sources.termsHint')}
            type="date"
            value={form.terms_reviewed_at}
            onChange={set('terms_reviewed_at')}
            error={fieldError(error, 'terms_reviewed_at')}
          />
          <TextAreaField
            id="notes"
            label={t('field.notes')}
            rows={4}
            value={form.notes}
            onChange={set('notes')}
            error={fieldError(error, 'notes')}
          />
        </fieldset>
        <div className="save-bar">
          <button type="submit" className="primary" disabled={busy || (!isNew && !dirty)}>
            {busy ? t('edit.saving') : isNew ? t('edit.create') : t('edit.save')}
          </button>
          {dirty && !isNew && <span className="muted">{t('edit.unsaved')}</span>}
        </div>
      </form>
    </>
  );
}
