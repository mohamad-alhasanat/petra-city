// A listing's page in steps (Stage F2; Mohamad, 2026-11-18, Q178–Q181; canvas approved the same day): the step list
// with what is left to fix, Back and Next, the Recommended limit (3 per page, Q171), the listing's place in the
// Petra City order, and the live preview beside every step. ContentEdit holds the form and decides when to show it.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, PinIcon } from 'lucide-react';
import type {
  ContentDetail,
  ContentType,
  ListingRank,
  OptionLists,
  PackPreview,
  RankedCategory,
  RecommendedPick,
  ThemeName,
} from '@petra-city/shared';
import { MAX_PINS } from '@petra-city/shared';
import { api } from '../../api.ts';
import { ListingPreview } from '../../preview/ListingPreview.tsx';
import { liveRecord } from '../../preview/live.ts';
import { sectionByType, recordPath } from '../../router.ts';
import type { FormValues } from './fields.ts';
import type { Step, StepId, StepType } from './steps.ts';
import { stepWords } from './steps.ts';
import { usePublishedTrails } from './trails.ts';
import { previewTourOf } from '../../preview/tour.ts';

/** The page's name in the menu's words ("Things To Do"). */
export const pageWords = (page: RankedCategory): string => `pages.${page.replaceAll('_', '-')}.title`;

/** "1st", "2nd", "3rd", "4th"… */
export function useOrdinal(): (n: number) => string {
  const { t } = useTranslation();
  return (n: number) => t('place.position', { count: n, ordinal: true });
}

