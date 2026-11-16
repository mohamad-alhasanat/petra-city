// MAP & SAFETY → Safe points (Q139 A, Q22; Mohamad 2026-11-14/16, as on the canvas): high ground visitors can climb to
// in a flash flood. The district map shows every safe point: those marked here (filled) and the trails' points of type
// safe_high_ground (outlined, changed on their trails). A click on the map places a new point; the side panel names
// it, says how to reach it, takes a photo, and saves, publishes or deletes it through the usual content routes. The app
// shows them in its Safe points layer, offline.
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MountainIcon, TriangleAlertIcon } from 'lucide-react';
import { PETRA_DISTRICT, allowedActions, can, containsPosition } from '@petra-city/shared';
import type { ContentAction, Role, SafePointView, SafePointsView } from '@petra-city/shared';
import { api, post } from '../api.ts';
import type { SafeMapPoint } from '../map/SafePointsMap.tsx';
import { MapFallback } from '../map/MapFallback.tsx';
import { uploadPhoto } from '../media/convert.ts';
import { ErrorNotice, Field, Notice, TextAreaField, fieldError, formatDate, useCurrentTheme } from '../ui.tsx';
import { PastePlace } from './content/PastePlace.tsx';

/** The map code (MapLibre) loads only on this page, so the rest of the dashboard stays light. */
const SafePointsMap = lazy(() => import('../map/SafePointsMap.tsx').then((m) => ({ default: m.SafePointsMap })));

/** Map points are kept to 6 decimals (about 10 cm), well within GPS accuracy. */
const DECIMALS = 6;

type Filter = 'all' | 'here' | 'trails';
type Picked = { kind: 'own'; id: string } | { kind: 'trail'; id: string } | { kind: 'new' } | null;

interface Form {
  readonly name: string;
  readonly notes: string;
  readonly lng: number | null;
  readonly lat: number | null;
  readonly photo: string | null;
}

const EMPTY: Form = { name: '', notes: '', lng: null, lat: null, photo: null };
const formOf = (p: SafePointView): Form => ({
  name: p.name,
  notes: p.notes ?? '',
  lng: p.lng,
  lat: p.lat,
  photo: p.photo_media_id,
});
const sameForm = (a: Form, b: Form) =>
  a.name === b.name && a.notes === b.notes && a.lng === b.lng && a.lat === b.lat && a.photo === b.photo;
const round = (n: number) => Number(n.toFixed(DECIMALS));
const samePick = (a: Picked, b: Picked): boolean => {
  if (!a || !b || a.kind !== b.kind) return a === b;
  return a.kind === 'new' || (b.kind !== 'new' && a.id === b.id);
};
const insideDistrict = (lng: number, lat: number) => containsPosition(PETRA_DISTRICT, [lng, lat]);

