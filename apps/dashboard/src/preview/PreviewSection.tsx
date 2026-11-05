// Preview in app (task 1.8): a place or trail in a phone-sized frame, from its saved version, exactly as the content
// pack would give it to the app, in the app's dark or light theme. A trail has a Go test: a walker follows the saved
// route and the panel shows what the app will tell them. The layout is a proposal: the app's screens are designed in
// Phase 2 (Q58). Everything shown comes from the record; nothing is estimated (no walking times).
import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { WEEK_DAYS } from '@petra-city/shared';
import type { HoursInput, LocalizedText, PackPreview, ThemeName } from '@petra-city/shared';
import { api } from '../api.ts';
import { MapFallback } from '../map/MapFallback.tsx';
import { ErrorNotice, Notice, formatDay } from '../ui.tsx';
import { ExclusionList } from '../screens/PackNotices.tsx';
import {
  formatDistance,
  nextPointAfter,
  periodCovers,
  petraDay,
  positionAt,
  segmentAt,
  todayHours,
  walkOf,
} from '@petra-city/shared';
import type { Walk } from '@petra-city/shared';

const TrailPreviewMap = lazy(() => import('./TrailPreviewMap.tsx').then((m) => ({ default: m.TrailPreviewMap })));

type Values = Record<string, unknown>;
const en = (value: unknown): string => (value as LocalizedText | null | undefined)?.en ?? '';

