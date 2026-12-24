// The parts of the five provider pages (Stage F1; canvas screens 1, 2, 3 and 8, approved 2026-11-18 with card A): the
// photo card, the filter bar, Things To Do's events row (Q176), and the states (loading, nothing matches, nothing yet).
import { useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { ArrowUpDown, BadgeCheck, BadgePercent, Info, SlidersHorizontal, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  EXPERIENCE_ART,
  PETRA_TIME_ZONE,
  formatJod,
  kindListOf,
  radius,
  breakfastInAll,
  breakfastIncluded,
  ratingShown,
  space,
  starsOf,
  stayTakesBookings,
  touchTargetMin,
} from '@petra-city/shared';
import type { RankedCategory, StayOffer } from '@petra-city/shared';
import type { ContentRecord } from '../content/db';
import { optionLabel, orderedValues, unitLabel, useOptionLabels } from '../content/options';
import type { OptionLabels } from '../content/options';
import { NO_FILTERS, PAGE_FILTERS, QUICK_CHIPS, activeFilters, kindsOf, priceOf } from '../content/pages';
import { bookedTripOf, ridesCardFacts, ridesTripOf, ridesWay, tripCardFacts, tripWay } from '../content/trips';
import { distanceLine, stayDistance, stayWithRooms } from '../content/stays';
import type { StayOrigin } from '../content/stays';
import type { PageChoice, PageFilters, PageListing, PageOptions, SortKey, Toggle } from '../content/pages';
import { en } from '../content/text';
import { describeWhen, nextEventDay } from '../content/when';
import { RatingLine } from '../reviews/parts';
import { fontFamily, useTheme } from '../theme';
import { Art } from './Art';
import { CATEGORY_ICON, PictureView } from './categories';
import { AppText, Button, Card, MediaImage, layout } from './index';
import { FavouriteButton, OpenLine, RECORD_PATH } from './lists';

/** "3 h", "1 h 30 min", "45 min". */
export function durationWords(minutes: number, t: TFunction): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return t('pages.minutes', { m });
  return m === 0 ? t('pages.hours', { h }) : t('pages.hoursMinutes', { h, m });
}

/** An official rating in words (Stage F8, Q164): "★★★★ 4 stars", or Mohamad's own class. */
export function officialRatingWords(labels: OptionLabels, value: string, t: TFunction): string {
  const stars = starsOf(value);
  const words = optionLabel(labels, 'official_rating', value, value.replaceAll('_', ' '));
  return stars === null ? words : t('pages.stay.starsWords', { stars: '★'.repeat(stars), words });
}

/** The choice list of a page's kinds: an experience's kind, a place's or a service's type. */
export const kindListOfPage = (category: RankedCategory): string =>
  category === 'tour_guides' || category === 'things_to_do'
    ? 'activity_kind'
    : category === 'transportation'
      ? (kindListOf('amenities', 'transport') ?? 'transport_type')
      : (kindListOf('places', category === 'restaurants' ? 'food' : 'accommodation') ?? 'restaurant_type');

/** A kind in Mohamad's words (Q88), or the value made readable. */
export const kindWords = (labels: OptionLabels, list: string, value: string, t: TFunction): string =>
  optionLabel(
    labels,
    list,
    value,
    list === 'activity_kind'
      ? t(`experiences.kinds.${value}`, { defaultValue: value.replaceAll('_', ' ') })
      : value.replaceAll('_', ' '),
  );

/**
 * A price with its unit, in the choice list's words: "25 JOD", "Per person"; a trip booked in the app, "From" its
 * cheapest vehicle, per vehicle or per hour (Stage F7).
 */
export function priceWords(
  listing: Pick<PageListing, 'record'>,
  labels: OptionLabels,
  t: TFunction,
): { readonly amount: string; readonly unit: string } | null {
  const price = priceOf(listing);
  if (!price) return null;
  // The new Driver (Stage H2): "From" its cheapest whole car, else its cheapest seat.
  if (ridesTripOf(listing.record)) {
    return {
      amount: t('pages.fromAmount', { amount: formatJod(price.fils) }),
      unit: t(price.unit === 'person' ? 'pages.ride.perSeat' : 'pages.ride.perCar'),
    };
  }
  if (bookedTripOf(listing.record)) {
    return {
      amount: t('pages.fromAmount', { amount: formatJod(price.fils) }),
      unit: t(price.unit === 'hour' ? 'pages.trip.perHour' : 'pages.trip.perVehicle'),
    };
  }
  // A place to stay with its room types (Stage F8): "From" its cheapest per night (Q225).
  if (stayWithRooms(listing.record)) {
    return { amount: t('pages.fromAmount', { amount: formatJod(price.fils) }), unit: t('pages.stay.perNight') };
  }
  return {
    amount: t('pages.amount', { amount: formatJod(price.fils) }),
    unit: unitLabel(t, labels, price.unit),
  };
}

