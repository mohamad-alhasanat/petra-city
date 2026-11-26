// A place to stay in the dashboard (Stage F8; Mohamad, 2026-11-24/25, Q220–Q228; canvas board 7, approved 2026-11-25).
// The stay: check-in and check-out (in place of opening hours, Q227), what the place offers and its house rules, the
// same answers as the provider's step in the app, and its official rating, which only the owner sets (Q164–Q167).
// Rooms and prices: its room types, a table of up to 10 with the chosen one's boxes below it. Both edit the listing's
// `details` (stayForm.ts); the API checks every answer and prices the stay from its cheapest room type per night.
// Stage F9 (canvas board 9, approved 2026-11-26): each room type's minimum nights (Q235) and prices for chosen dates
// (Q233), and Booking: how guests book the stay, the same answers as the provider's step in the app (Q230, Q156).
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PlusIcon } from 'lucide-react';
import type { MediaView, OptionLists, PackResult, PlaceMediaView } from '@petra-city/shared';
import {
  BREAKFAST_CHOICES,
  CHILDREN_RULES,
  MAX_BED_KINDS,
  MAX_MIN_NIGHTS,
  MAX_ROOM_PHOTOS,
  MAX_ROOM_TYPES,
  MAX_SEASONS,
  PARTIES_RULES,
  PETS_RULES,
  SMOKING_RULES,
  STAY_BOOK_UNTIL_HOURS,
  STAY_CANCELLATIONS,
  VERSION_NAME_MAX,
  formatJod,
} from '@petra-city/shared';
import { ApiError, api, post } from '../../api.ts';
import { choicesOf } from '../../options.ts';
import { CheckField, ErrorNotice, Field, Notice, RemoveAsk, SelectField, fieldError, fieldMessage } from '../../ui.tsx';
import { PackResultNotice } from '../PackNotices.tsx';
import type { FormValues } from './fields.ts';
import type { RoomEdit, SeasonEdit, StayEdit } from './stayForm.ts';
import { newRoom, newSeason, stayEditOf, stayText, typedTime } from './stayForm.ts';
import { numberText, priceText, typedNumber, typedPrice } from './transportForm.ts';

const AT = 'details.stay';

interface EditorProps {
  readonly id: string;
  /** The form's `details` text. */
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly error: unknown;
  readonly lists: OptionLists | null;
  readonly disabled?: boolean;
}

/** A problem with exactly this field (not one of the fields inside it). */
function exactError(error: unknown, field: string): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const problem = error.fields.find((f) => f.field === field);
  return problem ? fieldMessage(problem.message) : undefined;
}

/** A list's words for its values, in the list's order, with any value it no longer has as typed. */
function labelsOf(lists: OptionLists | null) {
  return (list: 'facility' | 'room_feature' | 'bed_type' | 'official_rating', value: string): string =>
    lists?.[list]?.find((o) => o.value === value)?.label ?? value;
}

