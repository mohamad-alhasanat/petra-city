// A listing's versions, children's ages and cancellation in the dashboard (Stage F5; Mohamad, 2026-11-19, Q156, Q157,
// Q160, Q163, Q194–Q198; canvas screen 9): a table of up to 3 versions, the chosen one's boxes below it, then the
// children's ages and the cancellation rule. The first version is the listing's own boxes; the second and third are
// kept in the form as their typed boxes (versionForm.ts). The API checks each one.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PlusIcon } from 'lucide-react';
import type { Cancellation, OptionLists } from '@petra-city/shared';
import { CANCELLATIONS, MAX_VERSIONS, priceCountOf } from '@petra-city/shared';
import { choicesOf } from '../../options.ts';
import { Field, RemoveAsk, SelectField, fieldError } from '../../ui.tsx';
import type { FormValues } from './fields.ts';
import { newVersionBoxes, versionBoxesOf, versionBoxesText } from './versionForm.ts';
import type { VersionBoxes } from './versionForm.ts';

/** The form's boxes this editor holds: the first version's, the further versions, the ages and the rule. */
export const VERSION_KEYS: ReadonlySet<string> = new Set([
  'version_name',
  'duration_min',
  'price_fils',
  'price_unit',
  'child_price_fils',
  'group_size',
  'start_times',
  'places',
  'max_guests',
  'versions',
  'child_age_from',
  'child_age_to',
  'cancellation',
]);

type Box = Exclude<keyof VersionBoxes, 'id'>;

/** Each box's field: the listing's own for the first version; inside `versions` (its API name) for the others. */
const FIRST_KEYS: Readonly<Record<Box, string>> = {
  name: 'version_name',
  duration: 'duration_min',
  unit: 'price_unit',
  price: 'price_fils',
  child: 'child_price_fils',
  group: 'group_size',
  times: 'start_times',
  places: 'places',
  most: 'max_guests',
};
const EXTRA_FIELDS: Readonly<Record<Box, string>> = { ...FIRST_KEYS, name: 'name' };

