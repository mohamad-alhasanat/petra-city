// The parts of reviews (D1, Mohamad 2026-11-11; the canvas's TR1–TR3): stars, a listing's rating line (on its page,
// its card and the map's preview, from its third review: Q124), its numbers with the stars in bars, one review (the
// visitor's first name only, Q125; "Booked through Petra City" after a checked-in booking, Q122; the provider's reply,
// D2), and the Reviews section of a listing's page.
import { useFocusEffect, useRouter } from 'expo-router';
import { Star, StarHalf } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { MAX_STARS, PETRA_TIME_ZONE, radius, ratingShown, reviewRuleOf, space } from '@petra-city/shared';
import type { ListingType, MyReviewsView, PackReview, ReviewSummary } from '@petra-city/shared';
import { useAccount } from '../account/AccountProvider';
import { useAccountId } from '../bookings/store';
import type { ContentRecord } from '../content/db';
import { useTheme } from '../theme';
import { AppText, Button, Card } from '../ui';
import { savedReviews, useListingReviews } from './store';

/** How many reviews a listing's page shows before "Show all". */
export const PAGE_REVIEWS = 3;

/** "Nov 2026" for a moment, in Petra. */
export const monthWords = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: PETRA_TIME_ZONE });

/**
 * Five stars for `value`, to the nearest half (an average of 3.5 shows three and a half). Decorative: the words beside
 * them say the rating.
 */