// ── The photo card (card A) ───────────────────────────────────────────────────────────────────────────────────────

export function PageCard({
  category,
  listing,
  pinned,
  origin = null,
  offer = null,
  nights = null,
}: {
  category: RankedCategory;
  listing: PageListing;
  pinned: boolean;
  /** The pin a place to stay's distance is measured from (Stage F8, Q228). */
  origin?: StayOrigin | null;
  /** A place to stay on the search's dates (Stage F9, canvas board 1): its total, rooms and cancellation. */
  offer?: StayOffer | null;
  nights?: number | null;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const labels = useOptionLabels();
  const router = useRouter();
  const { kind, record } = listing;
  const photo = (record.gallery as string[] | undefined)?.[0];
  const art = kind === 'activities' && !photo ? EXPERIENCE_ART[String(record.kind)] : undefined;
  const list = kindListOfPage(category);
  const kinds = kindsOf(listing).map((k) => kindWords(labels, list, k, t));
  const eyebrow = kinds.length > 0 ? kinds.join(' · ') : t(`categories.names.${category}`);
  const duration = typeof record.duration_min === 'number' ? durationWords(record.duration_min, t) : null;
  const price = category === 'restaurants' ? null : priceWords(listing, labels, t);
  // A restaurant (Stage F10, canvas board 1): its price level before today's opening line, in place of a price (Q240).
  const level =
    category === 'restaurants' && listing.restaurant?.price_level
      ? t(`pages.restaurant.levels.${listing.restaurant.price_level}`)
      : null;
  // A transport listing (Stage F7, canvas board 8): its way and facts, or "Not booked in the app".
  const trip = kind === 'amenities' ? bookedTripOf(record) : null;
  // The new Driver (Stage H2): its first route and how many more, its rides and its car.
  const rides = kind === 'amenities' ? ridesTripOf(record) : null;
  const way = trip ? tripWay(trip, t) : rides ? ridesWay(rides, t) : null;
  const tripFacts = (rides ? ridesCardFacts(rides, t) : tripCardFacts(trip, t)).join(' · ');
  const notBooked = kind === 'amenities' && !trip && listing.trip?.service === 'not_booked';
  // A place to stay (Stage F8, canvas board 4): its official rating beside its type (only once set, Q166), its distance
  // from the pin, and breakfast when a room type includes it.
  const stays = category === 'accommodation';
  const officialStars = stays && typeof record.official_rating === 'string' ? starsOf(record.official_rating) : null;
  const officialClass =
    stays &&
    typeof record.official_rating === 'string' &&
    officialStars === null &&
    record.official_rating !== 'not_rated'
      ? optionLabel(labels, 'official_rating', record.official_rating, record.official_rating)
      : null;
  const metres = stays ? stayDistance(record, origin) : null;
  const stayFacts = [
    metres !== null && origin ? distanceLine(metres, origin, t) : null,
    stays && breakfastIncluded(listing.stay)
      ? t(breakfastInAll(listing.stay) ? 'pages.stay.breakfastIncluded' : 'pages.stay.breakfastSome')
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  // Not booked in the app yet (Stage F9): without check-in, check-out or a ready room type.
  const stayNotBooked = stays && !stayTakesBookings(listing.stay ?? null);
  // With the search's dates (canvas board 1): the stay's total, the rooms suggested, and its cancellation or how few
  // rooms are left.
  const dated = offer && offer.fits && offer.total_fils !== null && offer.mix && nights ? offer : null;
  const roomName = (id: string) => en(listing.stay?.rooms?.find((r) => r.id === id)?.name) || t('pages.stay.room');
  const datedRooms = dated
    ? (dated.mix ?? []).map((m) => t('stays.roomCount', { count: m.count, name: roomName(m.room_id) })).join(', ')
    : null;
  const fewest = dated
    ? Math.min(...(dated.mix ?? []).map((m) => dated.rooms.find((r) => r.room_id === m.room_id)?.left ?? 99))
    : 99;
  const datedNote = !dated
    ? null
    : fewest <= 2
      ? t('stays.card.onlyLeft', { count: fewest })
      : dated.free_until && Date.parse(dated.free_until) > Date.now()
        ? t('stays.card.freeUntil', { date: freeDay(dated.free_until) })
        : null;
  const rating =
    listing.stars && ratingShown(listing.stars.count)
      ? t('reviews.ratingA11y', { average: listing.stars.average.toFixed(1), count: listing.stars.count })
      : null;
  const Icon = CATEGORY_ICON[category];
  const label = [
    pinned ? t('pages.recommended') : null,
    eyebrow,
    officialStars !== null ? t('pages.stay.starsA11y', { count: officialStars }) : officialClass,
    listing.name,
    stayFacts || null,
    way,
    tripFacts || null,
    notBooked ? t('pages.trip.notBooked') : null,
    stayNotBooked ? t('stays.card.notBooked') : null,
    rating,
    duration,
    level,
    dated && dated.total_fils !== null && nights
      ? `${t('stays.card.total', { amount: formatJod(dated.total_fils), nights: t('stays.nights', { count: nights }) })}, ${datedRooms}`
      : price
        ? `${price.amount} ${price.unit}`
        : null,
    datedNote,
    listing.offerToday ? t('pages.offerToday') : null,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <View>
      <Card
        label={label}
        onPress={() => router.push({ pathname: RECORD_PATH[kind], params: { id: record.id } })}
        style={styles.flush}
      >
        <View style={[styles.photo, { backgroundColor: colors.fill }]}>
          {photo ? (
            <MediaImage id={photo} alt="" style={styles.fill} />
          ) : art ? (
            <PictureView picture={{ art }} style={styles.fill} />
          ) : (
            <View style={styles.iconBox}>
              <Icon color={colors.highlight} size={40} strokeWidth={2} />
            </View>
          )}
          {pinned && (
            <View style={[styles.badge, styles.badgeTop, { backgroundColor: colors.highlightFill }]}>
              <BadgeCheck color={colors.onHighlightFill} size={16} strokeWidth={2} />
              <AppText variant="small" style={[styles.semibold, { color: colors.onHighlightFill }]}>
                {t('pages.recommended')}
              </AppText>
            </View>
          )}
          {listing.offerToday && (
            <View
              style={[
                styles.badge,
                styles.badgeBottom,
                { backgroundColor: colors.bg, borderColor: colors.highlight, borderWidth: 1 },
              ]}
            >
              <BadgePercent color={colors.highlight} size={16} strokeWidth={2} />
              <AppText variant="small" tone="highlight" style={styles.semibold}>
                {t('pages.offerToday')}
              </AppText>
            </View>
          )}
        </View>
        <View style={styles.body}>
          <AppText variant="eyebrow" tone="highlight" numberOfLines={1}>
            {officialStars !== null
              ? `${eyebrow} · ${'★'.repeat(officialStars)}`
              : officialClass
                ? `${eyebrow} · ${officialClass}`
                : eyebrow}
          </AppText>
          <AppText variant="title" tone="text" numberOfLines={2}>
            {listing.name}
          </AppText>
          {way && (
            <AppText tone="body" numberOfLines={2}>
              {way}
            </AppText>
          )}
          {stayFacts !== '' && (
            <AppText variant="small" tone="muted">
              {stayFacts}
            </AppText>
          )}
          {(tripFacts !== '' || notBooked) && (
            <AppText variant="small" tone="muted">
              {notBooked ? t('pages.trip.notBooked') : tripFacts}
            </AppText>
          )}
          {stayNotBooked && (
            <AppText variant="small" tone="muted">
              {t('stays.card.notBooked')}
            </AppText>
          )}
          {(rating || duration) && (
            <View style={layout.row}>
              <RatingLine type={kind} id={record.id} short />
              {duration && (
                <AppText variant="small" tone="muted">
                  {rating ? `· ${duration}` : duration}
                </AppText>
              )}
            </View>
          )}
          {dated && dated.total_fils !== null && nights ? (
            <View style={styles.dated}>
              <View style={styles.price}>
                <AppText variant="strong" tone="highlight">
                  {t('stays.card.amount', { amount: formatJod(dated.total_fils) })}
                </AppText>
                <AppText variant="small" tone="muted">
                  {t('stays.card.forNights', { nights: t('stays.nights', { count: nights }) })}
                </AppText>
              </View>
              <AppText variant="small" tone="muted">
                {t('stays.card.allIn', { rooms: datedRooms })}
              </AppText>
              {datedNote && (
                <AppText variant="small" tone="text">
                  {datedNote}
                </AppText>
              )}
            </View>
          ) : price ? (
            <View style={styles.price}>
              <AppText variant="strong" tone="text">
                {price.amount}
              </AppText>
              <AppText variant="small" tone="muted">
                {price.unit}
              </AppText>
            </View>
          ) : (
            <View style={styles.levelRow}>
              {level && (
                <AppText variant="strong" tone="highlight">
                  {level}
                </AppText>
              )}
              <OpenLine hours={record.hours} />
            </View>
          )}
        </View>
      </Card>
      {/* A sibling over the photo, so screen readers reach it apart from the card. */}
      <View style={styles.heart}>
        <FavouriteButton kind={kind} id={record.id} floating />
      </View>
    </View>
  );
}

/** "Sat 12 Dec" for a moment in Petra (a stay's free cancellation, Stage F9). */
const freeDay = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: PETRA_TIME_ZONE,
  });

