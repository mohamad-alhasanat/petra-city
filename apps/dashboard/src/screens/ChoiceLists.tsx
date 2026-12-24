// SYSTEM → Choice lists (Q88, Mohamad 2026-11-07): every dropdown's options, edited here and shown at once in the
// dashboard's forms and the app's Provider Mode forms, and in the app after the next content update. Open lists take
// any number of options; any of them, built in or not, is deleted once no record uses it (Q142), except the price units
// bookings count with. Providers can choose every option (Q150). A built-in list's values stay (the app relies on
// them): renamed and reordered only. Owner only.
//
// "Suggested by providers" (Part 4, Q143 A, from the canvas approved 2026-11-16): the options providers typed in the
// app because a list had nothing that fits. Their listing uses them already; Mohamad approves one (renamed if he
// likes), so every provider can choose it, or puts one of his own in its place.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { OPTION_LISTS, OPTION_LIST_NAMES, canDeleteOption, isNeededOption } from '@petra-city/shared';
import type {
  InterestRules,
  OptionList,
  OptionLists,
  OptionSuggestionView,
  OptionView,
  PackResult,
} from '@petra-city/shared';
import { api, post } from '../api.ts';
import { marketplaceChanged } from '../marketplace.ts';
import { reloadOptions, setOptions } from '../options.ts';
import { providerPath, recordPath, sectionByType } from '../router.ts';
import { ErrorNotice, Field, Notice, formatDate } from '../ui.tsx';
import { PackResultNotice } from './PackNotices.tsx';
import { InterestRulesEditor, interestSummary } from './InterestRules.tsx';
import { StayDistanceCard } from './StayDistanceCard.tsx';

const OPEN = OPTION_LIST_NAMES.filter((l) => OPTION_LISTS[l].open);
const BUILT_IN = OPTION_LIST_NAMES.filter((l) => !OPTION_LISTS[l].open);

/** What a change on this page answers: every list, and what still waits when it was about a suggestion. */
interface Answer {
  readonly lists: OptionLists;
  readonly suggestions?: readonly OptionSuggestionView[];
  readonly pack?: PackResult | null;
}

/** The lists with a word of their own under their name. */
const HINTED: ReadonlySet<string> = new Set([
  'activity_kind',
  'price_unit',
  'document_type',
  'facility',
  'room_feature',
  'bed_type',
  'official_rating',
  'dietary',
  'restaurant_feature',
  'meal',
  'trip_interest',
  'vehicle_feature',
]);
/** The lists whose own word replaces the general one (official ratings: only Mohamad sets a stay's). */
const OWN_HINT: ReadonlySet<string> = new Set(['official_rating', 'meal', 'trip_interest']);

