// A trail's route (task 1.5a): import a field recording (GPX or KML), clean it, fix points by hand, and save it into the
// shared path network. The shape only ever comes from the recording and from the editor's hands, never generated.
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import type { ChangeEvent } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import {
  CLEAN_DEFAULTS,
  JOIN_DISTANCE_M,
  PETRA_DISTRICT,
  containsPosition,
  findProblemPoints,
  lineLengthM,
  planRoute,
  withoutPoints,
} from '@petra-city/shared';
import type {
  ContentDetail,
  Network,
  NetworkView,
  Position,
  RouteNode,
  RouteSaveSummary,
  Source,
  TrackPoint,
  Trail,
  TrailEdge,
  TrailPartDetail,
  TrailRoute,
} from '@petra-city/shared';
import { api, post } from '../../api.ts';
import { MapFallback } from '../../map/MapFallback.tsx';
import type { Part } from '../../map/RouteMap.tsx';
import { readTrackFile } from '../../route/track.ts';
import { PartPanel } from './TrailParts.tsx';
import { ErrorNotice, Field, Notice, useCurrentTheme } from '../../ui.tsx';

const RouteMap = lazy(() => import('../../map/RouteMap.tsx').then((m) => ({ default: m.RouteMap })));

/** "850 m" or "1.24 km". */
export function formatLength(meters: number | null, t: TFunction): string {
  if (meters === null) return '—';
  return meters < 1000
    ? t('route.meters', { value: Math.round(meters) })
    : t('route.km', { value: (meters / 1000).toFixed(2) });
}

const positionsOf = (points: readonly TrackPoint[]): Position[] => points.map((p) => [p.lng, p.lat]);
const toNetwork = (view: NetworkView | null): Network => ({
  nodes: (view?.nodes ?? []).map((n) => ({ id: n.id, lng: n.lng, lat: n.lat })),
  edges: view?.edges ?? [],
});

interface Saved {
  detail: ContentDetail;
  route: TrailRoute;
  summary: RouteSaveSummary;
}