export function VersionsEditor({
  id,
  values,
  setValue,
  error,
  lists,
  disabled = false,
}: {
  id: string;
  values: FormValues;
  setValue: (key: string, value: string) => void;
  error: unknown;
  lists: OptionLists | null;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(0);
  const first: VersionBoxes = {
    id: 'first',
    name: values.version_name ?? '',
    duration: values.duration_min ?? '',
    unit: values.price_unit ?? '',
    price: values.price_fils ?? '',
    child: values.child_price_fils ?? '',
    group: values.group_size ?? '',
    times: values.start_times ?? '',
    places: values.places ?? '',
    most: values.max_guests ?? '',
  };
  const extras = versionBoxesOf(values.versions ?? '');
  const all = [first, ...extras];
  const chosen = Math.min(open, all.length - 1);
  const version = all[chosen] ?? first;
  const anyTime = values.booking_timing === 'opening_hours';

  const setBox = (index: number, box: Box, text: string) => {
    if (index === 0) setValue(FIRST_KEYS[box], text);
    else setValue('versions', versionBoxesText(extras.map((v, i) => (i === index - 1 ? { ...v, [box]: text } : v))));
  };
  const errorOf = (index: number, box: Box) =>
    fieldError(error, index === 0 ? FIRST_KEYS[box] : `versions.${index - 1}.${EXTRA_FIELDS[box]}`);
  /** A version has something to fix: its row says so. */
  const rowHasError = (index: number) => (Object.keys(FIRST_KEYS) as Box[]).some((b) => errorOf(index, b));

  const units = choicesOf(lists, 'price_unit') ?? [];
  const unitLabel = (unit: string) => units.find((u) => u.value === unit)?.label ?? unit.replaceAll('_', ' ');
  const lengthWords = (text: string) => {
    const minutes = Number(text);
    if (text.trim() === '' || !Number.isInteger(minutes) || minutes <= 0) return '—';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h === 0 ? t('versions.minutes', { m }) : m === 0 ? t('versions.hours', { h }) : t('versions.hm', { h, m });
  };
  const priceWords = (v: VersionBoxes) =>
    v.price.trim() === ''
      ? '—'
      : v.unit
        ? t('versions.priceIn', { price: v.price, unit: unitLabel(v.unit).toLowerCase() })
        : t('versions.priceOnly', { price: v.price });
  const extraLine = (v: VersionBoxes) => {
    const count = priceCountOf(v.unit || null);
    if (count === 'person' && v.child.trim() !== '') return t('versions.childLine', { price: v.child });
    if (count === 'group' && v.group.trim() !== '') return t('versions.groupLine', { n: v.group });
    return null;
  };
  const placesWords = (v: VersionBoxes) => {
    if (v.places.trim() === '') return '—';
    if (priceCountOf(v.unit || null) === 'group') return t('versions.groupsAt', { count: Number(v.places) || 0 });
    const people = t('versions.peopleAt', { count: Number(v.places) || 0 });
    return v.most.trim() === '' ? people : `${people} · ${t('versions.mostAt', { n: v.most })}`;
  };

  const count = priceCountOf(version.unit || null);
  const priceLabel =
    count === 'group'
      ? t('versions.groupPrice')
      : count === 'hour'
        ? t('versions.hourPrice')
        : count === 'person'
          ? t('versions.adultPrice')
          : t('versions.price');
  const box = (b: Box, label: string, hint?: string, inputMode?: 'numeric' | 'decimal') => (
    <Field
      id={`${id}-${chosen}-${b}`}
      label={label}
      hint={hint}
      error={errorOf(chosen, b)}
      inputMode={inputMode}
      value={version[b]}
      onChange={(e) => setBox(chosen, b, e.target.value)}
    />
  );

  return (
    <div className="versions-editor" id={id}>
      <fieldset className="card tour-card" disabled={disabled}>
        <legend className="card-title">{t('versions.title')}</legend>
        <p className="hint block">{t('versions.hint', { max: MAX_VERSIONS })}</p>
        <div className="tour-stops-room">
          <table className="tour-stops versions-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">{t('versions.name')}</th>
                <th scope="col">{t('versions.length')}</th>
                <th scope="col">{t('versions.priceColumn')}</th>
                <th scope="col">{t('versions.times')}</th>
                <th scope="col">{t('versions.places')}</th>
                <th scope="col">
                  <span className="visually-hidden">{t('versions.change')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {all.map((v, i) => (
                <tr key={v.id} data-target={i === chosen ? 'true' : undefined}>
                  <th scope="row" className="tour-stop-number">
                    <span>{i + 1}</span>
                  </th>
                  <td data-label={t('versions.name')}>
                    <strong>{v.name.trim() || (all.length === 1 ? t('versions.only') : t('versions.unnamed'))}</strong>
                    {rowHasError(i) && <span className="field-error block">{t('versions.toFix')}</span>}
                  </td>
                  <td data-label={t('versions.length')}>{lengthWords(v.duration)}</td>
                  <td data-label={t('versions.priceColumn')}>
                    {priceWords(v)}
                    {extraLine(v) && <span className="hint block">{extraLine(v)}</span>}
                  </td>
                  <td data-label={t('versions.times')}>{anyTime ? t('versions.anyTime') : v.times.trim() || '—'}</td>
                  <td data-label={t('versions.places')}>{placesWords(v)}</td>
                  <td>
                    <button
                      type="button"
                      className={i === chosen ? 'ghost strong' : 'ghost'}
                      aria-pressed={i === chosen}
                      onClick={() => setOpen(i)}
                    >
                      {i === chosen ? t('versions.changing') : t('versions.change')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="version-box">
          <p className="version-box-title">{t('versions.number', { n: chosen + 1 })}</p>
          <div className="tour-grid">
            {box('name', t('versions.nameLabel'), all.length > 1 ? t('versions.nameNeeded') : t('versions.nameHint'))}
            {/* How long is needed before publishing (Q292): trip plans fit it in without overlapping the next stop. */}
            {box('duration', `${t('versions.lengthLabel')} ${t('edit.required')}`, t('versions.lengthHint'), 'numeric')}
            <SelectField
              id={`${id}-${chosen}-unit`}
              label={t('versions.count')}
              hint={t('versions.countHint')}
              error={errorOf(chosen, 'unit')}
              value={version.unit}
              onChange={(e) => setBox(chosen, 'unit', e.target.value)}
              options={[
                { value: '', label: t('edit.notSet') },
                // Per night cannot be booked yet (Q195): not offered, unless the version already has it.
                ...units
                  .filter((u) => priceCountOf(u.value) !== 'night' || u.value === version.unit)
                  .map((u) => ({ value: u.value, label: u.label })),
              ]}
            />
            {box('price', priceLabel, undefined, 'decimal')}
            {count === 'person' && box('child', t('versions.childPrice'), t('versions.childHint'), 'decimal')}
            {count === 'group' && box('group', t('versions.groupSize'), t('versions.groupHint'), 'numeric')}
            {!anyTime && box('times', t('versions.timesLabel'), t('versions.timesHint'))}
            {box(
              'places',
              count === 'group' ? t('versions.groupsLabel') : t('versions.placesLabel'),
              count === 'group' ? t('versions.groupsHint') : t('versions.placesHint'),
              'numeric',
            )}
            {count !== 'group' && box('most', t('versions.mostLabel'), t('versions.mostHint'), 'numeric')}
          </div>
          {chosen > 0 && (
            <RemoveAsk
              key={chosen}
              label={t('versions.remove', { n: chosen + 1 })}
              question={t('versions.removeAsk', { n: chosen + 1 })}
              onRemove={() => {
                setValue('versions', versionBoxesText(extras.filter((_, i) => i !== chosen - 1)));
                setOpen(0);
              }}
            />
          )}
        </div>

        <div className="actions wrap">
          <button
            type="button"
            className="ghost strong tour-add"
            disabled={all.length >= MAX_VERSIONS}
            onClick={() => {
              setValue('versions', versionBoxesText([...extras, newVersionBoxes(first.duration, first.unit)]));
              setOpen(all.length);
            }}
          >
            <PlusIcon size={16} aria-hidden="true" />
            {t('versions.add')}
          </button>
          {all.length >= MAX_VERSIONS && <span className="muted">{t('versions.full', { max: MAX_VERSIONS })}</span>}
        </div>
        {fieldError(error, 'versions') && <p className="field-error">{fieldError(error, 'versions')}</p>}
      </fieldset>

      <fieldset className="card tour-card" disabled={disabled}>
        <legend className="card-title">{t('versions.ages')}</legend>
        <p className="hint block">{t('versions.agesHint')}</p>
        <div className="tour-grid">
          <Field
            id={`${id}-age-from`}
            label={t('versions.ageFrom')}
            inputMode="numeric"
            error={fieldError(error, 'child_age_from')}
            value={values.child_age_from ?? ''}
            onChange={(e) => setValue('child_age_from', e.target.value)}
          />
          <Field
            id={`${id}-age-to`}
            label={t('versions.ageTo')}
            inputMode="numeric"
            error={fieldError(error, 'child_age_to')}
            value={values.child_age_to ?? ''}
            onChange={(e) => setValue('child_age_to', e.target.value)}
          />
        </div>
        {(values.child_age_from ?? '').trim() !== '' && (values.child_age_to ?? '').trim() !== '' && (
          <p className="hint block">
            {t('versions.agesLine', { from: values.child_age_from, adult: Number(values.child_age_to) + 1 })}
          </p>
        )}
      </fieldset>

      <CancellationCard
        id={id}
        value={values.cancellation ?? ''}
        onChange={(rule) => setValue('cancellation', rule)}
        error={error}
        disabled={disabled}
      />
    </div>
  );
}

/**
 * A listing's cancellation rule (Q156): free until 24 hours before, or non-refundable. Free until 24 hours before when
 * none is chosen yet. With the versions on Price and times; on Booking for a transport trip (Stage F7).
 */
export function CancellationCard({
  id,
  value,
  onChange,
  error,
  disabled = false,
}: {
  id: string;
  value: string;
  onChange: (rule: Cancellation) => void;
  error: unknown;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const problem = fieldError(error, 'cancellation');
  return (
    <fieldset className="card tour-card" disabled={disabled}>
      <legend className="card-title">{t('versions.cancellation')}</legend>
      <p className="hint block">{t('versions.cancellationHint')}</p>
      <div className="cancel-choices" role="radiogroup" aria-label={t('versions.cancellation')}>
        {CANCELLATIONS.map((rule) => (
          <label key={rule} className="cancel-choice">
            <input
              type="radio"
              name={`${id}-cancellation`}
              value={rule}
              checked={(value || 'free_24h') === rule}
              onChange={() => onChange(rule)}
            />
            <span>
              <strong>{t(`versions.rule.${rule}`)}</strong>
              <span className="hint block">{t(`versions.ruleHint.${rule}`)}</span>
            </span>
          </label>
        ))}
      </div>
      {problem && <p className="field-error">{problem}</p>}
    </fieldset>
  );
}
