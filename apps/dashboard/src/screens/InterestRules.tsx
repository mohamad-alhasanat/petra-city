// Choice lists → Trip interests (Stage G1, Q284): what one interest includes. The app's categories it takes stops from;
// for Things To Do, any type or only the ones chosen here; and the trails it includes: none, all, or the ones chosen
// here. Visitors pick interests in step 3 of Plan my trip; what matches comes first in their plan (Q286).
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { INTEREST_CATEGORIES, INTEREST_TRAILS, interestRulesOf } from '@petra-city/shared';
import type { ContentListItem, InterestRules, OptionView } from '@petra-city/shared';
import { api } from '../api.ts';
import { CheckField, ErrorNotice } from '../ui.tsx';

/** The trails Mohamad can choose from, loaded once for every interest on the page. */
let trailsLoad: Promise<ContentListItem[]> | null = null;
const loadTrails = () =>
  (trailsLoad ??= api<{ items: ContentListItem[] }>('/content/trails').then(
    (r) => r.items,
    (e: unknown) => {
      trailsLoad = null;
      throw e;
    },
  ));

const sorted = <T extends { label: string }>(list: readonly T[]) =>
  [...list].sort((a, b) => a.label.localeCompare(b.label));

/** What an interest includes, in one line under its name: its categories, Things To Do types and trails. */
export function interestSummary(option: OptionView, kinds: readonly OptionView[], t: TFunction): string {
  const rules = interestRulesOf(option.rules);
  const parts: string[] = [];
  if (rules.categories.length > 0) {
    parts.push(rules.categories.map((c) => t(`interestRules.category.${c}`)).join(', '));
  }
  if (rules.categories.includes('things_to_do')) {
    const names = (rules.kinds ?? []).map((k) => kinds.find((o) => o.value === k)?.label ?? k);
    parts.push(
      rules.kinds === null
        ? t('interestRules.summary.anyKind')
        : names.length === 0
          ? t('interestRules.summary.noKind')
          : t('interestRules.summary.kinds', { names: names.join(', ') }),
    );
  }
  if (rules.trails !== 'none') {
    parts.push(
      rules.trails === 'all'
        ? t('interestRules.summary.allTrails')
        : t('interestRules.summary.trails', { count: rules.trail_ids.length }),
    );
  }
  return parts.length === 0
    ? t('interestRules.summary.nothing')
    : t('interestRules.summary.includes', { parts: parts.join(' · ') });
}

