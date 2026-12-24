// One page for every provider listing (Stage F1; canvas screen 9, approved 2026-11-18): the photos with Back and the
// heart over them, the kind, the name, the guest rating and the Recommended label, the facts as chips, the price and
// today's offers, Hosted by, the overview, what's included, the meeting point with Go, "Know before you go", the
// cancellation rule, the reviews. One primary action at the bottom: Book with the price when it can be booked, else Go.
// Later parts add each category's own block after the overview (stops F3, sample menu F4, vehicles F7, rooms F8 and F9,
// menu F10). Archaeological Sites, Viewpoints and Services keep their own pages (Q175).
import { Stack, useRouter } from 'expo-router';
import {
  Accessibility,
  ArrowLeft,
  Baby,
  BadgeCheck,
  Ban,
  CalendarCheck,
  Check,
  Clock,
  Languages,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  FULL_REFUND_HOURS,
  ROUTES_SERVICE,
  bookingRulesOf,
  cancellationOf,
  childAgesOf,
  formatJod,
  isBookedService,
  lowestPrice,
  priceCountOf,
  radius,
  space,
  touchTargetMin,
  transportOf,
  stayOf,
  stayPrice,
  transportPrice,
  versionLengths,
  versionsOf,
} from '@petra-city/shared';
import type { ListingType, Position, RankedCategory } from '@petra-city/shared';
import type { ContentKind } from '../content/db';
import { optionLabel, unitLabel, useOptionLabels } from '../content/options';
import type { OptionLabels } from '../content/options';
import { en } from '../content/text';
import { PinMap } from '../map/DistrictMap';
import { RatingLine } from '../reviews/parts';
import { useTheme } from '../theme';
import { Art } from './Art';
import type { FactLine } from './booking';
import { CATEGORY_ICON } from './categories';
import { Gallery, TextLink } from './detail';
import { AppText, Button, Card } from './index';
import { FavouriteButton } from './lists';
import { durationWords } from './pages';

type Values = Readonly<Record<string, unknown>>;

/** The header over the photos: Back and the heart on round dimmed backgrounds (the photo shows through). */
export function ListingHeader({ kind, id }: { kind: ContentKind; id: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <Stack.Screen
      options={{
        title: '',
        headerTransparent: true,
        // The app's header colour is set for every screen: here the photo shows through.
        headerStyle: { backgroundColor: 'transparent' },
        headerShadowVisible: false,
        headerLeft: () => (
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            accessibilityRole="button"
            accessibilityLabel={t('pages.back')}
            hitSlop={8}
            style={({ pressed }) => [styles.round, { backgroundColor: colors.overlay }, pressed && styles.pressed]}
          >
            <ArrowLeft color={colors.highlightFill} size={22} strokeWidth={2} />
          </Pressable>
        ),
        headerRight: () => <FavouriteButton kind={kind} id={id} floating />,
      }}
    />
  );
}

/** The listing's photos, else its kind's picture (an experience), else its category's icon: always something to show. */
export function ListingPicture({
  photos,
  art,
  category,
}: {
  photos: readonly string[];
  art?: string;
  category: RankedCategory;
}) {
  const { colors } = useTheme();
  if (photos.length > 0) return <Gallery ids={photos} />;
  if (art) {
    return (
      <View style={styles.artBox}>
        <Art slot={art} />
      </View>
    );
  }
  const Icon = CATEGORY_ICON[category];
  return (
    <View style={[styles.iconBox, { backgroundColor: colors.surface }]}>
      <Icon color={colors.highlight} size={48} strokeWidth={2} />
    </View>
  );
}

/** The kind (eyebrow), the name, the guest rating, and Mohamad's Recommended label (Q171). */
export function TitleBlock({
  eyebrow,
  title,
  type,
  id,
  recommended,
}: {
  eyebrow: string;
  title: string;
  type: ListingType;
  id: string;
  recommended: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.title}>
      <AppText variant="eyebrow" tone="highlight">
        {eyebrow}
      </AppText>
      <AppText variant="display" tone="text" header>
        {title}
      </AppText>
      <RatingLine type={type} id={id} />
      {recommended && (
        <View style={[styles.label, { backgroundColor: colors.highlightFill }]}>
          <BadgeCheck color={colors.onHighlightFill} size={16} strokeWidth={2} />
          <AppText variant="small" style={{ color: colors.onHighlightFill }}>
            {t('pages.recommended')}
          </AppText>
        </View>
      )}
    </View>
  );
}

export interface FactChip {
  readonly icon: LucideIcon;
  readonly label: string;
}