export function RouteSection({
  trail,
  editable,
  canClose,
  dirty,
  onSaved,
  onTrailChanged,
}: {
  trail: Trail;
  editable: boolean;
  /** The owner closes and opens segments (Q52). */
  canClose: boolean;
  /** The trail's form has unsaved changes: they are saved first, so the route is saved on the latest version. */
  dirty: boolean;
  onSaved: (detail: ContentDetail) => void;
  /** A segment or point changed: the trail's totals and status are loaded again. */
  onTrailChanged: () => void;
}) {
  const { t } = useTranslation();
  const theme = useCurrentTheme();
  const [route, setRoute] = useState<TrailRoute | null>(null);
  const [network, setNetwork] = useState<NetworkView | null>(null);
  const [points, setPoints] = useState<TrackPoint[] | null>(null);
  const [fileName, setFileName] = useState('');
  const [maxSpeed, setMaxSpeed] = useState(String(CLEAN_DEFAULTS.maxSpeedMs));
  const [joinM, setJoinM] = useState(String(JOIN_DISTANCE_M));
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState<string | null>(null);
  /** The segment or point being described (1.5b), and the kind of point being added. */
  const [part, setPart] = useState<Part | null>(null);
  const [addingType, setAddingType] = useState<string | null>(null);
  const [sources, setSources] = useState<Source[]>([]);

  const load = useCallback(() => {
    api<TrailRoute>(`/trails/${trail.id}/route`).then(setRoute, setError);
    api<NetworkView>('/network').then(setNetwork, setError);
  }, [trail.id]);
  useEffect(load, [load]);
  useEffect(() => {
    api<{ sources: Source[] }>('/sources').then((r) => setSources(r.sources), setError);
  }, []);

  const partChanged = useCallback(() => {
    load();
    onTrailChanged();
  }, [load, onTrailChanged]);

  /** "Add a point": the click on the segment says where; the segment is split there. */
  async function addPoint(edgeId: string, at: Position) {
    if (!addingType) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const edge = await api<TrailPartDetail<TrailEdge>>(`/trail-edges/${edgeId}`);
      const added = await post<{ node_id: string; steps_cleared: boolean }>(`/trail-edges/${edgeId}/split`, {
        revision: edge.record.revision,
        at,
        type: addingType,
      });
      setAddingType(null);
      setPart({ kind: 'node', id: added.node_id });
      setMessage(added.steps_cleared ? t('parts.addedStepsCleared') : t('parts.added'));
      partChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const nodeLabel = useCallback(
    (n: RouteNode) => n.name ?? (n.type === 'junction' ? '' : t(`options.node_type.${n.type}`)),
    [t],
  );

  const settings = useMemo(() => {
    const speed = Number(maxSpeed);
    return { ...CLEAN_DEFAULTS, maxSpeedMs: Number.isFinite(speed) && speed > 0 ? speed : CLEAN_DEFAULTS.maxSpeedMs };
  }, [maxSpeed]);
  const problems = useMemo(() => (points ? findProblemPoints(points, settings) : null), [points, settings]);
  const flagged = useMemo(() => new Set([...(problems?.jumps ?? []), ...(problems?.repeats ?? [])]), [problems]);
  const line = useMemo(() => (points ? positionsOf(points) : null), [points]);
  const join = Number(joinM) > 0 ? Math.min(50, Number(joinM)) : JOIN_DISTANCE_M;

  // Where the walk will join the existing network, before anything is saved (the API works it out again on saving).
  const plan = useMemo(
    () => (line && line.length >= 2 ? planRoute(line, toNetwork(network), join) : null),
    [line, network, join],
  );
  const junctions = useMemo(() => {
    const seen: Position[] = [];
    for (const piece of plan?.pieces ?? []) {
      for (const a of [piece.from, piece.to])
        if (a.kind !== 'free' && !seen.includes(a.position)) seen.push(a.position);
    }
    return seen;
  }, [plan]);
  const alongCount = plan?.pieces.filter((p) => p.kind === 'along').length ?? 0;
  const outside = line?.filter((p) => !containsPosition(PETRA_DISTRICT, p)).length ?? 0;

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    setMessage(null);
    setSelected(null);
    try {
      const read = await readTrackFile(file);
      if (!read) {
        setMessage(null);
        setError(new Error('no_track'));
        return;
      }
      setPoints(read);
      setFileName(file.name);
    } catch {
      setError(new Error('unreadable'));
    }
  }

  function removeFlagged() {
    if (!points) return;
    setPoints(withoutPoints(points, flagged));
    setSelected(null);
  }

  function deleteSelected() {
    if (!points || selected === null || points.length <= 2) return;
    setPoints(withoutPoints(points, [selected]));
    setSelected(null);
  }

  const move = useCallback((index: number, [lng, lat]: Position) => {
    // A moved point keeps its time, so the speed check still applies to it.
    setPoints((current) => current?.map((p, i) => (i === index ? { ...p, lng, lat } : p)) ?? null);
  }, []);

  async function save() {
    if (!line) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await post<Saved>(`/trails/${trail.id}/route`, { revision: trail.revision, line, join_m: join });
      onSaved(result.detail);
      setRoute(result.route);
      setPoints(null);
      setSelected(null);
      setMessage(t('route.saved', { ...result.summary }));
      api<NetworkView>('/network').then(setNetwork, setError);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const fileError = error instanceof Error && (error.message === 'no_track' || error.message === 'unreadable');
  const hasRoute = (route?.segments.length ?? 0) > 0;

  return (
    <section className="card route-section" aria-labelledby="route-title">
      <h2 id="route-title" className="card-title">
        {t('route.title')}
      </h2>
      <p className="hint block">{t('route.intro')}</p>

      {message && <Notice kind="success">{message}</Notice>}
      {error !== null &&
        (fileError ? (
          <Notice kind="error">{t(`route.${(error as Error).message}`)}</Notice>
        ) : (
          <ErrorNotice error={error} />
        ))}

      {hasRoute && !points && (
        <div className="route-stats">
          <p>
            <strong>{formatLength(trail.length_m, t)}</strong> · {t('route.ascent')} {formatLength(trail.ascent_m, t)} ·{' '}
            {t('route.descent')} {formatLength(trail.descent_m, t)} ·{' '}
            {t('route.segmentCount', { count: route?.segments.length ?? 0 })}{' '}
            <span className="badge status-in_review">{t('options.confidence.needs_check')}</span>
          </p>
          <ol className="segment-list">
            {route?.segments.map((s, i) => (
              <li key={`${s.edge_id}-${i}`}>
                {t('route.segment', { n: i + 1 })}: {formatLength(s.length_m, t)} · ↑ {formatLength(s.ascent_m, t)} · ↓{' '}
                {formatLength(s.descent_m, t)}
              </li>
            ))}
          </ol>
          <p className="hint">{t('route.elevationNotice')}</p>
        </div>
      )}

      {points && line && (
        <div className="route-work">
          <p>
            <strong>{fileName}</strong>: {t('route.points', { count: points.length })} ·{' '}
            {formatLength(lineLengthM(line), t)}
          </p>
          {outside > 0 && (
            <p className="field-error" role="alert">
              {t('route.outside', { count: outside })}
            </p>
          )}

          <div className="route-panel">
            <h3>{t('route.cleanTitle')}</h3>
            <p className="hint">
              {flagged.size > 0
                ? t('route.flagged', { jumps: problems?.jumps.length ?? 0, repeats: problems?.repeats.length ?? 0 })
                : t('route.clean')}
            </p>
            <div className="row">
              <Field
                id="route-max-speed"
                label={t('route.maxSpeed')}
                hint={t('route.maxSpeedHint')}
                inputMode="decimal"
                value={maxSpeed}
                onChange={(e) => setMaxSpeed(e.target.value)}
              />
              <Field
                id="route-join"
                label={t('route.joinDistance')}
                hint={t('route.joinHint')}
                inputMode="decimal"
                value={joinM}
                onChange={(e) => setJoinM(e.target.value)}
              />
            </div>
            {flagged.size > 0 && (
              <button type="button" className="ghost strong" onClick={removeFlagged} disabled={!editable}>
                {t('route.removeFlagged', { count: flagged.size })}
              </button>
            )}
          </div>

          <p className="hint">
            {junctions.length > 0 || alongCount > 0
              ? t('route.joins', { junctions: junctions.length, along: alongCount })
              : t('route.joinsNone')}
          </p>
          {selected !== null && (
            <p className="selected-point">
              {t('route.selected', { n: selected + 1 })}{' '}
              <button type="button" className="text-button" onClick={deleteSelected} disabled={points.length <= 2}>
                {t('route.deletePoint')}
              </button>
            </p>
          )}
        </div>
      )}

      <MapFallback>
        <Suspense fallback={<div className="district-map route-map" aria-busy="true" />}>
          <RouteMap
            theme={theme}
            label={t('route.mapLabel')}
            network={network}
            saved={points ? null : route}
            working={line}
            flagged={flagged}
            junctions={junctions}
            selected={selected}
            editable={editable && !busy}
            onSelect={setSelected}
            onMove={move}
            part={points ? null : part}
            onPart={(p) => {
              setAddingType(null);
              setPart(p);
            }}
            addPoint={addingType !== null}
            onAddPoint={(edgeId, at) => void addPoint(edgeId, at)}
            nodeLabel={nodeLabel}
          />
        </Suspense>
      </MapFallback>
      {points && <p className="hint block">{t('route.dragHint')}</p>}
      {!points && hasRoute && !part && <p className="hint block">{t('parts.pickHint')}</p>}
      {!points && part && (
        <PartPanel
          key={`${part.kind}:${part.id}`}
          part={part}
          sources={sources}
          editable={editable}
          canClose={canClose}
          addingType={addingType}
          onAddPoint={setAddingType}
          onChanged={partChanged}
          onDone={() => {
            setPart(null);
            setAddingType(null);
          }}
        />
      )}

      {editable && (
        <div className="actions wrap">
          <label className={`ghost file-button${busy ? ' disabled' : ''}`}>
            {hasRoute ? t('route.replace') : t('route.import')}
            <input
              type="file"
              accept=".gpx,.kml,application/gpx+xml,application/vnd.google-earth.kml+xml"
              onChange={importFile}
              disabled={busy}
            />
          </label>
          {points && (
            <>
              <button
                type="button"
                className="ghost strong"
                onClick={save}
                disabled={busy || dirty || flagged.size > 0}
              >
                {busy ? t('edit.saving') : t('route.save')}
              </button>
              <button type="button" className="ghost" onClick={() => setPoints(null)} disabled={busy}>
                {t('edit.cancel')}
              </button>
            </>
          )}
          {points && dirty && <span className="muted">{t('edit.saveFirst')}</span>}
          {points && !dirty && flagged.size > 0 && <span className="muted">{t('route.cleanFirst')}</span>}
        </div>
      )}
      {hasRoute && points && <p className="hint">{t('route.replaceHint')}</p>}
    </section>
  );
}
