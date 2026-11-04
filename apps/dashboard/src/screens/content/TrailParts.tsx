// Describing a trail's segments and points (task 1.5b), opened by clicking them on the route map.
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { CONFIDENCE_VALUES, DIFFICULTIES, NODE_TYPES, SHADE_LEVELS } from '@petra-city/shared';
import type { PackResult, Source, TrailEdge, TrailNode, TrailPartDetail } from '@petra-city/shared';
import { api, post } from '../../api.ts';
import type { Part } from '../../map/RouteMap.tsx';
import { ErrorNotice, Field, Notice, SelectField, TextAreaField, fieldError, formatDate } from '../../ui.tsx';
import { uploadPhoto } from '../../media/convert.ts';
import { PackResultNotice } from '../PackNotices.tsx';
import type { PartValues } from './parts.ts';
import { edgeData, edgeForm, nodeData, nodeForm } from './parts.ts';

type Detail = TrailPartDetail<TrailEdge> | TrailPartDetail<TrailNode>;

const options = (values: readonly string[], group: string, t: TFunction, empty?: string) => [
  ...(empty !== undefined ? [{ value: '', label: empty }] : []),
  ...values.map((value) => ({ value, label: t(`options.${group}.${value}`) })),
];

/** The panel for the segment or point selected on the map. */
export function PartPanel({
  part,
  sources,
  editable,
  canClose,
  addingType,
  onAddPoint,
  onChanged,
  onDone,
}: {
  part: Part;
  sources: readonly Source[];
  editable: boolean;
  /** The owner closes and opens segments (Q52). */
  canClose: boolean;
  /** "Add a point" mode is on, with this kind of point. */
  addingType: string | null;
  onAddPoint: (type: string | null) => void;
  /** Something changed: the route and the trail's totals are loaded again. */
  onChanged: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [values, setValues] = useState<PartValues>({});
  const [initial, setInitial] = useState<PartValues>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState<string | null>(null);
  /** A closure reaches the app with the next content pack, built at once (task 1.7). */
  const [packResult, setPackResult] = useState<PackResult | null>(null);
  const [asking, setAsking] = useState(false);
  const [newType, setNewType] = useState<string>('stairs_start');
  const [reason, setReason] = useState('');
  const [until, setUntil] = useState('');
  const isEdge = part.kind === 'edge';
  const path = `/${isEdge ? 'trail-edges' : 'trail-nodes'}/${part.id}`;

  const show = useCallback(
    (next: Detail) => {
      const form = isEdge ? edgeForm(next.record as TrailEdge) : nodeForm(next.record as TrailNode);
      setDetail(next);
      setValues(form);
      setInitial(form);
    },
    [isEdge],
  );

  useEffect(() => {
    setDetail(null);
    setError(null);
    setMessage(null);
    setAsking(false);
    api<Detail>(path).then(show, setError);
  }, [path, show]);

  const set = (key: string) => (e: { target: { value: string } }) => {
    setMessage(null);
    setValues((v) => ({ ...v, [key]: e.target.value }));
  };
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);

  async function run<T>(work: () => Promise<T>, done: (result: T) => void) {
    setBusy(true);
    setError(null);
    setMessage(null);
    setPackResult(null);
    try {
      done(await work());
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!detail) return;
    const data = isEdge ? edgeData(values, detail.record as TrailEdge) : nodeData(values, detail.record as TrailNode);
    void run(
      () => post<Detail>(path, { revision: detail.record.revision, data }),
      (next) => {
        show(next);
        setMessage(t('edit.saved'));
        onChanged();
      },
    );
  }

  function removePoint() {
    if (!detail) return;
    void run(
      () => post(`${path}/remove`, { revision: detail.record.revision }),
      () => {
        onChanged();
        onDone();
      },
    );
  }

  function close(event: FormEvent) {
    event.preventDefault();
    const endsAt = until ? new Date(until).toISOString() : null;
    void run(
      () => post<Detail & { pack?: PackResult | null }>(`${path}/close`, { reason: { en: reason }, ends_at: endsAt }),
      (next) => {
        show(next);
        setPackResult(next.pack ?? null);
        setReason('');
        setUntil('');
        setMessage(t('parts.closed'));
        onChanged();
      },
    );
  }

  function reopen(closureId: string) {
    void run(
      () => post<Detail & { pack?: PackResult | null }>(`/segment-closures/${closureId}/reopen`, {}),
      (next) => {
        show(next);
        setPackResult(next.pack ?? null);
        setMessage(t('parts.reopened'));
        onChanged();
      },
    );
  }

  if (!detail) {
    return (
      <div className="part-panel">
        {error !== null ? <ErrorNotice error={error} /> : <p className="muted">{t('app.loading')}</p>}
      </div>
    );
  }

  const record = detail.record;
  const archived = record.status === 'archived';
  const canEdit = editable && !archived;
  const sourceOptions = [
    { value: '', label: t('edit.noSource') },
    ...sources.map((s) => ({ value: s.id, label: `${s.name} · ${t(`options.source_type.${s.type}`)}` })),
  ];

  return (
    <div className="part-panel" aria-live="polite">
      <div className="part-head">
        <h3>{isEdge ? t('parts.segmentTitle') : t('parts.pointTitle')}</h3>
        <button type="button" className="text-button" onClick={onDone}>
          {t('parts.closePanel')}
        </button>
      </div>
      <p className="hint">
        {isEdge
          ? t('parts.segmentFacts', {
              length: Math.round((record as TrailEdge).length_m ?? 0),
              open: (record as TrailEdge).open ? t('parts.open') : t('parts.isClosed'),
            })
          : t('parts.pointFacts', {
              height:
                (record as TrailNode).elevation_m === null
                  ? '—'
                  : Math.round((record as TrailNode).elevation_m as number),
            })}{' '}
        {detail.trails.length > 0 && t('parts.usedBy', { trails: detail.trails.map((x) => x.title).join(', ') })}
      </p>
      {message && <Notice kind="success">{message}</Notice>}
      <PackResultNotice result={packResult} />
      {error !== null && <ErrorNotice error={error} />}

      <form onSubmit={save} noValidate>
        <fieldset disabled={!canEdit || busy} className="part-fields">
          {isEdge ? (
            <>
              <div className="row">
                <Field
                  id="part-steps"
                  label={t('parts.steps')}
                  hint={t('parts.stepsHint')}
                  inputMode="numeric"
                  value={values.steps_count ?? ''}
                  onChange={set('steps_count')}
                  error={fieldError(error, 'steps_count')}
                />
                <SelectField
                  id="part-difficulty"
                  label={t('field.difficulty')}
                  value={values.difficulty ?? ''}
                  onChange={set('difficulty')}
                  options={options(DIFFICULTIES, 'difficulty', t, t('edit.notSet'))}
                />
                <SelectField
                  id="part-shade"
                  label={t('parts.shade')}
                  value={values.shade ?? ''}
                  onChange={set('shade')}
                  options={options(SHADE_LEVELS, 'shade', t, t('edit.notSet'))}
                />
                <SelectField
                  id="part-stroller"
                  label={t('parts.stroller')}
                  value={values.stroller_ok ?? ''}
                  onChange={set('stroller_ok')}
                  options={[
                    { value: '', label: t('edit.unknown') },
                    { value: 'yes', label: t('edit.yes') },
                    { value: 'no', label: t('edit.no') },
                  ]}
                />
              </div>
              <div className="row">
                <Field
                  id="part-ascent"
                  label={t('parts.ascent')}
                  inputMode="decimal"
                  value={values.ascent_m ?? ''}
                  onChange={set('ascent_m')}
                  error={fieldError(error, 'ascent_m')}
                />
                <Field
                  id="part-descent"
                  label={t('parts.descent')}
                  inputMode="decimal"
                  value={values.descent_m ?? ''}
                  onChange={set('descent_m')}
                  error={fieldError(error, 'descent_m')}
                />
              </div>
              <p className="hint block">{t('parts.climbHint')}</p>
            </>
          ) : (
            <>
              <div className="row">
                <SelectField
                  id="part-type"
                  label={t('parts.pointType')}
                  value={values.type ?? 'junction'}
                  onChange={set('type')}
                  options={options(NODE_TYPES, 'node_type', t)}
                />
                <Field id="part-name" label={t('field.name')} value={values.name ?? ''} onChange={set('name')} />
              </div>
              <div className="point-photo">
                <span className="field-label">{t('parts.photo')}</span>
                {values.photo_media_id ? (
                  <img
                    src={`/api/media/${values.photo_media_id}/file`}
                    alt={values.name || t('parts.photo')}
                    className="gallery-thumb"
                  />
                ) : (
                  <p className="hint">{t('parts.noPhoto')}</p>
                )}
                {canEdit && (
                  <div className="actions wrap">
                    <label className={`ghost file-button${busy ? ' disabled' : ''}`}>
                      {values.photo_media_id ? t('parts.replacePhoto') : t('parts.addPhoto')}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={busy}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) {
                            void run(
                              () => uploadPhoto(file),
                              (m) => setValues((v) => ({ ...v, photo_media_id: m.id })),
                            );
                          }
                        }}
                      />
                    </label>
                    {values.photo_media_id && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => setValues((v) => ({ ...v, photo_media_id: '' }))}
                      >
                        {t('parts.removePhoto')}
                      </button>
                    )}
                  </div>
                )}
                <p className="hint">{t('parts.photoHint')}</p>
              </div>
            </>
          )}
          <TextAreaField
            id="part-notes"
            label={t('field.notes')}
            rows={2}
            value={values.notes ?? ''}
            onChange={set('notes')}
          />
          <div className="row">
            <SelectField
              id="part-source"
              label={t('field.source_id')}
              value={values.source_id ?? ''}
              onChange={set('source_id')}
              options={sourceOptions}
            />
            <Field
              id="part-verified-by"
              label={t('field.verified_by')}
              value={values.verified_by ?? ''}
              onChange={set('verified_by')}
            />
            <Field
              id="part-last-verified"
              label={t('field.last_verified')}
              type="date"
              value={values.last_verified ?? ''}
              onChange={set('last_verified')}
            />
            <SelectField
              id="part-confidence"
              label={t('field.confidence')}
              value={values.confidence ?? 'needs_check'}
              onChange={set('confidence')}
              options={options(CONFIDENCE_VALUES, 'confidence', t)}
            />
          </div>
          {canEdit && (
            <div className="actions wrap">
              <button type="submit" className="ghost strong" disabled={busy || !dirty}>
                {busy ? t('edit.saving') : t('edit.save')}
              </button>
              {!isEdge &&
                (asking ? (
                  <>
                    <span>{t('parts.removeQuestion')}</span>
                    <button type="button" className="ghost strong" onClick={removePoint} disabled={busy}>
                      {t('parts.remove')}
                    </button>
                    <button type="button" className="ghost" onClick={() => setAsking(false)}>
                      {t('edit.cancel')}
                    </button>
                  </>
                ) : (
                  <button type="button" className="ghost" onClick={() => setAsking(true)} disabled={busy || dirty}>
                    {t('parts.remove')}
                  </button>
                ))}
            </div>
          )}
        </fieldset>
      </form>

      {isEdge && canEdit && (
        <div className="part-block">
          <h4>{t('parts.addPointTitle')}</h4>
          {addingType ? (
            <p>
              {t('parts.addPointNow', { type: t(`options.node_type.${addingType}`) })}{' '}
              <button type="button" className="text-button" onClick={() => onAddPoint(null)}>
                {t('edit.cancel')}
              </button>
            </p>
          ) : (
            <div className="actions wrap">
              <SelectField
                id="part-new-type"
                label={t('parts.pointType')}
                value={newType}
                onChange={(e) => setNewType(e.target.value)}
                options={options(NODE_TYPES, 'node_type', t)}
              />
              <button type="button" className="ghost" onClick={() => onAddPoint(newType)}>
                {t('parts.addPoint')}
              </button>
            </div>
          )}
          {(record as TrailEdge).steps_count !== null && <p className="hint">{t('parts.stepsCleared')}</p>}
        </div>
      )}

      {isEdge && (
        <div className="part-block">
          <h4>{t('parts.closuresTitle')}</h4>
          {(detail.closures ?? []).length === 0 && <p className="hint">{t('parts.noClosures')}</p>}
          <ul className="closures">
            {(detail.closures ?? []).map((c) => (
              <li key={c.id}>
                <span className={`badge ${c.active ? 'status-in_review' : 'status-archived'}`}>
                  {c.active ? t('parts.closedNow') : t('parts.ended')}
                </span>{' '}
                {c.reason}
                <span className="muted">
                  {' '}
                  · {formatDate(c.starts_at)}
                  {c.ends_at && ` → ${formatDate(c.ends_at)}`}
                  {c.reopened_at && ` · ${t('parts.reopenedAt', { date: formatDate(c.reopened_at) })}`}
                  {c.created_by_name && ` · ${c.created_by_name}`}
                </span>
                {c.active && canClose && (
                  <button type="button" className="text-button" onClick={() => reopen(c.id)} disabled={busy}>
                    {t('parts.reopen')}
                  </button>
                )}
              </li>
            ))}
          </ul>
          {canClose && !archived ? (
            <form onSubmit={close} noValidate>
              <TextAreaField
                id="closure-reason"
                label={t('parts.reason')}
                hint={t('parts.reasonHint')}
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                error={fieldError(error, 'reason')}
              />
              <Field
                id="closure-until"
                label={t('parts.until')}
                hint={t('parts.untilHint')}
                type="datetime-local"
                value={until}
                onChange={(e) => setUntil(e.target.value)}
                error={fieldError(error, 'ends_at')}
              />
              <button type="submit" className="ghost strong" disabled={busy || reason.trim() === ''}>
                {t('parts.close')}
              </button>
            </form>
          ) : (
            !canClose && <p className="hint">{t('parts.ownerCloses')}</p>
          )}
        </div>
      )}
    </div>
  );
}