export function SafePoints({ id, role }: { id: string | null; role: Role }) {
  const { t } = useTranslation();
  const theme = useCurrentTheme();
  const [view, setView] = useState<SafePointsView | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [picked, setPicked] = useState<Picked>(id ? { kind: 'own', id } : null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [filter, setFilter] = useState<Filter>('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const canEdit = can(role, 'content.edit');
  const canDelete = can(role, 'content.delete');

  const load = useCallback(
    () =>
      api<SafePointsView>('/safe-points').then(
        (v) => {
          setView(v);
          setLoadError(null);
          return v;
        },
        (e: unknown) => {
          setLoadError(e);
          return null;
        },
      ),
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const own = useMemo(
    () => (picked?.kind === 'own' ? (view?.points.find((p) => p.id === picked.id) ?? null) : null),
    [picked, view],
  );
  const trail = useMemo(
    () => (picked?.kind === 'trail' ? (view?.on_trails.find((p) => p.id === picked.id) ?? null) : null),
    [picked, view],
  );
  // The panel's form follows the picked point (and starts empty for a new one).
  useEffect(() => {
    if (own) setForm(formOf(own));
    else if (picked?.kind !== 'new') setForm(EMPTY);
  }, [own, picked?.kind]);

  const changed = own ? !sameForm(form, formOf(own)) : picked?.kind === 'new' && !sameForm(form, EMPTY);

  /** Picks a point, unless the open one has changes not saved yet. */
  function pick(next: Picked) {
    if (changed && !samePick(next, picked)) {
      setBlocked(true);
      return;
    }
    setBlocked(false);
    setAsking(false);
    setError(null);
    setDone(null);
    setPicked(next);
    if (next?.kind === 'new') setForm(EMPTY);
  }

  function place(lng: number, lat: number) {
    if (!canEdit) return;
    if (picked?.kind === 'new') {
      setForm((f) => ({ ...f, lng: round(lng), lat: round(lat) }));
      return;
    }
    if (changed) {
      setBlocked(true);
      return;
    }
    setBlocked(false);
    setAsking(false);
    setError(null);
    setDone(null);
    setPicked({ kind: 'new' });
    setForm({ ...EMPTY, lng: round(lng), lat: round(lat) });
  }

  const dataOf = (f: Form) => ({
    name: { en: f.name },
    notes: f.notes.trim() === '' ? null : { en: f.notes },
    lng: f.lng,
    lat: f.lat,
    photo_media_id: f.photo,
  });

  /** Saves the form (a new point is created); returns the saved point's id and revision. */
  async function save(): Promise<{ id: string; revision: number }> {
    if (picked?.kind === 'new') {
      const res = await post<{ record: { id: string; revision: number } }>('/content/safe_points', {
        data: dataOf(form),
      });
      return res.record;
    }
    if (!own) throw new Error('nothing picked');
    if (!changed) return { id: own.id, revision: own.revision };
    const res = await post<{ record: { id: string; revision: number } }>(`/content/safe_points/${own.id}`, {
      revision: own.revision,
      data: dataOf(form),
    });
    return res.record;
  }

  async function run(work: () => Promise<{ id: string } | null>, message: string) {
    setBusy(true);
    setError(null);
    setDone(null);
    setBlocked(false);
    try {
      const result = await work();
      await load();
      setPicked(result ? { kind: 'own', id: result.id } : null);
      setDone(message);
      setAsking(false);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const act = (action: ContentAction, message: string) =>
    run(async () => {
      const saved = await save();
      await post(`/content/safe_points/${saved.id}/${action}`, { revision: saved.revision });
      return saved;
    }, message);

  const remove = () =>
    run(async () => {
      if (!own) return null;
      await post(`/content/safe_points/${own.id}/delete`, { revision: own.revision });
      return null;
    }, t('safePoints.deleted'));

  async function addPhoto(file: File) {
    setBusy(true);
    setError(null);
    try {
      const media = await uploadPhoto(file);
      setForm((f) => ({ ...f, photo: media.id }));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  // The pins: the page's own points (the open one where the form has moved it), the trails' points, and a new one.
  const points = useMemo<SafeMapPoint[]>(() => {
    const list: SafeMapPoint[] = [];
    for (const p of view?.points ?? []) {
      const at = own?.id === p.id && form.lng !== null && form.lat !== null ? { lng: form.lng, lat: form.lat } : p;
      list.push({
        key: `own:${p.id}`,
        lng: at.lng,
        lat: at.lat,
        title: p.name,
        onTrail: false,
        outside: !insideDistrict(at.lng, at.lat),
      });
    }
    for (const p of view?.on_trails ?? []) {
      list.push({
        key: `trail:${p.id}`,
        lng: p.lng,
        lat: p.lat,
        title: p.name ?? t('safePoints.unnamed'),
        onTrail: true,
        outside: false,
      });
    }
    if (picked?.kind === 'new' && form.lng !== null && form.lat !== null) {
      list.push({
        key: 'new',
        lng: form.lng,
        lat: form.lat,
        title: t('safePoints.newTitle'),
        onTrail: false,
        outside: !insideDistrict(form.lng, form.lat),
      });
    }
    return list;
  }, [view, own, form.lng, form.lat, picked, t]);

  const pickedKey = picked?.kind === 'new' ? 'new' : picked ? `${picked.kind}:${picked.id}` : null;
  const status = own ? own.status : null;
  const actions = own ? allowedActions(role, own.status, own.live) : [];
  // A new point, or a published one with changes not saved yet: saving first makes the draft these act on.
  const freshDraft = picked?.kind === 'new' || (own?.status === 'published' && changed);
  const canPublish = freshDraft ? can(role, 'content.publish') : actions.includes('publish');
  const canSubmit = freshDraft ? can(role, 'content.submit_for_review') && !canPublish : actions.includes('submit');
  const outside = form.lng !== null && form.lat !== null && !insideDistrict(form.lng, form.lat);
  const placed = form.lng !== null && form.lat !== null;

  const rows = [
    ...(view?.points ?? []).map((p) => ({
      key: `own:${p.id}`,
      picked: { kind: 'own', id: p.id } as Picked,
      name: p.name,
      sub: t('safePoints.markedHere'),
      from: 'here' as const,
      badge: p.live
        ? p.status === 'published'
          ? t('safePoints.status.live')
          : t('safePoints.status.liveDraft')
        : t(`safePoints.status.${p.status}`),
      live: p.live,
      changed: formatDate(p.updated_at),
      action: canEdit ? t('safePoints.edit') : t('safePoints.open'),
    })),
    ...(view?.on_trails ?? []).map((p) => ({
      key: `trail:${p.id}`,
      picked: { kind: 'trail', id: p.id } as Picked,
      name: p.name ?? t('safePoints.unnamed'),
      sub: t('safePoints.onTrail', { names: p.trails.map((tr) => tr.name).join(', ') || t('safePoints.noTrail') }),
      from: 'trails' as const,
      badge: t('safePoints.status.onTrail'),
      live: false,
      changed: '',
      action: t('safePoints.open'),
    })),
  ];
  const count = (f: Filter) => rows.filter((r) => f === 'all' || r.from === f).length;
  const shown = rows.filter((r) => filter === 'all' || r.from === filter);

  return (
    <>
      <div className="page-head list-head">
        <div className="list-title">
          <span className="tile-icon big" aria-hidden="true">
            <MountainIcon size={30} />
          </span>
          <div>
            <p className="eyebrow">{t('nav.groups.map')}</p>
            <h1>{t('safePoints.title')}</h1>
            <p className="lede">{t('safePoints.lede')}</p>
          </div>
        </div>
        {canEdit && (
          <button type="button" className="primary" disabled={busy} onClick={() => pick({ kind: 'new' })}>
            {t('safePoints.add')}
          </button>
        )}
      </div>

      <div className="safe-note" role="note">
        <TriangleAlertIcon size={20} aria-hidden="true" />
        <p>
          <strong>{t('safePoints.checkedTitle')}</strong> {t('safePoints.checkedText')}
        </p>
      </div>

      {loadError !== null && <ErrorNotice error={loadError} />}

      <div className="safe-layout">
        <section className="card safe-map-card" aria-labelledby="safe-map-title">
          <div className="safe-map-head">
            <h2 className="card-title" id="safe-map-title">
              {t('safePoints.mapTitle')}
            </h2>
            <span className="safe-legend">
              <span>
                <span className="legend-dot own" aria-hidden="true" />
                {t('safePoints.legendHere')}
              </span>
              <span>
                <span className="legend-dot on-trail" aria-hidden="true" />
                {t('safePoints.legendTrail')}
              </span>
            </span>
          </div>
          <MapFallback>
            <Suspense fallback={<div className="district-map safe-points-map" aria-busy="true" />}>
              <SafePointsMap
                theme={theme}
                points={points}
                selected={pickedKey}
                draggable={canEdit && (picked?.kind === 'own' || picked?.kind === 'new')}
                onPlace={canEdit ? place : undefined}
                onMove={(lng, lat) => setForm((f) => ({ ...f, lng: round(lng), lat: round(lat) }))}
                onSelect={(key) => {
                  if (key === 'new') return;
                  const [kind, pointId] = key.split(':') as ['own' | 'trail', string];
                  pick({ kind, id: pointId });
                }}
                label={t('safePoints.mapLabel')}
              />
            </Suspense>
          </MapFallback>
          <p className="hint block">{canEdit ? t('safePoints.mapHint') : t('safePoints.mapHintView')}</p>
        </section>

        <aside className="card safe-panel" aria-labelledby="safe-panel-title">
          {blocked && (
            <Notice kind="warning">
              {t('safePoints.unsaved')}{' '}
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setBlocked(false);
                  if (own) setForm(formOf(own));
                  else setForm(EMPTY);
                }}
              >
                {t('safePoints.discardChanges')}
              </button>
            </Notice>
          )}
          {done && <Notice kind="success">{done}</Notice>}
          {error !== null && <ErrorNotice error={error} />}

          {!view && loadError === null && <p className="muted">{t('app.loading')}</p>}

          {view && !picked && (
            <div className="safe-empty">
              <h2 className="card-title" id="safe-panel-title">
                {t('safePoints.pickTitle')}
              </h2>
              <p className="muted">{canEdit ? t('safePoints.pickHint') : t('safePoints.pickHintView')}</p>
              {/* Pasting a place starts a new point there (Part 3). */}
              {canEdit && <PastePlace onPlace={place} />}
            </div>
          )}

          {trail && (
            <div className="safe-trail">
              <h2 className="card-title" id="safe-panel-title">
                {trail.name ?? t('safePoints.unnamed')}
              </h2>
              <span className="pill">{t('safePoints.status.onTrail')}</span>
              <p>{t('safePoints.onTrailText')}</p>
              <div className="actions wrap">
                {trail.trails.map((tr) => (
                  <a key={tr.id} className="ghost button-link" href={`#/trails/${tr.id}`}>
                    {t('safePoints.openTrail', { name: tr.name })}
                  </a>
                ))}
              </div>
            </div>
          )}

          {(own || picked?.kind === 'new') && (
            <form
              className="safe-form"
              onSubmit={(e) => {
                e.preventDefault();
              }}
            >
              <div className="safe-form-head">
                <h2 className="card-title" id="safe-panel-title">
                  {own ? own.name || t('safePoints.unnamed') : t('safePoints.newTitle')}
                </h2>
                <span className="pill">
                  {own
                    ? own.live
                      ? status === 'published'
                        ? t('safePoints.status.live')
                        : t('safePoints.status.liveDraft')
                      : t(`safePoints.status.${own.status}`)
                    : t('safePoints.status.notSaved')}
                </span>
              </div>
              <Field
                id="safe-name"
                label={`${t('safePoints.name')} ${t('edit.required')}`}
                value={form.name}
                maxLength={200}
                disabled={!canEdit || busy}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                error={fieldError(error, 'name')}
              />
              <TextAreaField
                id="safe-notes"
                label={t('safePoints.notes')}
                hint={t('safePoints.notesHint')}
                rows={4}
                maxLength={2000}
                value={form.notes}
                disabled={!canEdit || busy}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                error={fieldError(error, 'notes')}
              />
              <div className="field">
                <span className="field-label">{t('safePoints.photo')}</span>
                {form.photo ? (
                  <img
                    src={`/api/media/${form.photo}/file`}
                    alt={form.name || t('safePoints.photo')}
                    className="safe-photo"
                  />
                ) : (
                  <p className="hint">{t('safePoints.noPhoto')}</p>
                )}
                {canEdit && (
                  <div className="actions wrap">
                    <label className={`ghost file-button${busy ? ' disabled' : ''}`}>
                      {form.photo ? t('safePoints.replacePhoto') : t('safePoints.addPhoto')}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={busy}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void addPhoto(file);
                        }}
                      />
                    </label>
                    {form.photo && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => setForm((f) => ({ ...f, photo: null }))}
                      >
                        {t('safePoints.removePhoto')}
                      </button>
                    )}
                  </div>
                )}
                {fieldError(error, 'photo_media_id') && (
                  <p className="field-error">{fieldError(error, 'photo_media_id')}</p>
                )}
              </div>
              <div className="field">
                <span className="field-label">{t('safePoints.where')}</span>
                <p className="safe-where">
                  {placed
                    ? `${form.lat?.toFixed(DECIMALS)}, ${form.lng?.toFixed(DECIMALS)}`
                    : t('safePoints.placeHint')}
                </p>
                {placed && canEdit && <p className="hint">{t('safePoints.whereHint')}</p>}
                {(fieldError(error, 'lng') || fieldError(error, 'lat')) && (
                  <p className="field-error">{fieldError(error, 'lng') ?? fieldError(error, 'lat')}</p>
                )}
                {outside && (
                  <p className="field-error" role="alert">
                    {t('safePoints.outside')}
                  </p>
                )}
              </div>
              {/* Pasting a place moves the open point (Part 3). */}
              {canEdit && (
                <PastePlace
                  disabled={busy}
                  onPlace={(lng, lat) => setForm((f) => ({ ...f, lng: round(lng), lat: round(lat) }))}
                />
              )}
              {canEdit && (
                <div className="actions wrap safe-actions">
                  {canPublish && (
                    <button
                      type="button"
                      className="primary"
                      disabled={busy || !placed || outside || form.name.trim() === ''}
                      onClick={() => void act('publish', t('safePoints.published'))}
                    >
                      {busy ? t('edit.saving') : own?.live ? t('safePoints.publishChanges') : t('safePoints.publish')}
                    </button>
                  )}
                  {canSubmit && (
                    <button
                      type="button"
                      className="primary"
                      disabled={busy || !placed || form.name.trim() === ''}
                      onClick={() => void act('submit', t('safePoints.submitted'))}
                    >
                      {t('safePoints.submit')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="ghost"
                    disabled={busy || !placed || form.name.trim() === '' || (own !== null && !changed)}
                    onClick={() => void run(save, t('safePoints.saved'))}
                  >
                    {t('safePoints.saveDraft')}
                  </button>
                  {own && canDelete && !asking && (
                    <button
                      type="button"
                      className="text-button attention-text"
                      disabled={busy}
                      onClick={() => setAsking(true)}
                    >
                      {t('safePoints.delete')}
                    </button>
                  )}
                </div>
              )}
              {own && asking && (
                <div className="ask-inline">
                  <span>{t('safePoints.deleteQuestion')}</span>
                  <button type="button" className="text-button strong" disabled={busy} onClick={() => void remove()}>
                    {t('safePoints.deleteConfirm')}
                  </button>
                  <button type="button" className="text-button" onClick={() => setAsking(false)}>
                    {t('edit.cancel')}
                  </button>
                </div>
              )}
            </form>
          )}
        </aside>
      </div>

      <section className="safe-list" aria-labelledby="safe-list-title">
        <div className="list-tools">
          <h2 id="safe-list-title" className="section-title">
            {t('safePoints.listTitle')}
          </h2>
          <div className="filters" role="group" aria-label={t('safePoints.show')}>
            {(['all', 'here', 'trails'] as const).map((f) => (
              <button
                key={f}
                type="button"
                className="pill-toggle"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
              >
                {t(`safePoints.filters.${f}`)} <span className="filter-count">{count(f)}</span>
              </button>
            ))}
          </div>
        </div>
        {view && rows.length === 0 && (
          <div className="list-empty">
            <MountainIcon size={28} aria-hidden="true" />
            <p>{canEdit ? t('safePoints.empty') : t('safePoints.emptyView')}</p>
          </div>
        )}
        {shown.length > 0 && (
          <div className="safe-table" role="table" aria-labelledby="safe-list-title">
            <div className="safe-row head" role="row">
              <span role="columnheader">{t('safePoints.columns.point')}</span>
              <span role="columnheader">{t('safePoints.columns.inApp')}</span>
              <span role="columnheader">{t('safePoints.columns.changed')}</span>
              <span role="columnheader">
                <span className="visually-hidden">{t('safePoints.columns.action')}</span>
              </span>
            </div>
            {shown.map((row) => (
              <div key={row.key} className={row.key === pickedKey ? 'safe-row picked' : 'safe-row'} role="row">
                <span role="cell" className="safe-name">
                  <span
                    className={row.from === 'here' ? 'legend-dot own big' : 'legend-dot on-trail big'}
                    aria-hidden="true"
                  >
                    <MountainIcon size={16} />
                  </span>
                  <span>
                    <strong>{row.name}</strong>
                    <span className="muted small">{row.sub}</span>
                  </span>
                </span>
                <span role="cell">
                  <span className={row.live ? 'pill live' : 'pill'}>{row.badge}</span>
                </span>
                <span role="cell" className="muted small">
                  {row.changed}
                </span>
                <span role="cell">
                  <button type="button" className="ghost" onClick={() => pick(row.picked)}>
                    {row.action}
                    <span className="visually-hidden"> {row.name}</span>
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
