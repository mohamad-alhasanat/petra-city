import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { ContentAction, ContentDetail, FieldProblem, PackResult, Source, Trail, User } from '@petra-city/shared';
import { CONFIDENCE_VALUES, CONTENT_TYPES, can } from '@petra-city/shared';
import { ApiError, api, post } from '../../api.ts';
import type { Page, PageTab, Preset, Section } from '../../router.ts';
import { go, listPath, pageOf, recordPath } from '../../router.ts';
import {
  CheckField,
  ErrorNotice,
  Field,
  Notice,
  SelectField,
  StatusBadge,
  TextAreaField,
  fieldError,
  fieldLabel,
  fieldMessage,
  formatDate,
} from '../../ui.tsx';
import type { FieldSpec, FormValues } from './fields.ts';
import { FIELDS, dataFromForm, formFromRecord } from './fields.ts';
import { PackResultNotice } from '../PackNotices.tsx';
import { PreviewSection } from '../../preview/PreviewSection.tsx';
import { StaleNote } from './StaleNote.tsx';
import { LocationSection } from './LocationSection.tsx';
import { MediaSection } from './MediaSection.tsx';
import { RouteSection } from './RouteSection.tsx';
import { ExperienceSelect, HoursEditor, PlaceSelect, RecurrenceEditor, ScopeEditor } from './StructuredFields.tsx';
import { TrailPlaces } from './TrailPlaces.tsx';

type Detail = ContentDetail;

/** Actions that ask once more before they happen: archiving (out of the app) and sending back (with a note). */
const ASKS_FIRST: readonly ContentAction[] = ['archive', 'send_back'];

/** A new record's form: empty, with the category or type of the page it was added on (Q74: Add on Restaurants). */
function blankForm(type: Section['type'], preset: Preset | null): FormValues {
  const form = formFromRecord(type, null);
  if (preset) form[preset.field] = preset.value;
  return form;
}

/**
 * Create or edit one record: its fields, "Source and verification", and the status workflow. `onPage` tells the menu
 * which page lists the record (a place's category decides it).
 */
