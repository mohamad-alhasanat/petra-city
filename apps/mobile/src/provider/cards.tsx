// Provider Mode's cards (Q91, Q94; 2026-11-08): the business, a listing with where it stands and its quality, an
// offer, and the screens' loading and error states.
import { Image } from 'expo-image';
import { BadgePercent, ChevronRight, ImageOff, TrendingUp } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import {
  LISTING_RULES,
  formatJod,
  isBookedService,
  isRoutesService,
  listingQuality,
  radius,
  routesListing,
  space,
  stayColumns,
  stayPrice,
  transportColumns,
  transportPrice,
  tripBooking,
  versionsOf,
} from '@petra-city/shared';
import type {
  AppCategory,
  ListingState,
  ProviderApplication,
  ProviderCategory,
  ProviderListing,
  ProviderOfferView,
  QualityLevel,
  QualityTip,
} from '@petra-city/shared';
import type { TFunction } from 'i18next';
import { useAccount } from '../account/AccountProvider';
import { formText } from '../account/errors';
import { fontFamily, useTheme } from '../theme';
import { AppText, Button, Card, Notice, layout } from '../ui';
import { Monogram } from '../ui/rows';
import { positionWords } from '../content/ordinal';
import { unitLabel, useOptionLabels } from '../content/options';

/** Where each kind of provider shows in the app (categories.ts), for the short name on their card. */
export const PROVIDER_APP_CATEGORY: Record<ProviderCategory, AppCategory> = {
  restaurant: 'restaurants',
  accommodation: 'accommodation',
  experience: 'things_to_do',
  tour_guide: 'tour_guides',
  transport: 'transportation',
};

type ChipLook = 'gold' | 'line' | 'ember';

/** A small label: gold (live, Excellent), a line (waiting, Good), ember (needs a change, needs work). */
export function Chip({ label, look }: { label: string; look: ChipLook }) {
  const { colors } = useTheme();
  const box =
    look === 'gold'
      ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
      : look === 'ember'
        ? { backgroundColor: colors.attention, borderColor: colors.attention }
        : { backgroundColor: 'transparent', borderColor: colors.border };
  const color = look === 'gold' ? colors.onHighlightFill : look === 'ember' ? colors.onAttention : colors.textBody;
  return (
    <View style={[styles.chip, box]}>
      <AppText variant="small" style={[styles.chipText, { color }]}>
        {label}
      </AppText>
    </View>
  );
}

const STATE_LOOK: Record<ListingState, ChipLook> = {
  draft: 'line',
  live: 'gold',
  change_waiting: 'line',
  waiting: 'line',
  sent_back: 'ember',
};

/** Where a listing or offer stands; a live listing with a change not sent yet says so (B1). */
export function StateChip({ state, live = false }: { state: ListingState; live?: boolean }) {
  const { t } = useTranslation();
  return <Chip label={stateText(t, state, live)} look={STATE_LOOK[state]} />;
}

/** Where a listing stands, in words. */
export const stateText = (t: TFunction, state: ListingState, live = false): string =>
  state === 'draft' && live ? t('provider.state.draftLive') : t(`provider.state.${state}`);

/**
 * Where a listing opens: a new one, or a draft never sent, in Add a listing (its steps, B1); any other in its form. A
 * driver's listing (Stage H) always opens in its steps.
 */
export function listingHref(item?: ProviderListing) {
  if (!item) return { pathname: '/provider/add' } as const;
  if ((item.state === 'draft' && !item.live) || isRoutesService(item.listing.transport?.service)) {
    return { pathname: '/provider/add', params: { id: item.id } } as const;
  }
  return { pathname: '/provider/listing', params: { id: item.id } } as const;
}

/** A listing's name, or "Untitled listing" while a driver's has no vehicle typed yet (Stage H). */
export const listingName = (t: TFunction, listing: { readonly name: string }): string =>
  listing.name.trim() || t('documents.untitledListing');

/**
 * A trip booked the old way (Stage F7), left out of the app until its driver adds routes (Stage H, Q317 A): still old,
 * or out of the app with its routes not sent yet.
 */
export const oldTrip = (item: ProviderListing): boolean =>
  isBookedService(item.listing.transport?.service) || (item.old_trip && item.state === 'draft');

const QUALITY_LOOK: Record<QualityLevel, ChipLook> = { excellent: 'gold', good: 'line', needs_work: 'ember' };

export function QualityChip({ level }: { level: QualityLevel }) {
  const { t } = useTranslation();
  return <Chip label={t(`quality.${level}`)} look={QUALITY_LOOK[level]} />;
}

