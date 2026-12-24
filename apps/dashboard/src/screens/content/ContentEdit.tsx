import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  AvailabilityDay,
  ContentAction,
  ContentDetail,
  FieldProblem,
  ListingOwner,
  OptionList,
  OptionLists,
  PackResult,
  Trail,
  User,
} from '@petra-city/shared';
import { CONTENT_TYPES, can } from '@petra-city/shared';
import { ApiError, api, post } from '../../api.ts';
import { marketplaceChanged } from '../../marketplace.ts';
import type { Page, PageTab, Preset, Section } from '../../router.ts';
import { go, listPath, pageOf, providerPath, recordPath } from '../../router.ts';
import {
  CheckField,
  ErrorNotice,
  Field,
  Notice,
  SelectField,
  StatusBadge,
  TextAreaField,
  fieldError,
  fieldLabel,
  fieldMessage,
  formatDate,
} from '../../ui.tsx';
import type { FieldSpec, FormValues } from './fields.ts';
import { choicesOf, useOptions } from '../../options.ts';
import {
  FIELDS,
  STAY_BOOKING_KEYS,
  TRANSPORT_KEYS,
  VISIT_TIME_CATEGORIES,
  dataFromForm,
  formFromRecord,
} from './fields.ts';
import { PackResultNotice } from '../PackNotices.tsx';
import { PreviewSection } from '../../preview/PreviewSection.tsx';
import { LocationSection } from './LocationSection.tsx';
import { MediaSection } from './MediaSection.tsx';
import { RouteSection } from './RouteSection.tsx';
import { ExperienceSelect, HoursEditor, PlaceSelect, RecurrenceEditor, ScopeEditor } from './StructuredFields.tsx';
import { TourEditor } from './TourEditor.tsx';
import { TripEditor, VehiclesEditor } from './TransportEditor.tsx';
import { RoutesEditor } from './RoutesEditor.tsx';
import { MenuEditor, RestaurantEditor } from './RestaurantEditor.tsx';
import { OfficialRatingCard, RoomsEditor, StayBookingCard, StayEditor } from './StayEditor.tsx';
import { stayEditOf, stayHasRooms } from './stayForm.ts';
import { tripBooked, tripEditOf, tripRoutes } from './transportForm.ts';
import { CancellationCard, VERSION_KEYS, VersionsEditor } from './VersionsEditor.tsx';
import { TrailPlaces } from './TrailPlaces.tsx';
import { PlaceCard, PreviewColumn, RecommendedCard, StepFooter, StepList, pageWords } from './ListingSteps.tsx';
import {
  RESTAURANT_HIDDEN,
  STAY_HIDDEN,
  calendarStep,
  stepFrom,
  stepOfField,
  stepPageOf,
  stepWords,
  stepsOf,
} from './steps.ts';
import type { StepId, StepType } from './steps.ts';

type Detail = ContentDetail;

/** Actions that ask once more before they happen: sending back (with a note). Deleting asks too (DeleteCard). */
const ASKS_FIRST: readonly ContentAction[] = ['send_back'];

/** A new record's form: empty, with the category or type of the page it was added on (Q74: Add on Restaurants). */
function blankForm(type: Section['type'], preset: Preset | null): FormValues {
  const form = formFromRecord(type, null);
  if (preset) form[preset.field] = preset.value;
  return form;
}

/**
 * Create or edit one record: its fields and the status workflow (sources and verification were removed, Q84). `onPage` tells the menu
 * which page lists the record (a place's category decides it). A listing on one of the five provider pages is shown one
 * step at a time with its live preview (Stage F2, Q178–Q181); `step` is the step in the address.
 */