export function ContentEdit({
  section,
  id,
  me,
  preset,
  onPage,
}: {
  section: Section;
  id: string;
  me: User;
  preset: Preset | null;
  onPage: (page: Page | null) => void;
}) {
  const { t } = useTranslation();
  const type = section.type;
  const isNew = id === 'new';
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [initial, setInitial] = useState<FormValues>(() => blankForm(type, preset));
  const [values, setValues] = useState<FormValues>(initial);
  const [sources, setSources] = useState<Source[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState<string | null>(null);
  /** What happened to the app's content after the last publish or archive (task 1.7). */
  const [packResult, setPackResult] = useState<PackResult | null>(null);
  const [asking, setAsking] = useState<ContentAction | null>(null);
  const [note, setNote] = useState('');
  /** The record just created here: its new address needs no reload. */
  const created = useRef<string | null>(null);

  const show = useCallback(
    (next: Detail) => {
      const form = formFromRecord(type, next.record as unknown as Record<string, unknown>);
      setDetail(next);
      setInitial(form);
      setValues(form);
    },
    [type],
  );

  /**
   * After a change to the trail's segments, points or linked places: its totals and status are loaded again. The form is
   * left as it is (those changes touch no form field and keep the trail's revision), so unsaved typing is not lost.
   */
  const refresh = useCallback(() => {
    api<Detail>(`/content/${type}/${id}`).then(setDetail, setError);
  }, [type, id]);

  useEffect(() => {
    if (created.current === id) {
      created.current = null;
      return;
    }
    let active = true;
    setLoadError(null);
    setError(null);
    setSaved(null);
    if (isNew) {
      const empty = blankForm(type, preset);
      setDetail(null);
      setInitial(empty);
      setValues(empty);
    } else {
      setDetail(null);
      api<Detail>(`/content/${type}/${id}`).then(
        (found) => active && show(found),
        (e: unknown) => active && setLoadError(e),
      );
    }
    return () => {
      active = false;
    };
  }, [type, id, isNew, show, preset]);

  const loadSources = useCallback(() => {
    api<{ sources: Source[] }>('/sources').then(
      (res) => setSources(res.sources),
      () => setSources([]),
    );
  }, []);
  useEffect(loadSources, [loadSources]);

  const dirty = JSON.stringify(values) !== JSON.stringify(initial);
  // Closing or reloading the tab with unsaved changes asks first (the browser's own question).
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const editable = isNew || (detail?.editable ?? false);
  const record = (detail?.record ?? null) as Record<string, unknown> | null;
  // The page that lists the saved record (or, for a new one, the page it was added on).
  const where = pageOf(section, record ?? (preset ? { [preset.field]: preset.value } : {}));
  const wherePage = where?.page ?? null;
  useEffect(() => onPage(wherePage), [onPage, wherePage]);
  const set = (key: string) => (e: { target: { value: string } }) => {
    setSaved(null);
    setValues((v) => ({ ...v, [key]: e.target.value }));
  };

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const data = dataFromForm(type, values, record);
      if (isNew) {
        const made = await post<Detail>(`/content/${type}`, { data });
        show(made);
        created.current = made.record.id;
        go(recordPath(section, made.record.id), { replace: true });
      } else if (detail) {
        show(await post<Detail>(`/content/${type}/${id}`, { revision: detail.record.revision, data }));
      }
      setSaved(t('edit.saved'));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function act(action: ContentAction) {
    if (!detail) return;
    setBusy(true);
    setError(null);
    setSaved(null);
    setPackResult(null);
    try {
      const next = await post<Detail & { pack?: PackResult | null }>(`/content/${type}/${id}/${action}`, {
        revision: detail.record.revision,
        ...(action === 'send_back' && note.trim() ? { note } : {}),
      });
      show(next);
      setAsking(null);
      setNote('');
      setSaved(t(`edit.done.${action}`));
      setPackResult(next.pack ?? null);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  if (loadError !== null) {
    return (
      <>
        <BackLink where={where} />
        <ErrorNotice error={loadError} />
      </>
    );
  }
  if (!isNew && !detail) return <p className="muted">{t('app.loading')}</p>;

  const title = isNew
    ? where
      ? t(`pages.${where.page.slug}.tabs.${where.tab.slug}.new`)
      : t(`sections.${section.slug}.new`)
    : String(initial[CONTENT_TYPES[type].title] || t('list.untitled'));
  const conflict = error instanceof ApiError && error.code === 'revision_conflict';

  return (
    <>
      <BackLink where={where} />
      <h1>{title}</h1>

      {detail && (
        <StatusPanel
          detail={detail}
          dirty={dirty}
          busy={busy}
          asking={asking}
          note={note}
          onNote={setNote}
          onAsk={setAsking}
          onAct={act}
        />
      )}

      {saved && <Notice kind="success">{saved}</Notice>}
      <PackResultNotice result={packResult} />
      {detail && <StaleNote type={type} record={detail.record as unknown as Record<string, unknown>} />}

      {(type === 'places' || type === 'trails') && detail && (
        <PreviewSection type={type} id={detail.record.id} revision={detail.record.revision} />
      )}
      {error !== null && (
        <ErrorNotice error={error}>
          {conflict && (
            <button type="button" className="ghost on-notice" onClick={() => window.location.reload()}>
              {t('edit.reload')}
            </button>
          )}
        </ErrorNotice>
      )}

      <form onSubmit={save} noValidate>
        <fieldset className="card" disabled={!editable || busy}>
          <legend className="card-title">{t('edit.details')}</legend>
          {type === 'trails' && <p className="hint block">{t('edit.trailNote')}</p>}
          {type === 'alerts' && <p className="hint block">{t('edit.alertNote')}</p>}
          {type === 'offers' && <p className="hint block">{t('edit.offerNote')}</p>}
          {FIELDS[type].map((spec) => (
            <FormField
              key={spec.key}
              spec={spec}
              value={values[spec.key] ?? ''}
              onChange={set(spec.key)}
              error={error}
            />
          ))}
        </fieldset>

        {CONTENT_TYPES[type].location && (
          <LocationSection
            lng={values.lng ?? ''}
            lat={values.lat ?? ''}
            editable={editable}
            busy={busy}
            error={error}
            onChange={(lng, lat) => {
              setSaved(null);
              setValues((v) => ({ ...v, lng, lat }));
            }}
          />
        )}

        <fieldset className="card" disabled={!editable || busy}>
          <legend className="card-title">{t('edit.provenance')}</legend>
          <p className="hint block">{t('edit.provenanceHint')}</p>
          <SelectField
            id="source_id"
            label={t('field.source_id')}
            value={values.source_id ?? ''}
            onChange={set('source_id')}
            error={fieldError(error, 'source_id')}
            options={[
              { value: '', label: sources ? t('edit.noSource') : t('app.loading') },
              ...(sources ?? []).map((s) => ({
                value: s.id,
                label: `${s.name} · ${t(`options.source_type.${s.type}`)}`,
              })),
            ]}
          />
          <p className="inline-links">
            <a href="#/sources/new" target="_blank" rel="noopener">
              {t('edit.addSource')}
            </a>
            <button type="button" className="text-button" onClick={loadSources}>
              {t('edit.refreshSources')}
            </button>
          </p>
          <Field
            id="source_url"
            label={t('field.source_url')}
            hint={t('fieldHint.source_url')}
            type="url"
            inputMode="url"
            placeholder="https://"
            value={values.source_url ?? ''}
            onChange={set('source_url')}
            error={fieldError(error, 'source_url')}
          />
          <div className="row">
            <Field
              id="verified_by"
              label={t('field.verified_by')}
              hint={t('fieldHint.verified_by')}
              value={values.verified_by ?? ''}
              onChange={set('verified_by')}
              error={fieldError(error, 'verified_by')}
            />
            <Field
              id="last_verified"
              label={t('field.last_verified')}
              type="date"
              value={values.last_verified ?? ''}
              onChange={set('last_verified')}
              error={fieldError(error, 'last_verified')}
            />
          </div>
          <SelectField
            id="confidence"
            label={t('field.confidence')}
            hint={t('fieldHint.confidence')}
            value={values.confidence ?? 'needs_check'}
            onChange={set('confidence')}
            error={fieldError(error, 'confidence')}
            options={CONFIDENCE_VALUES.map((value) => ({ value, label: t(`options.confidence.${value}`) }))}
          />
        </fieldset>

        {editable && (
          <div className="save-bar">
            <button type="submit" className="primary" disabled={busy || (!isNew && !dirty)}>
              {busy ? t('edit.saving') : isNew ? t('edit.create') : t('edit.save')}
            </button>
            {dirty && !isNew && <span className="muted">{t('edit.unsaved')}</span>}
          </div>
        )}
      </form>

      {type === 'places' && detail && (
        <MediaSection placeId={detail.record.id} editable={detail.editable} onChanged={refresh} />
      )}

      {type === 'trails' &&
        (detail ? (
          <>
            <RouteSection
              trail={detail.record as Trail}
              editable={detail.editable}
              canClose={can(me.role, 'segment.close')}
              dirty={dirty}
              onSaved={show}
              onTrailChanged={refresh}
            />
            <TrailPlaces trailId={detail.record.id} editable={detail.editable} onChanged={refresh} />
          </>
        ) : (
          <section className="card">
            <h2 className="card-title">{t('route.title')}</h2>
            <p className="hint">{t('route.createFirst')}</p>
          </section>
        ))}

      {detail && (
        <p className="meta muted">
          {t('edit.meta', {
            created: detail.created_by_name ?? '—',
            createdAt: formatDate(detail.record.created_at),
            updated: detail.updated_by_name ?? '—',
            updatedAt: formatDate(detail.record.updated_at),
            revision: detail.record.revision,
          })}
          {detail.record.published_at && ` ${t('edit.publishedAt', { date: formatDate(detail.record.published_at) })}`}
          {me.role === 'editor' && detail.actions.length === 0 && ` ${t('edit.editorNoActions')}`}
        </p>
      )}
    </>
  );
}

/** Back to the page that lists the record (Home when no page does, such as a new service with no type yet). */
function BackLink({ where }: { where: { page: Page; tab: PageTab } | null }) {
  const { t } = useTranslation();
  return (
    <a className="back" href={where ? `#${listPath(where.page, where.tab)}` : '#/'}>
      ← {where ? t(`pages.${where.page.slug}.title`) : t('nav.home')}
    </a>
  );
}

function FormField({
  spec,
  value,
  onChange,
  error,
}: {
  spec: FieldSpec;
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  error: unknown;
}) {
  const { t } = useTranslation();
  const required =
    ((spec.kind === 'text' || spec.kind === 'date') && spec.required) || (spec.kind === 'choice' && !spec.optional);
  const words = (spec.kind === 'place' && spec.label) || spec.key;
  const label = t(`field.${words}`) + (required ? ` ${t('edit.required')}` : '');
  const hint = t(`fieldHint.${words}`, { defaultValue: '' }) || undefined;
  const common = { id: spec.key, label, hint, value, onChange, error: fieldError(error, spec.key) };
  switch (spec.kind) {
    case 'text':
      return spec.lines ? <TextAreaField {...common} rows={spec.lines} /> : <Field {...common} />;
    case 'plain':
      return <Field {...common} />;
    case 'url':
      return <Field {...common} type="url" inputMode="url" placeholder="https://" />;
    case 'number':
      return <Field {...common} inputMode="numeric" />;
    case 'datetime':
      return <Field {...common} type="datetime-local" hint={hint ?? t('edit.localTime')} />;
    case 'date':
      return <Field {...common} type="date" />;
    case 'yesno':
      return (
        <SelectField
          {...common}
          options={[
            { value: '', label: t('edit.unknown') },
            { value: 'yes', label: t('edit.yes') },
            { value: 'no', label: t('edit.no') },
          ]}
        />
      );
    case 'check':
      return (
        <CheckField
          {...common}
          checked={value === 'yes'}
          onChange={(checked) => onChange({ target: { value: checked ? 'yes' : 'no' } })}
        />
      );
    case 'place':
      return <PlaceSelect {...common} categories={spec.categories} />;
    case 'experience':
      return <ExperienceSelect {...common} />;
    case 'hours':
      return <HoursEditor {...common} />;
    case 'recurrence':
      return <RecurrenceEditor {...common} />;
    case 'scope':
      return <ScopeEditor {...common} />;
    case 'choice':
      return (
        <SelectField
          {...common}
          options={[
            { value: '', label: spec.optional ? t('edit.notSet') : t('edit.choose') },
            ...spec.options.map((option) => ({ value: option, label: t(`options.${spec.group}.${option}`) })),
          ]}
        />
      );
  }
}

/** What stops publishing, as "Field: what to do". A missing location is reported on longitude. */
function ProblemList({ problems }: { problems: readonly FieldProblem[] }) {
  return (
    <ul className="problems">
      {problems.map((p) => {
        const label = fieldLabel(p.field);
        return (
          <li key={`${p.field}:${p.message}`}>
            {label && <strong>{label}: </strong>}
            {fieldMessage(p.message)}
          </li>
        );
      })}
    </ul>
  );
}

/** Where the record stands, what the app shows, and the status actions the person may take now. */
function StatusPanel({
  detail,
  dirty,
  busy,
  asking,
  note,
  onNote,
  onAsk,
  onAct,
}: {
  detail: Detail;
  dirty: boolean;
  busy: boolean;
  asking: ContentAction | null;
  note: string;
  onNote: (note: string) => void;
  onAsk: (action: ContentAction | null) => void;
  onAct: (action: ContentAction) => void;
}) {
  const { t } = useTranslation();
  const { status } = detail.record;
  const explain = detail.live && status !== 'published' ? `${status}Live` : status;
  const showChecklist = (status === 'draft' || status === 'in_review') && detail.problems.length > 0;

  return (
    <section className="card status-panel" aria-live="polite">
      <div className="status-line">
        <StatusBadge status={status} />
        <span>{t(`edit.status.${explain}`)}</span>
      </div>

      {showChecklist && (
        <div className="checklist">
          <p className="hint">{t('edit.beforePublishing')}</p>
          <ProblemList problems={detail.problems} />
        </div>
      )}

      {detail.actions.length > 0 && (
        <div className="actions wrap">
          {asking ? (
            <div className="ask">
              {asking === 'send_back' && (
                <TextAreaField
                  id="send-back-note"
                  label={t('edit.noteLabel')}
                  hint={t('edit.noteHint')}
                  rows={3}
                  value={note}
                  onChange={(e) => onNote(e.target.value)}
                />
              )}
              {asking === 'archive' && <p>{t('edit.archiveQuestion')}</p>}
              <div className="actions">
                <button type="button" className="ghost strong" disabled={busy} onClick={() => onAct(asking)}>
                  {t(`edit.action.${asking}`)}
                </button>
                <button type="button" className="ghost" disabled={busy} onClick={() => onAsk(null)}>
                  {t('edit.cancel')}
                </button>
              </div>
            </div>
          ) : (
            detail.actions.map((action) => (
              <button
                key={action}
                type="button"
                className="ghost strong"
                disabled={busy || dirty}
                onClick={() => (ASKS_FIRST.includes(action) ? onAsk(action) : onAct(action))}
              >
                {t(`edit.action.${action}`)}
              </button>
            ))
          )}
          {dirty && !asking && <span className="muted">{t('edit.saveFirst')}</span>}
        </div>
      )}
    </section>
  );
}