/** One quality tip in words ("Add 2 more photos"). */
export function tipText(t: TFunction, tip: QualityTip): string {
  return tip.kind === 'photos' || tip.kind === 'characters'
    ? t(`quality.tips.${tip.kind}`, { count: tip.count })
    : t(`quality.tips.${tip.kind}`);
}

/** The approved business: its initials, its name and its category, with a note on the side (gold when it is good news). */
export function BusinessCard({
  provider,
  note,
  noteLook = 'gold',
}: {
  provider: ProviderApplication;
  note?: string | null;
  noteLook?: 'gold' | 'line';
}) {
  const { t } = useTranslation();
  return (
    <Card>
      <View style={styles.business}>
        <Monogram name={provider.business_name} square />
        <View style={styles.grow}>
          <AppText variant="strong" tone="text" numberOfLines={2}>
            {provider.business_name}
          </AppText>
          <View style={styles.chips}>
            <Chip label={t(`categories.names.${PROVIDER_APP_CATEGORY[provider.category]}`)} look="line" />
            {note ? <Chip label={note} look={noteLook} /> : null}
          </View>
        </View>
      </View>
    </Card>
  );
}

/**
 * "3rd of 12 in Things To Do": a live listing's place in the Petra City order (Stage F1, canvas screen 12), or null.
 */
export function rankWords(t: TFunction, item: ProviderListing): string | null {
  if (!item.rank) return null;
  return t('rank.line', {
    position: positionWords(t, item.rank.position),
    total: item.rank.total,
    page: t(`categories.names.${item.rank.category}`),
  });
}

/**
 * A listing in the provider's list: its first photo, name, price, where it stands and its quality; a live one also its
 * place in the list, a button of its own under the card (`onRank`) that opens "Your place in the list".
 */
