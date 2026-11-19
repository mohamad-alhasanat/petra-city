// An activity's answers in the dashboard: a tour's (Stage F3; Mohamad, 2026-11-19, Q182–Q184) and a Things To Do
// listing's (Stage F4, Q185–Q193; canvas screen 6 of each). Every answer is optional. Each stop has its name, its spot
// (pasted from Google Maps or clicked on the map) and its minutes; the end has its own spot when it ends somewhere else,
// as does a Things To Do listing's place; a trail it follows. Food served opens the sample menu and dietary options.
// Kept in the form as the JSON text of the listing's `details` (`tour` or `experience`); the API checks the choices,
// the trail, and that every spot lies inside Petra District.
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDownIcon, ChevronUpIcon, PlusIcon, XIcon } from 'lucide-react';
import type { ExperienceAnswers, OptionList, OptionLists, PlaceProblem } from '@petra-city/shared';
import {
  FITNESS_LEVELS,
  MAX_TOUR_STOPS,
  MENU_MAX,
  PARTICIPATION,
  PETRA_DISTRICT,
  STOP_NAME_MAX,
  TOUR_WORDS_MAX,
  containsPosition,
  readPlace,
} from '@petra-city/shared';
import type { Mark, Pin } from '../../map/DistrictMap.tsx';
import { MapFallback } from '../../map/MapFallback.tsx';
import { choicesOf } from '../../options.ts';
import { Field, SelectField, TextAreaField, fieldError, useCurrentTheme } from '../../ui.tsx';
import { usePublishedTrails } from './trails.ts';

const DistrictMap = lazy(() => import('../../map/DistrictMap.tsx').then((m) => ({ default: m.DistrictMap })));

/** Which answers: a tour's (`details.tour`) or a Things To Do listing's (`details.experience`, Stage F4). */
export type AnswersMode = 'tour' | 'experience';

type Spot = [number, number];
/** A stop being written: its spot may be missing for now (Save then asks for it). */
export interface EditStop {
  name: { en: string };
  location: Spot | null;
  minutes: number | null;
}
export type EditAnswers = Omit<ExperienceAnswers, 'stops'> & { stops: EditStop[] | null };

/** A Things To Do listing's own questions: never kept on a tour. */
const OWN_KEYS = ['venue', 'venue_info', 'venue_location', 'participation', 'led_by'] as const;

const NOTHING: EditAnswers = {
  private: null,
  transport: null,
  pickup: null,
  pickup_info: null,
  end: null,
  end_info: null,
  end_location: null,
  entry_ticket: null,
  fitness: null,
  uneven: null,
  after_dark: null,
  bring: null,
  not_suitable: null,
  stops: null,
  trail_id: null,
  food: null,
  menu: null,
  dietary: null,
  venue: null,
  venue_info: null,
  venue_location: null,
  participation: null,
  led_by: null,
};

/** Map points are kept to 6 decimals (about 10 cm), as the Location card's boxes are. */
const round = (n: number) => Math.round(n * 1e6) / 1e6;
/** A spot as Google Maps writes coordinates: latitude, then longitude. */
const spotWords = (spot: Spot | null) => (spot ? `${spot[1].toFixed(6)}, ${spot[0].toFixed(6)}` : '');
const inDistrict = (spot: Spot) => containsPosition(PETRA_DISTRICT, spot);
const without = <T,>(all: Readonly<Record<string, T>>, key: string): Record<string, T> =>
  Object.fromEntries(Object.entries(all).filter(([k]) => k !== key));

/** The answers in the form's text; anything that cannot be read is "nothing said". */
export function editAnswersOf(value: string, mode: AnswersMode = 'tour'): EditAnswers {
  try {
    const details = JSON.parse(value || 'null') as Record<string, Partial<EditAnswers> | null> | null;
    return { ...NOTHING, ...(details?.[mode] ?? {}) };
  } catch {
    return NOTHING;
  }
}

/**
 * The form's text: empty when nothing at all is said (kept as none), else the details with this mode's answers (a
 * tour never carries a Things To Do listing's own questions).
 */