/** The steps, each with a tick when nothing is left to fix there or a dot when something is (canvas screen 1). */
export function StepList({
  type,
  steps,
  current,
  toFix,
  marked,
  onChoose,
}: {
  type: StepType;
  steps: readonly Step[];
  current: StepId;
  toFix: ReadonlySet<StepId>;
  /** Ticks and dots once the listing is saved (a new one has nothing checked yet). */
  marked: boolean;
  onChoose: (id: StepId) => void;
}) {
  const { t } = useTranslation();
  return (
    <nav className="step-list" aria-label={t('steps.label')}>
      <ol>
        {steps.map((step, i) => {
          const name = t(`steps.${stepWords(type, step.id)}`);
          const fix = marked && toFix.has(step.id);
          const done = marked && !fix && step.id !== 'publish';
          return (
            <li key={step.id}>
              <button
                type="button"
                className="step-link"
                data-state={fix ? 'fix' : done ? 'done' : undefined}
                aria-current={step.id === current ? 'step' : undefined}
                aria-label={fix ? t('steps.nameToFix', { name }) : done ? t('steps.nameDone', { name }) : undefined}
                onClick={() => onChoose(step.id)}
              >
                <span className="step-number" aria-hidden="true">
                  {done ? <CheckIcon size={16} strokeWidth={2.5} /> : i + 1}
                </span>
                <span className="step-name">{name}</span>
                {fix && <span className="step-dot" aria-hidden="true" />}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="hint step-save-hint">{t('steps.oneSave')}</p>
    </nav>
  );
}

/** Back and Next, naming the step they lead to. */
export function StepFooter({
  type,
  steps,
  current,
  onChoose,
}: {
  type: StepType;
  steps: readonly Step[];
  current: StepId;
  onChoose: (id: StepId) => void;
}) {
  const { t } = useTranslation();
  const index = steps.findIndex((s) => s.id === current);
  const before = steps[index - 1];
  const after = steps[index + 1];
  return (
    <div className="step-footer">
      {before ? (
        <button type="button" className="ghost" onClick={() => onChoose(before.id)}>
          <ChevronLeftIcon size={16} aria-hidden="true" />
          {t(`steps.${stepWords(type, before.id)}`)}
        </button>
      ) : (
        <span />
      )}
      {after && (
        <button type="button" className="ghost" onClick={() => onChoose(after.id)}>
          {t(`steps.${stepWords(type, after.id)}`)}
          <ChevronRightIcon size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/**
 * Mohamad's Recommended tick on one of the five pages (Q171): at most 3 per page come first, labelled. With 3 already
 * picked the tick is greyed out and names them; the server refuses a 4th as well (two people saving at once).
 */
export function RecommendedCard({
  page,
  picks,
  checked,
  editable,
  error,
  onChange,
}: {
  page: RankedCategory;
  /** The page's other picks; null before a new listing is created. */
  picks: readonly RecommendedPick[] | null;
  checked: boolean;
  editable: boolean;
  error: string | undefined;
  onChange: (checked: boolean) => void;
}) {
  const { t } = useTranslation();
  const pageName = t(pageWords(page));
  const others = picks ?? [];
  const full = !checked && others.length >= MAX_PINS;
  const described = ['recommended-hint', full ? 'recommended-full' : null, error ? 'recommended-error' : null]
    .filter(Boolean)
    .join(' ');
  return (
    <section className="card" aria-labelledby="pick-title">
      <div className="card-head-row">
        <h2 className="card-title" id="pick-title">
          {t('picks.title')}
        </h2>
        {picks && (
          <span className="muted">
            {t('picks.count', { count: others.length + (checked ? 1 : 0), max: MAX_PINS, page: pageName })}
          </span>
        )}
      </div>
      <div className="field">
        <label className="day-check" htmlFor="recommended">
          <input
            id="recommended"
            type="checkbox"
            checked={checked}
            disabled={!editable || full}
            onChange={(e) => onChange(e.target.checked)}
            aria-invalid={error ? true : undefined}
            aria-describedby={described}
          />
          {t('picks.label')}
        </label>
        {full && (
          <p id="recommended-full" className="pick-full">
            {t('picks.full', { count: others.length, page: pageName })}{' '}
            {others.map((pick, i) => {
              const section = sectionByType(pick.type);
              return (
                <span key={pick.id}>
                  {section ? <a href={`#${recordPath(section, pick.id, 'publish')}`}>{pick.title}</a> : pick.title}
                  {i < others.length - 2 ? ', ' : i === others.length - 2 ? ` ${t('picks.and')} ` : '.'}
                </span>
              );
            })}{' '}
            {t('picks.untick')}
          </p>
        )}
        <p id="recommended-hint" className="hint">
          {t('picks.hint')}
        </p>
        {error && (
          <p id="recommended-error" className="field-error">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

/** The listing's place on its page as visitors see it now, and its four parts (canvas screen 2). */
export function PlaceCard({
  page,
  rank,
  outOfApp,
}: {
  page: RankedCategory;
  rank: ListingRank | null;
  /** Published, but out of the app for its business's licence documents (Stage F6). */
  outOfApp: boolean;
}) {
  const { t } = useTranslation();
  const ordinal = useOrdinal();
  const pageName = t(pageWords(page));
  return (
    <section className="card place-card" aria-labelledby="place-title">
      <h2 className="card-title" id="place-title">
        {t('place.title', { page: pageName })}
      </h2>
      {rank ? (
        <>
          <p className="place-line">
            <span className="place-big">{ordinal(rank.position)}</span>
            <span>{t('place.of', { total: rank.total, score: rank.parts.total.toFixed(1) })}</span>
          </p>
          {rank.pinned && (
            <p className="pick-mark">
              <PinIcon size={14} aria-hidden="true" />
              {t('place.recommended')}
            </p>
          )}
          <PartBars rank={rank} />
          <p className="hint">{t('place.note')}</p>
        </>
      ) : (
        <p className="hint">{t(outOfApp ? 'place.outOfApp' : 'place.notLive')}</p>
      )}
    </section>
  );
}

/** The four parts as bars: guest rating, listing quality, reliability (booked pages), new on Petra City. */
export function PartBars({ rank }: { rank: ListingRank }) {
  const { t } = useTranslation();
  const parts = (['rating', 'quality', 'reliability', 'fresh'] as const).filter((p) => rank.weights[p] > 0);
  return (
    <ul className="part-bars">
      {parts.map((part) => {
        const max = rank.weights[part];
        const points = rank.parts[part];
        return (
          <li key={part}>
            <span className="part-row">
              <span>{t(`place.parts.${part}`)}</span>
              <strong>{t('place.points', { points: points.toFixed(1), max })}</strong>
            </span>
            <span className="part-track" aria-hidden="true">
              <span className="part-fill" style={{ width: `${Math.round((points / max) * 100)}%` }} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The live preview beside the steps (Q180): the saved version's photos with the form's values over them. On a narrow
 * screen it folds under the step, opened with its button.
 */
export function PreviewColumn({
  type,
  stepType,
  page,
  detail,
  values,
  dirty,
  lists,
  step,
}: {
  type: ContentType;
  stepType: StepType;
  page: RankedCategory;
  detail: ContentDetail | null;
  values: FormValues;
  dirty: boolean;
  lists: OptionLists | null;
  step: StepId;
}) {
  const { t } = useTranslation();
  const [theme, setTheme] = useState<ThemeName>('dark');
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<PackPreview | null>(null);
  const id = detail?.record.id ?? null;

  // The saved version as the content pack prepares it: its photos in order (again after a save or a photo change).
  useEffect(() => {
    if (!id) return;
    let active = true;
    api<PackPreview>(`/content/${type}/${id}/preview`).then(
      (found) => active && setSaved(found),
      () => active && setSaved(null),
    );
    return () => {
      active = false;
    };
  }, [type, id, detail]);

  const record = liveRecord(
    type,
    values,
    (detail?.record ?? null) as Record<string, unknown> | null,
    (saved?.record ?? null) as Record<string, unknown> | null,
  );
  const state = dirty || !detail ? 'notSaved' : detail.record.status === 'published' ? 'inApp' : 'savedOnly';
  // A tour's trail by name, and its stops still waiting for their name or spot (Stage F3).
  const trails = usePublishedTrails(page === 'tour_guides');
  const tour = page === 'tour_guides' ? previewTourOf(record) : null;
  const trailName = tour?.trailId ? (trails?.find((trail) => trail.id === tour.trailId)?.title ?? null) : null;

  return (
    <aside className="step-preview" data-open={open} aria-labelledby="preview-heading">
      <div className="preview-head">
        <h2 className="card-title" id="preview-heading">
          {t('steps.preview')}
        </h2>
        <span className={`badge preview-state ${state}`}>{t(`steps.previewState.${state}`)}</span>
      </div>
      <button type="button" className="ghost preview-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? t('steps.previewHide') : t('steps.previewShow')}
      </button>
      <div className="preview-body">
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
        <ListingPreview
          type={stepType}
          page={page}
          record={record}
          photos={saved?.media.filter((m) => m.kind === 'image') ?? []}
          host={detail?.provider?.business_name ?? null}
          rating={detail?.rank?.rating ?? null}
          lists={lists}
          theme={theme}
          step={step}
          trailName={trailName}
        />
        {tour && tour.waiting.length > 0 && (
          <p className="hint">
            {t('steps.stopsWaiting', { count: tour.waiting.length, list: tour.waiting.join(', ') })}
          </p>
        )}
        <p className="hint">{t('steps.previewHint')}</p>
      </div>
    </aside>
  );
}