export function ListingCard({
  item,
  category,
  onPress,
  onRank,
}: {
  item: ProviderListing;
  category: ProviderCategory;
  onPress: () => void;
  onRank?: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { authedSource } = useAccount();
  const labels = useOptionLabels();
  const { listing } = item;
  const photo = item.photos[0];
  const quality = listingQuality(category, listing, item.photos.length);
  // A transport trip booked in the app (Stage F7): "From" its cheapest vehicle; a driver's (Stage H): its cheapest
  // whole car, else its cheapest seat.
  const trip =
    listing.transport && (tripBooking(category, listing.transport) || routesListing(category, listing.transport))
      ? transportPrice(transportColumns(listing.transport))
      : null;
  // A place to stay with its room types (Stage F8): "From" its cheapest per night.
  const rooms = listing.stay ? stayPrice(stayColumns(listing.stay)) : null;
  const price = rooms
    ? t('provider.stay.fromPerNight', { amount: formatJod(rooms.price_fils) })
    : trip
      ? t(
          trip.price_unit === 'hour'
            ? 'provider.trip.fromPerHour'
            : trip.price_unit === 'person'
              ? 'provider.rides.fromPerSeat'
              : 'provider.trip.fromPerVehicle',
          { amount: formatJod(trip.price_fils) },
        )
      : listing.price_fils !== null && listing.price_unit
        ? t('record.priceAmount', {
            amount: formatJod(listing.price_fils),
            unit: unitLabel(t, labels, listing.price_unit),
          })
        : listing.price_info;
  const rank = rankWords(t, item);
  // Q292 (Stage G1): a live tour or Things To Do listing without how long it takes is left out of trip plans.
  const rule = LISTING_RULES[category];
  const lasts = rule.bookable
    ? versionsOf(listing as unknown as Record<string, unknown>).some((v) => (v.duration_min ?? 0) > 0)
    : (listing.duration_min ?? 0) > 0;
  const notInPlans = rule.duration && item.live && !lasts;
  return (
    <View>
      <Card onPress={onPress} label={listingName(t, listing)}>
        <View style={styles.listing}>
          {photo ? (
            <Image
              source={authedSource(photo.url)}
              style={styles.thumb}
              contentFit="cover"
              transition={150}
              accessibilityIgnoresInvertColors
            />
          ) : (
            <View style={[styles.thumb, styles.noPhoto, { backgroundColor: colors.bg }]}>
              <ImageOff color={colors.textMuted} size={24} strokeWidth={2} />
            </View>
          )}
          <View style={styles.grow}>
            <AppText variant="title" tone="text" numberOfLines={2}>
              {listingName(t, listing)}
            </AppText>
            {price ? (
              <AppText variant="small" tone="muted" numberOfLines={1}>
                {price}
              </AppText>
            ) : null}
            <View style={styles.chips}>
              {item.paused ? (
                <Chip label={t('documents.pausedChip')} look="ember" />
              ) : oldTrip(item) ? (
                <Chip label={t('provider.rides.oldTrip.chip')} look="ember" />
              ) : (
                <StateChip state={item.state} live={item.live} />
              )}
              <QualityChip level={quality.level} />
            </View>
          </View>
        </View>
        {item.state === 'sent_back' && item.review_note ? (
          <AppText style={styles.reason}>{t('provider.reason', { note: item.review_note })}</AppText>
        ) : null}
        {item.paused ? <AppText style={styles.reason}>{t('documents.pausedLine')}</AppText> : null}
        {notInPlans ? (
          <View style={styles.planNote}>
            <Notice>
              <AppText>{t('provider.versions.notInPlans')}</AppText>
            </Notice>
            <AppText variant="small" tone="muted">
              {t('provider.versions.stillBooked')}
            </AppText>
            <Button kind="outline" label={t('provider.versions.addLength')} onPress={onPress} />
          </View>
        ) : null}
      </Card>
      {rank && onRank ? (
        <Pressable
          onPress={onRank}
          accessibilityRole="button"
          accessibilityLabel={`${t('rank.title')}: ${rank}`}
          style={({ pressed }) => [
            styles.rank,
            { backgroundColor: colors.surface, borderColor: colors.border },
            pressed && styles.pressed,
          ]}
        >
          <TrendingUp color={colors.highlight} size={18} strokeWidth={2} />
          <AppText variant="strong" tone="text" style={styles.grow}>
            {rank}
          </AppText>
          <ChevronRight color={colors.textMuted} size={18} strokeWidth={2} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function OfferCard({ item, onPress }: { item: ProviderOfferView; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Card onPress={onPress} label={item.offer.title}>
      <View style={styles.listing}>
        <View style={[styles.offerIcon, { backgroundColor: colors.bg }]}>
          <BadgePercent color={colors.highlight} size={22} strokeWidth={2} />
        </View>
        <View style={styles.grow}>
          <AppText variant="strong" tone="text">
            {item.offer.title}
          </AppText>
          <AppText variant="small" tone="muted">
            {t('provider.offerLine', { listing: item.listing_name, until: item.offer.ends_on })}
          </AppText>
          <View style={styles.chips}>
            <StateChip state={item.state} />
          </View>
        </View>
      </View>
      {item.state === 'sent_back' && item.review_note ? (
        <AppText style={styles.reason}>{t('provider.reason', { note: item.review_note })}</AppText>
      ) : null}
    </Card>
  );
}

/** The offers, or what an offer is when there is none yet. */
export function OffersList({ offers, onOpen }: { offers: readonly ProviderOfferView[]; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (offers.length === 0) {
    return (
      <Card>
        <View style={styles.empty}>
          <BadgePercent color={colors.highlight} size={28} strokeWidth={2} />
          <AppText tone="muted" style={styles.centerText}>
            {t('provider.noOffers')}
          </AppText>
        </View>
      </Card>
    );
  }
  return (
    <View style={layout.gap}>
      {offers.map((item) => (
        <OfferCard key={item.id} item={item} onPress={() => onOpen(item.id)} />
      ))}
    </View>
  );
}

/** Loading the listings: a quiet spinner. */
export function Loading() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.highlight} />
      <AppText tone="muted">{t('provider.loading')}</AppText>
    </View>
  );
}

/** The listings could not be loaded: the reason in words, and a way to try again. */
export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <Notice kind="attention">
      <AppText tone="onAttention">{formText(t, error)}</AppText>
      <View style={layout.section}>
        <Button kind="secondary" label={t('provider.retry')} onPress={onRetry} />
      </View>
    </Notice>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, gap: space['1'] },
  business: { flexDirection: 'row', alignItems: 'center', gap: space['4'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2'], marginTop: space['1'] },
  chip: {
    minHeight: space['6'] + space['1'],
    paddingHorizontal: space['3'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  chipText: { fontFamily: fontFamily.uiSemiBold },
  listing: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  thumb: { width: space['20'], height: space['20'], borderRadius: radius.lg },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  offerIcon: {
    width: space['12'],
    height: space['12'],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reason: { marginTop: space['3'] },
  planNote: { marginTop: space['3'], gap: space['2'] },
  rank: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    minHeight: space['12'],
    marginTop: space['1'],
    paddingHorizontal: space['4'],
    borderRadius: radius['2xl'],
    borderWidth: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.85 },
  empty: { alignItems: 'center', gap: space['2'], paddingVertical: space['4'] },
  centerText: { textAlign: 'center' },
  center: { alignItems: 'center', gap: space['3'], paddingVertical: space['8'] },
});