export function ChoiceLists({ list }: { list: OptionList | 'suggested' | 'distances' }) {
  const { t } = useTranslation();
  const [lists, setLists] = useState<OptionLists | null>(null);
  const [suggestions, setSuggestions] = useState<readonly OptionSuggestionView[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [error, setError] = useState<unknown>(null);
  /** The option an error is about: shown in its row, where Mohamad is looking (null: the whole list). */
  const [errorFor, setErrorFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [pack, setPack] = useState<PackResult | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([reloadOptions(), api<{ suggestions: OptionSuggestionView[] }>('/options/suggestions')]).then(
      ([l, s]) => {
        if (!active) return;
        setLists(l);
        setSuggestions(s.suggestions);
      },
      (e: unknown) => active && setLoadError(e),
    );
    return () => {
      active = false;
    };
  }, []);

  /** Runs a change; the answer holds every list, which the forms get at once. */
  async function change(run: () => Promise<Answer>, message: string, optionId: string | null = null) {
    setBusy(true);
    setError(null);
    setErrorFor(null);
    setDone(null);
    setPack(null);
    try {
      const res = await run();
      setLists(res.lists);
      setOptions(res.lists);
      if (res.suggestions) {
        setSuggestions(res.suggestions);
        // The menu and Home count what waits.
        marketplaceChanged();
      }
      setPack(res.pack ?? null);
      setDone(message);
      return true;
    } catch (e) {
      setError(e);
      setErrorFor(optionId);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!optionList) return;
    const words = label.trim();
    if (!words) return;
    const ok = await change(
      () => post('/options', { list: optionList, label: words }),
      t('choiceLists.added', { label: words }),
    );
    if (ok) setLabel('');
  }

  const suggestedView = list === 'suggested';
  // Distances on Accommodation (Stage F8): a setting of its own, shown where a list would be.
  const distancesView = list === 'distances';
  const optionList: OptionList | null = list === 'suggested' || list === 'distances' ? null : list;
  const all = optionList ? (lists?.[optionList] ?? []) : [];
  // A provider's option waiting for review shows under "Suggested by providers", not in its list (Part 4).
  const options = all.filter((o) => !o.waiting);
  const move = (from: number, to: number) => {
    if (!optionList) return;
    const ids = options.map((o) => o.id);
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved as string);
    // The waiting options keep their places after the list's own.
    const order = [...ids, ...all.filter((o) => o.waiting).map((o) => o.id)];
    void change(
      () => post('/options/order', { list: optionList, ids: order }),
      t('choiceLists.reordered'),
      moved ?? null,
    );
  };
  const open = optionList !== null && OPTION_LISTS[optionList].open;
  const waitingIn = (l: OptionList) => suggestions?.filter((s) => s.list === l).length ?? 0;

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{t('nav.groups.settings')}</p>
          <h1>{t('choiceLists.title')}</h1>
          <p className="lede">{t('choiceLists.lede')}</p>
        </div>
      </div>

      <div className="choice-lists">
        <nav className="list-picker" aria-label={t('choiceLists.pickLabel')}>
          <p className="nav-group">{t('choiceLists.toReview')}</p>
          <a href="#/options?list=suggested" aria-current={suggestedView ? 'page' : undefined}>
            {t('choiceLists.suggested.title')}
            {suggestions && suggestions.length > 0 && <span className="menu-count">{suggestions.length}</span>}
          </a>
          <p className="nav-group">{t('choiceLists.open')}</p>
          {OPEN.map((l) => (
            <a key={l} href={`#/options?list=${l}`} aria-current={l === list ? 'page' : undefined}>
              {t(`choiceLists.lists.${l}`)}
              {lists && (
                <span className="filter-count">
                  {waitingIn(l) > 0
                    ? t('choiceLists.countWithNew', {
                        count: (lists[l] ?? []).filter((o) => !o.waiting).length,
                        waiting: waitingIn(l),
                      })
                    : (lists[l]?.length ?? 0)}
                </span>
              )}
            </a>
          ))}
          <p className="nav-group">{t('choiceLists.builtIn')}</p>
          {BUILT_IN.map((l) => (
            <a key={l} href={`#/options?list=${l}`} aria-current={l === list ? 'page' : undefined}>
              {t(`choiceLists.lists.${l}`)}
            </a>
          ))}
          <p className="nav-group">{t('choiceLists.placesGroup')}</p>
          <a href="#/options?list=distances" aria-current={distancesView ? 'page' : undefined}>
            {t('stayDistance.title')}
          </a>
        </nav>

        {list === 'suggested' ? (
          <section className="card" aria-labelledby="list-title">
            <h2 className="card-title" id="list-title">
              {t('choiceLists.suggested.title')}
            </h2>
            <p className="hint block">{t('choiceLists.suggested.hint')}</p>
            {done && <Notice kind="success">{done}</Notice>}
            <PackResultNotice result={pack} />
            {loadError !== null && <ErrorNotice error={loadError} />}
            {!suggestions && loadError === null && <p className="muted">{t('app.loading')}</p>}
            {suggestions && suggestions.length === 0 && (
              <p className="muted suggestion-empty">{t('choiceLists.suggested.empty')}</p>
            )}
            {suggestions && suggestions.length > 0 && (
              <ol className="suggestion-rows">
                {suggestions.map((s) => (
                  <SuggestionRow
                    key={s.id}
                    suggestion={s}
                    yours={(lists?.[s.list] ?? []).filter((o) => !o.waiting)}
                    busy={busy}
                    error={errorFor === s.id ? error : null}
                    onApprove={(words) =>
                      change(
                        () =>
                          post(`/options/${s.id}/approve`, {
                            updated_at: s.updated_at,
                            ...(words !== s.label ? { label: words } : {}),
                          }),
                        words !== s.label
                          ? t('choiceLists.suggested.renamedDone', {
                              label: words,
                              list: t(`choiceLists.lists.${s.list}`),
                            })
                          : t('choiceLists.suggested.approvedDone', {
                              label: words,
                              list: t(`choiceLists.lists.${s.list}`),
                            }),
                        s.id,
                      )
                    }
                    onSwap={(to) =>
                      change(
                        () => post(`/options/${s.id}/swap`, { updated_at: s.updated_at, to: to.id }),
                        t('choiceLists.suggested.swappedDone', { label: s.label, to: to.label }),
                        s.id,
                      )
                    }
                    onDelete={() =>
                      change(
                        () => post(`/options/${s.id}/delete`, {}),
                        t('choiceLists.deleted', { label: s.label }),
                        s.id,
                      )
                    }
                  />
                ))}
              </ol>
            )}
            <p className="hint block">{t('choiceLists.suggested.notUnits')}</p>
          </section>
        ) : list === 'distances' ? (
          <StayDistanceCard />
        ) : (
          <section className="card" aria-labelledby="list-title">
            <h2 className="card-title" id="list-title">
              {t(`choiceLists.lists.${list}`)}
            </h2>
            {!OWN_HINT.has(list) && (
              <p className="hint block">{open ? t('choiceLists.openHint') : t('choiceLists.builtInHint')}</p>
            )}
            {HINTED.has(list) && <p className="hint block">{t(`choiceLists.listHint.${list}`)}</p>}
            {waitingIn(list) > 0 && (
              <p className="hint block">
                <a href="#/options?list=suggested">{t('choiceLists.waitingHere', { count: waitingIn(list) })}</a>
              </p>
            )}
            {done && <Notice kind="success">{done}</Notice>}
            {/* Saving what a Trip interest includes builds the content pack (Q284): its version, or why it failed. */}
            <PackResultNotice result={pack} />
            {loadError !== null && <ErrorNotice error={loadError} />}
            {error !== null && errorFor === null && <ErrorNotice error={error} />}
            {!lists && loadError === null && <p className="muted">{t('app.loading')}</p>}
            {lists && options.length === 0 && <p className="muted">{t('choiceLists.empty')}</p>}
            {options.length > 0 && (
              <ol className="option-rows">
                {options.map((option, i) => (
                  <OptionRow
                    key={option.id}
                    list={list}
                    option={option}
                    first={i === 0}
                    last={i === options.length - 1}
                    busy={busy}
                    error={errorFor === option.id ? error : null}
                    onMove={(step) => move(i, i + step)}
                    kinds={lists?.activity_kind ?? []}
                    onRules={(rules) =>
                      change(
                        () => post(`/options/${option.id}/rules`, { updated_at: option.updated_at, rules }),
                        t('interestRules.saved', { label: option.label }),
                        option.id,
                      )
                    }
                    onSave={(body) =>
                      change(
                        () => post(`/options/${option.id}`, body),
                        t('choiceLists.saved', { label: body.label }),
                        option.id,
                      )
                    }
                    onDelete={() =>
                      change(
                        () => post(`/options/${option.id}/delete`, {}),
                        t('choiceLists.deleted', { label: option.label }),
                        option.id,
                      )
                    }
                  />
                ))}
              </ol>
            )}
            {open && lists && (
              <form className="option-add" onSubmit={(e) => void add(e)}>
                <Field
                  id="new-option"
                  label={t('choiceLists.newLabel')}
                  hint={t(`choiceLists.newHintFor.${list}`, { defaultValue: t('choiceLists.newHint') })}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  maxLength={80}
                />
                <button type="submit" className="primary" disabled={busy || label.trim() === ''}>
                  {busy ? t('edit.saving') : t('choiceLists.add')}
                </button>
              </form>
            )}
          </section>
        )}
      </div>
    </>
  );
}

