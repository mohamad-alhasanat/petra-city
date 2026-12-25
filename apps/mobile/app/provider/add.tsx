// Provider Mode → Add a listing in 5 steps (B1, Mohamad 2026-11-09; Viator's "Create a product" as the model): the
// basics, photos (3 to send, Q94), details (what is included, languages, who can join, Q96), price and hours, then
// check and send. A tour guide's tour has 6: its own questions, The tour, come after the details (Stage F3); so do a
// Things To Do listing's, The experience (Stage F4). It is saved as a draft at every Continue, so "Finish later" keeps
// it; only the provider sees it until
// it is sent. Opened again from Listings ("Not sent yet"), it continues at the first step that still needs something.
// A bookable listing (C1: Things To Do and Tour Guides) asks its booking rules and meeting point in step 4, "Price and
// booking". A transport listing answers The trip after the details (Stage F7); booked in the app, its Price and booking
// step asks its vehicles, when visitors can be picked up and how they book; not booked, today's price and hours. A
// place to stay answers The stay after the details, then Rooms and prices: its room types (Stage F8). A new transport
// listing first says what it offers (Q336 A): the new Driver's 8 steps and Check and send (Stage H, design approved
// 2026-12-24), or a listing not booked in the app (its price and hours). A driver's listing opens here whatever its
// state, and a trip booked the old way is changed into routes here (Q317 A).
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { CircleCheck, ImageOff } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, BackHandler, StyleSheet, View } from 'react-native';
import {
  COMMISSION_PERCENT,
  LISTING_RULES,
  PHOTOS_TO_SEND,
  activityBooking,
  formatJod,
  listingQuality,
  sendProblems,
  space,
  routesListing,
  stayColumns,
  stayPrice,
  transportPrice,
  transportColumns,
} from '@petra-city/shared';
import type { ListingInput, OptionLists, ProviderCategory, ProviderListing } from '@petra-city/shared';
import type { TFunction } from 'i18next';
import { useAccount } from '../../src/account/AccountProvider';
import { AccountApiError } from '../../src/account/api';
import { checkAbove, fieldText, formText } from '../../src/account/errors';
import { weekProblem } from '../../src/content/week';
import {
  BOXED_FIELDS,
  BasicsFields,
  BookingFields,
  CancellationFields,
  ChildAgesFields,
  ContactFields,
  DescriptionField,
  DetailsFields,
  FormHeading,
  HoursFields,
  LocationCard,
  PriceFields,
  VersionsFields,
  fieldLabels,
  fieldName,
} from '../../src/provider/ListingFields';
import { ExperienceFields } from '../../src/provider/ExperienceFields';
import { QualityCard } from '../../src/provider/QualityCard';
import { TourFields } from '../../src/provider/TourFields';
import { TripFields, TripPickupFields, TripRulesFields, TripVehiclesFields } from '../../src/provider/TripFields';
import { RoomsFields, StayBookingFields, StayFields } from '../../src/provider/StayFields';
import { MenuFields, RestaurantFields } from '../../src/provider/RestaurantFields';
import {
  addStepsOf,
  bookingTyped,
  inputFromDraft,
  intoRoutes,
  priceTyped,
  stayTyped,
  stepOfField,
  tripBooked,
  tripTyped,
} from '../../src/provider/draft';
import { listingName } from '../../src/provider/cards';
import {
  CapacityFields,
  RideAboutFields,
  RideFeaturesFields,
  RideLanguagesFields,
  RidesCheckList,
  RidesChoice,
  RidesOfferedFields,
  RoutesFields,
  WorkHoursFields,
} from '../../src/provider/RidesFields';
import { DeparturesFields, useListingDepartures } from '../../src/provider/DeparturesFields';
import {
  bookedOnDepartures,
  comingDepartures,
  newRoute,
  ridesChecks,
  routeOnNext,
  workingDays,
} from '../../src/provider/rides';
import type { RidesCheck, RouteDraft, RouteProblem } from '../../src/provider/rides';
import type { AddStep, ListingDraft } from '../../src/provider/draft';
import { AgreementLine, useAgreementGate } from '../../src/provider/agreement';
import { useListingEditor } from '../../src/provider/useListingEditor';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../../src/ui';
import { TextLink } from '../../src/ui/detail';
import { Problem, TextField } from '../../src/ui/form';
import { ListingPhotos } from '../../src/ui/photos';
import { Row, RowGroup } from '../../src/ui/rows';
import { StepHeader } from '../../src/ui/steps';