export function PreviewSection({ type, id, revision }: { type: 'places' | 'trails'; id: string; revision: number }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // The app opens in dark (CLAUDE.md); light can be checked too.
  const [theme, setTheme] = useState<ThemeName>('dark');
  const [data, setData] = useState<PackPreview | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    api<PackPreview>(`/content/${type}/${id}/preview`).then(setData, setError);
  }, [open, type, id, revision]);

  return (
    <section className="card" aria-labelledby="preview-title">
      <h2 id="preview-title" className="card-title">
        {t('preview.title')}
      </h2>
      <p className="hint block">{t('preview.intro')}</p>
      <div className="actions wrap">
        <button type="button" className="ghost strong" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? t('preview.hide') : t('preview.show')}
        </button>
        {open && (
          <div className="segmented" role="group" aria-label={t('preview.theme')}>
            {(['dark', 'light'] as const).map((name) => (
              <button
                key={name}
                type="button"
                className="ghost"
                aria-pressed={theme === name}
                onClick={() => setTheme(name)}
              >
                {t(`preview.themes.${name}`)}
              </button>
            ))}
          </div>
        )}
      </div>
      {open && error !== null && <ErrorNotice error={error} />}
      {open && data && (
        <>
          {data.issues.length > 0 ? (
            <Notice kind="error">
              <p>{t('preview.wouldBeLeftOut')}</p>
              <ExclusionList excluded={[{ type, id, title: en(data.record.name), reasons: data.issues }]} />
            </Notice>
          ) : (
            <p className="muted">{t('preview.wouldGoIn')}</p>
          )}
          <div className="phone-bezel">
            <div className="phone-screen" data-theme={theme}>
              {type === 'places' ? <PlacePreview data={data} /> : <TrailPreview data={data} theme={theme} />}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

/** The bottom bar with the one primary action, within thumb reach (BRAND.md). */
function ActionBar({ children }: { children: ReactNode }) {
  return <div className="app-action-bar">{children}</div>;
}

function Verified({ record }: { record: Values }) {
  const { t } = useTranslation();
  const source = record.source as { name: string } | null;
  return (
    <p className="app-verified">
      {record.last_verified ? t('preview.lastVerified', { date: formatDay(String(record.last_verified)) }) : ''}
      {source ? ` · ${source.name}` : ''}
      {record.confidence === 'needs_check' ? ` · ${t('preview.needsCheck')}` : ''}
    </p>
  );
}

// ── Place ───────────────────────────────────────────────────────────────────────────────────────

function PlacePreview({ data }: { data: PackPreview }) {
  const { t } = useTranslation();
  const r = data.record as Values;
  const byId = new Map(data.media.map((m) => [m.id, m]));
  const photos = ((r.gallery as string[] | undefined) ?? []).map((m) => byId.get(m)).filter((m) => m !== undefined);
  const audio = ((r.audio as string[] | undefined) ?? []).map((m) => byId.get(m)).filter((m) => m !== undefined);
  const [index, setIndex] = useState(0);
  const [goNote, setGoNote] = useState(false);
  const photo = photos[Math.min(index, photos.length - 1)];
  const hours = r.hours as HoursInput | null;
  const now = new Date();
  const today = todayHours(hours, now);
  const period = hours?.periods.find((p) => periodCovers(p, petraDay(now).monthDay));

  const todayLine =
    today.state === 'open'
      ? t('preview.openToday', { open: today.open, close: today.close })
      : today.state === 'closed'
        ? t('preview.closedToday')
        : today.state === 'unknown'
          ? t('preview.unknownToday')
          : null;

  return (
    <>
      <div className="app-hero">
        {photo ? (
          <img src={photo.url} alt={en(photo.alt)} />
        ) : (
          <div className="app-hero-empty">{t('preview.noPhoto')}</div>
        )}
        {photo?.artistic_label && <span className="app-label">{t('preview.artistic')}</span>}
        {photos.length > 1 && (
          <div className="app-gallery-nav">
            <button type="button" onClick={() => setIndex((index + photos.length - 1) % photos.length)}>
              {t('preview.previousPhoto')}
            </button>
            <span>
              {index + 1} / {photos.length}
            </span>
            <button type="button" onClick={() => setIndex((index + 1) % photos.length)}>
              {t('preview.nextPhoto')}
            </button>
          </div>
        )}
      </div>
      <div className="app-body">
        <p className="app-eyebrow">{t(`options.place_category.${String(r.category)}`, { defaultValue: '' })}</p>
        <h3 className="app-title">{en(r.name) || t('list.untitled')}</h3>
        {todayLine && <p className={`app-today ${today.state}`}>{todayLine}</p>}
        {en(r.summary) && <p className="app-lede">{en(r.summary)}</p>}

        {audio.length > 0 && (
          <div className="app-card">
            <p className="app-card-title">{t('preview.audio')}</p>
            {audio.map((a) => (
              <div key={a.id}>
                {en(a.alt) && <p>{en(a.alt)}</p>}
                <audio controls preload="none" src={a.url} aria-label={en(a.alt) || t('preview.audio')} />
              </div>
            ))}
          </div>
        )}

        {(period !== undefined || en(r.ticket_info) !== '' || typeof r.official_url === 'string') && (
          <div className="app-card">
            <p className="app-card-title">{t('preview.facts')}</p>
            {period && (
              <>
                <p className="app-fact-label">
                  {t('preview.hours')}
                  {en(period.label) ? ` · ${en(period.label)}` : ''}
                </p>
                <table className="app-hours">
                  <tbody>
                    {WEEK_DAYS.map((day) => {
                      const v = period.days[day];
                      return (
                        <tr key={day}>
                          <th scope="row">{t(`structured.day.${day}`)}</th>
                          <td>
                            {v === null
                              ? t('preview.notKnown')
                              : v === 'closed'
                                ? t('structured.closed')
                                : `${v.open}–${v.close}`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {en(hours?.note) && <p>{en(hours?.note)}</p>}
              </>
            )}
            {en(r.ticket_info) && (
              <>
                <p className="app-fact-label">{t('preview.tickets')}</p>
                <p>{en(r.ticket_info)}</p>
              </>
            )}
            {typeof r.official_url === 'string' && (
              <a className="app-link" href={r.official_url} target="_blank" rel="noreferrer">
                {t('preview.officialSite')}
              </a>
            )}
          </div>
        )}

        {en(r.description)
          .split(/\n{2,}/)
          .filter((p) => p.trim())
          .map((p, i) => (
            <p key={i} className="app-text">
              {p}
            </p>
          ))}
        <Verified record={r} />
        <button type="button" className="app-text-link">
          {t('preview.reportError')}
        </button>
      </div>
      <ActionBar>
        {goNote && <p className="app-note">{t('preview.goPlaceNote')}</p>}
        <button type="button" className="app-go" onClick={() => setGoNote(true)}>
          {t('preview.go')}
        </button>
      </ActionBar>
    </>
  );
}

// ── Trail, with the Go test ─────────────────────────────────────────────────────────────────────

/** Metres the walker moves per second of the test (not a walking speed: the test only shows distances). */
const SPEEDS = { slow: 10, medium: 30, fast: 90 } as const;
type Speed = keyof typeof SPEEDS;

function TrailPreview({ data, theme }: { data: PackPreview; theme: ThemeName }) {
  const { t } = useTranslation();
  const r = data.record as Values;
  const walk = useMemo<Walk | null>(() => (data.route ? walkOf(data.route) : null), [data.route]);
  const closed = useMemo(() => new Set(data.closures.map((c) => c.edge_id)), [data.closures]);
  const [going, setGoing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [speed, setSpeed] = useState<Speed>('medium');

  useEffect(() => {
    if (!playing || !walk) return;
    const timer = window.setInterval(() => {
      setAt((m) => {
        const next = Math.min(walk.lengthM, m + SPEEDS[speed] / 10);
        if (next >= walk.lengthM) setPlaying(false);
        return next;
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [playing, speed, walk]);

  const facts = [
    typeof r.length_m === 'number' ? formatDistance(r.length_m) : null,
    typeof r.ascent_m === 'number' ? `↑ ${Math.round(r.ascent_m)} m` : null,
    typeof r.descent_m === 'number' ? `↓ ${Math.round(r.descent_m)} m` : null,
    typeof r.steps_count === 'number' ? t('preview.steps', { count: r.steps_count }) : null,
  ].filter(Boolean);
  const stops = walk?.points.filter((p) => p.node.type !== 'junction') ?? [];
  const reasonOf = (edgeId: string) => en(data.closures.find((c) => c.edge_id === edgeId)?.reason);

  function start(event: MouseEvent<HTMLButtonElement>) {
    setAt(0);
    setGoing(true);
    setPlaying(true);
    // The walker is on the map: bring it into view, as the app's walking screen will.
    event.currentTarget.closest('.phone-screen')?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <>
      {walk && walk.line.length > 1 ? (
        <MapFallback>
          <Suspense fallback={<div className="preview-map" aria-busy="true" />}>
            <TrailPreviewMap
              theme={theme}
              label={t('preview.trailMap')}
              walk={walk}
              closed={closed}
              walker={going ? positionAt(walk, at) : null}
            />
          </Suspense>
        </MapFallback>
      ) : (
        <div className="app-hero-empty">{t('preview.noRoute')}</div>
      )}
      <div className="app-body">
        <p className="app-eyebrow">
          {r.difficulty ? t(`options.difficulty.${String(r.difficulty)}`) : t('preview.trail')}
        </p>
        <h3 className="app-title">{en(r.name) || t('list.untitled')}</h3>
        {facts.length > 0 && <p className="app-facts">{facts.join(' · ')}</p>}
        {data.closures.length > 0 && (
          <div className="app-alert">
            <strong>{t('preview.partClosed')}</strong>
            {data.closures.map((c) => (
              <p key={c.id}>{en(c.reason)}</p>
            ))}
          </div>
        )}
        {en(r.summary) && <p className="app-lede">{en(r.summary)}</p>}
        {(r.needs_guide === true || r.needs_extra_ticket === true) && (
          <p className="app-text">
            {[
              r.needs_guide === true && t('preview.needsGuide'),
              r.needs_extra_ticket === true && t('preview.needsTicket'),
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
        {stops.length > 0 && (
          <div className="app-card">
            <p className="app-card-title">{t('preview.alongTheWay')}</p>
            <ol className="app-stops">
              {stops.map((p) => (
                <li key={`${p.node.id}:${p.atM}`}>
                  <span>
                    {t(`options.node_type.${p.node.type}`)}
                    {en(p.node.name) ? `: ${en(p.node.name)}` : ''}
                  </span>
                  <span className="app-muted">{formatDistance(p.atM)}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
        {data.places.length > 0 && (
          <div className="app-card">
            <p className="app-card-title">{t('preview.places')}</p>
            <ul className="app-stops">
              {data.places.map((p) => (
                <li key={p.id}>
                  <span>{p.title || t('list.untitled')}</span>
                  <span className="app-muted">{t(`options.place_role.${p.role}`)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <Verified record={r} />
        <button type="button" className="app-text-link">
          {t('preview.reportError')}
        </button>
      </div>
      <ActionBar>
        {going && walk ? (
          <GoPanel
            walk={walk}
            at={at}
            closed={closed}
            reasonOf={reasonOf}
            playing={playing}
            speed={speed}
            onScrub={(m) => {
              setPlaying(false);
              setAt(m);
            }}
            onPlay={() => setPlaying(at < walk.lengthM ? !playing : false)}
            onSpeed={setSpeed}
            onStop={() => {
              setPlaying(false);
              setGoing(false);
            }}
          />
        ) : (
          <>
            {!walk && <p className="app-note">{t('preview.noRouteGo')}</p>}
            <button type="button" className="app-go" onClick={start} disabled={!walk || walk.lengthM === 0}>
              {t('preview.go')}
            </button>
          </>
        )}
      </ActionBar>
    </>
  );
}

function GoPanel({
  walk,
  at,
  closed,
  reasonOf,
  playing,
  speed,
  onScrub,
  onPlay,
  onSpeed,
  onStop,
}: {
  walk: Walk;
  at: number;
  closed: ReadonlySet<string>;
  reasonOf: (edgeId: string) => string;
  playing: boolean;
  speed: Speed;
  onScrub: (m: number) => void;
  onPlay: () => void;
  onSpeed: (speed: Speed) => void;
  onStop: () => void;
}) {
  const { t } = useTranslation();
  const arrived = at >= walk.lengthM - 0.5;
  const segment = segmentAt(walk, at);
  const next = nextPointAfter(walk, at);
  const closedNow = segment && closed.has(segment.edge.id) ? segment : undefined;
  const closedAhead = walk.segments.find((s) => s.fromM > at && closed.has(s.edge.id));
  const e = segment?.edge;
  const segmentFacts = e
    ? [
        e.difficulty && t(`options.difficulty.${e.difficulty}`),
        e.steps_count !== null && t('preview.steps', { count: e.steps_count }),
        e.shade && t(`options.shade.${e.shade}`),
        e.stroller_ok === true && t('preview.strollerOk'),
        e.stroller_ok === false && t('preview.strollerNo'),
      ].filter(Boolean)
    : [];

  return (
    <div className="go-panel" aria-live="polite">
      <p className="app-card-title">{t('preview.goTest')}</p>
      {arrived ? (
        <p className="go-big">{t('preview.arrived')}</p>
      ) : next ? (
        <p className="go-big">
          {t('preview.nextIn', {
            what: `${t(`options.node_type.${next.node.type}`)}${en(next.node.name) ? `: ${en(next.node.name)}` : ''}`,
            distance: formatDistance(next.atM - at),
          })}
        </p>
      ) : (
        <p className="go-big">{t('preview.endIn', { distance: formatDistance(walk.lengthM - at) })}</p>
      )}
      {closedNow && <p className="app-alert">{t('preview.closedHere', { reason: reasonOf(closedNow.edge.id) })}</p>}
      {!closedNow && closedAhead && !arrived && (
        <p className="app-alert">
          {t('preview.closedAhead', {
            distance: formatDistance(closedAhead.fromM - at),
            reason: reasonOf(closedAhead.edge.id),
          })}
        </p>
      )}
      {segmentFacts.length > 0 && !arrived && <p className="app-muted">{segmentFacts.join(' · ')}</p>}
      <label className="go-progress">
        <span>{t('preview.walked', { walked: formatDistance(at), total: formatDistance(walk.lengthM) })}</span>
        <input
          type="range"
          min={0}
          max={Math.max(1, Math.round(walk.lengthM))}
          value={Math.round(at)}
          onChange={(event) => onScrub(Number(event.target.value))}
        />
      </label>
      <div className="go-controls">
        <button type="button" onClick={onPlay} disabled={arrived}>
          {playing ? t('preview.pause') : t('preview.play')}
        </button>
        <select
          aria-label={t('preview.speed')}
          value={speed}
          onChange={(event) => onSpeed(event.target.value as Speed)}
        >
          {(Object.keys(SPEEDS) as Speed[]).map((s) => (
            <option key={s} value={s}>
              {t(`preview.speeds.${s}`)}
            </option>
          ))}
        </select>
        <button type="button" onClick={onStop}>
          {t('preview.stop')}
        </button>
      </div>
    </div>
  );
}