const words = (labels: OptionLabels, list: string, values: unknown): string[] =>
  Array.isArray(values) ? values.map((v) => optionLabel(labels, list, v, String(v).replaceAll('_', ' '))) : [];

/** The listing's facts at a glance: how long, confirmed at once, its languages, who can join. */
/** "3 h", or with versions of several lengths "3 h to 7 h" (Stage F5); null without a length. */
export function lengthWords(record: Values, t: TFunction): string | null {
  const lengths = versionLengths(versionsOf(record));
  if (lengths.length === 0) return null;
  const shortest = Math.min(...lengths);
  const longest = Math.max(...lengths);
  return shortest === longest
    ? durationWords(shortest, t)
    : t('pages.lengthRange', { from: durationWords(shortest, t), to: durationWords(longest, t) });
}

export function factChips(record: Values, labels: OptionLabels, t: TFunction): FactChip[] {
  const languages = words(labels, 'language', record.languages);
  const length = lengthWords(record, t);
  return [
    length ? { icon: Clock, label: length } : null,
    // Booked in the app with free cancellation (Stage F5, Q156).
    bookingRulesOf(record) && cancellationOf(record) === 'free_24h'
      ? { icon: CalendarCheck, label: t('pages.filters.freeCancel') }
      : null,
    record.instant_confirm === true ? { icon: ShieldCheck, label: t('pages.filters.instant') } : null,
    languages.length > 0 ? { icon: Languages, label: languages.join(', ') } : null,
    record.wheelchair === true ? { icon: Accessibility, label: t('pages.filters.wheelchair') } : null,
    record.stroller === true ? { icon: Baby, label: t('pages.filters.stroller') } : null,
  ].filter((c): c is FactChip => c !== null);
}