export default function AddListing() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  // `open`: a step to open on (Today and Calendar open a driver's Hours and departures, Stage H3).
  const { id, open } = useLocalSearchParams<{ id?: string; open?: string }>();
  const { provider, existing, setExisting, form, set, setForm, lists, addOption, loading, loadError, retry, save } =
    useListingEditor(id);
  // A Driver listing's shared departures (Stage H3), read from the API once it is saved as one.
  const departures = useListingDepartures(
    existing && existing.type === 'amenities' && existing.listing.transport?.service === 'routes' ? existing.id : null,
  );
  // The new Provider Agreement first (Q209): Send stays off until it is accepted.
  const agreement = useAgreementGate();
  const [step, setStep] = useState(1);
  // The step a listing opened on: its notes show there too (H1 try-out, 2026-12-24: an old trip opened on Routes).
  const [openedAt, setOpenedAt] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [hoursChecked, setHoursChecked] = useState(false);
  const [sent, setSent] = useState(false);
  // The new Driver (Stage H): what a new transport listing offers (Q336 A), the steps a Next found incomplete, the
  // route being written on Routes and prices, and what Next found missing in it (Q341).
  const [offer, setOffer] = useState<'routes' | 'not_booked' | null>(null);
  const [tried, setTried] = useState<ReadonlySet<string>>(new Set());
  const [routeEdit, setRouteEdit] = useState<RouteDraft>(() => newRoute());
  const [routeHeld, setRouteHeld] = useState<RouteProblem | null>(null);
  const fresh = useMemo(() => () => newRoute(), []);

  // A draft opened again continues at the first step that still needs something.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || !id || !existing || !provider) return;
    resumed.current = true;
    const service = existing.listing.transport?.service ?? null;
    const steps = sendProblems(provider.category, existing.listing, existing.photos.length)
      .map((p) => stepOfField(p.field, provider.category, service))
      .filter((s): s is number => s !== null);
    // A driver's listing (Stage H) has no name step first: it may stop at its first step.
    const first = routesListing(provider.category, existing.listing.transport) ? 1 : 2;
    const all = addStepsOf(provider.category, service);
    const asked = all.findIndex((s) => s === open) + 1;
    const at = asked > 0 ? asked : steps.length > 0 ? Math.max(first, Math.min(...steps)) : all.length;
    setStep(at);
    setOpenedAt(at);
  }, [existing, id, open, provider]);

  // Android's back button goes one step back.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (step > 1 && !sent) {
          setStep(step - 1);
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [step, sent]),
  );

  if (!provider || provider.status !== 'approved') {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('provider.add') }} />
        <AppText>{t('accountErrors.not_a_provider')}</AppText>
      </Screen>
    );
  }
  const category = provider.category;
  const service = form.trip.service;
  const transport = LISTING_RULES[category].questions === 'transport';
  // Q336 A: a transport listing says first what it offers; a trip booked the old way says it again, to be changed.
  const choosing = transport && service !== 'routes' && service !== 'not_booked';
  const routes = transport && service === 'routes';
  const steps = addStepsOf(category, service);
  // The new Driver's Check and send has no number: its 8 steps do (design board 9).
  const total = routes ? steps.length - 1 : steps.length;
  const stepId: AddStep = steps[step - 1] ?? 'basics';
  const stepNumber = (id: AddStep) => steps.indexOf(id) + 1;
  const title = existing && (existing.live || existing.state !== 'draft') ? t('provider.form.edit') : t('provider.add');
  const waiting = existing?.state === 'waiting' || existing?.state === 'change_waiting';

  if (loadError !== null) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('provider.add') }} />
        <Notice kind="attention">
          <AppText tone="onAttention">{formText(t, loadError)}</AppText>
        </Notice>
        <View style={layout.section}>
          <Button kind="secondary" label={t('provider.retry')} onPress={retry} />
        </View>
      </Screen>
    );
  }
  if (loading || !lists) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('provider.add') }} />
        <View style={styles.center}>
          <ActivityIndicator color={colors.highlight} />
          <AppText tone="muted">{t('provider.loading')}</AppText>
        </View>
      </Screen>
    );
  }

  if (sent) {
    return (
      <Screen
        footer={
          <Button label={t('provider.addFlow.backToListings')} onPress={() => router.replace('/provider/listings')} />
        }
      >
        <Stack.Screen options={{ title: t('provider.add'), headerBackVisible: false }} />
        <View style={styles.center}>
          <CircleCheck color={colors.highlight} size={48} strokeWidth={1.5} />
          <AppText variant="display" tone="text" style={styles.centerText}>
            {t('provider.addFlow.sentTitle')}
          </AppText>
          <AppText tone="muted" style={styles.centerText}>
            {routes ? t('provider.rides.sentText') : t('provider.addFlow.sentText')}
          </AppText>
        </View>
      </Screen>
    );
  }

  if (choosing) {
    /** The listing's steps for what it offers; a trip booked the old way keeps what its driver wrote (intoRoutes). */
    const choose = () => {
      if (offer === 'routes') setForm(intoRoutes(form));
      else if (offer === 'not_booked') set('trip', { ...form.trip, service: 'not_booked' });
      setStep(1);
    };
    return (
      <Screen
        footer={
          <View style={styles.footer}>
            <Button label={t('provider.rides.choose.next')} onPress={choose} disabled={offer === null} />
            <View style={styles.later}>
              <TextLink label={t('provider.addFlow.finishLater')} onPress={() => router.back()} />
            </View>
          </View>
        }
      >
        <Stack.Screen options={{ title: t('provider.add') }} />
        <AppText variant="eyebrow" tone="highlight" style={layout.gapBelow}>
          {t('provider.rides.eyebrow')}
        </AppText>
        {existing && (
          <View style={layout.gapBelow}>
            <Notice>
              <AppText variant="strong" tone="text">
                {t('provider.rides.oldTrip.title')}
              </AppText>
              {/* A draft never sent was never in the app: no "no longer shown" (H1 try-out, 2026-12-24). */}
              <AppText>
                {existing.old_trip ? t('provider.rides.oldTrip.text') : t('provider.rides.oldTrip.draftText')}
              </AppText>
            </Notice>
          </View>
        )}
        <RidesChoice value={offer} onChange={setOffer} />
      </Screen>
    );
  }

  const input = inputFromDraft(category, form);
  const photos = existing?.photos.length ?? 0;
  // A place to stay shows check-in and check-out instead of opening hours (Stage F8, Q227): no hours to check.
  const stays = LISTING_RULES[category].questions === 'stay';
  const hoursIssue = stays ? null : weekProblem(form.hoursOn, form.week);
  const labels = fieldLabels(t, category);
  const nameReady = form.name.trim() !== '' && (category !== 'experience' || form.kind !== null);

  /** Saves the draft (`draft`: a form changed in this same tap) and moves to a step; a refusal opens its step. */
  async function saveAndGo(next: number | null, draft?: ListingDraft) {
    setBusy(true);
    setError(null);
    try {
      await save(false, draft);
      if (next === null) router.back();
      else setStep(next);
    } catch (e) {
      setError(e);
      openRefusedStep(e);
    } finally {
      setBusy(false);
    }
  }

  function openRefusedStep(e: unknown) {
    if (!(e instanceof AccountApiError)) return;
    const steps = e.fields.map((f) => stepOfField(f.field, category)).filter((s): s is number => s !== null);
    if (steps.length > 0) setStep(Math.min(...steps));
  }

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await save(true);
      setSent(true);
    } catch (e) {
      setError(e);
      openRefusedStep(e);
    } finally {
      setBusy(false);
    }
  }

  /** A driver's step found incomplete by its Next (design board 1) or by Send (board 9): its problems show. */
  const tryStep = (id: string) => setTried((s) => new Set([...s, id]));

  function next() {
    if (routes) {
      if (stepId === 'rides' && !form.rides.privateRides && !form.rides.sharedRides) {
        tryStep('rides');
        return;
      }
      // The route in the form (Q341, 2026-12-25): a complete one is added, or its change saved, as "Add the route"
      // does; one with something missing stays, and says what.
      let draft: ListingDraft | undefined;
      if (stepId === 'routes') {
        const open = routeOnNext(routeEdit, form.rides);
        if (open.kind === 'problem') {
          setRouteHeld(open.problem);
          return;
        }
        if (open.kind === 'add') {
          draft = { ...form, rides: { ...form.rides, routes: open.routes } };
          setForm(draft);
          setRouteEdit(newRoute());
        }
      }
      setRouteHeld(null);
      // What waits for review stays there until it is sent again (as Change a listing): its steps are not saved.
      if (waiting) setStep(step + 1);
      else void saveAndGo(step + 1, draft);
      return;
    }
    if ((stepId === 'price' || stepId === 'menu') && hoursIssue) {
      setHoursChecked(true);
      return;
    }
    // The photos are saved as they are added: nothing more to save on that step.
    if (stepId === 'photos') setStep(step + 1);
    else void saveAndGo(step + 1);
  }

  /** Finish later: the draft is kept (nothing is made before it has a name), with a complete route still in the form. */
  function later() {
    const open = routes && stepId === 'routes' ? routeOnNext(routeEdit, form.rides) : null;
    const draft = open?.kind === 'add' ? { ...form, rides: { ...form.rides, routes: open.routes } } : undefined;
    const kept = draft ?? form;
    const started = routes
      ? kept.rides.privateRides || kept.rides.sharedRides || kept.rides.routes.length > 0 || kept.name.trim() !== ''
      : kept.name.trim() !== '';
    if ((!existing && !started) || waiting) router.back();
    else void saveAndGo(null, draft);
  }

  const problems = sendProblems(category, input, photos);
  // A Things To Do listing or a tour (C1); a transport listing booked in the app (Stage F7).
  const activity = activityBooking(LISTING_RULES[category]);
  const trips = tripBooked(category, form);
  const ready: Readonly<Record<AddStep, boolean>> = {
    basics: nameReady,
    photos: true,
    details: true,
    tour: true,
    experience: true,
    trip: tripTyped(form.trip),
    stay: stayTyped(form.stay),
    rooms: true,
    restaurant: true,
    menu: !hoursIssue,
    price: priceTyped(form) && bookingTyped(form),
    check: problems.length === 0 && !hoursIssue,
    // The new Driver's steps: Next always goes on; what is missing shows on Check and send (design board 9).
    rides: true,
    routes: true,
    vehicle: true,
    features: true,
    capacity: true,
    languages: true,
    about: true,
    workhours: true,
  };
  // The new Driver's Check and send: its lines, and anything else the API would refuse, on one more line.
  const checks: RidesCheck[] = routes
    ? ridesChecks({
        rides: form.rides,
        name: form.name,
        photos,
        features: form.rides.features.length,
        included: form.included.length,
        notIncluded: form.notIncluded.length,
        languages: form.languages.length,
        description: form.description,
        days: workingDays(form.week),
        departures: comingDepartures(departures.view?.departures ?? [], new Date()),
        visitorPhone: provider.visitor_phone !== null,
      })
    : [];
  const covered = new Set(checks.map((c) => c.step));
  const others = routes
    ? problems.filter((p) => {
        const at = stepOfField(p.field, category, service);
        const id = at ? steps[at - 1] : null;
        return !id || !covered.has(id as RidesCheck['step']) || p.message === 'contact_in_text';
      })
    : [];
  const allChecks: RidesCheck[] =
    others.length > 0
      ? [
          ...checks,
          {
            key: 'other',
            values: { what: [...new Set(others.map((p) => fieldName(t, labels, p.field)))].join(', ') },
            ok: false,
            blocking: true,
            step: (steps[(stepOfField(others[0]?.field ?? '', category, service) ?? 7) - 1] ??
              'about') as RidesCheck['step'],
          },
        ]
      : checks;
  /** The step's name and line: a bookable listing's price step is "Price and booking"; a trip's asks its vehicles. */
  const stepKey = stepId === 'price' && trips ? 'tripPrice' : activity && stepId === 'price' ? 'priceBooking' : stepId;
  // Step 8 is Hours and departures when shared rides are offered (design board 8).
  const ridesStep = stepId === 'workhours' && form.rides.sharedRides ? 'workhoursShared' : stepId;
  const stepName = routes ? t(`provider.rides.steps.${ridesStep}`) : t(`provider.addFlow.steps.${stepKey}`);
  const stepIntro = routes ? t(`provider.rides.intro.${stepId}`) : t(`provider.addFlow.intro.${stepKey}`);
  const hoursError =
    hoursChecked && hoursIssue ? t('provider.form.hoursProblem', { day: t(`days.${hoursIssue}`) }) : null;

  // A new transport listing goes back to its first choice (Q336 A) until something is saved.
  const backToChoice = routes && step === 1 && !existing;
  const nextLabel = routes
    ? stepId === 'workhours'
      ? t('provider.rides.nextCheck')
      : t('provider.rides.next')
    : t('apply.continue');
  const footer = (
    <View style={styles.footer}>
      {stepId === 'check' && <Problem text={checkAbove(t, error, labels)} />}
      {stepId === 'check' && routes && tried.has('check') && !ready.check && (
        <Problem text={t('provider.rides.fixOrange')} />
      )}
      {stepId === 'check' && <AgreementLine gate={agreement} />}
      {stepId === 'routes' && routeHeld && (
        <Problem text={t('provider.rides.routeOpen', { problem: t(`provider.rides.routeProblems.${routeHeld}`) })} />
      )}
      <Problem text={formText(t, error, [...BOXED_FIELDS, 'hours'])} />
      <View style={styles.buttons}>
        {(step > 1 || backToChoice) && (
          <View style={styles.back}>
            <Button
              kind="outline"
              label={t('apply.back')}
              onPress={() => (backToChoice ? set('trip', { ...form.trip, service: null }) : setStep(step - 1))}
              disabled={busy}
            />
          </View>
        )}
        <View style={styles.next}>
          {stepId !== 'check' ? (
            <Button label={busy ? t('common.wait') : nextLabel} onPress={next} disabled={busy || !ready[stepId]} />
          ) : routes ? (
            // The new Driver (design board 9): Send says what to fix when something is missing.
            <Button
              label={busy ? t('common.wait') : t('provider.form.send')}
              onPress={() => (ready.check ? void send() : tryStep('check'))}
              disabled={busy || agreement.outdated}
            />
          ) : (
            <Button
              label={busy ? t('common.wait') : t('provider.form.send')}
              onPress={() => void send()}
              disabled={busy || !ready.check || agreement.outdated}
            />
          )}
        </View>
      </View>
      <View style={styles.later}>
        <TextLink label={t('provider.addFlow.finishLater')} onPress={later} />
      </View>
    </View>
  );

  const fieldsProps = { form, set, category, lists, error, addOption };
  return (
    // A new step starts at its top.
    <Screen key={step} footer={footer}>
      <Stack.Screen options={{ title }} />
      {routes && stepId === 'check' ? (
        <View style={styles.checkHead}>
          <AppText variant="eyebrow" tone="highlight">
            {t('provider.rides.eyebrow')}
          </AppText>
          <AppText variant="title" tone="text">
            {stepName}
          </AppText>
        </View>
      ) : (
        <StepHeader step={step} total={total} name={stepName} />
      )}
      <AppText tone="muted" style={layout.gapBelow}>
        {stepIntro}
      </AppText>

      {/* A listing sent back, live, waiting for review or out of the app says so on its first step, the step it
          opened on and Check and send (as Change a listing). */}
      {routes && existing && (step === 1 || step === openedAt || stepId === 'check') && (
        <>
          {existing.old_trip && existing.state === 'draft' && (
            <View style={layout.gapBelow}>
              <Notice>
                <AppText variant="strong" tone="text">
                  {t('provider.rides.oldTrip.title')}
                </AppText>
                <AppText>{t('provider.rides.oldTrip.text')}</AppText>
              </Notice>
            </View>
          )}
          {existing.state === 'waiting' && (
            <View style={layout.gapBelow}>
              <Notice>
                <AppText variant="strong" tone="text">
                  {t('provider.state.waiting')}
                </AppText>
                <AppText>{t('provider.rides.waitingNote')}</AppText>
              </Notice>
            </View>
          )}
          {existing.state === 'sent_back' && existing.review_note && (
            <View style={layout.gapBelow}>
              <Notice kind="attention">
                <AppText variant="strong" tone="onAttention">
                  {t('provider.state.sent_back')}
                </AppText>
                <AppText tone="onAttention">{t('provider.reason', { note: existing.review_note })}</AppText>
              </Notice>
            </View>
          )}
          {existing.live && (
            <View style={layout.gapBelow}>
              <Notice>
                <AppText>
                  {existing.state === 'draft' ? t('provider.form.liveDraftNote') : t('provider.form.liveNote')}
                </AppText>
              </Notice>
            </View>
          )}
        </>
      )}

      {/* The new Driver (Stage H, design boards 1 to 9). */}
      {routes && stepId === 'rides' && (
        <RidesOfferedFields form={form} set={set} error={error} tried={tried.has('rides')} />
      )}
      {routes && stepId === 'routes' && (
        <RoutesFields
          form={form}
          set={set}
          error={error}
          edit={routeEdit}
          setEdit={(r) => {
            setRouteHeld(null);
            setRouteEdit(r);
          }}
          fresh={fresh}
          live={existing?.live ?? false}
          held={routeHeld}
        />
      )}
      {routes && stepId === 'vehicle' && (
        <>
          <TextField
            label={t('provider.rides.vehicleLabel')}
            placeholder={t('provider.rides.vehiclePlaceholder')}
            value={form.name}
            onChangeText={(v) => set('name', v)}
            maxLength={200}
            error={
              fieldText(t, error, 'name') ??
              (tried.has('check') && form.name.trim() === '' ? t('provider.rides.vehicleNeeded') : null)
            }
          />
          {/* One Photos heading: the photo card's own, with the count and what a vehicle's photos need. */}
          {existing && (
            <View style={styles.part}>
              <ListingPhotos
                listing={existing}
                onChanged={setExisting}
                aside={t('provider.rides.photosAdded', { count: photos })}
                note={t('provider.rides.photosHint')}
              />
            </View>
          )}
          {photos < PHOTOS_TO_SEND && (
            <AppText variant="strong" tone="text">
              {t('provider.addFlow.photosMore', { count: PHOTOS_TO_SEND - photos })}
            </AppText>
          )}
        </>
      )}
      {routes && stepId === 'features' && (
        <RideFeaturesFields form={form} set={set} error={error} lists={lists} addOption={addOption} />
      )}
      {routes && stepId === 'capacity' && (
        <CapacityFields
          form={form}
          set={set}
          error={error}
          tried={tried.has('check')}
          booked={bookedOnDepartures(departures.view?.departures ?? [], new Date())}
        />
      )}
      {routes && stepId === 'languages' && (
        <RideLanguagesFields
          form={form}
          set={set}
          error={error}
          lists={lists}
          addOption={addOption}
          tried={tried.has('check')}
        />
      )}
      {routes && stepId === 'about' && <RideAboutFields form={form} set={set} error={error} />}
      {routes && stepId === 'workhours' && (
        <WorkHoursFields
          form={form}
          set={set}
          error={error}
          tried={tried.has('check')}
          departures={
            form.rides.sharedRides ? (
              <DeparturesFields
                listingId={existing?.id ?? null}
                form={form}
                departures={departures}
                revealOnOpen={open === 'workhours'}
                // Saved first, so the API checks the hours and routes shown; what waits for review stays as sent.
                beforeAdd={
                  waiting
                    ? null
                    : async () => {
                        await save(false);
                      }
                }
              />
            ) : null
          }
        />
      )}
      {routes && stepId === 'check' && existing && (
        <>
          <RidesSummary
            item={existing}
            name={listingName(t, input)}
            lines={summaryLines(t, form, lists, comingDepartures(departures.view?.departures ?? [], new Date()))}
          />
          <View style={styles.part}>
            <RidesCheckList
              checks={allChecks}
              onGo={(c) => {
                if (c.opens === 'visitor_phone') {
                  router.push('/provider/visitor-phone');
                  return;
                }
                const at = steps.indexOf(c.step);
                if (at >= 0) setStep(at + 1);
              }}
            />
          </View>
          <View style={styles.part}>
            <QualityCard quality={listingQuality(category, input, photos)} />
          </View>
          <AppText tone="muted" style={styles.part}>
            {t('provider.addFlow.free', { percent: COMMISSION_PERCENT })}
          </AppText>
        </>
      )}

      {stepId === 'basics' && <BasicsFields {...fieldsProps} />}

      {stepId === 'photos' && existing && (
        <>
          <ListingPhotos listing={existing} onChanged={setExisting} />
          <AppText variant="strong" tone={photos >= PHOTOS_TO_SEND ? 'highlight' : 'text'}>
            {photos >= PHOTOS_TO_SEND
              ? t('provider.addFlow.photosEnough')
              : t('provider.addFlow.photosMore', { count: PHOTOS_TO_SEND - photos })}
          </AppText>
        </>
      )}

      {stepId === 'details' && (
        <>
          <DescriptionField {...fieldsProps} />
          <DetailsFields {...fieldsProps} />
          {/* A bookable listing's pin is its meeting point, asked with the booking rules in step 4 (C1). */}
          {!activity && (
            <>
              <FormHeading>{t('provider.form.sections.location')}</FormHeading>
              <LocationCard form={form} set={set} category={category} error={error} />
            </>
          )}
        </>
      )}

      {stepId === 'tour' && <TourFields {...fieldsProps} />}
      {stepId === 'experience' && <ExperienceFields {...fieldsProps} />}
      {stepId === 'trip' && <TripFields form={form} set={set} error={error} />}
      {stepId === 'stay' && (
        <StayFields
          form={form}
          set={set}
          lists={lists}
          error={error}
          officialRating={existing?.official_rating ?? null}
        />
      )}
      {/* A restaurant (Stage F10, canvas boards 4 and 5): The restaurant, then its menu, hours and contact boxes. */}
      {stepId === 'restaurant' && <RestaurantFields {...fieldsProps} />}
      {stepId === 'menu' && (
        <>
          <FormHeading>{t('provider.menu.title')}</FormHeading>
          <MenuFields form={form} set={set} lists={lists} error={error} problems={problems} />
          <View style={styles.part}>
            <HoursFields form={form} set={set} problem={hoursError} />
          </View>
          <FormHeading>{t('provider.form.sections.contact')}</FormHeading>
          <ContactFields {...fieldsProps} />
        </>
      )}
      {stepId === 'rooms' && (
        <>
          <FormHeading>{t('provider.stay.rooms')}</FormHeading>
          <RoomsFields form={form} lists={lists} error={error} photos={existing?.photos ?? []} problems={problems} />
          {/* How guests book it (Stage F9, canvas board 6). */}
          <FormHeading>{t('provider.stay.howGuestsBook')}</FormHeading>
          <StayBookingFields form={form} set={set} error={error} />
          <FormHeading>{t('provider.form.sections.contact')}</FormHeading>
          <ContactFields {...fieldsProps} />
        </>
      )}

      {stepId === 'price' && (
        <>
          {/* A bookable listing (Stage F5, canvas screen 1): its versions, children's ages, how visitors book and its
              cancellation rule, then its hours. */}
          {activity ? (
            <>
              <FormHeading>{t('provider.versions.title')}</FormHeading>
              <VersionsFields {...fieldsProps} />
              <FormHeading>{t('provider.versions.ages')}</FormHeading>
              <ChildAgesFields form={form} set={set} error={error} />
              <FormHeading>{t('provider.form.sections.booking')}</FormHeading>
              <BookingFields form={form} set={set} category={category} error={error} />
              <CancellationFields form={form} set={set} error={error} />
            </>
          ) : trips ? (
            // A transport trip booked in the app (Stage F7, canvas board 2): its vehicles, when visitors can be picked
            // up, its hours, how visitors book and its cancellation rule.
            <>
              <FormHeading>{t('provider.trip.vehicles')}</FormHeading>
              <TripVehiclesFields form={form} error={error} />
              <FormHeading>{t('provider.trip.pickupTitle')}</FormHeading>
              <TripPickupFields form={form} set={set} error={error} />
            </>
          ) : (
            <PriceFields {...fieldsProps} />
          )}
          <View style={styles.part}>
            <HoursFields form={form} set={set} problem={hoursError} />
          </View>
          {trips && (
            <>
              <FormHeading>{t('provider.trip.howBook')}</FormHeading>
              <TripRulesFields form={form} set={set} error={error} />
              <CancellationFields form={form} set={set} error={error} hint={t('provider.trip.cancellationHint')} />
            </>
          )}
          <FormHeading>{t('provider.form.sections.contact')}</FormHeading>
          <ContactFields {...fieldsProps} />
        </>
      )}

      {!routes && stepId === 'check' && existing && (
        <>
          <ListingPreview item={existing} input={input} category={category} lists={lists} />
          <View style={styles.part}>
            <QualityCard quality={listingQuality(category, input, photos)} />
          </View>
          {problems.length > 0 || hoursIssue ? (
            <RowGroup title={t('provider.addFlow.beforeSend')} style={styles.part}>
              {problems.map((p) => {
                const at = stepOfField(p.field, category);
                return (
                  <Row
                    key={`${p.field}:${p.message}`}
                    title={fieldName(t, labels, p.field)}
                    hint={
                      p.field === 'photos'
                        ? t('provider.addFlow.photosMore', { count: PHOTOS_TO_SEND - photos })
                        : t(`accountErrors.fields.${p.message}`, {
                            defaultValue: t('accountErrors.fields.value_invalid'),
                          })
                    }
                    value={t('apply.change')}
                    onPress={at ? () => setStep(at) : undefined}
                  />
                );
              })}
              {hoursIssue && (
                <Row
                  title={labels.hours ?? ''}
                  hint={t('provider.form.hoursProblem', { day: t(`days.${hoursIssue}`) })}
                  value={t('apply.change')}
                  onPress={() => setStep(stepNumber('price'))}
                />
              )}
            </RowGroup>
          ) : (
            <View style={styles.part}>
              <Notice>
                <AppText>{t('provider.addFlow.ready')}</AppText>
              </Notice>
            </View>
          )}
          <AppText tone="muted" style={styles.part}>
            {t('provider.addFlow.free', { percent: COMMISSION_PERCENT })}
          </AppText>
        </>
      )}
    </Screen>
  );
}

