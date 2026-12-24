// Provider Mode → Bookings, the parts (C2.2, Mohamad 2026-11-10; the canvas's P7–P8): a booking's status as its
// provider reads it, its card in the list (at most four things: the status with the reply-by time or the code; the
// listing; when, how many (in the price unit, Q147 A: "2 × Per Family") and who; what the provider earns), with Decline
// and Confirm while it waits, and a line of the booking's details.
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space, touchTargetMin } from '@petra-city/shared';
import type { ProviderBookingView } from '@petra-city/shared';
import { AccountApiError } from '../account/api';
import { formText } from '../account/errors';
import { Chip } from '../provider/cards';
import { useTheme } from '../theme';
import { AppText, Button, Card } from '../ui';
import { jod, momentWords, rideRouteWords, useCountWords, bookingWhen } from './parts';
import type { ProviderStatus } from './providerRules';
import { providerStatus } from './providerRules';

const LOOK: Record<ProviderStatus, 'gold' | 'line' | 'ember'> = {
  waiting: 'ember',
  confirmed: 'gold',
  checked_in: 'gold',
  not_checked_in: 'line',
  declined: 'line',
  missed: 'line',
  cancelled_visitor: 'line',
  cancelled_provider: 'line',
  cancelled_petra_city: 'line',
  cancelled_minimum: 'line',
  no_show: 'line',
};

/** Where a booking stands, as its provider reads it. */
export function ProviderStatusChip({ booking, now }: { booking: ProviderBookingView; now: Date }) {
  const { t } = useTranslation();
  const status = providerStatus(booking, now);
  return <Chip label={t(`providerBookings.status.${status}`)} look={LOOK[status]} />;
}

/** A refusal about a booking, in words: one that changed meanwhile (the visitor cancelled it) says so. */
export function bookingErrorText(t: TFunction, error: unknown): string | null {
  if (error instanceof AccountApiError && error.code === 'not_allowed_now') return t('providerBookings.changed');
  return formText(t, error, ['reason']);
}

/** "Tue 10 Nov · 18:30 · Sara M." (the visitor once their account is deleted: left out). */
export const whenWho = (t: TFunction, b: ProviderBookingView): string =>
  [bookingWhen(t, b), b.visitor].filter(Boolean).join(' · ');

/** A booking in the provider's list; Decline and Confirm while it waits for their answer. */
export function ProviderBookingCard({
  booking,
  now,
  onPress,
  onConfirm,
  onDecline,
  busy = false,
}: {
  booking: ProviderBookingView;
  now: Date;
  onPress: () => void;
  onConfirm?: () => void;
  onDecline?: () => void;
  busy?: boolean;
}) {
  const { t } = useTranslation();
  const count = useCountWords();
  const status = providerStatus(booking, now);
  const waiting = status === 'waiting';
  const guestsWho = [count(booking), booking.visitor].filter(Boolean).join(' · ');
  const refunded = booking.money?.state === 'refunded' || booking.money?.state === 'refund_due';
  // A ride's route (Stage H2): which of the driver's routes it is.
  const route = rideRouteWords(t, booking.trip);
  return (
    <Card
      onPress={onPress}
      label={[booking.listing_name, route, bookingWhen(t, booking), guestsWho, t(`providerBookings.status.${status}`)]
        .filter(Boolean)
        .join(', ')}
      style={styles.card}
    >
      <View style={styles.top}>
        <ProviderStatusChip booking={booking} now={now} />
        <AppText variant="small" tone={waiting ? 'text' : 'highlight'} style={styles.topText}>
          {waiting && booking.reply_by
            ? t('providerBookings.replyBy', { date: momentWords(booking.reply_by) })
            : booking.code.replace(/-/g, '\u2011')}
        </AppText>
      </View>
      <AppText variant="title" tone="text" numberOfLines={2}>
        {booking.listing_name}
      </AppText>
      {route && <AppText tone="text">{route}</AppText>}
      <View style={styles.middle}>
        <View style={styles.grow}>
          <AppText tone="body">{bookingWhen(t, booking)}</AppText>
          <AppText tone="muted">{guestsWho}</AppText>
        </View>
        <View style={styles.earn}>
          {/* Refunded to the visitor: nothing is paid out (C4). */}
          <AppText variant="small" tone="muted">
            {refunded ? t(`money.short.${booking.money?.state ?? 'refunded'}`) : t('providerBookings.youEarn')}
          </AppText>
          <AppText variant="strong" tone={refunded ? 'muted' : 'highlight'}>
            {jod(refunded ? 0 : booking.provider_fils)}
          </AppText>
        </View>
      </View>
      {waiting && onConfirm && onDecline && (
        <View style={styles.actions}>
          <View style={styles.half}>
            <Button kind="outline" label={t('providerBookings.decline')} onPress={onDecline} disabled={busy} />
          </View>
          <View style={styles.half}>
            <Button
              kind="secondary"
              label={busy ? t('common.wait') : t('providerBookings.confirm')}
              onPress={onConfirm}
              disabled={busy}
            />
          </View>
        </View>
      )}
    </Card>
  );
}

/** One line of a booking's details: a label and its value. */
export function DetailLine({ label, value, first = false }: { label: string; value: string; first?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.line, !first && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
      <AppText tone="muted" style={styles.lineLabel}>
        {label}
      </AppText>
      <AppText tone="text" style={styles.lineValue}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space['3'] },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space['3'] },
  topText: { flexShrink: 1, textAlign: 'right' },
  middle: { flexDirection: 'row', alignItems: 'flex-end', gap: space['3'] },
  grow: { flex: 1, gap: space['1'] },
  earn: { alignItems: 'flex-end' },
  actions: { flexDirection: 'row', gap: space['2'] },
  half: { flex: 1 },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space['3'],
    minHeight: touchTargetMin + space['1'],
    paddingVertical: space['2'],
  },
  // A long label wraps; a short value ("60 JOD") stays on one line, a long one wraps in its share.
  lineLabel: { flex: 1 },
  lineValue: { flexShrink: 0, maxWidth: '65%', textAlign: 'right' },
});
