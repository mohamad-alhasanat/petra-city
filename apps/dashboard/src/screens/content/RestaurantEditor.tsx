// A restaurant in the dashboard (Stage F10; Mohamad, 2026-11-27, Q238–Q245; canvas boards 7 and 8, approved
// 2026-11-27). The restaurant: the meals it serves, its price level, its seating and features, its dietary options,
// alcohol and reservations, the same answers as the owner's step in the app. Menu: the menu's tax line, then its
// sections, one open at a time, each with its dishes in a table (name, short description, price as on the menu,
// dietary tags). Both edit the listing's `details` (restaurantForm.ts); the API checks every answer, and publishing
// needs each section named and with a dish, each dish named.
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDownIcon, ArrowUpIcon, PlusIcon } from 'lucide-react';
import type { AlcoholChoice, FieldProblem, OptionList, OptionLists, ReservationChoice } from '@petra-city/shared';
import {
  ALCOHOL_CHOICES,
  DISH_DESCRIPTION_MAX,
  DISH_NAME_MAX,
  MAX_MENU_DISHES,
  MAX_MENU_SECTIONS,
  MENU_SECTION_NAME_MAX,
  MENU_TAX_CHOICES,
  PRICE_LEVELS,
  RESERVATION_CHOICES,
} from '@petra-city/shared';
import { choicesOf } from '../../options.ts';
import { Field, RemoveAsk, SelectField, fieldError, fieldMessage } from '../../ui.tsx';
import type { DishEdit, RestaurantEdit, SectionEdit } from './restaurantForm.ts';
import { dishesIn, moved, newDish, newSection, restaurantEditOf, restaurantText } from './restaurantForm.ts';
import { OptionChecks, exactError } from './StayEditor.tsx';
import { priceText, typedPrice } from './transportForm.ts';

const AT = 'details.restaurant';

interface EditorProps {
  readonly id: string;
  /** The form's `details` text. */
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly error: unknown;
  readonly lists: OptionLists | null;
  readonly disabled?: boolean;
}

/** The values in the list's own order (Mohamad's, in Choice lists), any it no longer holds last (F10 try-out). */
function inListOrder(lists: OptionLists | null, list: OptionList, values: readonly string[]): string[] {
  const order = (lists?.[list] ?? []).map((o) => o.value);
  const at = (v: string) => {
    const i = order.indexOf(v);
    return i === -1 ? order.length : i;
  };
  return [...values].sort((a, b) => at(a) - at(b));
}

/** Focus a box once the page shows it (after a section opens, or a dish or section moves). */
const focusSoon = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

/** Words that may be emptied: none when nothing is left (an Arabic text kept, if any). */
const wordsFrom = (before: { en: string; ar?: string } | null, text: string) =>
  text === '' && !before?.ar ? null : { ...(before ?? {}), en: text };