export function FactChips({ chips }: { chips: readonly FactChip[] }) {
  const { colors } = useTheme();
  if (chips.length === 0) return null;
  return (
    <View style={styles.chips}>
      {chips.map(({ icon: Icon, label }) => (
        <View key={label} style={[styles.chip, { borderColor: colors.border }]}>
          <Icon color={colors.highlight} size={16} strokeWidth={2} />
          <AppText variant="small" tone="text">
            {label}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** "25 JOD", "Per person"; a restaurant's price range in words (Q83). Null when there is no price. */
export function priceOfRecord(
  record: Values,
  labels: OptionLabels,
  t: TFunction,
  inWords = false,
): { readonly amount: string; readonly unit: string | null } | null {
  if (inWords) {
    const range = en(record.price_info);
    return range === '' ? null : { amount: t('record.priceRange', { range }), unit: null };
  }
  // A transport trip booked in the app (Stage F7, Q201): "From 45 JOD per vehicle", its cheapest vehicle.
  const trip = transportOf(record);
  // The new Driver (Stage H2): "From 25 JOD for the whole car", its cheapest whole car, else "a seat".
  if (trip && trip.service === ROUTES_SERVICE) {
    const cheapest = transportPrice(trip);
    return cheapest
      ? {
          amount: t('pages.fromAmount', { amount: formatJod(cheapest.price_fils) }),
          unit: t(cheapest.price_unit === 'person' ? 'pages.ride.perSeat' : 'pages.ride.perCar'),
        }
      : null;
  }
  if (trip && isBookedService(trip.service)) {
    const cheapest = transportPrice(trip);
    return cheapest
      ? {
          amount: t('pages.fromAmount', { amount: formatJod(cheapest.price_fils) }),
          unit: t(cheapest.price_unit === 'hour' ? 'pages.trip.perHour' : 'pages.trip.perVehicle'),
        }
      : null;
  }
  // A place to stay with its room types (Stage F8, Q225): "From 45 JOD per night", its cheapest.
  const night = stayPrice(stayOf(record));
  if (night) {
    return {
      amount: t('pages.fromAmount', { amount: formatJod(night.price_fils) }),
      unit: t('pages.stay.perNight'),
    };
  }
  // With several versions, the lowest price (Stage F5, Q201): "From 25 JOD".
  const versions = versionsOf(record);
  const lowest = versions.length > 1 ? lowestPrice(versions) : null;
  const fils = lowest ? lowest.fils : typeof record.price_fils === 'number' ? record.price_fils : null;
  const unit = lowest
    ? lowest.unit
    : typeof record.price_unit === 'string' && record.price_unit !== ''
      ? record.price_unit
      : null;
  if (fils === null || !unit) return null;
  return {
    amount: t(lowest ? 'pages.fromAmount' : 'pages.amount', { amount: formatJod(fils) }),
    unit: unitWords(labels, unit, t),
  };
}

/** A price unit's words, as named in Choice lists ("Per Family"). */
const unitWords = (labels: OptionLabels, unit: string, t: TFunction) => unitLabel(t, labels, unit);

/** "10:00", "10:00 or 18:30", "10:00, 14:00 or 18:30". */
const timesWords = (times: readonly string[], t: TFunction) =>
  times.length <= 1
    ? times.join('')
    : t('pages.timesOr', { list: times.slice(0, -1).join(', '), last: times[times.length - 1] });

/**
 * A listing's versions (Stage F5, Q194, Q199; canvas screen 4): each one's name and length, price, children or group,
 * and start times. Only with several: visitors choose one when they book.
 */
export function VersionsSection({ record }: { record: Values }) {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  const versions = versionsOf(record);
  if (versions.length < 2) return null;
  const ages = childAgesOf(record);
  const anyTime = bookingRulesOf(record)?.timing === 'opening_hours';
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.versions.title')}</SectionTitle>
      <AppText tone="muted">{t('pages.versions.hint')}</AppText>
      {versions.map((v, i) => {
        const count = priceCountOf(v.price_unit);
        const extra =
          count === 'person' && v.child_price_fils !== null && ages
            ? t('pages.versions.children', { from: ages.from, to: ages.to, price: formatJod(v.child_price_fils) })
            : count === 'group' && v.group_size !== null
              ? t('pages.versions.group', { count: v.group_size })
              : null;
        return (
          <Card key={v.id ?? 'first'} style={styles.version}>
            <View style={styles.versionHead}>
              <AppText variant="strong" tone="text" style={styles.grow}>
                {v.name ?? t('pages.versions.number', { n: i + 1 })}
              </AppText>
              {v.duration_min ? (
                <AppText variant="small" tone="muted">
                  {durationWords(v.duration_min, t)}
                </AppText>
              ) : null}
            </View>
            {v.price_fils !== null && (
              <AppText tone="body">
                {v.price_unit
                  ? t('pages.versions.price', {
                      amount: formatJod(v.price_fils),
                      unit: unitWords(labels, v.price_unit, t).toLowerCase(),
                    })
                  : t('pages.amount', { amount: formatJod(v.price_fils) })}
              </AppText>
            )}
            {extra && (
              <AppText variant="small" tone="muted">
                {extra}
              </AppText>
            )}
            {!anyTime && v.start_times.length > 0 && (
              <AppText variant="small" tone="muted">
                {t('pages.versions.startsAt', { times: timesWords(v.start_times, t) })}
              </AppText>
            )}
          </Card>
        );
      })}
    </View>
  );
}

export function PriceLine({ record, inWords = false }: { record: Values; inWords?: boolean }) {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  const price = priceOfRecord(record, labels, t, inWords);
  if (!price) return null;
  return (
    <View style={styles.price}>
      {/* A restaurant's range in words (Q83) reads as a line, as on the F10 canvas (board 2). */}
      <AppText variant={inWords ? 'strong' : 'title'} tone={inWords ? 'highlight' : 'text'}>
        {price.amount}
      </AppText>
      {price.unit && <AppText tone="muted">{price.unit}</AppText>}
    </View>
  );
}

/** A section's heading, as the canvas draws them (Cinzel). */
export function SectionTitle({ children }: { children: string }) {
  return (
    <AppText variant="title" tone="text" header style={styles.sectionTitle}>
      {children}
    </AppText>
  );
}

/** Characters after which the overview shows its first lines, then "Read more". */
const LONG_TEXT = 320;
const SHORT_LINES = 6;

/** The provider's own words, the first lines of a long text with "Read more". */
export function Overview({ lead, text }: { lead?: string; text: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const paragraphs = text.split(/\n{2,}/).filter((p) => p.trim());
  if (!lead && paragraphs.length === 0) return null;
  const long = text.length > LONG_TEXT;
  const shown = long && !open ? paragraphs.slice(0, 1) : paragraphs;
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.overview')}</SectionTitle>
      {lead ? (
        <AppText variant="strong" tone="text">
          {lead}
        </AppText>
      ) : null}
      {shown.map((p, i) => (
        <AppText key={i} numberOfLines={long && !open ? SHORT_LINES : undefined}>
          {p}
        </AppText>
      ))}
      {long && <TextLink label={open ? t('pages.readLess') : t('pages.readMore')} onPress={() => setOpen(!open)} />}
    </View>
  );
}

/** What is included and what is not, in the choice list's words. */
export function IncludedList({ record }: { record: Values }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const labels = useOptionLabels();
  const included = words(labels, 'included_item', record.included);
  const notIncluded = words(labels, 'included_item', record.not_included);
  if (included.length + notIncluded.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle>{t('record.facts.included')}</SectionTitle>
      {included.map((item) => (
        <View key={`in:${item}`} style={styles.line} accessibilityLabel={t('pages.includedA11y', { item })}>
          <Check color={colors.highlight} size={18} strokeWidth={2} />
          <AppText tone="text" style={styles.grow}>
            {item}
          </AppText>
        </View>
      ))}
      {notIncluded.map((item) => (
        <View key={`out:${item}`} style={styles.line} accessibilityLabel={t('pages.notIncludedA11y', { item })}>
          <X color={colors.textMuted} size={18} strokeWidth={2} />
          <AppText tone="muted" style={styles.grow}>
            {item}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** Where visitors meet the provider: its words, the still map, and Go there (an experience's pin is its meeting point). */
export function MeetingPoint({ record, id }: { record: Values; id: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const location = record.location as Position | null | undefined;
  if (!Array.isArray(location) || location.length !== 2) return null;
  const words = en(record.meeting_point);
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.meetingPoint')}</SectionTitle>
      <PinMap position={location} />
      {words !== '' && <AppText tone="text">{words}</AppText>}
      <Button
        kind="outline"
        label={t('bookings.goMeeting')}
        onPress={() => router.push({ pathname: '/go', params: { kind: 'activities', id } })}
      />
    </View>
  );
}

/** Who cannot join, said plainly (the chips say who can). */
export function cannotJoin(record: Values, t: TFunction): FactLine[] {
  return [
    record.wheelchair === false ? { icon: Accessibility, title: t('pages.noWheelchair') } : null,
    record.stroller === false ? { icon: Baby, title: t('pages.noStroller') } : null,
  ].filter((l): l is FactLine => l !== null);
}

/** The cancellation rule on the page: the exact date and time come with the chosen day (the booking screens). */
/** The listing's cancellation rule (Stage F5, Q156): free until 24 hours before, or non-refundable. */
export function CancellationCard({ record }: { record: Values }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const free = cancellationOf(record) === 'free_24h';
  const Icon = free ? CalendarCheck : Ban;
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.cancellation')}</SectionTitle>
      <Card>
        <View style={styles.line}>
          <Icon color={colors.highlight} size={22} strokeWidth={2} />
          <View style={styles.grow}>
            <AppText variant="strong" tone="text">
              {free ? t('pages.freeCancellation', { count: FULL_REFUND_HOURS }) : t('pages.nonRefundable')}
            </AppText>
            <AppText variant="small" tone="muted">
              {free ? t('pages.cancellationHint') : t('pages.nonRefundableHint')}
            </AppText>
          </View>
        </View>
      </Card>
    </View>
  );
}

/** The bottom bar of a listing booked in the app: its price on the left, Book on the right (thumb reach). */
export function BookBar({ record, onBook, label }: { record: Values; onBook: () => void; label: string }) {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  const price = priceOfRecord(record, labels, t);
  return (
    <View style={styles.bookBar}>
      {price && (
        <View style={styles.grow}>
          <AppText variant="strong" tone="text">
            {price.amount}
          </AppText>
          {price.unit && (
            <AppText variant="small" tone="muted">
              {price.unit}
            </AppText>
          )}
        </View>
      )}
      <View style={price ? styles.bookButton : styles.grow}>
        <Button label={label} onPress={onBook} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  round: {
    minWidth: touchTargetMin,
    minHeight: touchTargetMin,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
  version: { marginTop: space['3'], gap: space['1'] },
  versionHead: { flexDirection: 'row', alignItems: 'baseline', gap: space['3'] },
  artBox: { paddingTop: space['16'] + space['4'], paddingHorizontal: space['5'] },
  iconBox: { height: space['24'] * 2, alignItems: 'center', justifyContent: 'center' },
  title: { gap: space['2'] },
  label: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['1'] + space['1'] / 2,
    paddingHorizontal: space['3'],
    paddingVertical: space['1'],
    borderRadius: radius.full,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2'], marginTop: space['4'] },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
    minHeight: space['8'] + space['1'],
    paddingHorizontal: space['3'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  price: { flexDirection: 'row', alignItems: 'baseline', gap: space['2'], marginTop: space['4'] },
  section: { marginTop: space['6'], gap: space['3'] },
  sectionTitle: { marginBottom: space['1'] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  grow: { flex: 1 },
  bookBar: { flexDirection: 'row', alignItems: 'center', gap: space['4'] },
  bookButton: { flex: 1.2 },
});
