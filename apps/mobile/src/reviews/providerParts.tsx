// The parts of the provider's reviews (D2, Mohamad 2026-11-11; Q126–Q128; the canvas's P11, P11A and P11B): one review
// as the provider reads it (its stars and month, the visitor's first name and the listing, "Booked through Petra City",
// the words, "Changed after your reply", the reply, "Reported"), with Reply publicly or Change my reply, and Report;
// the same review in short on Reply and Report; the line under Account's Reviews row.
import type { TFunction } from 'i18next';
import { Flag } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { PETRA_TIME_ZONE, radius, space, touchTargetMin } from '@petra-city/shared';
import type { ProviderReviewView, ProviderReviewsView } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText, Button, Card } from '../ui';
import { Stars, monthWords } from './parts';

/** "11 Nov" for a moment, in Petra. */
const dayWords = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: PETRA_TIME_ZONE });

/** The line under Account's Reviews row: none yet, how many wait for a reply, or the average and how many. */
export function reviewsRowHint(t: TFunction, view: ProviderReviewsView | null): string | null {
  if (!view) return null;
  if (view.count === 0) return t('providerReviews.rowNone');
  if (view.not_replied > 0) return t('providerReviews.rowWaiting', { count: view.not_replied });
  return t('providerReviews.rowAll', { average: view.average.toFixed(1), count: view.count });
}

/**
 * Whether the provider may report the review now (D3, Q130): one never reported, or one Petra City kept once the
 * visitor has changed it. An older server does not say: then a review never reported.
 */
export const mayReport = (review: ProviderReviewView): boolean =>
  (review.can_report as boolean | undefined) ?? review.reported_at === null;

/**
 * Where a report stands, in a line: waiting for Petra City, or kept by Petra City (Q130). Nothing for a review never
 * reported, or one the visitor changed after it was kept (it can be reported again).
 */
export function reportLine(t: TFunction, review: ProviderReviewView): string | null {
  if (review.reported_at === null || mayReport(review)) return null;
  return review.report_kept_at
    ? t('providerReviews.kept')
    : t('providerReviews.reported', { date: dayWords(review.reported_at) });
}

/** A text button for a quieter action (Report, Remove my reply), as large as any other target. */
export function QuietButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={({ pressed }) => [styles.quiet, pressed && { backgroundColor: colors.surface }]}
    >
      <AppText variant="strong" tone={disabled ? 'muted' : 'highlight'}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** The stars, said in words (the drawing is decorative), and the month. */
function StarsAndMonth({ review }: { review: ProviderReviewView }) {
  const { t } = useTranslation();
  const month = monthWords(review.created_at);
  return (
    <View style={styles.top} accessible accessibilityLabel={`${t('reviews.stars', { count: review.stars })}, ${month}`}>
      <Stars value={review.stars} size={16} />
      <AppText variant="small" tone="muted">
        {month}
      </AppText>
    </View>
  );
}

/** "Sara · Cooking Class" (the first name only, Q125; "A visitor" without one). */
function whoAndWhat(t: TFunction, review: ProviderReviewView): string {
  return [review.name || t('reviews.aVisitor'), review.listing_name].filter(Boolean).join(' · ');
}

/** The review in short, at the top of Reply and Report. */
export function ReviewQuote({ review }: { review: ProviderReviewView }) {
  const { t } = useTranslation();
  return (
    <Card style={styles.card}>
      <StarsAndMonth review={review} />
      <AppText variant="strong" tone="text">
        {whoAndWhat(t, review)}
      </AppText>
      {review.text ? <AppText>{review.text}</AppText> : <AppText tone="muted">{t('providerReviews.noWords')}</AppText>}
    </Card>
  );
}

/** One review in the provider's Reviews (P11), with what they can do about it. */
export function ProviderReviewCard({
  review,
  onReply,
  onReport,
}: {
  review: ProviderReviewView;
  onReply: () => void;
  onReport: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const report = reportLine(t, review);
  return (
    <Card style={styles.card}>
      <StarsAndMonth review={review} />
      <AppText variant="strong" tone="text">
        {whoAndWhat(t, review)}
      </AppText>
      {review.booked && (
        <AppText variant="small" tone="highlight">
          {t('reviews.booked')}
        </AppText>
      )}
      {review.text ? <AppText>{review.text}</AppText> : <AppText tone="muted">{t('providerReviews.noWords')}</AppText>}
      {review.changed_after_reply && (
        <AppText variant="small" tone="highlight">
          {t('providerReviews.changedAfter')}
        </AppText>
      )}
      {review.reply !== null && (
        <View style={[styles.reply, { backgroundColor: colors.bg, borderColor: colors.border }]}>
          <AppText variant="eyebrow" tone="muted">
            {t('providerReviews.yourReply')}
          </AppText>
          <AppText variant="small" tone="body">
            {review.reply}
          </AppText>
        </View>
      )}
      {report !== null && (
        <View style={styles.reported}>
          <Flag size={16} strokeWidth={2} color={colors.highlight} />
          <AppText variant="small" tone="highlight" style={styles.grow}>
            {report}
          </AppText>
        </View>
      )}
      <View style={styles.actions}>
        <View style={styles.grow}>
          <Button
            kind="outline"
            label={review.reply === null ? t('providerReviews.reply') : t('providerReviews.changeReply')}
            onPress={onReply}
          />
        </View>
        {mayReport(review) && <QuietButton label={t('providerReviews.report')} onPress={onReport} />}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space['2'] },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reply: {
    marginTop: space['1'],
    padding: space['3'],
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: space['1'],
  },
  reported: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space['3'], marginTop: space['1'] },
  grow: { flex: 1 },
  quiet: {
    minHeight: touchTargetMin,
    minWidth: touchTargetMin,
    paddingHorizontal: space['3'],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