export function ContentEdit({
  section,
  id,
  me,
  preset,
  step = null,
  onPage,
}: {
  section: Section;
  id: string;
  me: User;
  preset: Preset | null;
  step?: string | null;
  onPage: (page: Page | null) => void;
}) {
  const { t } = useTranslation();
  const lists = useOptions();
  const type = section.type;
  const isNew = id === 'new';
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [initial, setInitial] = useState<FormValues>(() => blankForm(type, preset));
  const [values, setValues] = useState<FormValues>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState<string | null>(null);
  /** What happened to the app's content after the last publish or delete (task 1.7). */
  const [packResult, setPackResult] = useState<PackResult | null>(null);
  const [asking, setAsking] = useState<ContentAction | null>(null);
  const [note, setNote] = useState('');
  /** The record just created here: its new address needs no reload. */
  const created = useRef<string | null>(null);

  const show = useCallback(
    (next: Detail) => {
      const form = formFromRecord(type, next.record as unknown as Record<string, unknown>);
      setDetail(next);
      setInitial(form);
      setValues(form);
    },
    [type],
  );

  /**
   * After a change to the trail's segments, points or linked places: its totals and status are loaded again. The form is
   * left as it is (those changes touch no form field and keep the trail's revision), so unsaved typing is not lost.
   */
  const refresh = useCallback(() => {
    api<Detail>(`/content/${type}/${id}`).then(setDetail, setError);
  }, [type, id]);

  useEffect(() => {
    if (created.current === id) {
      created.current = null;
      return;
    }
    let active = true;
    setLoadError(null);
    setError(null);
    setSaved(null);
    if (isNew) {
      const empty = blankForm(type, preset);
      setDetail(null);
      setInitial(empty);
      setValues(empty);
    } else {
      setDetail(null);
      api<Detail>(`/content/${type}/${id}`).then(
        (found) => active && show(found),
        (e: unknown) => active && setLoadError(e),
      );
    }
    return () => {
      active = false;
    };
  }, [type, id, isNew, show, preset]);

  const dirty = JSON.stringify(values) !== JSON.stringify(initial);
  // A refused Save's reasons are about what was typed then: once the form is back to what is saved, they go (F8
  // re-check: a box set right again kept "This number is too big." while Save was off, with nothing to save).
  useEffect(() => {
    if (!dirty) setError(null);
  }, [dirty]);
  // Closing or reloading the tab with unsaved changes asks first (the browser's own question).
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const editable = isNew || (detail?.editable ?? false);
  const record = (detail?.record ?? null) as Record<string, unknown> | null;
  // The page that lists the saved record (or, for a new one, the page it was added on).
  const where = pageOf(section, record ?? (preset ? { [preset.field]: preset.value } : {}));
  const wherePage = where?.page ?? null;
  useEffect(() => onPage(wherePage), [onPage, wherePage]);
  const set = (key: string) => (e: { target: { value: string } }) => {
    setSaved(null);
    setValues((v) => ({ ...v, [key]: e.target.value }));
  };

  // A listing on one of the five provider pages: one step at a time, with the live preview (Stage F2, Q178–Q180).
  // The saved record decides (for a new one, the page it is added on), so typing never changes the layout.
  const stepPage = stepPageOf(type, record ?? (preset ? { [preset.field]: preset.value } : {}));
  const stepType = stepPage ? (type as StepType) : null;
  const [newStep, setNewStep] = useState<StepId | null>(null);
  const currentStep: StepId | null = stepType && stepPage ? stepFrom(stepType, stepPage, isNew ? newStep : step) : null;
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const chose = useRef(false);
  // After Back, Next or the step list, the new step's heading takes the focus (and comes into view).
  useEffect(() => {
    if (!chose.current) return;
    chose.current = false;
    stepHeading.current?.focus();
  }, [currentStep]);
  const chooseStep = (next: StepId) => {
    chose.current = true;
    if (isNew) setNewStep(next);
    else go(recordPath(section, id, next), { replace: true });
  };

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const data = dataFromForm(type, values, record);
      if (isNew) {
        const made = await post<Detail>(`/content/${type}`, { data });
        show(made);
        created.current = made.record.id;
        go(recordPath(section, made.record.id, currentStep ?? undefined), { replace: true });
      } else if (detail) {
        show(await post<Detail>(`/content/${type}/${id}`, { revision: detail.record.revision, data }));
      }
      setSaved(t('edit.saved'));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function act(action: ContentAction) {
    if (!detail) return;
    setBusy(true);
    setError(null);
    setSaved(null);
    setPackResult(null);
    try {
      const next = await post<Detail & { pack?: PackResult | null }>(`/content/${type}/${id}/${action}`, {
        revision: detail.record.revision,
        ...(action === 'send_back' && note.trim() ? { note } : {}),
      });
      show(next);
      // A provider's listing left the review queue (or came back to it): the menu's count follows.
      if (next.provider) marketplaceChanged();
      setAsking(null);
      setNote('');
      setSaved(t(`edit.done.${action}`));
      setPackResult(next.pack ?? null);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  /** Deletes the record permanently (Q90), then goes back to its list. */
  async function remove() {
    if (!detail) return;
    setBusy(true);
    setError(null);
    try {
      await post(`/content/${type}/${id}/delete`, { revision: detail.record.revision });
      go(where ? listPath(where.page, where.tab) : '/', { replace: true });
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  if (loadError !== null) {
    return (
      <>
        <BackLink where={where} />
        <ErrorNotice error={loadError} />
      </>
    );
  }
  if (!isNew && !detail) return <p className="muted">{t('app.loading')}</p>;

  const title = isNew
    ? where
      ? t(`pages.${where.page.slug}.tabs.${where.tab.slug}.new`)
      : t(`sections.${section.slug}.new`)
    : String(initial[CONTENT_TYPES[type].title] || t('list.untitled'));
  const conflict = error instanceof ApiError && error.code === 'revision_conflict';
  const errorNotice = error !== null && (
    <ErrorNotice error={error}>
      {conflict && (
        <button type="button" className="ghost on-notice" onClick={() => window.location.reload()}>
          {t('edit.reload')}
        </button>
      )}
    </ErrorNotice>
  );
  const metaLine = detail && (
    <p className="meta muted">
      {t('edit.meta', {
        created: detail.created_by_name ?? (detail.provider ? t('edit.theProvider') : '—'),
        createdAt: formatDate(detail.record.created_at),
        updated: detail.updated_by_name ?? (detail.provider ? t('edit.theProvider') : '—'),
        updatedAt: formatDate(detail.record.updated_at),
        revision: detail.record.revision,
      })}
      {detail.record.published_at && ` ${t('edit.publishedAt', { date: formatDate(detail.record.published_at) })}`}
      {me.role === 'editor' && detail.actions.length === 0 && ` ${t('edit.editorNoActions')}`}
    </p>
  );

  if (stepType && stepPage && currentStep) {
    const steps = stepsOf(stepType, stepPage);
    const index = Math.max(
      0,
      steps.findIndex((s) => s.id === currentStep),
    );
    const fields = steps[index]?.fields.filter((key) => key !== 'recommended') ?? [];
    const specs = fields
      .map((key) => FIELDS[type].find((spec) => spec.key === key))
      .filter((spec) => spec !== undefined);
    // A transport trip (Stage F7, canvas board 9): booked in the app, its vehicles on Price and times and its booking
    // rules on Booking; not booked, today's price, unit and hours, and nothing to set on Booking.
    const trip = stepType === 'amenities' ? tripEditOf(values.details ?? '') : null;
    const booked = trip !== null && tripBooked(trip);
    const vehiclesHere = booked && currentStep === 'price';
    const tripRulesHere = trip !== null && currentStep === 'booking';
    // The new Driver (Stage H): its rides, routes and car on Rides and routes; its working hours alone on Working hours
    // (its price comes from its routes); on Booking only its cancellation rule (it is booked up to the pickup and
    // confirmed at once, Q329, Q338).
    const routesTrip = trip !== null && tripRoutes(trip);
    const ridesBooked = booked || routesTrip;
    const anyTime = values.booking_timing !== 'start_times';
    // A place to stay (Stage F8, canvas board 7): its answers and official rating on The stay, its room types on Rooms
    // and prices, with its old price and unit only while it has none; its hours, price range and ticket words are kept,
    // not shown (Q227).
    const stay = stepPage === 'accommodation' ? stayEditOf(values.details ?? '') : null;
    const roomsHere = stay !== null && currentStep === 'rooms';
    // Booking (Stage F9, canvas board 9): how guests book the stay, in its own card.
    const stayBookingHere = stay !== null && currentStep === 'booking';
    const withRooms = stay !== null && stayHasRooms(stay);
    // A restaurant (Stage F10, canvas boards 7 and 8): its answers on The restaurant, its menu on Menu; its old price and
    // unit, ticket words and what is included are kept, not shown.
    const restaurantPage = stepPage === 'restaurants';
    const menuHere = restaurantPage && currentStep === 'menu';
    // A tour's answers (Stage F3), the versions (Stage F5), a trip's answers, vehicles and cancellation (Stage F7) and a
    // stay's answers and room types (Stage F8) have cards of their own; the step's other fields share one card.
    const withVersions = specs.some((spec) => spec.kind === 'versions');
    const stepSpecs = specs
      // A restaurant's price words are its "Price range in words" (canvas board 7).
      .map((spec) => (restaurantPage && spec.key === 'price_info' ? { ...spec, label: 'price_range' } : spec))
      .filter(
        (spec) =>
          spec.kind !== 'tour' &&
          spec.kind !== 'transport' &&
          spec.kind !== 'stay' &&
          !(stay !== null && STAY_HIDDEN.has(spec.key)) &&
          !(restaurantPage && RESTAURANT_HIDDEN.has(spec.key)) &&
          !(stayBookingHere && STAY_BOOKING_KEYS.has(spec.key)) &&
          !(roomsHere && withRooms && (spec.key === 'price_fils' || spec.key === 'price_unit')) &&
          !(withVersions && VERSION_KEYS.has(spec.key)) &&
          !(vehiclesHere && (spec.key === 'price_fils' || spec.key === 'price_unit')) &&
          !(routesTrip && currentStep === 'price' && (spec.key === 'price_fils' || spec.key === 'price_unit')) &&
          !(tripRulesHere && (!booked || spec.key === 'cancellation' || (spec.key === 'start_times' && anyTime))),
      );
    const tourSpec = specs.find((spec) => spec.kind === 'tour');
    const tripSpec = specs.find((spec) => spec.kind === 'transport');
    // A place's own answers (kind 'stay'): a place to stay's (Stage F8) or a restaurant's (Stage F10).
    const answersSpec = specs.find((spec) => spec.kind === 'stay');
    const staySpec = stepPage === 'accommodation' ? answersSpec : undefined;
    const restaurantSpec = restaurantPage ? answersSpec : undefined;
    const setText = (key: string) => (text: string) => set(key)({ target: { value: text } });
    const stepName = (s: StepId) => t(`steps.${stepWords(stepType, s, routesTrip ? 'routes' : booked)}`);
    // What is left to fix, per step: the saved version's publish checks and the last save's refusal.
    const toFix = new Set<StepId>();
    const refused = error instanceof ApiError ? [...error.fields, ...error.problems] : [];
    for (const problem of [...(detail?.problems ?? []), ...refused]) {
      const at = stepOfField(stepType, stepPage, problem.field);
      if (at) toFix.add(at);
    }
    const fixLink = (field: string): ReactNode => {
      // Licence documents (Stage F6): checked on the provider's page, which only the owner opens.
      const owner = detail?.provider;
      if (field === 'provider_id' && owner?.contact) {
        return (
          <a className="text-button" href={`#${providerPath(owner.id)}`}>
            {t('documents.openFor', { name: owner.business_name })}
          </a>
        );
      }
      const at = stepOfField(stepType, stepPage, field);
      return at && at !== 'publish' ? (
        <button type="button" className="text-button" onClick={() => chooseStep(at)}>
          {t('steps.goTo', { name: stepName(at) })}
        </button>
      ) : null;
    };
    const rank = detail?.rank ?? null;
    const headLine = [
      t(pageWords(stepPage)),
      detail || isNew
        ? detail?.provider
          ? t('list.byProvider', { name: detail.provider.business_name })
          : t('list.byPetraCity')
        : null,
      rank
        ? t('steps.placeLine', {
            position: t('place.position', { count: rank.position, ordinal: true }),
            total: rank.total,
          })
        : null,
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <>
        <BackLink where={where} />
        <div className="listing-head">
          {detail && (
            <p className="listing-badges">
              <StatusBadge status={detail.record.status} />
              {detail.live && detail.record.status !== 'published' && (
                <span className="live-mark">{t('list.live')}</span>
              )}
            </p>
          )}
          <h1>{title}</h1>
          <p className="lede">{headLine}</p>
        </div>

        {saved && <Notice kind="success">{saved}</Notice>}
        <PackResultNotice result={packResult} />
        {errorNotice}

        <div className="steps-room">
          <div className="steps-layout">
            <StepList
              nameOf={stepName}
              steps={steps}
              current={currentStep}
              toFix={toFix}
              marked={detail !== null}
              onChoose={chooseStep}
            />

            <div className="step-main">
              <header className="step-head">
                <p className="eyebrow">{t('steps.count', { n: index + 1, total: steps.length })}</p>
                <h2 id="step-title" ref={stepHeading} tabIndex={-1}>
                  {stepName(currentStep)}
                </h2>
                <p className="lede">
                  {t(`steps.intro.${stepWords(stepType, currentStep, routesTrip ? 'routes' : booked)}`)}
                </p>
              </header>

              <form id="listing-form" onSubmit={save} noValidate>
                {withVersions && (
                  <VersionsEditor
                    id="versions"
                    values={values}
                    setValue={(key, value) => set(key)({ target: { value } })}
                    error={error}
                    lists={lists}
                    disabled={!editable || busy}
                  />
                )}
                {staySpec && (
                  <>
                    <OfficialRatingCard
                      recordId={detail?.record.id ?? null}
                      value={
                        (detail?.record as { official_rating?: string | null } | undefined)?.official_rating ?? null
                      }
                      canSet={can(me.role, 'ratings.manage')}
                      lists={lists}
                      onSaved={refresh}
                    />
                    <StayEditor
                      id="stay"
                      value={values[staySpec.key] ?? ''}
                      onChange={setText(staySpec.key)}
                      error={error}
                      lists={lists}
                      disabled={!editable || busy}
                    />
                  </>
                )}
                {restaurantSpec && (
                  <RestaurantEditor
                    id="restaurant"
                    value={values[restaurantSpec.key] ?? ''}
                    onChange={setText(restaurantSpec.key)}
                    error={error}
                    lists={lists}
                    disabled={!editable || busy}
                  />
                )}
                {menuHere && (
                  <MenuEditor
                    id="menu"
                    value={values.details ?? ''}
                    onChange={setText('details')}
                    error={error}
                    lists={lists}
                    disabled={!editable || busy}
                    problems={detail?.problems ?? []}
                  />
                )}
                {roomsHere && (
                  <RoomsEditor
                    id="rooms"
                    value={values.details ?? ''}
                    onChange={setText('details')}
                    error={error}
                    lists={lists}
                    recordId={detail?.record.id ?? null}
                    disabled={!editable || busy}
                  />
                )}
                {roomsHere && !withRooms && stepSpecs.length > 0 && <p className="card hint">{t('stay.oldPrice')}</p>}
                {stayBookingHere && (
                  <StayBookingCard
                    id="stay-booking"
                    values={values}
                    onChange={(key, value) => setText(key)(value)}
                    error={error}
                    disabled={!editable || busy}
                  />
                )}
                {vehiclesHere && (
                  <VehiclesEditor
                    id="vehicles"
                    value={values.details ?? ''}
                    onChange={setText('details')}
                    error={error}
                    disabled={!editable || busy}
                  />
                )}
                {stepSpecs.length > 0 && (
                  <fieldset className="card step-fields" disabled={!editable || busy}>
                    <legend className="visually-hidden">{stepName(currentStep)}</legend>
                    {stepSpecs.map((spec) => (
                      <FormField
                        key={spec.key}
                        spec={spec}
                        value={values[spec.key] ?? ''}
                        values={values}
                        lists={lists}
                        onChange={set(spec.key)}
                        error={error}
                        driver={routesTrip}
                      />
                    ))}
                  </fieldset>
                )}
                {tripRulesHere && routesTrip && <p className="card hint">{t('transport.routesBooking')}</p>}
                {tripRulesHere && ridesBooked && (
                  <CancellationCard
                    id="trip"
                    value={values.cancellation ?? ''}
                    onChange={setText('cancellation')}
                    error={error}
                    disabled={!editable || busy}
                  />
                )}
                {tripRulesHere && !ridesBooked && <p className="card hint">{t('transport.notBookedBooking')}</p>}
                {tripSpec && (
                  <TripEditor
                    id="trip"
                    value={values[tripSpec.key] ?? ''}
                    onChange={setText(tripSpec.key)}
                    error={error}
                    disabled={!editable || busy}
                  />
                )}
                {tripSpec && routesTrip && (
                  <RoutesEditor
                    id="routes"
                    value={values[tripSpec.key] ?? ''}
                    onChange={setText(tripSpec.key)}
                    error={error}
                    lists={lists}
                    disabled={!editable || busy}
                  />
                )}
                {routesTrip && currentStep === 'price' && <p className="card hint">{t('transport.routesPrice')}</p>}
                {/* A tour's or a Things To Do listing's answers (Stages F3, F4): their own cards, each box with its own
                    problem. */}
                {tourSpec && (
                  <TourEditor
                    id={tourSpec.key}
                    mode={currentStep === 'experience' ? 'experience' : 'tour'}
                    value={values[tourSpec.key] ?? ''}
                    onChange={set(tourSpec.key)}
                    error={error}
                    lists={lists}
                    disabled={!editable || busy}
                  />
                )}
                {currentStep === 'location' && CONTENT_TYPES[type].location && (
                  <LocationSection
                    lng={values.lng ?? ''}
                    lat={values.lat ?? ''}
                    editable={editable}
                    busy={busy}
                    error={error}
                    onChange={(lng, lat) => {
                      setSaved(null);
                      setValues((v) => ({ ...v, lng, lat }));
                    }}
                  />
                )}
              </form>

              {currentStep === calendarStep(stepType, stepPage) &&
                detail?.availability &&
                detail.availability.length > 0 && <CalendarCard days={detail.availability} />}
              {currentStep === 'photos' &&
                (detail ? (
                  <MediaSection
                    type={stepType}
                    recordId={detail.record.id}
                    editable={detail.editable}
                    onChanged={refresh}
                  />
                ) : (
                  <p className="card hint">{t('steps.createFirst')}</p>
                ))}
              {currentStep === 'publish' && (
                <>
                  {detail ? (
                    <StatusPanel
                      detail={detail}
                      dirty={dirty}
                      busy={busy}
                      asking={asking}
                      note={note}
                      onNote={setNote}
                      onAsk={setAsking}
                      onAct={act}
                      fixLink={fixLink}
                    />
                  ) : (
                    <p className="card hint">{t('steps.createFirst')}</p>
                  )}
                  <RecommendedCard
                    page={stepPage}
                    picks={detail?.picks ?? null}
                    checked={values.recommended === 'yes'}
                    editable={editable && !busy}
                    error={fieldError(error, 'recommended')}
                    onChange={(on) => set('recommended')({ target: { value: on ? 'yes' : 'no' } })}
                  />
                  {detail?.provider && <ProviderCard owner={detail.provider} />}
                  {detail?.can_delete && <DeleteCard title={title} busy={busy} onDelete={remove} />}
                  {metaLine}
                </>
              )}

              <StepFooter nameOf={stepName} steps={steps} current={currentStep} onChoose={chooseStep} />
            </div>

            <div className="step-side">
              {currentStep === 'publish' && detail && (
                <PlaceCard page={stepPage} rank={rank} outOfApp={detail.out_of_app} />
              )}
              <PreviewColumn
                type={type}
                stepType={stepType}
                page={stepPage}
                detail={detail}
                values={values}
                dirty={dirty}
                lists={lists}
                step={currentStep}
              />
            </div>
          </div>
        </div>

        {editable && (
          <div className="save-bar steps-save">
            {dirty && !isNew && <span className="muted">{t('edit.unsaved')}</span>}
            <button type="submit" form="listing-form" className="primary" disabled={busy || (!isNew && !dirty)}>
              {busy ? t('edit.saving') : isNew ? t('edit.create') : t('edit.save')}
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <BackLink where={where} />
      <h1>{title}</h1>

      {detail && (
        <StatusPanel
          detail={detail}
          dirty={dirty}
          busy={busy}
          asking={asking}
          note={note}
          onNote={setNote}
          onAsk={setAsking}
          onAct={act}
        />
      )}

      {saved && <Notice kind="success">{saved}</Notice>}
      <PackResultNotice result={packResult} />

      {detail?.provider && <ProviderCard owner={detail.provider} />}
      {detail?.availability && detail.availability.length > 0 && <CalendarCard days={detail.availability} />}

      {(type === 'places' || type === 'trails') && detail && (
        <PreviewSection type={type} id={detail.record.id} revision={detail.record.revision} />
      )}
      {errorNotice}

      <form onSubmit={save} noValidate>
        <fieldset className="card" disabled={!editable || busy}>
          <legend className="card-title">{t('edit.details')}</legend>
          {type === 'trails' && <p className="hint block">{t('edit.trailNote')}</p>}
          {type === 'alerts' && <p className="hint block">{t('edit.alertNote')}</p>}
          {type === 'offers' && <p className="hint block">{t('edit.offerNote')}</p>}
          {/* A service's trip and booking rules (Stage F7) are set on Transportation's steps, a stay's booking (Stage F9)
              on Accommodation's. */}
          {FIELDS[type]
            .filter((spec) => type !== 'amenities' || !TRANSPORT_KEYS.has(spec.key))
            .filter((spec) => type !== 'places' || !STAY_BOOKING_KEYS.has(spec.key))
            // Time to allow (Stage G1): only a site's or a viewpoint's.
            .filter((spec) => spec.key !== 'visit_min' || VISIT_TIME_CATEGORIES.has(values.category ?? ''))
            .map((spec) => (
              <FormField
                key={spec.key}
                spec={spec}
                value={values[spec.key] ?? ''}
                values={values}
                lists={lists}
                onChange={set(spec.key)}
                error={error}
              />
            ))}
        </fieldset>

        {CONTENT_TYPES[type].location && (
          <LocationSection
            lng={values.lng ?? ''}
            lat={values.lat ?? ''}
            editable={editable}
            busy={busy}
            error={error}
            onChange={(lng, lat) => {
              setSaved(null);
              setValues((v) => ({ ...v, lng, lat }));
            }}
          />
        )}

        {editable && (
          <div className="save-bar">
            <button type="submit" className="primary" disabled={busy || (!isNew && !dirty)}>
              {busy ? t('edit.saving') : isNew ? t('edit.create') : t('edit.save')}
            </button>
            {dirty && !isNew && <span className="muted">{t('edit.unsaved')}</span>}
          </div>
        )}
      </form>

      {(type === 'places' || type === 'activities' || type === 'amenities') && detail && (
        <MediaSection type={type} recordId={detail.record.id} editable={detail.editable} onChanged={refresh} />
      )}

      {type === 'trails' &&
        (detail ? (
          <>
            <RouteSection
              trail={detail.record as Trail}
              editable={detail.editable}
              canClose={can(me.role, 'segment.close')}
              dirty={dirty}
              onSaved={show}
              onTrailChanged={refresh}
            />
            <TrailPlaces trailId={detail.record.id} editable={detail.editable} onChanged={refresh} />
          </>
        ) : (
          <section className="card">
            <h2 className="card-title">{t('route.title')}</h2>
            <p className="hint">{t('route.createFirst')}</p>
          </section>
        ))}

      {detail?.can_delete && (
        <DeleteCard
          title={String(initial[CONTENT_TYPES[type].title] || t('list.untitled'))}
          busy={busy}
          onDelete={remove}
        />
      )}

      {metaLine}
    </>
  );
}

/**
 * Delete permanently (Q90, owner only): there is no archive. Asks once more, naming what goes with the record, since it
 * cannot be undone (CLAUDE.md: never delete without Mohamad's confirmation).
 */
function DeleteCard({ title, busy, onDelete }: { title: string; busy: boolean; onDelete: () => void }) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  return (
    <section className="card danger-zone" aria-labelledby="delete-title">
      <h2 className="card-title" id="delete-title">
        {t('edit.delete.title')}
      </h2>
      {asking ? (
        <>
          <p>{t('edit.delete.question', { title })}</p>
          <div className="actions">
            <button type="button" className="danger" disabled={busy} onClick={onDelete}>
              {busy ? t('edit.delete.deleting') : t('edit.delete.confirm')}
            </button>
            <button type="button" className="ghost" disabled={busy} onClick={() => setAsking(false)}>
              {t('edit.cancel')}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="hint">{t('edit.delete.hint')}</p>
          <div className="actions">
            <button type="button" className="ghost" onClick={() => setAsking(true)}>
              {t('edit.delete.button')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

/** Digits only, for a WhatsApp link (wa.me needs the number with its country code, no + or spaces). */
const waDigits = (phone: string) => phone.replace(/\D/g, '');

/**
 * The service provider who owns this listing or offer (M2): their business, and for the owner how to reach them and a
 * link to their application. Whatever is sent back reaches them in the app and by email.
 */
/** How many of a listing's marked days the record page lists. */
const CALENDAR_SHOWN = 10;

/** "Thu 12 Nov 2026", for a date. */
const dayLabel = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

/** The days the provider marked in the listing's calendar (B2), from today: set in the app, applied at once (Q93). */
function CalendarCard({ days }: { days: readonly AvailabilityDay[] }) {
  const { t } = useTranslation();
  const shown = days.slice(0, CALENDAR_SHOWN);
  return (
    <section className="card" aria-labelledby="calendar-card-title">
      <h2 className="card-title" id="calendar-card-title">
        {t('edit.calendar.title')}
      </h2>
      <p className="hint">{t('edit.calendar.hint')}</p>
      <ul className="calendar-days">
        {shown.map((d) => (
          <li key={d.day}>
            <span>{dayLabel(d.day)}</span>
            <span className={`badge day-${d.status}`}>{t(`edit.calendar.${d.status}`)}</span>
          </li>
        ))}
      </ul>
      {days.length > shown.length && (
        <p className="muted">{t('edit.calendar.more', { count: days.length - shown.length })}</p>
      )}
    </section>
  );
}

function ProviderCard({ owner }: { owner: ListingOwner }) {
  const { t } = useTranslation();
  const { contact } = owner;
  return (
    <section className="card" aria-labelledby="provider-card-title">
      <h2 className="card-title" id="provider-card-title">
        {t('edit.provider.title')}
      </h2>
      <dl className="facts">
        <dt>{t('edit.provider.business')}</dt>
        <dd>
          <strong>{owner.business_name}</strong>
          <span className="muted"> · {t(`options.provider_category.${owner.category}`)}</span>
          {owner.status !== 'approved' && <span className="muted"> · {t('edit.provider.withdrawn')}</span>}
        </dd>
        {contact && (
          <>
            <dt>{t('providers.phone')}</dt>
            <dd>
              <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}>{contact.phone}</a>
              {contact.whatsapp && (
                <>
                  {' · '}
                  <a href={`https://wa.me/${waDigits(contact.whatsapp)}`} target="_blank" rel="noopener noreferrer">
                    {t('edit.provider.whatsapp')}
                  </a>
                </>
              )}
            </dd>
            <dt>{t('edit.provider.account')}</dt>
            <dd>
              {contact.account_name} · <a href={`mailto:${contact.account_email}`}>{contact.account_email}</a>
            </dd>
          </>
        )}
      </dl>
      <p className="hint">
        {t('edit.provider.hint')}
        {contact && (
          <>
            {' '}
            <a href={`#/providers/${owner.id}`}>{t('edit.provider.application')}</a>
          </>
        )}
      </p>
    </section>
  );
}

/** Back to the page that lists the record (Home when no page does, such as a new service with no type yet). */
function BackLink({ where }: { where: { page: Page; tab: PageTab } | null }) {
  const { t } = useTranslation();
  return (
    <a className="back" href={where ? `#${listPath(where.page, where.tab)}` : '#/'}>
      ← {where ? t(`pages.${where.page.slug}.title`) : t('nav.home')}
    </a>
  );
}

function FormField({
  spec,
  value,
  values,
  lists,
  onChange,
  error,
  driver = false,
}: {
  spec: FieldSpec;
  value: string;
  values: FormValues;
  lists: OptionLists | null;
  onChange: (e: { target: { value: string } }) => void;
  error: unknown;
  /** The new Driver's listing (Stage H): its hours are its working hours. */
  driver?: boolean;
}) {
  const { t } = useTranslation();
  const required =
    ((spec.kind === 'text' || spec.kind === 'date') && spec.required) ||
    ((spec.kind === 'choice' || spec.kind === 'option') && !spec.optional);
  const words = driver && spec.kind === 'hours' ? 'workHours' : ('label' in spec && spec.label) || spec.key;
  const label = t(`field.${words}`) + (required ? ` ${t('edit.required')}` : '');
  const hint = t(`fieldHint.${words}`, { defaultValue: '' }) || undefined;
  const common = { id: spec.key, label, hint, value, onChange, error: fieldError(error, spec.key) };
  switch (spec.kind) {
    case 'text':
      return spec.lines ? <TextAreaField {...common} rows={spec.lines} /> : <Field {...common} />;
    case 'plain':
      return <Field {...common} />;
    case 'url':
      return <Field {...common} type="url" inputMode="url" placeholder="https://" />;
    case 'number':
      return <Field {...common} inputMode="numeric" />;
    case 'price':
      return <Field {...common} inputMode="decimal" />;
    case 'times':
      return <Field {...common} placeholder="10:00, 18:30" />;
    case 'datetime':
      return <Field {...common} type="datetime-local" hint={hint ?? t('edit.localTime')} />;
    case 'date':
      return <Field {...common} type="date" />;
    case 'yesno':
      return (
        <SelectField
          {...common}
          options={[
            { value: '', label: t('edit.unknown') },
            { value: 'yes', label: t('edit.yes') },
            { value: 'no', label: t('edit.no') },
          ]}
        />
      );
    case 'check':
      return (
        <CheckField
          {...common}
          checked={value === 'yes'}
          onChange={(checked) => onChange({ target: { value: checked ? 'yes' : 'no' } })}
        />
      );
    case 'place':
      return <PlaceSelect {...common} categories={spec.categories} />;
    case 'experience':
      return <ExperienceSelect {...common} />;
    case 'hours':
      return <HoursEditor {...common} work={driver} />;
    case 'recurrence':
      return <RecurrenceEditor {...common} />;
    case 'scope':
      return <ScopeEditor {...common} />;
    case 'tour':
      // A tour's answers (Stage F3) have their own cards in their own step, The tour (see the step's form).
      return null;
    case 'versions':
      // A listing's versions (Stage F5) have their own cards on Price and times (see the step's form).
      return null;
    case 'transport':
      // A transport trip's answers (Stage F7) have their own cards on The trip and Price and times.
      return null;
    case 'stay':
      // A place to stay's answers (Stage F8) have their own cards on The stay and Rooms and prices.
      return null;
    case 'choice': {
      // A built-in list: its values are fixed, its words and order come from the choice lists (Q88).
      const choices =
        choicesOf(lists, spec.group as OptionList, spec.options) ??
        spec.options.map((option) => ({ value: option, label: t(`options.${spec.group}.${option}`) }));
      return (
        <SelectField
          {...common}
          options={[{ value: '', label: spec.optional ? t('edit.notSet') : t('edit.choose') }, ...choices]}
        />
      );
    }
    case 'options': {
      const list = typeof spec.list === 'function' ? spec.list(values) : spec.list;
      if (!list) return null;
      return <OptionChecks {...common} list={list} lists={lists} max={spec.max} />;
    }
    case 'option': {
      // A tour guide's tour: the Tour Guides mark is set by the page, never chosen from the experience types (Q149).
      if (spec.fixed && value === spec.fixed.value) {
        return (
          <Field
            id={spec.key}
            label={t(spec.fixed.label)}
            hint={t(spec.fixed.hint)}
            value={t(spec.fixed.words)}
            readOnly
          />
        );
      }
      const list = typeof spec.list === 'function' ? spec.list(values) : spec.list;
      if (!list) return null;
      // A provider's own option waiting for review shows only on the listing that holds it, marked (Part 4).
      const choices = (choicesOf(lists, list, undefined, value ? [value] : []) ?? []).map((c) =>
        c.waiting ? { ...c, label: t('choiceLists.suggestedChoice', { label: c.label }) } : c,
      );
      // A value no longer in the list stays visible, so saving does not change it silently.
      if (value && !choices.some((c) => c.value === value)) choices.push({ value, label: value, waiting: false });
      return (
        <SelectField
          {...common}
          hint={hint ?? (choices.length === 0 ? t('options.emptyList') : undefined)}
          options={[{ value: '', label: spec.optional ? t('edit.notSet') : t('edit.choose') }, ...choices]}
        />
      );
    }
  }
}

/** The values chosen in a several-values field (JSON text in the form); anything else is none. */
function chosenValues(value: string): string[] {
  try {
    const parsed = JSON.parse(value || '[]') as unknown;
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

/** Several values of a choice list (B1: what is included, languages), as tick boxes in the list's order. */
function OptionChecks({
  id,
  label,
  hint,
  error,
  value,
  onChange,
  list,
  lists,
  max,
}: {
  id: string;
  label: string;
  hint: string | undefined;
  error: string | undefined;
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  list: OptionList;
  lists: OptionLists | null;
  /** The most that may be ticked (Part 5: up to 3 types); the others wait until one is unticked. */
  max?: number;
}) {
  const { t } = useTranslation();
  const chosen = chosenValues(value);
  // A provider's own option waiting for review shows only on the listing that holds it, marked (Part 4).
  const choices = (choicesOf(lists, list, undefined, chosen) ?? []).map((c) =>
    c.waiting ? { ...c, label: t('choiceLists.suggestedChoice', { label: c.label }) } : c,
  );
  // A value no longer in the list stays visible, so saving does not drop it silently.
  for (const v of chosen) if (!choices.some((c) => c.value === v)) choices.push({ value: v, label: v, waiting: false });
  const shownHint = hint ?? (choices.length === 0 ? t('options.emptyList') : undefined);
  const described = [shownHint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ');
  const toggle = (option: string, on: boolean) => {
    // Kept in the list's order; a capped field (Part 5: a listing's types) in the order ticked, the first shown first.
    const next = on
      ? max !== undefined
        ? [...chosen, option]
        : choices.map((c) => c.value).filter((v) => v === option || chosen.includes(v))
      : chosen.filter((v) => v !== option);
    onChange({ target: { value: JSON.stringify(next) } });
  };
  return (
    <fieldset id={id} className="days option-checks" aria-describedby={described || undefined}>
      <legend className="field-label">{label}</legend>
      {choices.map((choice) => (
        <label key={choice.value} className="day-check">
          <input
            type="checkbox"
            checked={chosen.includes(choice.value)}
            disabled={max !== undefined && chosen.length >= max && !chosen.includes(choice.value)}
            onChange={(e) => toggle(choice.value, e.target.checked)}
            aria-invalid={error ? true : undefined}
          />
          {choice.label}
        </label>
      ))}
      {shownHint && (
        <p id={`${id}-hint`} className="hint">
          {shownHint}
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

/**
 * What stops publishing, as "Field: what to do". A missing location is reported on longitude. `fixLink`: a listing's
 * way to the step where it is fixed (Stage F2).
 */
function ProblemList({
  problems,
  fixLink,
}: {
  problems: readonly FieldProblem[];
  fixLink?: (field: string) => ReactNode;
}) {
  return (
    <ul className="problems">
      {problems.map((p) => {
        const label = fieldLabel(p.field);
        return (
          <li key={`${p.field}:${p.message}`}>
            {label && <strong>{label}: </strong>}
            {fieldMessage(p.message)}
            {fixLink && <> {fixLink(p.field)}</>}
          </li>
        );
      })}
    </ul>
  );
}

/** Where the record stands, what the app shows, and the status actions the person may take now. */
function StatusPanel({
  detail,
  dirty,
  busy,
  asking,
  note,
  onNote,
  onAsk,
  onAct,
  fixLink,
}: {
  detail: Detail;
  dirty: boolean;
  busy: boolean;
  asking: ContentAction | null;
  note: string;
  onNote: (note: string) => void;
  onAsk: (action: ContentAction | null) => void;
  onAct: (action: ContentAction) => void;
  fixLink?: (field: string) => ReactNode;
}) {
  const { t } = useTranslation();
  const { status } = detail.record;
  // A provider still writing it (B1): it reaches Listings to review when they send it.
  const writing = (detail.record as { provider_draft?: unknown }).provider_draft === true;
  // Out of the app for its business's licence documents (Stage F6): its published version is not in the app now.
  const explain = writing
    ? 'providerDraft'
    : detail.out_of_app
      ? `${status}Out`
      : detail.live && status !== 'published'
        ? `${status}Live`
        : status;
  const showChecklist = !writing && (status === 'draft' || status === 'in_review') && detail.problems.length > 0;

  return (
    <section className="card status-panel" aria-live="polite">
      <div className="status-line">
        <StatusBadge status={status} />
        <span>{t(`edit.status.${explain}`)}</span>
      </div>

      {showChecklist && (
        <div className="checklist">
          <p className="hint">{t('edit.beforePublishing')}</p>
          <ProblemList problems={detail.problems} fixLink={fixLink} />
        </div>
      )}

      {detail.actions.length > 0 && (
        <div className="actions wrap">
          {asking ? (
            <div className="ask">
              {asking === 'send_back' && (
                <TextAreaField
                  id="send-back-note"
                  label={detail.provider ? t('edit.noteLabelProvider') : t('edit.noteLabel')}
                  hint={detail.provider ? t('edit.noteHintProvider') : t('edit.noteHint')}
                  rows={3}
                  value={note}
                  onChange={(e) => onNote(e.target.value)}
                />
              )}
              <div className="actions">
                <button type="button" className="ghost strong" disabled={busy} onClick={() => onAct(asking)}>
                  {t(`edit.action.${asking}`)}
                </button>
                <button type="button" className="ghost" disabled={busy} onClick={() => onAsk(null)}>
                  {t('edit.cancel')}
                </button>
              </div>
            </div>
          ) : (
            detail.actions.map((action) => (
              <button
                key={action}
                type="button"
                className="ghost strong"
                disabled={busy || dirty}
                onClick={() => (ASKS_FIRST.includes(action) ? onAsk(action) : onAct(action))}
              >
                {t(`edit.action.${action}`)}
              </button>
            ))
          )}
          {dirty && !asking && <span className="muted">{t('edit.saveFirst')}</span>}
        </div>
      )}
    </section>
  );
}