/**
 * A provider's own option (Part 4): its words, its list, who typed them, the listings that use it and when; Approve,
 * Rename (then approve) or Use one of yours. One no listing uses any more can be deleted (asked once more).
 */
function SuggestionRow({
  suggestion: s,
  yours,
  busy,
  error,
  onApprove,
  onSwap,
  onDelete,
}: {
  suggestion: OptionSuggestionView;
  /** Mohamad's own options of the same list. */
  yours: readonly OptionView[];
  busy: boolean;
  error: unknown;
  onApprove: (words: string) => Promise<boolean>;
  onSwap: (to: OptionView) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'rename' | 'swap' | 'delete' | null>(null);
  const [words, setWords] = useState(s.label);
  const [to, setTo] = useState('');
  const id = `suggestion-${s.id}`;
  const toggle = (next: 'rename' | 'swap') => setMode((m) => (m === next ? null : next));
  const chosen = yours.find((o) => o.id === to) ?? null;
  return (
    <li className="suggestion-row" aria-labelledby={`${id}-words`}>
      <div className="suggestion-head">
        <div className="suggestion-text">
          <p className="suggestion-words">
            <span id={`${id}-words`}>{s.label}</span>
            <span className="pill">{t(`choiceLists.lists.${s.list}`)}</span>
          </p>
          <p className="muted small suggestion-meta">
            {s.provider ? (
              <a href={`#${providerPath(s.provider.id)}`}>{s.provider.name}</a>
            ) : (
              t('choiceLists.suggested.providerGone')
            )}
            {s.listings.map((l) => {
              const section = sectionByType(l.type);
              return (
                <span key={l.id}>
                  {' · '}
                  {t('choiceLists.suggested.on')}{' '}
                  {section ? (
                    <a href={`#${recordPath(section, l.id)}`}>{l.name || t('choiceLists.suggested.unnamed')}</a>
                  ) : (
                    l.name
                  )}
                </span>
              );
            })}
            {' · '}
            {formatDate(s.created_at)}
          </p>
          {s.listings.length === 0 && <p className="muted small">{t('choiceLists.suggested.unused')}</p>}
        </div>
        <div className="actions wrap">
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => void onApprove(s.label)}
            aria-label={t('choiceLists.suggested.approveLabel', { label: s.label })}
          >
            {t('choiceLists.suggested.approve')}
          </button>
          <button
            type="button"
            className="ghost"
            disabled={busy}
            aria-expanded={mode === 'rename'}
            aria-controls={`${id}-rename`}
            onClick={() => toggle('rename')}
          >
            {t('choiceLists.suggested.rename')}
          </button>
          <button
            type="button"
            className="ghost"
            disabled={busy || yours.length === 0}
            aria-expanded={mode === 'swap'}
            aria-controls={`${id}-swap`}
            onClick={() => toggle('swap')}
          >
            {t('choiceLists.suggested.swap')}
          </button>
          {s.listings.length === 0 && mode !== 'delete' && (
            <button type="button" className="text-button" disabled={busy} onClick={() => setMode('delete')}>
              {t('choiceLists.delete')}
            </button>
          )}
        </div>
      </div>

      {mode === 'rename' && (
        <form
          id={`${id}-rename`}
          className="suggestion-below"
          onSubmit={(e) => {
            e.preventDefault();
            const next = words.trim();
            if (next) void onApprove(next);
          }}
        >
          <Field
            id={`${id}-words-input`}
            label={t('choiceLists.suggested.newWords')}
            hint={t('choiceLists.suggested.renameHint')}
            value={words}
            maxLength={80}
            onChange={(e) => setWords(e.target.value)}
          />
          <div className="actions wrap">
            <button type="submit" className="primary" disabled={busy || words.trim() === ''}>
              {t('choiceLists.suggested.renameAndApprove')}
            </button>
            <button type="button" className="text-button" onClick={() => setMode(null)}>
              {t('edit.cancel')}
            </button>
          </div>
        </form>
      )}

      {mode === 'swap' && (
        <form
          id={`${id}-swap`}
          className="suggestion-below"
          onSubmit={(e) => {
            e.preventDefault();
            if (chosen) void onSwap(chosen);
          }}
        >
          <div className="field">
            <label htmlFor={`${id}-to`}>
              {t('choiceLists.suggested.swapLabel', { list: t(`choiceLists.lists.${s.list}`) })}
            </label>
            <select id={`${id}-to`} value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">{t('edit.choose')}</option>
              {yours.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            <p className="hint">{t('choiceLists.suggested.swapHint')}</p>
          </div>
          <div className="actions wrap">
            <button type="submit" className="primary" disabled={busy || !chosen}>
              {t('choiceLists.suggested.swapDo')}
            </button>
            <button type="button" className="text-button" onClick={() => setMode(null)}>
              {t('edit.cancel')}
            </button>
          </div>
        </form>
      )}

      {mode === 'delete' && (
        <div className="suggestion-below ask-inline">
          <span>{t('choiceLists.deleteQuestion')}</span>
          <button
            type="button"
            className="text-button strong"
            disabled={busy}
            onClick={() => void onDelete().then(() => setMode(null))}
          >
            {t('choiceLists.delete')}
          </button>
          <button type="button" className="text-button" onClick={() => setMode(null)}>
            {t('edit.cancel')}
          </button>
        </div>
      )}

      {error !== null && (
        <div className="suggestion-below">
          <ErrorNotice error={error} />
        </div>
      )}
    </li>
  );
}

function OptionRow({
  list,
  option,
  first,
  last,
  busy,
  error,
  onMove,
  onSave,
  onDelete,
  kinds,
  onRules,
}: {
  list: OptionList;
  option: OptionView;
  first: boolean;
  last: boolean;
  busy: boolean;
  /** Why the last change to this option failed (for example: records still use it), shown in its row. */
  error: unknown;
  onMove: (step: number) => void;
  onSave: (body: { updated_at: string; label: string }) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
  /** Trip interests (Stage G1): the Things To Do types to choose from, and saving what the interest includes. */
  kinds: readonly OptionView[];
  onRules: (rules: InterestRules) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [label, setLabel] = useState(option.label);
  const [asking, setAsking] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  useEffect(() => setLabel(option.label), [option.label]);
  const changed = label.trim() !== option.label && label.trim() !== '';
  const id = `option-${option.id}`;
  const deletable = canDeleteOption(list, option.value);
  return (
    <li className="option-row">
      <div className="option-name">
        <label htmlFor={id} className="visually-hidden">
          {t('choiceLists.nameOf', { value: option.label })}
        </label>
        <input
          id={id}
          className="input"
          value={label}
          maxLength={80}
          onChange={(e) => setLabel(e.target.value)}
          disabled={busy}
        />
        <span className="muted small">
          {option.system ? t('choiceLists.builtInBadge') : t('choiceLists.ownBadge')} · {option.value}
        </span>
      </div>
      <div className="actions wrap">
        {changed && (
          <button
            type="button"
            className="ghost strong"
            disabled={busy}
            onClick={() => void onSave({ updated_at: option.updated_at, label: label.trim() })}
          >
            {t('edit.save')}
          </button>
        )}
        <button
          type="button"
          className="text-button"
          disabled={busy || first}
          onClick={() => onMove(-1)}
          aria-label={t('choiceLists.upLabel', { label: option.label })}
        >
          {t('media.earlier')}
        </button>
        <button
          type="button"
          className="text-button"
          disabled={busy || last}
          onClick={() => onMove(1)}
          aria-label={t('choiceLists.downLabel', { label: option.label })}
        >
          {t('media.later')}
        </button>
        {list === 'trip_interest' && (
          <button
            type="button"
            className="ghost"
            disabled={busy}
            aria-expanded={rulesOpen}
            aria-controls={`rules-${option.id}`}
            onClick={() => setRulesOpen((o) => !o)}
            aria-label={t('interestRules.openLabel', { label: option.label })}
          >
            {t('interestRules.open')}
          </button>
        )}
        {deletable && !asking && (
          <button
            type="button"
            className="text-button"
            disabled={busy}
            onClick={() => setAsking(true)}
            aria-label={t('choiceLists.deleteLabel', { label: option.label })}
          >
            {t('choiceLists.delete')}
          </button>
        )}
        {isNeededOption(list, option.value) && (
          <span className="muted small needed-note">
            {t(list === 'official_rating' ? 'choiceLists.neededRating' : 'choiceLists.needed')}
          </span>
        )}
      </div>
      {list === 'trip_interest' && !rulesOpen && (
        <p className="option-below muted small">{interestSummary(option, kinds, t)}</p>
      )}
      {list === 'trip_interest' && rulesOpen && (
        <InterestRulesEditor
          option={option}
          kinds={kinds}
          busy={busy}
          onSave={onRules}
          onClose={() => setRulesOpen(false)}
        />
      )}
      {/* The question and any error get a line of their own below the row, so the name box keeps its width. */}
      {deletable && asking && (
        <div className="option-below ask-inline">
          <span>{t('choiceLists.deleteQuestion')}</span>
          <button
            type="button"
            className="text-button strong"
            disabled={busy}
            onClick={() => void onDelete().then(() => setAsking(false))}
          >
            {t('choiceLists.delete')}
          </button>
          <button type="button" className="text-button" onClick={() => setAsking(false)}>
            {t('edit.cancel')}
          </button>
        </div>
      )}
      {error !== null && (
        <div className="option-below">
          <ErrorNotice error={error} />
        </div>
      )}
    </li>
  );
}