/** The new Driver's summary lines on Check and send (design board 9). */
function summaryLines(t: TFunction, form: ListingDraft, lists: OptionLists, departures: number): string[] {
  const rides = form.rides;
  const which =
    rides.privateRides && rides.sharedRides
      ? 'both'
      : rides.privateRides
        ? 'private'
        : rides.sharedRides
          ? 'shared'
          : 'none';
  // Only what is set: a trip turned into routes may have its passengers and no bags yet (H1 try-out, 2026-12-24).
  const large = rides.largeBags;
  const small = rides.smallBags;
  const bags =
    large === null || small === null
      ? t('provider.rides.summaryBagsNone')
      : t('provider.rides.summaryBags', { count: large + small, large, small });
  const car =
    rides.passengers === null
      ? t('provider.rides.summaryCarNone')
      : t('provider.rides.summaryCar', { count: rides.passengers, bags });
  const languages = form.languages.map((v) => lists.language?.find((o) => o.value === v)?.label ?? v).join(', ');
  const days = t('provider.rides.summaryDays', { count: workingDays(form.week) });
  return [
    t(`provider.rides.summaryRides.${which}`),
    languages ? t('provider.rides.summaryLanguages', { car, languages }) : car,
    t('provider.rides.summaryRoutes', { count: rides.routes.length, days }),
    // Shared rides: the departures coming (design board 9).
    ...(rides.sharedRides ? [t('provider.rides.summaryDepartures', { count: departures })] : []),
  ];
}