function textOf(answers: EditAnswers, mode: AnswersMode): string {
  const kept =
    mode === 'tour'
      ? Object.fromEntries(Object.entries(answers).filter(([k]) => !(OWN_KEYS as readonly string[]).includes(k)))
      : answers;
  return Object.values(kept).some((v) => v !== null) ? JSON.stringify({ [mode]: kept }) : '';
}

const yesNoValue = (value: boolean | null) => (value === null ? '' : value ? 'yes' : 'no');
const yesNoOf = (value: string) => (value === '' ? null : value === 'yes');

type YesNoKey = 'pickup' | 'entry_ticket' | 'uneven' | 'after_dark';
type ListKey = 'transport' | 'bring' | 'not_suitable' | 'dietary';

export function TourEditor({
  id,
  mode = 'tour',
  value,
  onChange,
  error,
  lists,
  disabled = false,
}: {
  id: string;
  mode?: AnswersMode;
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  error: unknown;
  lists: OptionLists | null;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const theme = useCurrentTheme();
  const trails = usePublishedTrails();
  const answers = useMemo(() => editAnswersOf(value, mode), [value, mode]);
  const stops = useMemo(() => answers.stops ?? [], [answers.stops]);
  // A spot box's words while they are typed, and why they could not be read: "end", "venue", or a stop's number from 0.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [problems, setProblems] = useState<Record<string, PlaceProblem>>({});
  // What a click on the stops map places: the stop being written, or the end.
  const [target, setTarget] = useState<number | 'end'>(0);
  // A stop just added: its name box takes the focus.
  const focusStop = useRef<number | null>(null);
  useEffect(() => {
    if (focusStop.current === null) return;
    document.getElementById(`${id}-stop-${focusStop.current}-name`)?.focus();
    focusStop.current = null;
  });

  const at = `details.${mode}`;
  const experience = mode === 'experience';
  const set = (patch: Partial<EditAnswers>) => onChange({ target: { value: textOf({ ...answers, ...patch }, mode) } });
  const setStops = (next: EditStop[]) => set({ stops: next.length > 0 ? next : null });
  const setStop = (i: number, patch: Partial<EditStop>) =>
    setStops(stops.map((stop, n) => (n === i ? { ...stop, ...patch } : stop)));
  /** Moving or removing a stop lets go of what was being typed in the spot boxes. */
  const reorder = (next: EditStop[], nextTarget: number) => {
    setTyped({});
    setProblems({});
    setStops(next);
    setTarget(nextTarget);
  };
  const errorOf = (path: string) => fieldError(error, `${at}.${path}`);

  /** Pasted or typed words: a Plus Code, coordinates or a map link, read here without the internet (Part 3). */
  function readSpot(key: string, text: string, current: Spot | null, place: (spot: Spot) => void) {
    if (text.trim() === '' || text === spotWords(current)) {
      // Nothing new: the box shows the spot again.
      setTyped((all) => without(all, key));
      setProblems((all) => without(all, key));
      return;
    }
    const reading = readPlace(text);
    if (!reading.ok) {
      setTyped((all) => ({ ...all, [key]: text }));
      setProblems((all) => ({ ...all, [key]: reading.problem }));
      return;
    }
    setTyped((all) => without(all, key));
    setProblems((all) => without(all, key));
    place([round(reading.position[0]), round(reading.position[1])]);
  }

  const placeEnd = (spot: Spot) => set({ end_location: spot });
  const placeVenue = (spot: Spot) => set({ venue_location: spot });
  const placeStop = (i: number) => (spot: Spot) => setStop(i, { location: spot });
  const onMap = (lng: number, lat: number) => {
    const spot: Spot = [round(lng), round(lat)];
    const key = target === 'end' ? 'end' : String(target);
    setTyped((all) => without(all, key));
    setProblems((all) => without(all, key));
    if (target === 'end') placeEnd(spot);
    else if (stops[target]) placeStop(target)(spot);
  };
  const onVenueMap = (lng: number, lat: number) => {
    setTyped((all) => without(all, 'venue'));
    setProblems((all) => without(all, 'venue'));
    placeVenue([round(lng), round(lat)]);
  };

  const elsewhere = answers.end === 'elsewhere';
  const venueElsewhere = answers.venue === 'elsewhere';
  const targetSpot = target === 'end' ? (elsewhere ? answers.end_location : null) : (stops[target]?.location ?? null);
  const pin = useMemo<Pin | null>(
    () => (targetSpot ? { lng: targetSpot[0], lat: targetSpot[1], outside: !inDistrict(targetSpot) } : null),
    [targetSpot],
  );
  const venueSpot = venueElsewhere ? answers.venue_location : null;
  const venuePin = useMemo<Pin | null>(
    () => (venueSpot ? { lng: venueSpot[0], lat: venueSpot[1], outside: !inDistrict(venueSpot) } : null),
    [venueSpot],
  );
  const endName = experience ? t('experience.endMark') : t('tour.endMark');
  const marks = useMemo<Mark[]>(
    () => [
      ...stops.flatMap((stop, i) =>
        stop.location && i !== target
          ? [
              {
                lng: stop.location[0],
                lat: stop.location[1],
                label: String(i + 1),
                name: stop.name.en || String(i + 1),
              },
            ]
          : [],
      ),
      ...(elsewhere && answers.end_location && target !== 'end'
        ? [{ lng: answers.end_location[0], lat: answers.end_location[1], label: '⚑', name: endName }]
        : []),
    ],
    [stops, elsewhere, answers.end_location, target, endName],
  );

  const yesNoOptions = [
    { value: '', label: t('edit.unknown') },
    { value: 'yes', label: t('edit.yes') },
    { value: 'no', label: t('edit.no') },
  ];
  const yesNo = (key: YesNoKey, label: string, hint?: string) => (
    <SelectField
      id={`${id}-${key}`}
      label={label}
      hint={hint}
      error={errorOf(key)}
      value={yesNoValue(answers[key])}
      onChange={(e) => {
        const answer = yesNoOf(e.target.value);
        // Pickup words go with a pickup only (Q184).
        set(key === 'pickup' && answer !== true ? { pickup: answer, pickup_info: null } : { [key]: answer });
      }}
      options={yesNoOptions}
    />
  );

  /** The options of a list (Mohamad's, Q88), a provider's own marked, a value no longer there kept visible. */
  const choicesFor = (list: OptionList, chosen: readonly string[]) => {
    const choices = (choicesOf(lists, list, undefined, chosen) ?? []).map((c) =>
      c.waiting ? { ...c, label: t('choiceLists.suggestedChoice', { label: c.label }) } : c,
    );
    for (const v of chosen)
      if (!choices.some((c) => c.value === v)) choices.push({ value: v, label: v, waiting: false });
    return choices;
  };

  /** Several values of a choice list as tick boxes, in the list's order (as What's included). */
  const ticks = (key: ListKey, list: OptionList, label: string): ReactNode => {
    const chosen = answers[key] ?? [];
    const choices = choicesFor(list, chosen);
    const problem = errorOf(key);
    const listName = t(`choiceLists.lists.${list}`);
    return (
      <fieldset
        className="days option-checks"
        aria-describedby={[choices.length === 0 ? `${id}-${key}-hint` : '', problem ? `${id}-${key}-error` : '']
          .filter(Boolean)
          .join(' ')}
      >
        <legend className="field-label">{label}</legend>
        {choices.map((choice) => (
          <label key={choice.value} className="day-check">
            <input
              type="checkbox"
              checked={chosen.includes(choice.value)}
              aria-invalid={problem ? true : undefined}
              onChange={(e) => {
                const next = e.target.checked
                  ? choices.map((c) => c.value).filter((v) => v === choice.value || chosen.includes(v))
                  : chosen.filter((v) => v !== choice.value);
                set({ [key]: next.length > 0 ? next : null });
              }}
            />
            {choice.label}
          </label>
        ))}
        {choices.length === 0 && (
          <p id={`${id}-${key}-hint`} className="hint">
            {t('tour.emptyList', { list: listName })}
          </p>
        )}
        {problem && (
          <p id={`${id}-${key}-error`} className="field-error">
            {problem}
          </p>
        )}
      </fieldset>
    );
  };

  /** Under a spot box: why it cannot be used, else whether it is set. */
  const spotNote = (key: string, spot: Spot | null, path: string, noteId: string, inWords: string) => {
    const problem = problems[key];
    const refused = errorOf(path);
    const bad = problem
      ? t(`paste.problem.${problem}`)
      : spot && !inDistrict(spot)
        ? t('tour.outside')
        : (refused ?? null);
    return (
      <p id={noteId} className={bad ? 'field-error' : 'hint'}>
        {bad ?? (spot ? inWords : t('tour.noSpot'))}
      </p>
    );
  };

  /** A spot box: paste a place, or type it and press Enter; the map's pin follows the box being written. */
  const spotInput = (
    key: string,
    inputId: string,
    spot: Spot | null,
    place: (spot: Spot) => void,
    focus: () => void,
    label?: string,
  ) => (
    <input
      id={inputId}
      type="text"
      aria-label={label}
      value={typed[key] ?? spotWords(spot)}
      placeholder={t('paste.placeholder')}
      autoComplete="off"
      spellCheck={false}
      aria-invalid={problems[key] || (spot && !inDistrict(spot)) ? true : undefined}
      aria-describedby={`${inputId}-note`}
      onFocus={focus}
      onChange={(e) => {
        const text = e.target.value;
        setTyped((all) => ({ ...all, [key]: text }));
        setProblems((all) => without(all, key));
      }}
      onPaste={(e) => {
        const pasted = e.clipboardData.getData('text');
        if (pasted.trim() === '') return;
        e.preventDefault();
        readSpot(key, pasted, spot, place);
      }}
      onKeyDown={(e) => {
        // Enter reads the spot; it never saves the form.
        if (e.key !== 'Enter') return;
        e.preventDefault();
        readSpot(key, e.currentTarget.value, spot, place);
      }}
      onBlur={(e) => readSpot(key, e.target.value, spot, place)}
    />
  );

  const move = (i: number, by: -1 | 1) => {
    const next = [...stops];
    const [stop] = next.splice(i, 1);
    if (!stop) return;
    next.splice(i + by, 0, stop);
    reorder(next, i + by);
  };

  // Food served (Q185, Q193): the sample menu in words (Q186) and dietary options (Q187) go with Yes only.
  const foodCard = (
    <fieldset className="card tour-card" disabled={disabled}>
      <legend className="card-title">{t('tour.foodCard')}</legend>
      <div className="tour-grid">
        <SelectField
          id={`${id}-food`}
          label={t('tour.food')}
          hint={t('tour.foodHint')}
          error={errorOf('food')}
          value={yesNoValue(answers.food)}
          onChange={(e) => {
            const food = yesNoOf(e.target.value);
            set(food === true ? { food } : { food, menu: null, dietary: null });
          }}
          options={yesNoOptions}
        />
      </div>
      {answers.food === true && (
        <>
          <TextAreaField
            id={`${id}-menu`}
            label={t('tour.menu')}
            hint={t('tour.menuHint')}
            error={errorOf('menu')}
            rows={3}
            maxLength={MENU_MAX}
            value={answers.menu?.en ?? ''}
            onChange={(e) => set({ menu: e.target.value === '' ? null : { en: e.target.value } })}
          />
          {ticks('dietary', 'dietary', t('tour.dietary'))}
        </>
      )}
    </fieldset>
  );

  // A Things To Do listing's own questions (Q189–Q191).
  const ledByChoices = choicesFor('led_by', answers.led_by ? [answers.led_by] : []);
  const takingPartCard = experience && (
    <fieldset className="card tour-card" disabled={disabled}>
      <legend className="card-title">{t('experience.takingPart')}</legend>
      <div className="tour-grid">
        <SelectField
          id={`${id}-participation`}
          label={t('experience.participation')}
          error={errorOf('participation')}
          value={answers.participation ?? ''}
          onChange={(e) => set({ participation: (e.target.value || null) as EditAnswers['participation'] })}
          options={[
            { value: '', label: t('edit.notSet') },
            ...PARTICIPATION.map((way) => ({ value: way, label: t(`experience.ways.${way}`) })),
          ]}
        />
        <SelectField
          id={`${id}-led-by`}
          label={t('experience.ledBy')}
          hint={ledByChoices.length === 0 ? t('tour.emptyList', { list: t('choiceLists.lists.led_by') }) : undefined}
          error={errorOf('led_by')}
          value={answers.led_by ?? ''}
          onChange={(e) => set({ led_by: e.target.value || null })}
          options={[{ value: '', label: t('edit.notSet') }, ...ledByChoices]}
        />
      </div>
    </fieldset>
  );

  const venueCard = experience && (
    <fieldset className="card tour-card" disabled={disabled}>
      <legend className="card-title">{t('experience.venue')}</legend>
      <div className="tour-grid">
        <SelectField
          id={`${id}-venue`}
          label={t('experience.venueKind')}
          error={errorOf('venue')}
          value={answers.venue ?? ''}
          onChange={(e) => {
            const venue = (e.target.value || null) as EditAnswers['venue'];
            // The place's words and spot go with "somewhere else" only (Q189).
            set(venue === 'elsewhere' ? { venue } : { venue, venue_info: null, venue_location: null });
            setTyped((all) => without(all, 'venue'));
            setProblems((all) => without(all, 'venue'));
          }}
          options={[
            { value: '', label: t('edit.notSet') },
            { value: 'meeting_point', label: t('experience.venueMeeting') },
            { value: 'elsewhere', label: t('experience.venueElsewhere') },
          ]}
        />
        {venueElsewhere && (
          <Field
            id={`${id}-venue-info`}
            label={t('experience.venueInfo')}
            error={errorOf('venue_info')}
            maxLength={TOUR_WORDS_MAX}
            value={answers.venue_info?.en ?? ''}
            onChange={(e) => set({ venue_info: e.target.value === '' ? null : { en: e.target.value } })}
          />
        )}
      </div>
      {venueElsewhere && (
        <div className="field tour-end-spot">
          <label htmlFor={`${id}-venue-spot`}>{t('experience.venueSpot')}</label>
          {spotInput('venue', `${id}-venue-spot`, answers.venue_location, placeVenue, () => {})}
          {spotNote(
            'venue',
            answers.venue_location,
            'venue_location',
            `${id}-venue-spot-note`,
            t('experience.venueInDistrict'),
          )}
          <div className="tour-map">
            <p className="hint block">{t('experience.venueMapHint')}</p>
            <MapFallback>
              <Suspense fallback={<div className="district-map" aria-busy="true" />}>
                <DistrictMap
                  theme={theme}
                  pin={venuePin}
                  label={t('experience.venueMap')}
                  onPick={disabled ? undefined : onVenueMap}
                />
              </Suspense>
            </MapFallback>
          </div>
        </div>
      )}
    </fieldset>
  );

  return (
    <div className="tour-editor" id={id}>
      {experience && foodCard}
      {takingPartCard}
      {venueCard}

      <fieldset className="card tour-card" disabled={disabled}>
        <legend className={experience ? 'card-title' : 'visually-hidden'}>
          {experience ? t('experience.tourQuestions') : t('tour.questions')}
        </legend>
        <div className="tour-grid">
          <SelectField
            id={`${id}-private`}
            label={t('tour.private')}
            value={yesNoValue(answers.private)}
            onChange={(e) => set({ private: yesNoOf(e.target.value) })}
            options={[
              { value: '', label: t('edit.notSet') },
              { value: 'yes', label: t('tour.privateYes') },
              { value: 'no', label: t('tour.privateNo') },
            ]}
          />
          <SelectField
            id={`${id}-fitness`}
            label={t('tour.fitness')}
            error={errorOf('fitness')}
            value={answers.fitness ?? ''}
            onChange={(e) => set({ fitness: (e.target.value || null) as EditAnswers['fitness'] })}
            options={[
              { value: '', label: t('edit.notSet') },
              ...FITNESS_LEVELS.map((level) => ({
                value: level,
                label: choicesOf(lists, 'fitness')?.find((c) => c.value === level)?.label ?? t(`tour.level.${level}`),
              })),
            ]}
          />
          {yesNo('pickup', t('tour.pickup'))}
          {answers.pickup === true && (
            <Field
              id={`${id}-pickup-info`}
              label={t('tour.pickupInfo')}
              hint={t('tour.pickupHint')}
              error={errorOf('pickup_info')}
              maxLength={TOUR_WORDS_MAX}
              value={answers.pickup_info?.en ?? ''}
              onChange={(e) => set({ pickup_info: e.target.value === '' ? null : { en: e.target.value } })}
            />
          )}
          {yesNo('entry_ticket', t('tour.ticket'), t('tour.ticketHint'))}
          {yesNo('uneven', t('tour.uneven'))}
          {yesNo('after_dark', t('tour.afterDark'), t('tour.afterDarkHint'))}
        </div>
        {ticks('transport', 'tour_transport', t('tour.transport'))}
        {ticks('bring', 'bring_item', t('tour.bring'))}
        {ticks('not_suitable', 'not_suitable', t('tour.notSuitable'))}
      </fieldset>

      <fieldset className="card tour-card" disabled={disabled}>
        <legend className="card-title">{experience ? t('experience.end') : t('tour.end')}</legend>
        <div className="tour-grid">
          <SelectField
            id={`${id}-end`}
            label={t('tour.endKind')}
            error={errorOf('end')}
            value={answers.end ?? ''}
            onChange={(e) => {
              const end = (e.target.value || null) as EditAnswers['end'];
              // The end's words and spot go with an end somewhere else only (Q184).
              set(end === 'elsewhere' ? { end } : { end, end_info: null, end_location: null });
              setTyped((all) => without(all, 'end'));
              setProblems((all) => without(all, 'end'));
              if (end === 'elsewhere') setTarget('end');
            }}
            options={[
              { value: '', label: t('edit.notSet') },
              { value: 'meeting_point', label: t('tour.endMeeting') },
              { value: 'elsewhere', label: t('tour.endElsewhere') },
            ]}
          />
          {elsewhere && (
            <Field
              id={`${id}-end-info`}
              label={t('tour.endInfo')}
              error={errorOf('end_info')}
              maxLength={TOUR_WORDS_MAX}
              value={answers.end_info?.en ?? ''}
              onFocus={() => setTarget('end')}
              onChange={(e) => set({ end_info: e.target.value === '' ? null : { en: e.target.value } })}
            />
          )}
        </div>
        {elsewhere && (
          <div className="field tour-end-spot">
            <label htmlFor={`${id}-end-spot`}>{t('tour.endSpot')}</label>
            {spotInput('end', `${id}-end-spot`, answers.end_location, placeEnd, () => setTarget('end'))}
            {spotNote('end', answers.end_location, 'end_location', `${id}-end-spot-note`, t('tour.endInDistrict'))}
          </div>
        )}
      </fieldset>

      <fieldset className="card tour-card" disabled={disabled}>
        <legend className="card-title">{t('tour.stops')}</legend>
        <p className="hint block">{experience ? t('experience.stopsHint') : t('tour.stopsHint')}</p>
        {stops.length > 0 && (
          <div className="tour-stops-room">
            <table className="tour-stops">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">{t('tour.name')}</th>
                  <th scope="col">{t('tour.spot')}</th>
                  <th scope="col">{t('tour.minutes')}</th>
                  <th scope="col">
                    <span className="visually-hidden">{t('tour.order')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {stops.map((stop, i) => {
                  const n = i + 1;
                  const nameError = errorOf(`stops.${i}.name`);
                  const minutesError = errorOf(`stops.${i}.minutes`);
                  const rowId = `${id}-stop-${i}`;
                  const choose = () => setTarget(i);
                  return (
                    <tr key={i} data-target={target === i ? 'true' : undefined}>
                      <th scope="row" className="tour-stop-number">
                        <span>{n}</span>
                      </th>
                      <td data-label={t('tour.name')}>
                        <input
                          id={`${rowId}-name`}
                          type="text"
                          aria-label={t('tour.stopName', { n })}
                          aria-invalid={nameError ? true : undefined}
                          aria-describedby={nameError ? `${rowId}-name-error` : undefined}
                          maxLength={STOP_NAME_MAX}
                          value={stop.name.en}
                          onFocus={choose}
                          onChange={(e) => setStop(i, { name: { en: e.target.value } })}
                        />
                        {nameError && (
                          <p id={`${rowId}-name-error`} className="field-error">
                            {nameError}
                          </p>
                        )}
                      </td>
                      <td data-label={t('tour.spot')}>
                        {spotInput(
                          String(i),
                          `${rowId}-spot`,
                          stop.location,
                          placeStop(i),
                          choose,
                          t('tour.stopSpot', { n }),
                        )}
                        {spotNote(
                          String(i),
                          stop.location,
                          `stops.${i}.location`,
                          `${rowId}-spot-note`,
                          t('tour.inDistrict'),
                        )}
                      </td>
                      <td data-label={t('tour.minutes')} className="tour-stop-minutes">
                        <input
                          id={`${rowId}-minutes`}
                          type="text"
                          inputMode="numeric"
                          aria-label={t('tour.stopMinutes', { n })}
                          aria-invalid={minutesError ? true : undefined}
                          aria-describedby={minutesError ? `${rowId}-minutes-error` : undefined}
                          maxLength={3}
                          value={stop.minutes === null ? '' : String(stop.minutes)}
                          onFocus={choose}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '');
                            setStop(i, { minutes: digits === '' ? null : Number(digits) });
                          }}
                        />
                        {minutesError && (
                          <p id={`${rowId}-minutes-error`} className="field-error">
                            {minutesError}
                          </p>
                        )}
                      </td>
                      <td className="tour-stop-actions">
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={t('tour.up', { n })}
                          disabled={i === 0}
                          onClick={() => move(i, -1)}
                        >
                          <ChevronUpIcon size={18} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={t('tour.down', { n })}
                          disabled={i === stops.length - 1}
                          onClick={() => move(i, 1)}
                        >
                          <ChevronDownIcon size={18} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={t('tour.remove', { n })}
                          onClick={() =>
                            reorder(
                              stops.filter((_, k) => k !== i),
                              Math.max(0, Math.min(i, stops.length - 2)),
                            )
                          }
                        >
                          <XIcon size={18} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {errorOf('stops') && !stops.some((_, i) => errorOf(`stops.${i}`)) && (
          <p className="field-error">{errorOf('stops')}</p>
        )}
        <div className="actions wrap">
          <button
            type="button"
            className="ghost strong tour-add"
            disabled={stops.length >= MAX_TOUR_STOPS}
            onClick={() => {
              focusStop.current = stops.length;
              setStops([...stops, { name: { en: '' }, location: null, minutes: null }]);
              setTarget(stops.length);
            }}
          >
            <PlusIcon size={16} aria-hidden="true" />
            {t('tour.add')}
          </button>
          {stops.length >= MAX_TOUR_STOPS && <span className="muted">{t('tour.full', { max: MAX_TOUR_STOPS })}</span>}
        </div>
        {(stops.length > 0 || elsewhere) && (
          <div className="tour-map">
            <p className="hint block" aria-live="polite">
              {target === 'end' && elsewhere
                ? t('tour.mapEnd')
                : typeof target === 'number' && stops[target]
                  ? t('tour.mapStop', { n: target + 1 })
                  : t('tour.mapChoose')}
            </p>
            <MapFallback>
              <Suspense fallback={<div className="district-map" aria-busy="true" />}>
                <DistrictMap
                  theme={theme}
                  pin={pin}
                  marks={marks}
                  label={experience ? t('experience.map') : t('tour.map')}
                  onPick={
                    !disabled && ((target === 'end' && elsewhere) || (typeof target === 'number' && stops[target]))
                      ? onMap
                      : undefined
                  }
                />
              </Suspense>
            </MapFallback>
          </div>
        )}
      </fieldset>

      <fieldset className="card tour-card" disabled={disabled}>
        <legend className="visually-hidden">{t('tour.trail')}</legend>
        <SelectField
          id={`${id}-trail`}
          label={t('tour.trail')}
          hint={t('tour.trailHint')}
          error={errorOf('trail_id')}
          value={answers.trail_id ?? ''}
          onChange={(e) => set({ trail_id: e.target.value || null })}
          options={[
            { value: '', label: t('tour.trailNone') },
            ...(trails ?? []).map((trail) => ({ value: trail.id, label: trail.title || t('list.untitled') })),
            ...(answers.trail_id && !(trails ?? []).some((trail) => trail.id === answers.trail_id)
              ? [{ value: answers.trail_id, label: trails === null ? t('tour.trailLoading') : t('tour.trailGone') }]
              : []),
          ]}
        />
      </fieldset>

      {!experience && foodCard}
    </div>
  );
}