export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  const { colors } = useTheme();
  const halves = Math.round(value * 2);
  return (
    <View style={styles.stars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: MAX_STARS }, (_, i) => {
        const full = i < Math.floor(halves / 2);
        const half = !full && i === Math.floor(halves / 2) && halves % 2 === 1;
        return (
          <View key={i}>
            <Star size={size} strokeWidth={2} color={colors.highlight} fill={full ? colors.highlight : 'transparent'} />
            {half && (
              <StarHalf
                size={size}
                strokeWidth={2}
                color={colors.highlight}
                fill={colors.highlight}
                style={styles.half}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}

/** Choosing 1 to 5 stars: large targets, each read out as "4 stars". */
export function StarPicker({ value, onChange }: { value: number; onChange: (stars: number) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.picker} accessibilityRole="radiogroup" accessibilityLabel={t('reviews.yourRating')}>
      {Array.from({ length: MAX_STARS }, (_, i) => {
        const stars = i + 1;
        return (
          <Pressable
            key={stars}
            onPress={() => onChange(stars)}
            accessibilityRole="radio"
            accessibilityLabel={t('reviews.stars', { count: stars })}
            accessibilityState={{ checked: value === stars }}
            style={({ pressed }) => [styles.pick, pressed && styles.pressed]}
          >
            <Star
              size={36}
              strokeWidth={2}
              color={colors.highlight}
              fill={stars <= value ? colors.highlight : 'transparent'}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * A listing's average and how many reviews it has ("4.8 · 12 reviews"; on a card "4.8 · 12"), from its third review
 * (Q124); nothing before.
 */
export function RatingLine({
  type,
  id,
  short = false,
  style,
}: {
  type: ListingType;
  id: string;
  short?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const reviews = useListingReviews(type, id);
  if (!reviews || !ratingShown(reviews.count)) return null;
  const average = reviews.average.toFixed(1);
  return (
    <View
      style={[styles.line, style]}
      accessible
      accessibilityLabel={t('reviews.ratingA11y', { average, count: reviews.count })}
    >
      <Star size={short ? 14 : 16} strokeWidth={2} color={colors.highlight} fill={colors.highlight} />
      <AppText variant={short ? 'small' : 'strong'} tone="text">
        {short ? `${average} · ${reviews.count}` : t('reviews.ratingLine', { average, count: reviews.count })}
      </AppText>
    </View>
  );
}

/** The big average, the stars and how many reviews, and a bar for each number of stars (from the third review). */
export function RatingSummary({ summary }: { summary: ReviewSummary }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const average = summary.average.toFixed(1);
  return (
    <View style={styles.summary}>
      <View
        style={styles.big}
        accessible
        accessibilityLabel={t('reviews.ratingA11y', { average, count: summary.count })}
      >
        <AppText variant="display" tone="text">
          {average}
        </AppText>
        <Stars value={summary.average} size={14} />
        <AppText variant="small" tone="muted">
          {t('reviews.count', { count: summary.count })}
        </AppText>
      </View>
      <View style={styles.bars}>
        {summary.bars.map((n, i) => {
          const stars = MAX_STARS - i;
          return (
            <View
              key={stars}
              style={styles.bar}
              accessible
              accessibilityLabel={t('reviews.barA11y', { stars: t('reviews.stars', { count: stars }), count: n })}
            >
              <AppText variant="small" tone="muted" style={styles.barLabel}>
                {stars}
              </AppText>
              <View style={[styles.track, { backgroundColor: colors.border }]}>
                <View
                  style={[
                    styles.fill,
                    { backgroundColor: colors.highlight, width: `${summary.count ? (n / summary.count) * 100 : 0}%` },
                  ]}
                />
              </View>
              <AppText variant="small" tone="muted" style={styles.barCount}>
                {n}
              </AppText>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** One review: its stars and month, the visitor's first name, whether it was booked here, the words, the reply. */
export function ReviewItem({ review, hostName }: { review: PackReview; hostName: string | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const name = review.name || t('reviews.aVisitor');
  const replyTitle = hostName ? t('reviews.replyFrom', { name: hostName }) : t('reviews.replyFromHost');
  // Read out as one: the stars are drawn, so their number is said in words.
  const spoken = [
    name,
    t('reviews.stars', { count: review.stars }),
    monthWords(review.at),
    review.booked ? t('reviews.booked') : null,
    review.text,
    review.reply ? `${replyTitle}: ${review.reply}` : null,
  ]
    .filter(Boolean)
    .join('. ');
  return (
    <View style={styles.item} accessible accessibilityLabel={spoken}>
      <View style={styles.itemTop}>
        <Stars value={review.stars} size={14} />
        <AppText variant="small" tone="muted">
          {monthWords(review.at)}
        </AppText>
      </View>
      <View style={styles.who}>
        <AppText variant="strong" tone="text">
          {name}
        </AppText>
        {review.booked && (
          <AppText variant="small" tone="highlight">
            {t('reviews.booked')}
          </AppText>
        )}
      </View>
      {review.text && <AppText>{review.text}</AppText>}
      {review.reply && (
        <View style={[styles.reply, { borderStartColor: colors.highlight }]}>
          <AppText variant="small" tone="highlight">
            {replyTitle}
          </AppText>
          <AppText variant="small" tone="body">
            {review.reply}
          </AppText>
        </View>
      )}
    </View>
  );
}

/** What this phone saved of the visitor's reviews, read again whenever the screen comes back (no call to the API). */
export function useSavedReviews(): MyReviewsView | null {
  const accountId = useAccountId();
  const [view, setView] = useState<MyReviewsView | null>(() => (accountId ? savedReviews(accountId) : null));
  useFocusEffect(
    useCallback(() => {
      setView(accountId ? savedReviews(accountId) : null);
    }, [accountId]),
  );
  return view;
}

/**
 * The Reviews section of a listing's page (TR1): its numbers from the third review (Q124), its newest reviews, "Show
 * all", who can review it (Q122), and for a restaurant, place to stay or transport "Write a review" (a guest signs in
 * first) or "Change your review". A listing that can be booked is reviewed from the visitor's checked-in booking (My
 * reviews, the booking's page); its button shows here too when this phone knows such a booking. Nothing for Petra
 * City's own records, which are never reviewed.
 */
export function ListingReviews({
  type,
  id,
  record,
  hostName,
}: {
  type: ListingType;
  id: string;
  record: ContentRecord;
  hostName: string | null;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { state } = useAccount();
  const reviews = useListingReviews(type, id);
  const saved = useSavedReviews();
  const rule = reviewRuleOf(type, record);
  if (!rule || reviews === undefined) return null;
  const count = reviews?.count ?? 0;
  const shown = (reviews?.reviews ?? []).slice(0, PAGE_REVIEWS);
  const mine = saved?.reviews.find((r) => r.listing_type === type && r.listing_id === id && r.booking_id === null);
  const waiting = saved?.waiting.find((w) => w.listing_type === type && w.listing_id === id);
  const write = (params: { booking?: string; review?: string }) =>
    state.status === 'signed_in'
      ? router.push({ pathname: '/write-review', params: { type, listing: id, ...params } })
      : router.push('/sign-in');

  return (
    <View style={styles.section}>
      <AppText variant="eyebrow" tone="highlight">
        {t('reviews.title')}
      </AppText>
      <Card style={styles.card}>
        {reviews && ratingShown(count) && <RatingSummary summary={reviews} />}
        {shown.length === 0 ? (
          <AppText tone="muted">{t('reviews.none')}</AppText>
        ) : (
          shown.map((review, i) => (
            <View
              key={review.id}
              style={i > 0 || ratingShown(count) ? [styles.divided, { borderTopColor: colors.border }] : undefined}
            >
              <ReviewItem review={review} hostName={hostName} />
            </View>
          ))
        )}
        {count > shown.length && (
          <Button
            kind="outline"
            label={t('reviews.showAll', { count })}
            onPress={() => router.push({ pathname: '/reviews', params: { type, id } })}
          />
        )}
      </Card>
      <AppText variant="small" tone="muted">
        {rule === 'booking' ? t('reviews.ruleBooking') : t('reviews.ruleOnce')}
      </AppText>
      {rule === 'once' && (
        <Button
          kind="outline"
          label={mine ? t('reviews.change') : t('reviews.write')}
          onPress={() => write(mine ? { review: mine.id } : {})}
        />
      )}
      {rule === 'booking' && waiting && (
        <Button kind="outline" label={t('reviews.write')} onPress={() => write({ booking: waiting.booking_id })} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stars: { flexDirection: 'row', gap: 2 },
  half: { position: 'absolute', top: 0, start: 0 },
  picker: { flexDirection: 'row', justifyContent: 'space-between' },
  pick: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  pressed: { opacity: 0.7 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space['1'] },
  summary: { flexDirection: 'row', alignItems: 'center', gap: space['5'] },
  big: { alignItems: 'center', gap: space['1'] },
  bars: { flex: 1, gap: space['1'] },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  barLabel: { width: 14, textAlign: 'center' },
  barCount: { minWidth: 22, textAlign: 'right' },
  track: { flex: 1, height: 6, borderRadius: radius.full, overflow: 'hidden' },
  fill: { height: 6, borderRadius: radius.full },
  item: { gap: space['1'] },
  itemTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space['3'] },
  reply: { marginTop: space['2'], paddingStart: space['3'], borderStartWidth: 2, gap: space['1'] },
  section: { marginTop: space['6'], gap: space['3'] },
  card: { gap: space['4'] },
  divided: { paddingTop: space['4'], borderTopWidth: StyleSheet.hairlineWidth },
  who: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space['2'] },
});