// ── The filter bar ────────────────────────────────────────────────────────────────────────────────────────────────

function BarChip({
  label,
  selected,
  onPress,
  leading,
  trailing,
  a11y,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  leading?: ReactNode;
  trailing?: ReactNode;
  a11y?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        selected
          ? { backgroundColor: colors.highlightFill }
          : { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth },
        pressed && styles.pressed,
      ]}
    >
      {leading}
      <AppText variant="strong" style={{ color: selected ? colors.onHighlightFill : colors.text }}>
        {label}
      </AppText>
      {trailing}
    </Pressable>
  );
}

/** The quick chips' toggles, in words. */
const QUICK_LABEL: Record<'rating' | Toggle, string> = {
  rating: 'pages.quick.rating',
  instant: 'pages.quick.instant',
  offer: 'pages.quick.offer',
  openNow: 'pages.quick.openNow',
  wheelchair: 'pages.filters.wheelchair',
  stroller: 'pages.filters.stroller',
  freeCancel: 'pages.filters.freeCancel',
  pickup: 'pages.filters.pickup',
  ticket: 'pages.filters.ticket',
  afterDark: 'pages.filters.afterDark',
  handsOn: 'pages.filters.handsOn',
  childSeat: 'pages.filters.childSeat',
  wheelchairVehicle: 'pages.filters.wheelchairVehicle',
  breakfast: 'pages.filters.breakfast',
};

