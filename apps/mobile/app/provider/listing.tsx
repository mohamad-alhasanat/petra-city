// Provider Mode → change a listing (M2.3; Mohamad, 2026-11-07, Q81–Q86). The form follows the provider's category
// (LISTING_RULES): a restaurant gives its price range in words, others one price in JOD with its unit; a restaurant or
// a place to stay needs its pin on the map; an experience chooses its kind. In sections from 2026-11-08 (A2), with the
// listing's quality and tips on top as the provider types (Q94).
// From 2026-11-09 (B1): a new listing is added in steps (add.tsx); here "Send for review" is the one action, and a
// change can be saved without sending. A live listing stays as it was in the app meanwhile (Q86).
// From Stage H: a driver's listing is changed in its steps (add.tsx); a trip booked the old way is changed into routes,
// keeping its photos and words (Q317 A).
import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import {
  LISTING_RULES,
  PHOTOS_TO_SEND,
  activityBooking,
  isBookedService,
  listingQuality,
  routesListing,
  sendProblems,
  space,
} from '@petra-city/shared';
import { checkAbove, formText } from '../../src/account/errors';
import { weekProblem } from '../../src/content/week';
import {
  BOXED_FIELDS,
  BookingFields,
  CancellationFields,
  ChildAgesFields,
  BasicsFields,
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
import { QualityCard } from '../../src/provider/QualityCard';
import { ExperienceFields } from '../../src/provider/ExperienceFields';
import { TourFields } from '../../src/provider/TourFields';
import { TripFields, TripPickupFields, TripRulesFields, TripVehiclesFields } from '../../src/provider/TripFields';
import { RoomsFields, StayBookingFields, StayFields } from '../../src/provider/StayFields';
import { MenuFields, RestaurantFields } from '../../src/provider/RestaurantFields';
import { stayTyped, tripBooked } from '../../src/provider/draft';
import { bookingTyped, inputFromDraft, intoRoutes, priceTyped } from '../../src/provider/draft';
import { AgreementLine, useAgreementGate } from '../../src/provider/agreement';
import { useListingEditor } from '../../src/provider/useListingEditor';
import { useTheme } from '../../src/theme';
import { AppText, Button, Notice, Screen, layout } from '../../src/ui';
import { TextLink } from '../../src/ui/detail';
import { Problem } from '../../src/ui/form';
import { ListingPhotos } from '../../src/ui/photos';

export default function ListingForm() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { provider, existing, setExisting, form, set, lists, addOption, loading, loadError, retry, save } =
    useListingEditor(id);
  // The new Provider Agreement first (Q209): Send stays off until it is accepted; saving a draft still works.
  const agreement = useAgreementGate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [hoursChecked, setHoursChecked] = useState(false);

  // A new listing is added in steps.
  if (!id) return <Redirect href="/provider/add" />;

  if (!provider || provider.status !== 'approved') {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('provider.form.edit') }} />
        <AppText>{t('accountErrors.not_a_provider')}</AppText>
      </Screen>
    );
  }
  if (loadError !== null) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('provider.form.edit') }} />
        <Notice kind="attention">
          <AppText tone="onAttention">{formText(t, loadError)}</AppText>
        </Notice>
        <View style={layout.section}>
          <Button kind="secondary" label={t('provider.retry')} onPress={retry} />
        </View>
      </Screen>
    );
  }
  if (loading || !lists || !existing) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('provider.form.edit') }} />
        <View style={styles.center}>
          <ActivityIndicator color={colors.highlight} />
          <AppText tone="muted">{t('provider.loading')}</AppText>
        </View>
      </Screen>
    );
  }

  const category = provider.category;
  // A driver's listing (Stage H) is changed in its steps.
  if (routesListing(category, existing.listing.transport)) {
    return <Redirect href={{ pathname: '/provider/add', params: { id } }} />;
  }
  // A trip booked the old way (Stage F7) is left out of the app until its driver adds routes (Q317 A).
  if (isBookedService(existing.listing.transport?.service)) {
    const addRoutes = async () => {
      setBusy(true);
      setError(null);
      try {
        await save(false, intoRoutes(form));
        router.replace({ pathname: '/provider/add', params: { id } });
      } catch (e) {
        setError(e);
      } finally {
        setBusy(false);
      }
    };
    return (
      <Screen
        footer={
          <View style={styles.footer}>
            <Problem text={formText(t, error)} />
            <Button
              label={busy ? t('common.wait') : t('provider.rides.oldTrip.button')}
              onPress={() => void addRoutes()}
              disabled={busy}
            />
          </View>
        }
      >
        <Stack.Screen options={{ title: t('provider.form.edit') }} />
        <AppText variant="eyebrow" tone="highlight">
          {t('apply.categories.transport')}
        </AppText>
        <AppText variant="title" tone="text" style={layout.gapBelow}>
          {existing.listing.name}
        </AppText>
        <Notice>
          <AppText variant="strong" tone="text">
            {t('provider.rides.oldTrip.title')}
          </AppText>
          <AppText>{t('provider.rides.oldTrip.text')}</AppText>
        </Notice>
      </Screen>
    );
  }
  const input = inputFromDraft(category, form);
  const photos = existing.photos.length;
  // A place to stay shows check-in and check-out instead of opening hours (Stage F8, Q227): no hours to check.
  const stays = LISTING_RULES[category].questions === 'stay';
  const hoursIssue = stays ? null : weekProblem(form.hoursOn, form.week);
  const labels = fieldLabels(t, category);
  const missing = sendProblems(category, input, photos);
  // What is waiting for review stays there: it is changed by sending again, never pulled back to a draft.
  const canSaveOnly = existing.state !== 'waiting' && existing.state !== 'change_waiting';

  async function act(send: boolean) {
    if (hoursIssue) {
      setHoursChecked(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await save(send);
      router.back();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const hoursError = (() => {
    if (hoursChecked && hoursIssue) return t('provider.form.hoursProblem', { day: t(`days.${hoursIssue}`) });
    return null;
  })();
  const stillNeeded = [...new Set(missing.map((p) => fieldName(t, labels, p.field)))];
  const fieldsProps = { form, set, category, lists, error, addOption };

  return (
    <Screen
      keepPosition
      footer={
        <View style={styles.footer}>
          <Problem text={checkAbove(t, error, labels)} />
          <Problem text={formText(t, error, [...BOXED_FIELDS, 'hours'])} />
          {stillNeeded.length > 0 && (
            <AppText variant="small" tone="muted">
              {t('provider.form.stillNeeded', { fields: stillNeeded.join(', ') })}
            </AppText>
          )}
          <AgreementLine gate={agreement} />
          <Button
            label={busy ? t('common.wait') : t('provider.form.send')}
            onPress={() => void act(true)}
            disabled={
              busy ||
              missing.length > 0 ||
              !priceTyped(form) ||
              !bookingTyped(form) ||
              !stayTyped(form.stay) ||
              agreement.outdated
            }
          />
          {canSaveOnly && (
            <View style={styles.saveOnly}>
              <TextLink label={t('provider.form.saveOnly')} onPress={() => void act(false)} />
            </View>
          )}
        </View>
      }
    >
      <Stack.Screen options={{ title: t('provider.form.edit') }} />
      <AppText variant="eyebrow" tone="highlight">
        {t(`apply.categories.${category}`)}
      </AppText>
      <AppText tone="muted" style={layout.gapBelow}>
        {t('provider.form.intro')}
      </AppText>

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

      <QualityCard quality={listingQuality(category, input, photos)} />

      <FormHeading>{t('provider.form.sections.listing')}</FormHeading>
      <BasicsFields {...fieldsProps} />
      <DescriptionField {...fieldsProps} />

      <View style={styles.part}>
        <ListingPhotos listing={existing} onChanged={setExisting} />
        {photos < PHOTOS_TO_SEND && (
          <AppText variant="strong" tone="text">
            {t('provider.addFlow.photosMore', { count: PHOTOS_TO_SEND - photos })}
          </AppText>
        )}
      </View>

      <FormHeading>{t('provider.form.sections.details')}</FormHeading>
      <DetailsFields {...fieldsProps} />

      {/* A tour guide's tour: its own questions (Stage F3); a Things To Do listing: its own and a tour's (Stage F4). */}
      {LISTING_RULES[category].questions === 'tour' && (
        <>
          <FormHeading>{t('provider.tour.title')}</FormHeading>
          <TourFields {...fieldsProps} />
        </>
      )}
      {LISTING_RULES[category].questions === 'experience' && (
        <>
          <FormHeading>{t('provider.experience.title')}</FormHeading>
          <ExperienceFields {...fieldsProps} />
        </>
      )}

      {/* A transport listing: its trip (Stage F7). */}
      {LISTING_RULES[category].questions === 'transport' && (
        <>
          <FormHeading>{t('provider.trip.title')}</FormHeading>
          <TripFields form={form} set={set} error={error} />
        </>
      )}

      {/* A place to stay: The stay, then its room types (Stage F8), and its pin. */}
      {stays && (
        <>
          <FormHeading>{t('provider.stay.title')}</FormHeading>
          <StayFields form={form} set={set} lists={lists} error={error} officialRating={existing.official_rating} />
          <FormHeading>{t('provider.stay.rooms')}</FormHeading>
          <RoomsFields form={form} lists={lists} error={error} photos={existing.photos} problems={missing} />
          {/* How guests book it (Stage F9, canvas board 6). */}
          <FormHeading>{t('provider.stay.howGuestsBook')}</FormHeading>
          <StayBookingFields form={form} set={set} error={error} />
          <FormHeading>{t('provider.form.sections.location')}</FormHeading>
          <LocationCard form={form} set={set} category={category} error={error} />
        </>
      )}

      {/* A bookable listing: its versions and children's ages (Stage F5), its booking rules with its pin as the
          meeting point (C1), and its cancellation rule. A transport trip booked in the app: its vehicles, pickup times,
          hours, rules and cancellation (Stage F7). */}
      {tripBooked(category, form) ? (
        <>
          <FormHeading>{t('provider.trip.vehicles')}</FormHeading>
          <TripVehiclesFields form={form} error={error} />
          <FormHeading>{t('provider.trip.pickupTitle')}</FormHeading>
          <TripPickupFields form={form} set={set} error={error} />
          <View style={styles.part}>
            <HoursFields form={form} set={set} problem={hoursError} />
          </View>
          <FormHeading>{t('provider.trip.howBook')}</FormHeading>
          <TripRulesFields form={form} set={set} error={error} />
          <CancellationFields form={form} set={set} error={error} hint={t('provider.trip.cancellationHint')} />
          <FormHeading>{t('provider.form.sections.location')}</FormHeading>
          <LocationCard form={form} set={set} category={category} error={error} />
        </>
      ) : activityBooking(LISTING_RULES[category]) ? (
        <>
          <FormHeading>{t('provider.versions.title')}</FormHeading>
          <VersionsFields {...fieldsProps} />
          <FormHeading>{t('provider.versions.ages')}</FormHeading>
          <ChildAgesFields form={form} set={set} error={error} />
          <View style={styles.part}>
            <HoursFields form={form} set={set} problem={hoursError} />
          </View>
          <FormHeading>{t('provider.form.sections.booking')}</FormHeading>
          <BookingFields form={form} set={set} category={category} error={error} />
          <CancellationFields form={form} set={set} error={error} />
        </>
      ) : stays ? null : LISTING_RULES[category].questions === 'restaurant' ? (
        // A restaurant (Stage F10, canvas boards 4 and 5): The restaurant, its menu, its hours and its pin.
        <>
          <FormHeading>{t('provider.restaurant.title')}</FormHeading>
          <RestaurantFields {...fieldsProps} />
          <FormHeading>{t('provider.menu.title')}</FormHeading>
          <MenuFields form={form} set={set} lists={lists} error={error} problems={missing} />
          <View style={styles.part}>
            <HoursFields form={form} set={set} problem={hoursError} />
          </View>
          <FormHeading>{t('provider.form.sections.location')}</FormHeading>
          <LocationCard form={form} set={set} category={category} error={error} />
        </>
      ) : (
        <>
          <FormHeading>{t('provider.form.sections.price')}</FormHeading>
          <PriceFields {...fieldsProps} />
          <View style={styles.part}>
            <HoursFields form={form} set={set} problem={hoursError} />
          </View>
          <FormHeading>{t('provider.form.sections.location')}</FormHeading>
          <LocationCard form={form} set={set} category={category} error={error} />
        </>
      )}

      <FormHeading>{t('provider.form.sections.contact')}</FormHeading>
      <ContactFields {...fieldsProps} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: space['2'] },
  saveOnly: { alignItems: 'center' },
  center: { alignItems: 'center', gap: space['3'], paddingVertical: space['8'] },
  part: { marginTop: space['2'] },
});