/** One answer of a few, as radio buttons, with "Not said" first (the price level, the menu's tax line). */
function RadioChoice<T extends string>({
  id,
  legend,
  values,
  wordsOf,
  value,
  onChange,
  hint,
  error,
}: {
  readonly id: string;
  readonly legend: string;
  readonly values: readonly T[];
  readonly wordsOf: (value: T) => string;
  readonly value: T | null;
  readonly onChange: (value: T | null) => void;
  readonly hint?: string;
  readonly error?: string;
}) {
  const { t } = useTranslation();
  const described = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ');
  return (
    <fieldset className="stay-checks" id={id} aria-describedby={described || undefined}>
      <legend className="card-title">{legend}</legend>
      <div className="stay-check-grid">
        <label className="day-check">
          <input type="radio" name={id} checked={value === null} onChange={() => onChange(null)} />
          {t('restaurant.notSaid')}
        </label>
        {values.map((v) => (
          <label key={v} className="day-check">
            <input type="radio" name={id} checked={value === v} onChange={() => onChange(v)} />
            {wordsOf(v)}
          </label>
        ))}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="hint block">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** The restaurant step: what it serves and what visitors find there (canvas board 7). */
export function RestaurantEditor({ id, value, onChange, error, lists, disabled = false }: EditorProps) {
  const { t } = useTranslation();
  const restaurant = restaurantEditOf(value);
  const set = (patch: Partial<RestaurantEdit>) => onChange(restaurantText({ ...restaurant, ...patch }));
  const errorOf = (key: string) => fieldError(error, `${AT}.${key}`);
  const meals = restaurant.meals ?? [];
  const features = restaurant.features ?? [];
  const dietary = restaurant.dietary ?? [];

  return (
    <fieldset className="card tour-card stay-card" id={id} disabled={disabled}>
      <legend className="visually-hidden">{t('steps.restaurant')}</legend>
      <div className="trip-part">
        <OptionChecks
          id={`${id}-meals`}
          legend={t('restaurant.meals')}
          legendClass="card-title"
          options={choicesOf(lists, 'meal', undefined, meals) ?? []}
          chosen={meals}
          onChange={(values) => set({ meals: inListOrder(lists, 'meal', values) })}
          error={errorOf('meals')}
        />
      </div>
      <div className="trip-part">
        <RadioChoice
          id={`${id}-level`}
          legend={t('restaurant.priceLevel')}
          values={PRICE_LEVELS}
          wordsOf={(v) => t(`restaurant.levels.${v}`)}
          value={restaurant.price_level}
          onChange={(v) => set({ price_level: v })}
          hint={t('restaurant.priceLevelHint')}
          error={errorOf('price_level')}
        />
      </div>
      <div className="trip-part">
        <OptionChecks
          id={`${id}-features`}
          legend={t('restaurant.features')}
          legendClass="card-title"
          options={choicesOf(lists, 'restaurant_feature', undefined, features) ?? []}
          chosen={features}
          onChange={(values) => set({ features: inListOrder(lists, 'restaurant_feature', values) })}
          error={errorOf('features')}
        />
        <p className="hint block">{t('restaurant.featuresHint')}</p>
      </div>
      <div className="trip-part">
        <OptionChecks
          id={`${id}-dietary`}
          legend={t('restaurant.dietary')}
          legendClass="card-title"
          options={choicesOf(lists, 'dietary', undefined, dietary) ?? []}
          chosen={dietary}
          onChange={(values) => set({ dietary: inListOrder(lists, 'dietary', values) })}
          error={errorOf('dietary')}
        />
        <p className="hint block">{t('restaurant.dietaryHint')}</p>
      </div>
      <div className="trip-part">
        <div className="restaurant-selects">
          <SelectField
            id={`${id}-alcohol`}
            label={t('restaurant.alcohol')}
            error={errorOf('alcohol')}
            value={restaurant.alcohol ?? ''}
            options={[
              { value: '', label: t('restaurant.notSaid') },
              ...ALCOHOL_CHOICES.map((v) => ({ value: v, label: t(`restaurant.alcoholValues.${v}`) })),
            ]}
            onChange={(e) => set({ alcohol: e.target.value === '' ? null : (e.target.value as AlcoholChoice) })}
          />
          <SelectField
            id={`${id}-reservations`}
            label={t('restaurant.reservations')}
            hint={t('restaurant.reservationsHint')}
            error={errorOf('reservations')}
            value={restaurant.reservations ?? ''}
            options={[
              { value: '', label: t('restaurant.notSaid') },
              ...RESERVATION_CHOICES.map((v) => ({ value: v, label: t(`restaurant.reservationsValues.${v}`) })),
            ]}
            onChange={(e) =>
              set({ reservations: e.target.value === '' ? null : (e.target.value as ReservationChoice) })
            }
          />
        </div>
      </div>
    </fieldset>
  );
}

/**
 * The menu step: its tax line, then its sections, one open at a time, with their dishes (canvas board 8). `problems`:
 * what still stops publishing (the saved version's checks), marked on their section, which opens first.
 */
export function MenuEditor({
  id,
  value,
  onChange,
  error,
  lists,
  disabled = false,
  problems = [],
}: EditorProps & { readonly problems?: readonly FieldProblem[] }) {
  const { t } = useTranslation();
  const restaurant = restaurantEditOf(value);
  const menu = restaurant.menu ?? [];
  /** A problem with this box or inside it: from the last save, else from the publish checks. */
  const problemAt = (field: string): string | undefined => {
    const saved = fieldError(error, field);
    if (saved) return saved;
    const check = problems.find((p) => p.field === field || p.field.startsWith(`${field}.`));
    return check ? fieldMessage(check.message) : undefined;
  };
  const [open, setOpen] = useState(() => {
    const first = menu.findIndex((_, i) => problemAt(`${AT}.menu.${i}`) !== undefined);
    return first >= 0 ? first : 0;
  });
  // The dish whose dietary tags are open, in the open section.
  const [tagsOpen, setTagsOpen] = useState<number | null>(null);
  // A price box's words while they are typed (9. on the way to 9.5), by section and dish.
  const [typed, setTyped] = useState<Readonly<Record<string, string>>>({});
  const addSection = useRef<HTMLButtonElement>(null);
  const chosen = Math.min(open, menu.length - 1);
  const total = dishesIn(menu);
  const full = total >= MAX_MENU_DISHES;

  const setMenu = (next: SectionEdit[]) =>
    onChange(restaurantText({ ...restaurant, menu: next.length > 0 ? next : null }));
  const setSection = (i: number, patch: Partial<SectionEdit>) =>
    setMenu(menu.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  const setDishes = (i: number, dishes: DishEdit[]) => setSection(i, { dishes });
  const setDish = (i: number, j: number, patch: Partial<DishEdit>) =>
    setDishes(
      i,
      (menu[i]?.dishes ?? []).map((d, n) => (n === j ? { ...d, ...patch } : d)),
    );
  const errorOf = (key: string) => problemAt(`${AT}.${key}`);
  const sectionHasError = (i: number) => errorOf(`menu.${i}`) !== undefined;
  /** A problem with exactly this box (not one of the boxes inside it). */
  const exactAt = (field: string): string | undefined => {
    const saved = exactError(error, field);
    if (saved) return saved;
    const check = problems.find((p) => p.field === field);
    return check ? fieldMessage(check.message) : undefined;
  };
  const dietaryWords = (v: string) => lists?.dietary?.find((o) => o.value === v)?.label ?? v;
  const openSection = (i: number, focus = true) => {
    setOpen(i);
    setTagsOpen(null);
    setTyped({});
    if (focus) focusSoon(`${id}-${i}-name`);
  };
  /** After a move, the same arrow of the moved item keeps the focus, or the other one at the end of the list. */
  const focusMoved = (base: string, up: boolean, at: number, last: number) =>
    focusSoon(`${base}-${(up && at > 0) || (!up && at === last) ? 'up' : 'down'}`);

  return (
    <fieldset className="card tour-card" id={id} disabled={disabled}>
      <legend className="card-title">{t('restaurant.menu')}</legend>
      <p className="hint block">{t('restaurant.menuHint', { sections: MAX_MENU_SECTIONS, dishes: MAX_MENU_DISHES })}</p>
      <RadioChoice
        id={`${id}-tax`}
        legend={t('restaurant.tax')}
        values={MENU_TAX_CHOICES}
        wordsOf={(v) => t(`restaurant.taxValues.${v}`)}
        value={restaurant.menu_tax}
        onChange={(v) => onChange(restaurantText({ ...restaurant, menu_tax: v }))}
        hint={t('restaurant.taxHint')}
        error={errorOf('menu_tax')}
      />
      {exactAt(`${AT}.menu`) && <p className="field-error block">{exactAt(`${AT}.menu`)}</p>}

      {menu.length === 0 ? (
        <p className="hint block">{t('restaurant.noMenu')}</p>
      ) : (
        <div className="food-menu-sections">
          {menu.map((s, i) =>
            i !== chosen ? (
              <div key={i} className="food-menu-row">
                <span className="food-menu-words">
                  <span className="muted">{t('restaurant.sectionNumber', { n: i + 1 })} · </span>
                  <strong>{s.name?.en.trim() || t('restaurant.unnamed')}</strong>
                  <span className="muted"> · {t('restaurant.dishCount', { count: s.dishes.length })}</span>
                  {sectionHasError(i) && <span className="field-error block">{t('versions.toFix')}</span>}
                </span>
                <button
                  type="button"
                  id={`${id}-${i}-open`}
                  className="ghost"
                  aria-expanded={false}
                  onClick={() => openSection(i)}
                >
                  {t('restaurant.open')}
                </button>
              </div>
            ) : (
              <fieldset key={i} className="version-box food-menu-section">
                <legend className="version-box-title">{t('restaurant.sectionNumber', { n: i + 1 })}</legend>
                <div className="food-menu-head">
                  <Field
                    id={`${id}-${i}-name`}
                    label={t('restaurant.sectionName')}
                    hint={t('restaurant.sectionNameHint', { max: MENU_SECTION_NAME_MAX })}
                    error={errorOf(`menu.${i}.name`)}
                    maxLength={MENU_SECTION_NAME_MAX}
                    value={s.name?.en ?? ''}
                    onChange={(e) => setSection(i, { name: wordsFrom(s.name, e.target.value) })}
                  />
                  <div className="actions wrap">
                    <button
                      type="button"
                      id={`${id}-${i}-up`}
                      className="ghost"
                      disabled={i === 0}
                      onClick={() => {
                        setMenu(moved(menu, i, i - 1));
                        openSection(i - 1, false);
                        focusMoved(`${id}-${i - 1}`, true, i - 1, menu.length - 1);
                      }}
                    >
                      {t('restaurant.moveUp')}
                    </button>
                    <button
                      type="button"
                      id={`${id}-${i}-down`}
                      className="ghost"
                      disabled={i === menu.length - 1}
                      onClick={() => {
                        setMenu(moved(menu, i, i + 1));
                        openSection(i + 1, false);
                        focusMoved(`${id}-${i + 1}`, false, i + 1, menu.length - 1);
                      }}
                    >
                      {t('restaurant.moveDown')}
                    </button>
                  </div>
                </div>
                {exactAt(`${AT}.menu.${i}.dishes`) && (
                  <p className="field-error block">{exactAt(`${AT}.menu.${i}.dishes`)}</p>
                )}
                {s.dishes.length > 0 && (
                  <div className="tour-stops-room">
                    <table className="tour-stops versions-table food-menu-table">
                      <thead>
                        <tr>
                          <th scope="col">#</th>
                          <th scope="col">{t('restaurant.dish')}</th>
                          <th scope="col">{t('restaurant.dishDescription')}</th>
                          <th scope="col">{t('restaurant.dishPrice')}</th>
                          <th scope="col">{t('restaurant.dishDietary')}</th>
                          <th scope="col">
                            <span className="visually-hidden">{t('restaurant.dishActions')}</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {s.dishes.map((d, j) => {
                          const at = (key: string) => errorOf(`menu.${i}.dishes.${j}.${key}`);
                          const box = (key: string) => `${id}-${i}-${j}-${key}`;
                          const tags = d.dietary ?? [];
                          const typedKey = `${i}.${j}`;
                          const describedBy = (key: string) => (at(key) ? `${box(key)}-error` : undefined);
                          return (
                            <tr key={j}>
                              <th scope="row" className="tour-stop-number">
                                <span>{j + 1}</span>
                              </th>
                              <td data-label={t('restaurant.dish')}>
                                <input
                                  id={box('name')}
                                  aria-label={t('restaurant.dishNameLabel', { n: j + 1 })}
                                  aria-invalid={at('name') ? true : undefined}
                                  aria-describedby={describedBy('name')}
                                  maxLength={DISH_NAME_MAX}
                                  value={d.name?.en ?? ''}
                                  onChange={(e) => setDish(i, j, { name: wordsFrom(d.name, e.target.value) })}
                                />
                                {at('name') && (
                                  <span id={`${box('name')}-error`} className="field-error block">
                                    {at('name')}
                                  </span>
                                )}
                              </td>
                              <td data-label={t('restaurant.dishDescription')}>
                                <input
                                  id={box('description')}
                                  aria-label={t('restaurant.dishDescriptionLabel', { n: j + 1 })}
                                  aria-invalid={at('description') ? true : undefined}
                                  aria-describedby={describedBy('description')}
                                  maxLength={DISH_DESCRIPTION_MAX}
                                  value={d.description?.en ?? ''}
                                  onChange={(e) =>
                                    setDish(i, j, { description: wordsFrom(d.description, e.target.value) })
                                  }
                                />
                                {at('description') && (
                                  <span id={`${box('description')}-error`} className="field-error block">
                                    {at('description')}
                                  </span>
                                )}
                              </td>
                              <td data-label={t('restaurant.dishPrice')}>
                                <input
                                  id={box('price')}
                                  className="food-menu-price"
                                  aria-label={t('restaurant.dishPriceLabel', { n: j + 1 })}
                                  aria-invalid={at('price_fils') ? true : undefined}
                                  aria-describedby={describedBy('price_fils')}
                                  inputMode="decimal"
                                  value={typed[typedKey] ?? priceText(d.price_fils)}
                                  onChange={(e) => {
                                    const text = e.target.value;
                                    setTyped((all) => ({ ...all, [typedKey]: text }));
                                    setDish(i, j, { price_fils: typedPrice(text) });
                                  }}
                                  onBlur={() =>
                                    setTyped((all) =>
                                      Object.fromEntries(Object.entries(all).filter(([k]) => k !== typedKey)),
                                    )
                                  }
                                />
                                {at('price_fils') && (
                                  <span id={`${box('price_fils')}-error`} className="field-error block">
                                    {at('price_fils')}
                                  </span>
                                )}
                              </td>
                              <td data-label={t('restaurant.dishDietary')}>
                                <button
                                  type="button"
                                  className="ghost food-menu-tags"
                                  aria-expanded={tagsOpen === j}
                                  aria-controls={box('tags')}
                                  aria-label={t('restaurant.dishTagsLabel', { n: j + 1 })}
                                  onClick={() => setTagsOpen(tagsOpen === j ? null : j)}
                                >
                                  {tags.length === 0
                                    ? t('restaurant.noTags')
                                    : tags.length === 1
                                      ? dietaryWords(tags[0] as string)
                                      : t('restaurant.tagsChosen', { count: tags.length })}
                                </button>
                                {tagsOpen === j && (
                                  <fieldset id={box('tags')} className="food-menu-tag-panel">
                                    <legend className="visually-hidden">
                                      {t('restaurant.dishTagsLabel', { n: j + 1 })}
                                    </legend>
                                    {(choicesOf(lists, 'dietary', undefined, tags) ?? []).map((o) => (
                                      <label key={o.value} className="day-check">
                                        <input
                                          type="checkbox"
                                          checked={tags.includes(o.value)}
                                          onChange={(e) => {
                                            const next = inListOrder(
                                              lists,
                                              'dietary',
                                              e.target.checked ? [...tags, o.value] : tags.filter((v) => v !== o.value),
                                            );
                                            setDish(i, j, { dietary: next.length > 0 ? next : null });
                                          }}
                                        />
                                        {o.label}
                                      </label>
                                    ))}
                                  </fieldset>
                                )}
                                {at('dietary') && <span className="field-error block">{at('dietary')}</span>}
                              </td>
                              <td className="tour-stop-actions food-menu-actions">
                                <button
                                  type="button"
                                  id={`${box('dish')}-up`}
                                  className="icon-button"
                                  aria-label={t('restaurant.dishUp', { n: j + 1 })}
                                  disabled={j === 0}
                                  onClick={() => {
                                    setDishes(i, moved(s.dishes, j, j - 1));
                                    setTagsOpen(null);
                                    setTyped({});
                                    focusMoved(`${id}-${i}-${j - 1}-dish`, true, j - 1, s.dishes.length - 1);
                                  }}
                                >
                                  <ArrowUpIcon size={16} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  id={`${box('dish')}-down`}
                                  className="icon-button"
                                  aria-label={t('restaurant.dishDown', { n: j + 1 })}
                                  disabled={j === s.dishes.length - 1}
                                  onClick={() => {
                                    setDishes(i, moved(s.dishes, j, j + 1));
                                    setTagsOpen(null);
                                    setTyped({});
                                    focusMoved(`${id}-${i}-${j + 1}-dish`, false, j + 1, s.dishes.length - 1);
                                  }}
                                >
                                  <ArrowDownIcon size={16} aria-hidden="true" />
                                </button>
                                <RemoveAsk
                                  label={t('restaurant.removeDish')}
                                  question={t('restaurant.removeDishAsk', { n: j + 1 })}
                                  onRemove={() => {
                                    setDishes(
                                      i,
                                      s.dishes.filter((_, n) => n !== j),
                                    );
                                    setTagsOpen(null);
                                    setTyped({});
                                    // The next dish's name, or Add a dish when none is left.
                                    focusSoon(
                                      s.dishes.length > 1
                                        ? `${id}-${i}-${Math.min(j, s.dishes.length - 2)}-name`
                                        : `${id}-${i}-add`,
                                    );
                                  }}
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="actions wrap">
                  <button
                    type="button"
                    id={`${id}-${i}-add`}
                    className="ghost strong tour-add"
                    disabled={full}
                    onClick={() => {
                      setDishes(i, [...s.dishes, newDish()]);
                      focusSoon(`${id}-${i}-${s.dishes.length}-name`);
                    }}
                  >
                    <PlusIcon size={16} aria-hidden="true" />
                    {t('restaurant.addDish')}
                  </button>
                </div>
                <RemoveAsk
                  label={t('restaurant.removeSection', { n: i + 1 })}
                  question={t('restaurant.removeSectionAsk', { count: s.dishes.length })}
                  onRemove={() => {
                    setMenu(menu.filter((_, n) => n !== i));
                    openSection(Math.max(0, i - 1));
                    requestAnimationFrame(() => addSection.current?.focus());
                  }}
                />
              </fieldset>
            ),
          )}
        </div>
      )}

      <div className="actions wrap">
        <button
          type="button"
          ref={addSection}
          className="ghost strong tour-add"
          disabled={menu.length >= MAX_MENU_SECTIONS || full}
          onClick={() => {
            setMenu([...menu, newSection()]);
            openSection(menu.length);
          }}
        >
          <PlusIcon size={16} aria-hidden="true" />
          {t('restaurant.addSection')}
        </button>
        {menu.length >= MAX_MENU_SECTIONS && (
          <span className="muted">{t('restaurant.sectionsFull', { max: MAX_MENU_SECTIONS })}</span>
        )}
        {full && <span className="muted">{t('restaurant.dishesFull', { max: MAX_MENU_DISHES })}</span>}
      </div>
      <p className="hint block">{t('restaurant.menuRules')}</p>
    </fieldset>
  );
}
