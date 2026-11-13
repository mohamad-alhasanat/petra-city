// SYSTEM → Choice lists (Q88, Mohamad 2026-11-07): every dropdown's options, edited here and shown at once in the
// dashboard's forms and the app's Provider Mode forms, and in the app after the next content update. Open lists take
// any number of options of Mohamad's own; built-in ones are renamed and reordered only (the app relies on their
// values). An option of his own is deleted only when no record uses it. Owner only.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { OPTION_LISTS, OPTION_LIST_NAMES, RESERVED_ACTIVITY_KINDS } from '@petra-city/shared';
import type { OptionList, OptionLists, OptionView } from '@petra-city/shared';
import { post } from '../api.ts';
import { reloadOptions, setOptions } from '../options.ts';
import { ErrorNotice, Field, Notice } from '../ui.tsx';

const OPEN = OPTION_LIST_NAMES.filter((l) => OPTION_LISTS[l].open);
const BUILT_IN = OPTION_LIST_NAMES.filter((l) => !OPTION_LISTS[l].open);

export function ChoiceLists({ list }: { list: OptionList }) {
  const { t } = useTranslation();
  const [lists, setLists] = useState<OptionLists | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [error, setError] = useState<unknown>(null);
  /** The option an error is about: shown in its row, where Mohamad is looking (null: the whole list). */
  const [errorFor, setErrorFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState('');
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    reloadOptions().then(
      (l) => active && setLists(l),
      (e: unknown) => active && setLoadError(e),
    );
    return () => {
      active = false;
    };
  }, []);

  /** Runs a change; the answer holds every list, which the forms get at once. */
  async function change(run: () => Promise<{ lists: OptionLists }>, message: string, optionId: string | null = null) {
    setBusy(true);
    setError(null);
    setErrorFor(null);
    setDone(null);
    try {
      const res = await run();
      setLists(res.lists);
      setOptions(res.lists);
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
    const words = label.trim();
    if (!words) return;
    const ok = await change(() => post('/options', { list, label: words }), t('choiceLists.added', { label: words }));
    if (ok) setLabel('');
  }

  const options = lists?.[list] ?? [];
  const move = (from: number, to: number) => {
    const ids = options.map((o) => o.id);
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved as string);
    void change(() => post('/options/order', { list, ids }), t('choiceLists.reordered'), moved ?? null);
  };
  const open = OPTION_LISTS[list].open;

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
          <p className="nav-group">{t('choiceLists.open')}</p>
          {OPEN.map((l) => (
            <a key={l} href={`#/options?list=${l}`} aria-current={l === list ? 'page' : undefined}>
              {t(`choiceLists.lists.${l}`)}
              {lists && <span className="filter-count">{lists[l]?.length ?? 0}</span>}
            </a>
          ))}
          <p className="nav-group">{t('choiceLists.builtIn')}</p>
          {BUILT_IN.map((l) => (
            <a key={l} href={`#/options?list=${l}`} aria-current={l === list ? 'page' : undefined}>
              {t(`choiceLists.lists.${l}`)}
            </a>
          ))}
        </nav>

        <section className="card" aria-labelledby="list-title">
          <h2 className="card-title" id="list-title">
            {t(`choiceLists.lists.${list}`)}
          </h2>
          <p className="hint block">{open ? t('choiceLists.openHint') : t('choiceLists.builtInHint')}</p>
          {list === 'activity_kind' && <p className="hint block">{t('choiceLists.providersHint')}</p>}
          {done && <Notice kind="success">{done}</Notice>}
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
                hint={t('choiceLists.newHint')}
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
      </div>
    </>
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
}: {
  list: OptionList;
  option: OptionView;
  first: boolean;
  last: boolean;
  busy: boolean;
  /** Why the last change to this option failed (for example: records still use it), shown in its row. */
  error: unknown;
  onMove: (step: number) => void;
  onSave: (body: { updated_at: string; label: string; providers?: boolean }) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [label, setLabel] = useState(option.label);
  const [asking, setAsking] = useState(false);
  useEffect(() => setLabel(option.label), [option.label]);
  const changed = label.trim() !== option.label && label.trim() !== '';
  const id = `option-${option.id}`;
  // Petra City's own kinds (Petra by Night, guided tours…) are never offered to providers, whatever the box says.
  const reserved = list === 'activity_kind' && (RESERVED_ACTIVITY_KINDS as readonly string[]).includes(option.value);
  return (
    <li className="option-row">
      <div className="option-name">
        <label htmlFor={id} className="visually-hidden">
          {t('choiceLists.nameOf', { value: option.value })}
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
        {list === 'activity_kind' &&
          (reserved ? (
            <span className="check-inline providers-cell muted">{t('choiceLists.notForProviders')}</span>
          ) : (
            <label className="check-inline providers-cell">
              <input
                type="checkbox"
                checked={option.providers}
                disabled={busy}
                onChange={(e) =>
                  void onSave({ updated_at: option.updated_at, label: option.label, providers: e.target.checked })
                }
              />
              {t('choiceLists.forProviders')}
            </label>
          ))}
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
        {!option.system && !asking && (
          <button type="button" className="text-button" disabled={busy} onClick={() => setAsking(true)}>
            {t('choiceLists.delete')}
          </button>
        )}
      </div>
      {/* The question and any error get a line of their own below the row, so the name box keeps its width. */}
      {!option.system && asking && (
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