/** The new Driver's listing as it starts in the app: its first photo, the vehicle, and its rides in short. */
function RidesSummary({ item, name, lines }: { item: ProviderListing; name: string; lines: readonly string[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { authedSource } = useAccount();
  const photo = item.photos[0];
  return (
    <Card style={styles.preview}>
      {photo ? (
        <Image
          source={authedSource(photo.url)}
          style={styles.photo}
          contentFit="cover"
          accessibilityLabel={t('provider.photos.first')}
        />
      ) : (
        <View style={[styles.photo, styles.noPhoto, { backgroundColor: colors.bg }]}>
          <ImageOff color={colors.textMuted} size={28} strokeWidth={2} />
        </View>
      )}
      <View style={styles.previewText}>
        <AppText variant="eyebrow" tone="highlight">
          {t('provider.rides.eyebrow')}
        </AppText>
        <AppText variant="title" tone="text">
          {name}
        </AppText>
        {lines.map((line) => (
          <AppText key={line} tone="body">
            {line}
          </AppText>
        ))}
      </View>
    </Card>
  );
}

/** How the listing will look in the app: its first photo, name, kind and price, and the start of its description. */
function ListingPreview({
  item,
  input,
  category,
  lists,
}: {
  item: ProviderListing;
  input: ListingInput;
  category: ProviderCategory;
  lists: OptionLists;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { authedSource } = useAccount();
  const photo = item.photos[0];
  const rule = LISTING_RULES[category];
  const kind = rule.kindList && input.kind ? lists[rule.kindList]?.find((o) => o.value === input.kind)?.label : null;
  // With several versions (Stage F5), the lowest price: "From 25 JOD Per person" (Q201).
  const prices = [input, ...(input.versions ?? [])].flatMap((v) =>
    v.price_fils !== null && v.price_unit ? [{ fils: v.price_fils, unit: v.price_unit }] : [],
  );
  const lowest = prices.reduce<(typeof prices)[number] | null>((low, p) => (!low || p.fils < low.fils ? p : low), null);
  const several = (input.versions ?? []).length > 0;
  const shown = several ? lowest : prices[0] && input.price_fils !== null ? prices[0] : null;
  const unit = shown ? lists.price_unit?.find((o) => o.value === shown.unit)?.label : null;
  // A transport trip booked in the app (Stage F7): "From" its cheapest vehicle, per vehicle or per hour.
  const trip = input.transport ? transportPrice(transportColumns(input.transport)) : null;
  // A place to stay (Stage F8): "From" its cheapest room type per night.
  const rooms = input.stay ? stayPrice(stayColumns(input.stay)) : null;
  const price = rooms
    ? t('provider.stay.fromPerNight', { amount: formatJod(rooms.price_fils) })
    : trip
      ? t(trip.price_unit === 'hour' ? 'provider.trip.fromPerHour' : 'provider.trip.fromPerVehicle', {
          amount: formatJod(trip.price_fils),
        })
      : shown && unit
        ? t(several ? 'provider.versions.fromPrice' : 'record.priceAmount', { amount: formatJod(shown.fils), unit })
        : // A restaurant's card shows its price level in place of its words (Stage F10, Q240).
          input.restaurant?.price_level
          ? t(`pages.restaurant.levels.${input.restaurant.price_level}`)
          : input.price_info;
  return (
    <Card style={styles.preview}>
      {photo ? (
        <Image
          source={authedSource(photo.url)}
          style={styles.photo}
          contentFit="cover"
          accessibilityLabel={t('provider.photos.first')}
        />
      ) : (
        <View style={[styles.photo, styles.noPhoto, { backgroundColor: colors.bg }]}>
          <ImageOff color={colors.textMuted} size={28} strokeWidth={2} />
        </View>
      )}
      <View style={styles.previewText}>
        {kind ? (
          <AppText variant="eyebrow" tone="highlight">
            {kind}
          </AppText>
        ) : null}
        <AppText variant="title" tone="text">
          {input.name}
        </AppText>
        {price ? (
          <AppText variant="strong" tone={input.restaurant?.price_level ? 'highlight' : 'text'}>
            {price}
          </AppText>
        ) : null}
        {input.description ? (
          <AppText tone="muted" numberOfLines={3}>
            {input.description}
          </AppText>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: space['3'], paddingVertical: space['8'] },
  centerText: { textAlign: 'center' },
  footer: { gap: space['2'] },
  buttons: { flexDirection: 'row', gap: space['3'] },
  back: { flex: 1 },
  next: { flex: 2 },
  later: { alignItems: 'center' },
  part: { marginTop: space['5'] },
  preview: { padding: 0, overflow: 'hidden' },
  photo: { width: '100%', aspectRatio: 16 / 9 },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  previewText: { padding: space['4'], gap: space['1'] },
  checkHead: { gap: space['1'], marginBottom: space['4'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  grow: { flex: 1 },
});
