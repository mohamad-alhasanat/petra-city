// "How booking works" on a bookable listing's page (C1, Mohamad 2026-11-10; the canvas's "A listing · how booking
// works"): when it starts (its start times, or any time in its opening hours), how late it can be booked, how many can
// come in one booking, who confirms (the provider within 24 hours, or at once, Q106), the refund rule (Provider
// Agreement, Q79) and the meeting point. Offline, from the listing's published copy. Nothing when the listing has no
// booking rules. Booking itself comes with C2.
import { Clock, Hourglass, MapPin, RotateCcw, ShieldCheck, Users } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { bookingRulesOf, cancellationOf, priceCountOf, radius, space, versionsOf } from '@petra-city/shared';
import { en } from '../content/text';
import { useTheme } from '../theme';
import { AppText, Card } from './index';

export interface FactLine {
  readonly icon: LucideIcon;
  readonly title: string;
  readonly hint?: string | null;
}

/** "10:00", "10:00 or 18:30", "10:00, 14:00 or 18:30". */
function timesInWords(times: readonly string[], or: string): string {
  if (times.length <= 1) return times.join('');
  return `${times.slice(0, -1).join(', ')} ${or} ${times[times.length - 1]}`;
}

/**
 * `title`: the card's heading (the listing page's "Know before you go", Stage F1). `refund` and `meeting`: false where
 * the page shows them in their own sections (the cancellation card, the meeting point with Go). `extra`: more lines at the
 * end (who cannot join). `lead`: lines before how booking works (a tour's answers, Stage F3).
 */
export function BookingFacts({
  record,
  title,
  refund = true,
  meeting: withMeeting = true,
  extra = [],
  lead = [],
}: {
  record: Readonly<Record<string, unknown>>;
  title?: string;
  refund?: boolean;
  meeting?: boolean;
  extra?: readonly FactLine[];
  lead?: readonly FactLine[];
}) {
  const { t } = useTranslation();
  const rules = bookingRulesOf(record);
  if (!rules) return null;
  const meeting = withMeeting ? en(rules.meeting_point) : '';
  // With several versions (Stage F5), each one's start times and limits are on its card under Versions.
  const versions = versionsOf(record);
  const several = versions.length > 1;
  const group = !several && priceCountOf(versions[0]?.price_unit ?? null) === 'group' ? versions[0]?.group_size : null;
  const lines: FactLine[] = [
    ...lead,
    rules.timing === 'start_times'
      ? rules.start_times.length > 0 && !several
        ? {
            icon: Clock,
            title: t('record.booking.startsAt', { times: timesInWords(rules.start_times, t('record.booking.or')) }),
            hint: t('record.booking.startsHint'),
          }
        : null
      : { icon: Clock, title: t('record.booking.openingHours') },
    ...(rules.book_until_hours !== null
      ? [{ icon: Hourglass, title: t('record.booking.until', { count: rules.book_until_hours }) }]
      : []),
    ...(several
      ? []
      : group
        ? [{ icon: Users, title: t('record.booking.group', { count: group }) }]
        : rules.max_guests !== null
          ? [{ icon: Users, title: t('record.booking.guests', { count: rules.max_guests }) }]
          : []),
    rules.instant_confirm
      ? { icon: ShieldCheck, title: t('record.booking.instant') }
      : { icon: ShieldCheck, title: t('record.booking.provider'), hint: t('record.booking.providerHint') },
    ...(refund
      ? [
          cancellationOf(record) === 'non_refundable'
            ? { icon: RotateCcw, title: t('pages.nonRefundable'), hint: t('pages.nonRefundableHint') }
            : { icon: RotateCcw, title: t('record.booking.refund'), hint: t('record.booking.refundHint') },
        ]
      : []),
    ...(meeting !== '' ? [{ icon: MapPin, title: t('record.booking.meeting', { place: meeting }) }] : []),
    ...extra,
  ].filter((line): line is FactLine => line !== null);
  return <FactCard title={title ?? t('record.booking.title')} lines={lines} />;
}

/** A card of facts, each with its round icon: "How booking works", "Know before you go". */
export function FactCard({ title, lines }: { title: string; lines: readonly FactLine[] }) {
  const { colors } = useTheme();
  if (lines.length === 0) return null;
  return (
    <Card style={styles.card}>
      <AppText variant="eyebrow" tone="highlight">
        {title}
      </AppText>
      {lines.map((line) => {
        const Icon = line.icon;
        return (
          <View key={line.title} style={styles.line}>
            <View style={[styles.icon, { backgroundColor: colors.bg }]}>
              <Icon color={colors.highlight} size={18} strokeWidth={2} />
            </View>
            <View style={styles.text}>
              <AppText tone="text">{line.title}</AppText>
              {line.hint ? (
                <AppText variant="small" tone="muted">
                  {line.hint}
                </AppText>
              ) : null}
            </View>
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: space['4'], gap: space['4'] },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: space['3'] },
  icon: {
    width: space['8'],
    height: space['8'],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: space['1'] / 2, paddingTop: space['1'] },
});