/**
 * Filters (with how many are on), Sort, and the page's quick chips: the toggles it leads with, a chip for each kind its
 * listings have, then its last toggles. Only chips that find something show (canvas screen 7).
 */
export function FilterBar({
  category,
  options,
  choice,
  onFilters,
  onSort,
  onChange,
}: {
  category: RankedCategory;
  options: PageOptions;
  choice: PageChoice;
  onFilters: () => void;
  onSort: () => void;
  onChange: (filters: PageFilters) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const labels = useOptionLabels();
  const f = choice.filters;
  const count = activeFilters(f);
  const list = kindListOfPage(category);
  const offered = new Set(PAGE_FILTERS[category]);
  const kinds = offered.has('kinds')
    ? orderedValues(labels, list, options.kinds, []).filter((k) => options.kinds.includes(k))
    : [];
  const quick = (key: 'rating' | Toggle) => {
    if (key === 'rating') {
      if (!options.rating) return null;
      const on = f.rating !== null;
      const label = on && f.rating !== 4 ? t('pages.quick.ratingAt', { rating: f.rating }) : t(QUICK_LABEL.rating);
      return (
        <BarChip key={key} label={label} selected={on} onPress={() => onChange({ ...f, rating: on ? null : 4 })} />
      );
    }
    if (!options[key]) return null;
    return (
      <BarChip
        key={key}
        label={t(QUICK_LABEL[key])}
        selected={f[key]}
        onPress={() => onChange({ ...f, [key]: !f[key] })}
      />
    );
  };
  return (
    <View style={[styles.bar, { backgroundColor: colors.bg, borderColor: colors.border }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.barRow}>
        <BarChip
          label={t('pages.filtersButton')}
          a11y={count > 0 ? t('pages.filtersOn', { count }) : t('pages.filtersButton')}
          selected={false}
          onPress={onFilters}
          leading={<SlidersHorizontal color={colors.highlight} size={18} strokeWidth={2} />}
          trailing={
            count > 0 ? (
              <View style={[styles.count, { backgroundColor: colors.highlightFill }]}>
                <AppText variant="small" style={[styles.semibold, { color: colors.onHighlightFill }]}>
                  {String(count)}
                </AppText>
              </View>
            ) : undefined
          }
        />
        <BarChip
          label={t('pages.sortButton')}
          selected={false}
          onPress={onSort}
          leading={<ArrowUpDown color={colors.highlight} size={18} strokeWidth={2} />}
        />
        {/* A trip's services (Stage F7, canvas board 8): "One-way", "By the hour". */}
        {options.services.map((s) => {
          const on = f.services.includes(s);
          return (
            <BarChip
              key={`service:${s}`}
              label={t(`pages.trip.quick.${s}`)}
              selected={on}
              onPress={() => onChange({ ...f, services: on ? f.services.filter((x) => x !== s) : [...f.services, s] })}
            />
          );
        })}
        {QUICK_CHIPS[category].before.map(quick)}
        {kinds.map((k) => {
          const on = f.kinds.includes(k);
          return (
            <BarChip
              key={`kind:${k}`}
              label={kindWords(labels, list, k, t)}
              selected={on}
              onPress={() => onChange({ ...f, kinds: on ? f.kinds.filter((x) => x !== k) : [...f.kinds, k] })}
            />
          );
        })}
        {QUICK_CHIPS[category].after.map(quick)}
      </ScrollView>
    </View>
  );
}

/** "9 experiences · Petra City order", with the ⓘ that opens "How we order results". */
export function ResultLine({
  category,
  count,
  sort,
  onInfo,
  dated = false,
}: {
  category: RankedCategory;
  count: number;
  sort: SortKey;
  onInfo: () => void;
  /** Places to stay on the search's dates (Stage F9): "2 places with rooms for you". */
  dated?: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.result}>
      <AppText variant="small" tone="muted" style={styles.grow}>
        {t('pages.resultLine', {
          results: dated ? t('stays.results', { count }) : t(`pages.results.${category}`, { count }),
          order: t(`pages.sorts.${sort}`),
        })}
      </AppText>
      <Pressable
        onPress={onInfo}
        accessibilityRole="button"
        accessibilityLabel={t('order.title')}
        style={({ pressed }) => [styles.info, pressed && styles.pressed]}
      >
        <Info color={colors.highlight} size={20} strokeWidth={2} />
      </Pressable>
    </View>
  );
}

// ── Things To Do's events row (Q176) ──────────────────────────────────────────────────────────────────────────────

const dayWords = (days: number, at: Date, t: TFunction): string => {
  if (days === 0) return t('pages.today');
  if (days === 1) return t('pages.tomorrow');
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: PETRA_TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(at.getTime() + days * 24 * 60 * 60 * 1000));
};