export function InterestRulesEditor({
  option,
  kinds,
  busy,
  onSave,
  onClose,
}: {
  option: OptionView;
  /** The Things To Do types (the `activity_kind` list) to choose from. */
  kinds: readonly OptionView[];
  busy: boolean;
  onSave: (rules: InterestRules) => Promise<boolean>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [rules, setRules] = useState<InterestRules>(() => interestRulesOf(option.rules));
  const [trails, setTrails] = useState<ContentListItem[] | null>(null);
  const [trailsError, setTrailsError] = useState<unknown>(null);
  const id = `rules-${option.id}`;

  useEffect(() => setRules(interestRulesOf(option.rules)), [option.rules]);
  useEffect(() => {
    if (rules.trails !== 'chosen' || trails) return;
    let active = true;
    loadTrails().then(
      (items) => active && setTrails(items),
      (e: unknown) => active && setTrailsError(e),
    );
    return () => {
      active = false;
    };
  }, [rules.trails, trails]);

  const toggle = <T extends string>(list: readonly T[], value: T, on: boolean): T[] =>
    on ? [...list.filter((v) => v !== value), value] : list.filter((v) => v !== value);
  const changed = JSON.stringify(rules) !== JSON.stringify(interestRulesOf(option.rules));
  const thingsToDo = rules.categories.includes('things_to_do');
  const kindOptions = sorted(kinds.filter((k) => !k.waiting));
  const trailOptions = sorted((trails ?? []).map((trail) => ({ id: trail.id, label: trail.title, live: trail.live })));

  return (
    <div className="option-below interest-rules" id={id}>
      <fieldset className="interest-part">
        <legend>{t('interestRules.categories')}</legend>
        <div className="interest-checks">
          {INTEREST_CATEGORIES.map((category) => (
            <CheckField
              key={category}
              id={`${id}-cat-${category}`}
              label={t(`interestRules.category.${category}`)}
              checked={rules.categories.includes(category)}
              onChange={(on) => setRules({ ...rules, categories: toggle(rules.categories, category, on) })}
            />
          ))}
        </div>
      </fieldset>

      {thingsToDo && (
        <fieldset className="interest-part">
          <legend>{t('interestRules.kinds')}</legend>
          <div className="interest-radios" role="radiogroup">
            {(['any', 'only'] as const).map((choice) => (
              <label key={choice} className="day-check" htmlFor={`${id}-kinds-${choice}`}>
                <input
                  id={`${id}-kinds-${choice}`}
                  type="radio"
                  name={`${id}-kinds`}
                  checked={choice === 'any' ? rules.kinds === null : rules.kinds !== null}
                  onChange={() => setRules({ ...rules, kinds: choice === 'any' ? null : [] })}
                />
                {t(`interestRules.kindsChoice.${choice}`)}
              </label>
            ))}
          </div>
          {rules.kinds !== null && (
            <>
              {rules.kinds.length === 0 && <p className="hint">{t('interestRules.kindsNone')}</p>}
              <div className="interest-checks">
                {kindOptions.map((kind) => (
                  <CheckField
                    key={kind.id}
                    id={`${id}-kind-${kind.value}`}
                    label={kind.label}
                    checked={rules.kinds?.includes(kind.value) ?? false}
                    onChange={(on) => setRules({ ...rules, kinds: toggle(rules.kinds ?? [], kind.value, on) })}
                  />
                ))}
              </div>
            </>
          )}
        </fieldset>
      )}

      <fieldset className="interest-part">
        <legend>{t('interestRules.trails')}</legend>
        <div className="interest-radios" role="radiogroup">
          {INTEREST_TRAILS.map((choice) => (
            <label key={choice} className="day-check" htmlFor={`${id}-trails-${choice}`}>
              <input
                id={`${id}-trails-${choice}`}
                type="radio"
                name={`${id}-trails`}
                checked={rules.trails === choice}
                onChange={() =>
                  setRules({ ...rules, trails: choice, trail_ids: choice === 'chosen' ? rules.trail_ids : [] })
                }
              />
              {t(`interestRules.trailsChoice.${choice}`)}
            </label>
          ))}
        </div>
        {rules.trails === 'chosen' && (
          <>
            {trailsError !== null && <ErrorNotice error={trailsError} />}
            {!trails && trailsError === null && <p className="muted">{t('app.loading')}</p>}
            {trails && trailOptions.length === 0 && <p className="muted">{t('interestRules.noTrails')}</p>}
            {trails && rules.trail_ids.length === 0 && trailOptions.length > 0 && (
              <p className="hint">{t('interestRules.trailsNone')}</p>
            )}
            <div className="interest-checks">
              {trailOptions.map((trail) => (
                <CheckField
                  key={trail.id}
                  id={`${id}-trail-${trail.id}`}
                  label={trail.label || t('list.untitled')}
                  hint={trail.live ? undefined : t('interestRules.notLive')}
                  checked={rules.trail_ids.includes(trail.id)}
                  onChange={(on) => setRules({ ...rules, trail_ids: toggle(rules.trail_ids, trail.id, on) })}
                />
              ))}
            </div>
          </>
        )}
      </fieldset>

      {rules.categories.length === 0 && rules.trails === 'none' && (
        <p className="hint block">{t('interestRules.empty')}</p>
      )}
      <div className="actions wrap">
        <button
          type="button"
          className="primary"
          disabled={busy || !changed || (rules.trails === 'chosen' && rules.trail_ids.length === 0)}
          onClick={() => void onSave(rules).then((ok) => ok && onClose())}
        >
          {busy ? t('edit.saving') : t('edit.save')}
        </button>
        <button type="button" className="text-button" disabled={busy} onClick={onClose}>
          {t('edit.cancel')}
        </button>
      </div>
    </div>
  );
}