/** Tick boxes for the values of a list (what the place offers; what is in a room). */
function OptionChecks({
  id,
  legend,
  legendClass = 'field-label',
  options,
  chosen,
  onChange,
  error,
}: {
  readonly id: string;
  readonly legend: string;
  /** What the place offers is a part of the stay's card: titled like the others. */
  readonly legendClass?: string;
  readonly options: readonly { value: string; label: string }[];
  readonly chosen: readonly string[];
  readonly onChange: (values: string[]) => void;
  readonly error?: string;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="stay-checks" id={id} aria-describedby={error ? `${id}-error` : undefined}>
      <legend className={legendClass}>{legend}</legend>
      {options.length === 0 ? (
        <p className="hint">{t('stay.emptyList')}</p>
      ) : (
        <div className="stay-check-grid">
          {options.map((o) => (
            <label key={o.value} className="day-check">
              <input
                type="checkbox"
                checked={chosen.includes(o.value)}
                onChange={(e) =>
                  onChange(e.target.checked ? [...chosen, o.value] : chosen.filter((v) => v !== o.value))
                }
              />
              {o.label}
            </label>
          ))}
        </div>
      )}
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** The stay step: check-in and check-out, what the place offers and its house rules (canvas board 7). */
export function StayEditor({ id, value, onChange, error, lists, disabled = false }: EditorProps) {
  const { t } = useTranslation();
  const stay = stayEditOf(value);
  const set = (patch: Partial<StayEdit>) => onChange(stayText({ ...stay, ...patch }));
  const errorOf = (key: string) => fieldError(error, `${AT}.${key}`);
  const timeBox = (key: 'check_in_from' | 'check_in_until' | 'check_out_until' | 'quiet_from' | 'quiet_until') => (
    <Field
      id={`${id}-${key}`}
      label={t(`stay.${key}`)}
      error={errorOf(key)}
      type="time"
      value={stay[key] ?? ''}
      onChange={(e) => set({ [key]: typedTime(e.target.value) })}
    />
  );
  const ruleBox = <K extends 'children' | 'pets' | 'smoking' | 'parties'>(key: K, values: readonly string[]) => (
    <SelectField
      id={`${id}-${key}`}
      label={t(`stay.${key}`)}
      error={errorOf(key)}
      value={stay[key] ?? ''}
      options={[
        { value: '', label: t('stay.notSaid') },
        ...values.map((v) => ({ value: v, label: t(`stay.${key}Values.${v}`) })),
      ]}
      onChange={(e) => set({ [key]: e.target.value === '' ? null : e.target.value } as Partial<StayEdit>)}
    />
  );
  const facilities = stay.facilities ?? [];

  return (
    <fieldset className="card tour-card stay-card" id={id} disabled={disabled}>
      <legend className="visually-hidden">{t('steps.stay')}</legend>
      <div className="trip-part">
        <h3 className="card-title">{t('stay.times')}</h3>
        <div className="tour-grid">
          {timeBox('check_in_from')}
          {timeBox('check_in_until')}
          {timeBox('check_out_until')}
        </div>
        <p className="hint block">{t('stay.timesHint')}</p>
      </div>
      <div className="trip-part">
        <OptionChecks
          id={`${id}-facilities`}
          legend={t('stay.facilities')}
          legendClass="card-title"
          options={choicesOf(lists, 'facility', undefined, facilities) ?? []}
          chosen={facilities}
          onChange={(values) => set({ facilities: values })}
          error={errorOf('facilities')}
        />
      </div>
      <div className="trip-part">
        <h3 className="card-title">{t('stay.rules')}</h3>
        <div className="tour-grid">
          {ruleBox('children', CHILDREN_RULES)}
          {stay.children === 'from_age' && (
            <Field
              id={`${id}-children-from-age`}
              label={t('stay.children_from_age')}
              error={errorOf('children_from_age')}
              inputMode="numeric"
              value={numberText(stay.children_from_age)}
              onChange={(e) => set({ children_from_age: typedNumber(e.target.value) })}
            />
          )}
          {ruleBox('pets', PETS_RULES)}
          {ruleBox('smoking', SMOKING_RULES)}
          {ruleBox('parties', PARTIES_RULES)}
          {timeBox('quiet_from')}
          {timeBox('quiet_until')}
        </div>
        <p className="hint block">{t('stay.rulesHint')}</p>
      </div>
    </fieldset>
  );
}

/** The official rating (Q164–Q167): only the owner sets it, from the place's certificate; editors see it. */
export function OfficialRatingCard({
  recordId,
  value,
  canSet,
  lists,
  onSaved,
}: {
  readonly recordId: string | null;
  readonly value: string | null;
  readonly canSet: boolean;
  readonly lists: OptionLists | null;
  readonly onSaved: () => void;
}) {
  const { t } = useTranslation();
  const labelOf = labelsOf(lists);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [pack, setPack] = useState<PackResult | null>(null);
  const [saved, setSaved] = useState(false);
  const options = choicesOf(lists, 'official_rating', undefined, value ? [value] : []) ?? [];

  async function change(next: string) {
    if (!recordId) return;
    setBusy(true);
    setError(null);
    setPack(null);
    setSaved(false);
    try {
      const res = await post<{ official_rating: string | null; pack: PackResult | null }>(
        `/content/places/${recordId}/official-rating`,
        { official_rating: next === '' ? null : next },
      );
      setPack(res.pack);
      setSaved(true);
      onSaved();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card rating-card" aria-labelledby="official-rating-title">
      <div className="rating-head">
        <h3 id="official-rating-title" className="card-title">
          {t('stay.rating')}
        </h3>
        <span className="only-you">{t('stay.onlyYou')}</span>
      </div>
      {!recordId ? (
        <p className="hint block">{t('steps.createFirst')}</p>
      ) : canSet ? (
        <SelectField
          id="official-rating"
          label={t('stay.ratingLabel')}
          value={value ?? ''}
          disabled={busy}
          options={[{ value: '', label: t('stay.ratingNone') }, ...options]}
          onChange={(e) => void change(e.target.value)}
        />
      ) : (
        <p className="block">{value ? labelOf('official_rating', value) : t('stay.ratingNone')}</p>
      )}
      <p className="hint block">{t('stay.ratingHint')}</p>
      {error !== null && <ErrorNotice error={error} />}
      {saved && <Notice kind="success">{t('stay.ratingSaved')}</Notice>}
      <PackResultNotice result={pack} />
    </section>
  );
}

type RoomNumberKey = 'count' | 'bedrooms' | 'sleeps' | 'max_adults' | 'size_m2' | 'extra_beds' | 'min_nights';
const ROOM_KEYS = [
  'name',
  'count',
  'whole_place',
  'bedrooms',
  'beds',
  'sleeps',
  'max_adults',
  'size_m2',
  'features',
  'breakfast',
  'extra_beds',
  'extra_bed_fils',
  'cribs',
  'photos',
  'price_fils',
  'min_nights',
  'seasons',
] as const;

/** Rooms and prices: the stay's room types, up to 10 (canvas board 7). */
export function RoomsEditor({
  id,
  value,
  onChange,
  error,
  lists,
  recordId,
  disabled = false,
}: EditorProps & { readonly recordId: string | null }) {
  const { t } = useTranslation();
  const labelOf = labelsOf(lists);
  const stay = stayEditOf(value);
  const rooms = stay.rooms ?? [];
  const [open, setOpen] = useState(0);
  // A price box's words while they are typed (12. on the way to 12.5), by room type and box.
  const [typed, setTyped] = useState<Readonly<Record<string, string>>>({});
  // The listing's photos, which a room type picks from (Q226).
  const [gallery, setGallery] = useState<readonly MediaView[]>([]);
  useEffect(() => {
    if (!recordId) return;
    let active = true;
    api<PlaceMediaView>(`/places/${recordId}/media`).then(
      (media) => active && setGallery(media.gallery),
      () => active && setGallery([]),
    );
    return () => {
      active = false;
    };
  }, [recordId]);

  const chosen = Math.min(open, rooms.length - 1);
  const room = rooms[chosen] ?? null;
  const setRooms = (next: RoomEdit[]) => onChange(stayText({ ...stay, rooms: next.length > 0 ? next : null }));
  const setRoom = (i: number, patch: Partial<RoomEdit>) =>
    setRooms(rooms.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  const errorOf = (i: number, key: string) => fieldError(error, `${AT}.rooms.${i}.${key}`);
  // No more adults than the room type sleeps (Q221): said at once, and refused on Save.
  const adultsTooMany = (r: RoomEdit | undefined) =>
    r !== undefined && typeof r.sleeps === 'number' && typeof r.max_adults === 'number' && r.max_adults > r.sleeps;
  const rowHasError = (i: number) => ROOM_KEYS.some((key) => errorOf(i, key)) || adultsTooMany(rooms[i]);
  const listError = exactError(error, `${AT}.rooms`);
  const price = (fils: RoomEdit['price_fils']) =>
    typeof fils === 'number' ? t('stay.perNight', { price: formatJod(fils) }) : fils === null ? '—' : fils;
  const beds = (r: RoomEdit) =>
    (r.beds ?? [])
      .map((b) => t('stay.bedCount', { count: Number(b.count) || 0, bed: labelOf('bed_type', b.type) }))
      .join(', ') || '—';
  const fits = (r: RoomEdit) =>
    r.sleeps === null ? '—' : t('stay.fits', { sleeps: numberText(r.sleeps), adults: numberText(r.max_adults) || '—' });
  const seasons = room?.seasons ?? [];
  const setSeasons = (next: SeasonEdit[]) => setRoom(chosen, { seasons: next.length > 0 ? next : null });
  const setSeason = (j: number, patch: Partial<SeasonEdit>) =>
    setSeasons(seasons.map((s, n) => (n === j ? { ...s, ...patch } : s)));
  const seasonsError = exactError(error, `${AT}.rooms.${chosen}.seasons`);

  const numberBox = (key: RoomNumberKey, label: string, hint?: string) =>
    room && (
      <Field
        id={`${id}-${chosen}-${key}`}
        label={label}
        hint={hint}
        error={key === 'max_adults' && adultsTooMany(room) ? t('stay.adultsTooMany') : errorOf(chosen, key)}
        inputMode="numeric"
        value={numberText(room[key])}
        onChange={(e) => setRoom(chosen, { [key]: typedNumber(e.target.value) })}
      />
    );
  const priceBox = (key: 'price_fils' | 'extra_bed_fils', label: string, hint?: string) =>
    room && (
      <Field
        id={`${id}-${chosen}-${key}`}
        label={label}
        hint={hint}
        error={errorOf(chosen, key)}
        inputMode="decimal"
        value={typed[`${room.id}.${key}`] ?? priceText(room[key])}
        onChange={(e) => {
          const text = e.target.value;
          setTyped((all) => ({ ...all, [`${room.id}.${key}`]: text }));
          setRoom(chosen, { [key]: typedPrice(text) });
        }}
        onBlur={() =>
          setTyped((all) => Object.fromEntries(Object.entries(all).filter(([k]) => k !== `${room.id}.${key}`)))
        }
      />
    );
  const bedTypes =
    choicesOf(
      lists,
      'bed_type',
      undefined,
      (room?.beds ?? []).map((b) => b.type),
    ) ?? [];
  const photos = room?.photos ?? [];

  return (
    <fieldset className="card tour-card" id={id} disabled={disabled}>
      <legend className="card-title">{t('stay.rooms')}</legend>
      <p className="hint block">{t('stay.roomsHint', { max: MAX_ROOM_TYPES })}</p>
      {rooms.length === 0 ? (
        <p className="hint block">{t('stay.noRooms')}</p>
      ) : (
        <div className="tour-stops-room">
          <table className="tour-stops versions-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">{t('stay.roomName')}</th>
                <th scope="col">{t('stay.whoFits')}</th>
                <th scope="col">{t('stay.beds')}</th>
                <th scope="col">{t('stay.breakfast')}</th>
                <th scope="col">{t('stay.extraBeds')}</th>
                <th scope="col">{t('stay.count')}</th>
                <th scope="col">{t('stay.price')}</th>
                <th scope="col">{t('stay.minNightsShort')}</th>
                <th scope="col">{t('stay.seasonsShort')}</th>
                <th scope="col">
                  <span className="visually-hidden">{t('versions.change')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rooms.map((r, i) => (
                <tr key={r.id} data-target={i === chosen ? 'true' : undefined}>
                  <th scope="row" className="tour-stop-number">
                    <span>{i + 1}</span>
                  </th>
                  <td data-label={t('stay.roomName')}>
                    <strong>{r.name?.en.trim() || t('stay.unnamed')}</strong>
                    {r.whole_place && (
                      <span className="hint block">{t('stay.wholePlaceLine', { count: Number(r.bedrooms) || 0 })}</span>
                    )}
                    {rowHasError(i) && <span className="field-error block">{t('versions.toFix')}</span>}
                  </td>
                  <td data-label={t('stay.whoFits')}>{fits(r)}</td>
                  <td data-label={t('stay.beds')}>{beds(r)}</td>
                  <td data-label={t('stay.breakfast')}>
                    {r.breakfast ? t(`stay.breakfastValues.${r.breakfast}`) : '—'}
                  </td>
                  <td data-label={t('stay.extraBeds')}>
                    {typeof r.extra_beds === 'number' && r.extra_beds > 0
                      ? t('stay.extraBedsLine', { count: r.extra_beds, price: price(r.extra_bed_fils) })
                      : '—'}
                  </td>
                  <td data-label={t('stay.count')}>{numberText(r.count) || '—'}</td>
                  <td data-label={t('stay.price')}>{price(r.price_fils)}</td>
                  <td data-label={t('stay.minNightsShort')}>{numberText(r.min_nights) || '1'}</td>
                  <td data-label={t('stay.seasonsShort')}>
                    {(r.seasons ?? []).length > 0 ? t('stay.seasonsCount', { count: (r.seasons ?? []).length }) : '—'}
                  </td>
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
      )}

      {room && (
        <div className="version-box">
          <p className="version-box-title">{t('stay.roomNumber', { n: chosen + 1 })}</p>
          <div className="tour-grid">
            <Field
              id={`${id}-${chosen}-name`}
              label={t('stay.roomNameLabel')}
              hint={t('stay.roomNameHint')}
              error={errorOf(chosen, 'name')}
              maxLength={VERSION_NAME_MAX}
              value={room.name?.en ?? ''}
              onChange={(e) =>
                setRoom(chosen, { name: e.target.value === '' ? null : { ...(room.name ?? {}), en: e.target.value } })
              }
            />
            {numberBox('count', t('stay.countLabel'), t('stay.countHint'))}
            {numberBox('sleeps', t('stay.sleeps'))}
            {numberBox('max_adults', t('stay.maxAdults'), t('stay.maxAdultsHint'))}
            {numberBox('size_m2', t('stay.size'))}
            {priceBox('price_fils', t('stay.priceLabel'), t('stay.priceHint'))}
            {numberBox('min_nights', t('stay.minNights'), t('stay.minNightsHint', { max: MAX_MIN_NIGHTS }))}
            <SelectField
              id={`${id}-${chosen}-breakfast`}
              label={t('stay.breakfast')}
              error={errorOf(chosen, 'breakfast')}
              value={room.breakfast ?? ''}
              options={[
                { value: '', label: t('stay.notSaid') },
                ...BREAKFAST_CHOICES.map((v) => ({ value: v, label: t(`stay.breakfastValues.${v}`) })),
              ]}
              onChange={(e) =>
                setRoom(chosen, { breakfast: e.target.value === '' ? null : (e.target.value as RoomEdit['breakfast']) })
              }
            />
            {numberBox('extra_beds', t('stay.extraBeds'), t('stay.extraBedsHint'))}
            {typeof room.extra_beds === 'number' &&
              room.extra_beds > 0 &&
              priceBox('extra_bed_fils', t('stay.extraBedPrice'), t('stay.extraBedPriceHint'))}
          </div>
          <div className="tour-grid">
            <CheckField
              id={`${id}-${chosen}-whole`}
              label={t('stay.wholePlace')}
              hint={t('stay.wholePlaceHint')}
              error={errorOf(chosen, 'whole_place')}
              checked={room.whole_place}
              onChange={(on) => setRoom(chosen, { whole_place: on })}
            />
            {room.whole_place && numberBox('bedrooms', t('stay.bedrooms'))}
            <CheckField
              id={`${id}-${chosen}-cribs`}
              label={t('stay.cribs')}
              hint={t('stay.cribsHint')}
              error={errorOf(chosen, 'cribs')}
              checked={room.cribs}
              onChange={(on) => setRoom(chosen, { cribs: on })}
            />
          </div>

          <fieldset className="stay-checks" aria-describedby={seasonsError ? `${id}-seasons-error` : undefined}>
            <legend className="field-label">{t('stay.seasons')}</legend>
            {seasons.length > 0 && (
              <div className="tour-stops-room">
                <table className="tour-stops versions-table stay-seasons">
                  <thead>
                    <tr>
                      <th scope="col">{t('stay.seasonFrom')}</th>
                      <th scope="col">{t('stay.seasonTo')}</th>
                      <th scope="col">{t('stay.seasonPrice')}</th>
                      <th scope="col">
                        <span className="visually-hidden">{t('stay.removeSeasonHead')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {seasons.map((s, j) => {
                      const at = (box: string) => errorOf(chosen, `seasons.${j}.${box}`);
                      const typedKey = `${room.id}.seasons.${j}`;
                      return (
                        <tr key={j}>
                          <td data-label={t('stay.seasonFrom')}>
                            <Field
                              id={`${id}-${chosen}-season-${j}-from`}
                              label={t('stay.seasonFromLabel', { n: j + 1 })}
                              error={at('from')}
                              type="date"
                              value={s.from ?? ''}
                              onChange={(e) => setSeason(j, { from: e.target.value === '' ? null : e.target.value })}
                            />
                          </td>
                          <td data-label={t('stay.seasonTo')}>
                            <Field
                              id={`${id}-${chosen}-season-${j}-to`}
                              label={t('stay.seasonToLabel', { n: j + 1 })}
                              error={at('to')}
                              type="date"
                              value={s.to ?? ''}
                              onChange={(e) => setSeason(j, { to: e.target.value === '' ? null : e.target.value })}
                            />
                          </td>
                          <td data-label={t('stay.seasonPrice')}>
                            <Field
                              id={`${id}-${chosen}-season-${j}-price`}
                              label={t('stay.seasonPriceLabel', { n: j + 1 })}
                              error={at('price_fils')}
                              inputMode="decimal"
                              value={typed[typedKey] ?? priceText(s.price_fils)}
                              onChange={(e) => {
                                const text = e.target.value;
                                setTyped((all) => ({ ...all, [typedKey]: text }));
                                setSeason(j, { price_fils: typedPrice(text) });
                              }}
                              onBlur={() =>
                                setTyped((all) =>
                                  Object.fromEntries(Object.entries(all).filter(([k]) => k !== typedKey)),
                                )
                              }
                            />
                          </td>
                          <td>
                            <RemoveAsk
                              key={`${room.id}-${j}-${seasons.length}`}
                              label={t('stay.removeSeason', { n: j + 1 })}
                              question={t('stay.removeSeasonAsk', { n: j + 1 })}
                              onRemove={() => {
                                setTyped((all) =>
                                  Object.fromEntries(
                                    Object.entries(all).filter(([k]) => !k.startsWith(`${room.id}.seasons.`)),
                                  ),
                                );
                                setSeasons(seasons.filter((_, n) => n !== j));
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
                className="ghost"
                disabled={seasons.length >= MAX_SEASONS}
                onClick={() => setSeasons([...seasons, newSeason()])}
              >
                <PlusIcon size={16} aria-hidden="true" />
                {t('stay.addSeason')}
              </button>
            </div>
            <p className="hint">{t('stay.seasonsHint', { max: MAX_SEASONS })}</p>
            {seasonsError && (
              <p id={`${id}-seasons-error`} className="field-error">
                {seasonsError}
              </p>
            )}
          </fieldset>

          <fieldset className="stay-checks" aria-describedby={errorOf(chosen, 'beds') ? `${id}-beds-error` : undefined}>
            <legend className="field-label">{t('stay.beds')}</legend>
            {(room.beds ?? []).map((bed, b) => (
              <div key={`${bed.type}-${b}`} className="stay-bed">
                <SelectField
                  id={`${id}-${chosen}-bed-${b}`}
                  label={t('stay.bedType')}
                  value={bed.type}
                  options={bedTypes}
                  onChange={(e) =>
                    setRoom(chosen, {
                      beds: (room.beds ?? []).map((x, n) => (n === b ? { ...x, type: e.target.value } : x)),
                    })
                  }
                />
                <Field
                  id={`${id}-${chosen}-bed-${b}-count`}
                  label={t('stay.bedHowMany')}
                  inputMode="numeric"
                  value={numberText(bed.count)}
                  onChange={(e) =>
                    setRoom(chosen, {
                      beds: (room.beds ?? []).map((x, n) =>
                        n === b ? { ...x, count: typedNumber(e.target.value) } : x,
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  className="ghost"
                  onClick={() => {
                    const next = (room.beds ?? []).filter((_, n) => n !== b);
                    setRoom(chosen, { beds: next.length > 0 ? next : null });
                  }}
                >
                  {t('stay.removeBed')}
                </button>
              </div>
            ))}
            {(() => {
              const used = new Set((room.beds ?? []).map((x) => x.type));
              const free = bedTypes.find((o) => !used.has(o.value));
              return (
                <button
                  type="button"
                  className="ghost"
                  disabled={!free || (room.beds ?? []).length >= MAX_BED_KINDS}
                  onClick={() =>
                    free && setRoom(chosen, { beds: [...(room.beds ?? []), { type: free.value, count: 1 }] })
                  }
                >
                  {t('stay.addBed')}
                </button>
              );
            })()}
            {errorOf(chosen, 'beds') && (
              <p id={`${id}-beds-error`} className="field-error">
                {errorOf(chosen, 'beds')}
              </p>
            )}
          </fieldset>

          <OptionChecks
            id={`${id}-${chosen}-features`}
            legend={t('stay.features')}
            options={choicesOf(lists, 'room_feature', undefined, room.features ?? []) ?? []}
            chosen={room.features ?? []}
            onChange={(values) => setRoom(chosen, { features: values.length > 0 ? values : null })}
            error={errorOf(chosen, 'features')}
          />

          <fieldset className="stay-checks">
            <legend className="field-label">{t('stay.photos', { max: MAX_ROOM_PHOTOS })}</legend>
            {!recordId || gallery.length === 0 ? (
              <p className="hint">{t('stay.photosNone')}</p>
            ) : (
              <div className="stay-photos">
                {gallery.map((m, g) => {
                  const picked = photos.indexOf(m.id);
                  const full = picked < 0 && photos.length >= MAX_ROOM_PHOTOS;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={picked >= 0 ? 'stay-photo picked' : 'stay-photo'}
                      aria-pressed={picked >= 0}
                      aria-label={
                        picked >= 0
                          ? t('stay.photoPicked', { n: picked + 1, alt: m.alt })
                          : t('stay.photoLabel', { n: g + 1, alt: m.alt })
                      }
                      disabled={full}
                      onClick={() => {
                        const next = picked >= 0 ? photos.filter((p) => p !== m.id) : [...photos, m.id];
                        setRoom(chosen, { photos: next.length > 0 ? next : null });
                      }}
                    >
                      <img src={m.url} alt="" />
                      {picked >= 0 && <span aria-hidden="true">{picked + 1}</span>}
                    </button>
                  );
                })}
              </div>
            )}
            {errorOf(chosen, 'photos') && <p className="field-error">{errorOf(chosen, 'photos')}</p>}
          </fieldset>

          <RemoveAsk
            key={room.id}
            label={t('stay.removeRoom', { n: chosen + 1 })}
            question={t('stay.removeRoomAsk', { n: chosen + 1 })}
            onRemove={() => {
              setRooms(rooms.filter((_, i) => i !== chosen));
              setOpen(Math.max(0, chosen - 1));
            }}
          />
        </div>
      )}

      <div className="actions wrap">
        <button
          type="button"
          className="ghost strong tour-add"
          disabled={rooms.length >= MAX_ROOM_TYPES}
          onClick={() => {
            setRooms([...rooms, newRoom()]);
            setOpen(rooms.length);
          }}
        >
          <PlusIcon size={16} aria-hidden="true" />
          {t('stay.addRoom')}
        </button>
        {rooms.length >= MAX_ROOM_TYPES && <span className="muted">{t('stay.full', { max: MAX_ROOM_TYPES })}</span>}
      </div>
      {listError && <p className="field-error">{listError}</p>}
    </fieldset>
  );
}

/**
 * Booking (Stage F9, canvas board 9): how guests book the stay, the same answers as the provider's step in the app:
 * confirmed at once or by the place within 24 hours (Q230), the last booking for a night, its cancellation rule (Q156).
 */
export function StayBookingCard({
  id,
  values,
  onChange,
  error,
  disabled = false,
}: {
  readonly id: string;
  readonly values: FormValues;
  readonly onChange: (key: 'instant_confirm' | 'book_until_hours' | 'cancellation', value: string) => void;
  readonly error: unknown;
  readonly disabled?: boolean;
}) {
  const { t } = useTranslation();
  const instant = values.instant_confirm === 'yes';
  const until = (STAY_BOOK_UNTIL_HOURS as readonly number[]).includes(Number(values.book_until_hours))
    ? String(Number(values.book_until_hours))
    : '0';
  const rule = (STAY_CANCELLATIONS as readonly string[]).includes(values.cancellation ?? '')
    ? (values.cancellation as string)
    : 'free_24h';
  return (
    <fieldset className="card tour-card" id={id} disabled={disabled}>
      <legend className="visually-hidden">{t('steps.stayBooking')}</legend>
      <CheckField
        id={`${id}-instant`}
        label={t('stayBooking.instant')}
        hint={t(instant ? 'stayBooking.instantOn' : 'stayBooking.instantOff')}
        error={fieldError(error, 'instant_confirm')}
        checked={instant}
        onChange={(on) => onChange('instant_confirm', on ? 'yes' : 'no')}
      />
      <div className="tour-grid">
        <SelectField
          id={`${id}-until`}
          label={t('stayBooking.until')}
          hint={t('stayBooking.untilHint')}
          error={fieldError(error, 'book_until_hours')}
          value={until}
          options={STAY_BOOK_UNTIL_HOURS.map((hours) => ({
            value: String(hours),
            label: t(`stayBooking.untilValues.${hours}`),
          }))}
          onChange={(e) => onChange('book_until_hours', e.target.value)}
        />
        <SelectField
          id={`${id}-cancellation`}
          label={t('stayBooking.cancellation')}
          hint={t(`stayBooking.ruleHint.${rule}`)}
          error={fieldError(error, 'cancellation')}
          value={rule}
          options={STAY_CANCELLATIONS.map((value) => ({ value, label: t(`stayBooking.rule.${value}`) }))}
          onChange={(e) => onChange('cancellation', e.target.value)}
        />
      </div>
      <p className="hint block">{t('stayBooking.asDate')}</p>
    </fieldset>
  );
}