/**
 * Today's and the coming events, in date order, sideways: never changed by the filters (Q176). Events that are over stay
 * out. Nothing when there are none.
 */
export function EventsRow({ events, at }: { events: readonly ContentRecord[]; at: Date }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const coming = events
    .map((event) => ({ event, day: nextEventDay(event, at) }))
    .filter((e): e is { event: ContentRecord; day: number } => e.day !== null)
    .sort((a, b) => a.day - b.day || en(a.event.title).localeCompare(en(b.event.title)));
  if (coming.length === 0) return null;
  return (
    <View style={styles.events}>
      <View style={styles.eventsHead}>
        <AppText variant="title" tone="text" header>
          {t('pages.events')}
        </AppText>
        <AppText variant="small" tone="muted">
          {t('pages.eventsHint')}
        </AppText>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.eventsRow}>
        {coming.map(({ event, day }) => (
          <Pressable
            key={event.id}
            onPress={() => router.push({ pathname: '/event/[id]', params: { id: event.id } })}
            accessibilityRole="button"
            accessibilityLabel={`${dayWords(day, at, t)}, ${en(event.title)}`}
            style={({ pressed }) => [
              styles.event,
              { backgroundColor: colors.surface, borderColor: colors.border },
              pressed && styles.pressed,
            ]}
          >
            <AppText variant="eyebrow" tone="highlight" numberOfLines={1}>
              {dayWords(day, at, t)}
            </AppText>
            <AppText variant="strong" tone="text" numberOfLines={2}>
              {en(event.title)}
            </AppText>
            {describeWhen(event, t)[0] ? (
              <AppText variant="small" tone="muted" numberOfLines={1}>
                {describeWhen(event, t)[0]}
              </AppText>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

// ── States (canvas screen 8) ──────────────────────────────────────────────────────────────────────────────────────

/** While the page's listings are read from the phone. */
export function ListSkeleton() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const block = { backgroundColor: colors.surface };
  return (
    <View style={styles.skeleton} accessibilityLabel={t('common.wait')} accessibilityRole="progressbar">
      <View style={[styles.skeletonLine, block]} />
      {[0, 1].map((i) => (
        <View key={i} style={[styles.skeletonCard, block]}>
          <View style={[styles.photo, { backgroundColor: colors.fill }]} />
          <View style={styles.body}>
            <View style={[styles.skeletonText, { width: '30%', backgroundColor: colors.fill }]} />
            <View style={[styles.skeletonText, { width: '70%', backgroundColor: colors.fill }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** The filters that are on, as chips that take one off. */
export function activeChips(
  category: RankedCategory,
  f: PageFilters,
  labels: OptionLabels,
  t: TFunction,
): { readonly key: string; readonly label: string; readonly without: PageFilters }[] {
  const list = kindListOfPage(category);
  const chips: { key: string; label: string; without: PageFilters }[] = [];
  for (const s of f.services)
    chips.push({
      key: `service:${s}`,
      label: t(`pages.trip.quick.${s}`),
      without: { ...f, services: f.services.filter((x) => x !== s) },
    });
  if (f.passengers > 0)
    chips.push({
      key: 'passengers',
      label: t('pages.trip.forPassengers', { count: f.passengers }),
      without: { ...f, passengers: 0 },
    });
  if (f.bags > 0)
    chips.push({ key: 'bags', label: t('pages.trip.forBags', { count: f.bags }), without: { ...f, bags: 0 } });
  for (const k of f.kinds)
    chips.push({
      key: `kind:${k}`,
      label: kindWords(labels, list, k, t),
      without: { ...f, kinds: f.kinds.filter((x) => x !== k) },
    });
  if (f.price) {
    chips.push({
      key: 'price',
      label: t('pages.priceRange', { low: formatJod(f.price.min), high: formatJod(f.price.max) }),
      without: { ...f, price: null },
    });
  }
  for (const d of f.durations)
    chips.push({
      key: `d:${d}`,
      label: t(`pages.durations.${d}`),
      without: { ...f, durations: f.durations.filter((x) => x !== d) },
    });
  if (f.rating !== null)
    chips.push({
      key: 'rating',
      label: t('pages.quick.ratingAt', { rating: f.rating }),
      without: { ...f, rating: null },
    });
  for (const l of f.languages)
    chips.push({
      key: `l:${l}`,
      label: optionLabel(labels, 'language', l, l),
      without: { ...f, languages: f.languages.filter((x) => x !== l) },
    });
  // A place to stay's (Stage F8): its official rating, bedrooms and facilities.
  for (const r of f.officialRatings)
    chips.push({
      key: `r:${r}`,
      label: officialRatingWords(labels, r, t),
      without: { ...f, officialRatings: f.officialRatings.filter((x) => x !== r) },
    });
  if (f.bedrooms > 0)
    chips.push({
      key: 'bedrooms',
      label: t(f.bedrooms >= 3 ? 'pages.stay.bedroomsMore' : 'pages.stay.bedrooms', { count: f.bedrooms }),
      without: { ...f, bedrooms: 0 },
    });
  for (const x of f.facilities)
    chips.push({
      key: `f:${x}`,
      label: optionLabel(labels, 'facility', x, x),
      without: { ...f, facilities: f.facilities.filter((y) => y !== x) },
    });
  for (const toggle of [
    'openNow',
    'wheelchair',
    'stroller',
    'childSeat',
    'wheelchairVehicle',
    'freeCancel',
    'instant',
    'breakfast',
    'offer',
  ] as const) {
    if (f[toggle]) chips.push({ key: toggle, label: t(`pages.filters.${toggle}`), without: { ...f, [toggle]: false } });
  }
  return chips;
}

/** Nothing matches the filters that are on: take one off, or clear them all. */
export function NoMatch({
  category,
  filters,
  onChange,
}: {
  category: RankedCategory;
  filters: PageFilters;
  onChange: (filters: PageFilters) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const labels = useOptionLabels();
  const chips = activeChips(category, filters, labels, t);
  return (
    <View style={styles.state}>
      <Art slot="state-empty" />
      <AppText variant="title" tone="text" style={styles.center} header>
        {t('pages.noMatch')}
      </AppText>
      <AppText tone="body" style={styles.center}>
        {t('pages.noMatchHint')}
      </AppText>
      <View style={styles.chipsWrap}>
        {chips.map((chip) => (
          <Pressable
            key={chip.key}
            onPress={() => onChange(chip.without)}
            accessibilityRole="button"
            accessibilityLabel={t('pages.remove', { name: chip.label })}
            style={({ pressed }) => [
              styles.chip,
              { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth },
              pressed && styles.pressed,
            ]}
          >
            <AppText variant="strong" tone="text">
              {chip.label}
            </AppText>
            <X color={colors.highlight} size={16} strokeWidth={2} />
          </Pressable>
        ))}
      </View>
      <Button label={t('pages.clearFilters')} onPress={() => onChange(NO_FILTERS)} />
    </View>
  );
}

/** No listings on this page yet. */
export function PageEmpty({ category }: { category: RankedCategory }) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <View style={styles.state}>
      <Art slot="state-empty" />
      <AppText variant="title" tone="text" style={styles.center} header>
        {t('pages.empty')}
      </AppText>
      <AppText tone="body" style={styles.center}>
        {t(`pages.emptyHints.${category}`)}
      </AppText>
      <Button kind="outline" label={t('pages.backToExplore')} onPress={() => router.back()} />
    </View>
  );
}

const styles = StyleSheet.create({
  flush: { padding: 0, overflow: 'hidden' },
  photo: { width: '100%', aspectRatio: 16 / 9, overflow: 'hidden' },
  fill: { width: '100%', height: '100%' },
  iconBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { padding: space['4'], gap: space['1'] },
  levelRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space['2'] },
  price: { flexDirection: 'row', alignItems: 'baseline', gap: space['2'], marginTop: space['1'] },
  dated: { gap: space['1'] },
  heart: { position: 'absolute', top: space['2'], end: space['2'] },
  badge: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['1'] + space['1'] / 2,
    paddingHorizontal: space['3'],
    paddingVertical: space['1'],
    borderRadius: radius.full,
  },
  badgeTop: { top: space['3'], start: space['3'] },
  badgeBottom: { bottom: space['3'], start: space['3'] },
  semibold: { fontFamily: fontFamily.uiSemiBold },
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: space['2'] + space['1'] / 2,
  },
  barRow: { gap: space['2'], paddingHorizontal: space['5'], alignItems: 'center' },
  chip: {
    minHeight: touchTargetMin,
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
  },
  count: {
    minWidth: space['5'] + space['1'] / 2,
    height: space['5'] + space['1'] / 2,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space['1'],
  },
  pressed: { opacity: 0.85 },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingStart: space['5'],
    paddingEnd: space['2'],
    paddingTop: space['1'],
  },
  grow: { flex: 1 },
  info: { minWidth: touchTargetMin, minHeight: touchTargetMin, alignItems: 'center', justifyContent: 'center' },
  events: { paddingTop: space['6'], gap: space['3'] },
  eventsHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: space['5'],
  },
  eventsRow: { gap: space['3'], paddingHorizontal: space['5'] },
  event: {
    width: 232,
    minHeight: 104,
    padding: space['4'],
    gap: space['1'],
    borderRadius: radius['2xl'],
    borderWidth: StyleSheet.hairlineWidth,
  },
  skeleton: { padding: space['5'], gap: space['4'] },
  skeletonLine: { width: 160, height: 14, borderRadius: radius.full },
  skeletonCard: { borderRadius: radius['2xl'], overflow: 'hidden' },
  skeletonText: { height: 14, borderRadius: radius.full, marginTop: space['2'] },
  state: { padding: space['5'], paddingTop: space['8'], gap: space['3'], alignItems: 'stretch' },
  center: { textAlign: 'center' },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space['2'],
    marginVertical: space['2'],
  },
});
