// Provider Mode → Add a listing in 5 steps (B1, Mohamad 2026-11-09; Viator's "Create a product" as the model): the
// basics, photos (3 to send, Q94), details (what is included, languages, who can join, Q96), price and hours, then
// check and send. A tour guide's tour has 6: its own questions, The tour, come after the details (Stage F3); so do a
// Things To Do listing's, The experience (Stage F4). It is saved as a draft at every Continue, so "Finish later" keeps
// it; only the provider sees it until
// it is sent. Opened again from Listings ("Not sent yet"), it continues at the first step that still needs something.
// A bookable listing (C1: Things To Do and Tour Guides) asks its booking rules and meeting point in step 4, "Price and
// booking". A transport listing answers The trip after the details (Stage F7); booked in the app, its Price and booking
// step asks its vehicles, when visitors can be picked up and how they book; not booked, today's price and hours. A
// place to stay answers The stay after the details, then Rooms and prices: its room types (Stage F8).
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { CircleCheck, ImageOff } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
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
  stayColumns,
  stayPrice,
  transportPrice,
  transportColumns,
} from '@petra-city/shared';
import type { ListingInput, OptionLists, ProviderCategory, ProviderListing } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { AccountApiError } from '../../src/account/api';
import { checkAbove, formText } from '../../src/account/errors';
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
  priceTyped,
  stayTyped,
  stepOfField,
  tripBooked,
  tripTyped,
} from '../../src/provider/draft';
import type { AddStep } from '../../src/provider/draft';
import { AgreementLine, useAgreementGate } from '../../src/provider/agreement';
import { useListingEditor } from '../../src/provider/useListingEditor';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../../src/ui';
import { TextLink } from '../../src/ui/detail';
import { Problem } from '../../src/ui/form';
import { ListingPhotos } from '../../src/ui/photos';
import { Row, RowGroup } from '../../src/ui/rows';
import { StepHeader } from '../../src/ui/steps';

export default function AddListing() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { provider, existing, setExisting, form, set, lists, addOption, loading, loadError, retry, save } =
    useListingEditor(id);
  // The new Provider Agreement first (Q209): Send stays off until it is accepted.
  const agreement = useAgreementGate();
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [hoursChecked, setHoursChecked] = useState(false);
  const [sent, setSent] = useState(false);

  // A draft opened again continues at the first step that still needs something.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || !id || !existing || !provider) return;
    resumed.current = true;
    const steps = sendProblems(provider.category, existing.listing, existing.photos.length)
      .map((p) => stepOfField(p.field, provider.category))
      .filter((s): s is number => s !== null);
    setStep(steps.length > 0 ? Math.max(2, Math.min(...steps)) : addStepsOf(provider.category).length);
  }, [existing, id, provider]);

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
  const steps = addStepsOf(category);
  const total = steps.length;
  const stepId: AddStep = steps[step - 1] ?? 'basics';
  const stepNumber = (id: AddStep) => steps.indexOf(id) + 1;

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
            {t('provider.addFlow.sentText')}
          </AppText>
        </View>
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

  /** Saves the draft and moves to a step; a refusal opens the step that asks the field. */
  async function saveAndGo(next: number | null) {
    setBusy(true);
    setError(null);
    try {
      await save(false);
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

  function next() {
    if ((stepId === 'price' || stepId === 'menu') && hoursIssue) {
      setHoursChecked(true);
      return;
    }
    // The photos are saved as they are added: nothing more to save on that step.
    if (stepId === 'photos') setStep(step + 1);
    else void saveAndGo(step + 1);
  }

  /** Finish later: the draft is kept (nothing is made before it has a name). */
  function later() {
    if (!existing && form.name.trim() === '') router.back();
    else void saveAndGo(null);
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
  };
  /** The step's name and line: a bookable listing's price step is "Price and booking"; a trip's asks its vehicles. */
  const stepKey = stepId === 'price' && trips ? 'tripPrice' : activity && stepId === 'price' ? 'priceBooking' : stepId;
  const hoursError =
    hoursChecked && hoursIssue ? t('provider.form.hoursProblem', { day: t(`days.${hoursIssue}`) }) : null;

  const footer = (
    <View style={styles.footer}>
      {stepId === 'check' && <Problem text={checkAbove(t, error, labels)} />}
      {stepId === 'check' && <AgreementLine gate={agreement} />}
      <Problem text={formText(t, error, [...BOXED_FIELDS, 'hours'])} />
      <View style={styles.buttons}>
        {step > 1 && (
          <View style={styles.back}>
            <Button kind="outline" label={t('apply.back')} onPress={() => setStep(step - 1)} disabled={busy} />
          </View>
        )}
        <View style={styles.next}>
          {stepId !== 'check' ? (
            <Button
              label={busy ? t('common.wait') : t('apply.continue')}
              onPress={next}
              disabled={busy || !ready[stepId]}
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
      <Stack.Screen options={{ title: t('provider.add') }} />
      <StepHeader step={step} total={total} name={t(`provider.addFlow.steps.${stepKey}`)} />
      <AppText tone="muted" style={layout.gapBelow}>
        {t(`provider.addFlow.intro.${stepKey}`)}
      </AppText>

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

      {stepId === 'check' && existing && (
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
});
