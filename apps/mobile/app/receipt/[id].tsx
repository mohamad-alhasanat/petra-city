// A receipt (Part 6, Q103; the canvas's "6 · The receipt (also by email)"): for the visitor's payment, or for a refund
// (its own number, naming the payment's). The word "Receipt" (no sales tax for now), its number and day; SIQ as the
// Terms of Use name it; the booking (code, listing, provider, day and time); the price times how many and the total;
// how it was paid; who provides the service and the refund rule. Read from the booking this phone saved, so it shows
// without signal too. The same receipt is emailed.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { RECEIPT_ISSUER, RECEIPT_ISSUER_EMAIL, space, touchTargetMin } from '@petra-city/shared';
import { formText } from '../../src/account/errors';
import { dayWords, jod, useCountWords, bookingWhen } from '../../src/bookings/parts';
import { useBooking } from '../../src/bookings/store';
import { unitLabel, useOptionLabels } from '../../src/content/options';
import { useTheme } from '../../src/theme';
import { AppText, Card, Notice, Screen } from '../../src/ui';

export default function Receipt() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { id, receipt } = useLocalSearchParams<{ id: string; receipt: string }>();
  const { data: booking, error } = useBooking(id);
  const labels = useOptionLabels();
  const count = useCountWords();

  if (!booking) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('receipt.title') }} />
        {error !== null ? (
          <Notice kind="attention">
            <AppText tone="onAttention">{formText(t, error)}</AppText>
          </Notice>
        ) : (
          <ActivityIndicator color={colors.highlight} style={styles.loading} />
        )}
      </Screen>
    );
  }

  const payments = booking.payments ?? [];
  const payment = payments.find((p) => p.receipt === receipt);
  if (!payment) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('receipt.title') }} />
        <AppText tone="muted">{t('receipt.missing')}</AppText>
      </Screen>
    );
  }

  const refund = payment.kind === 'refund';
  const unit = booking.price_unit;
  // The price times how many (Q147 A); per hour, the price for the listing's length.
  const priceLine =
    unit && unit !== 'hour'
      ? t('receipt.priceTimes', {
          count: booking.guests,
          price: jod(booking.price_fils),
          unit: unitLabel(t, labels, unit),
        })
      : unit
        ? t('receipt.pricePer', {
            price: jod(booking.price_fils),
            unit: unitLabel(t, labels, unit),
            count: count(booking),
          })
        : count(booking);
  const when = payment.done_at ?? payment.created_at;

  return (
    <Screen>
      <Stack.Screen options={{ title: refund ? t('receipt.refundTitle') : t('receipt.title') }} />
      <Card style={styles.card}>
        <AppText variant="eyebrow" tone="highlight">
          {refund ? t('receipt.refundTitle') : t('receipt.title')}
        </AppText>
        <AppText variant="display" tone="text">
          {t('receipt.number', { receipt: payment.receipt })}
        </AppText>
        <AppText tone="muted">
          {refund
            ? t('receipt.refundedOn', { date: dayWords(when), receipt: payment.refund_of_receipt ?? '' })
            : t('receipt.paidOn', { date: dayWords(when) })}
        </AppText>
        <AppText variant="small" tone="muted" style={styles.issuer}>
          {`${RECEIPT_ISSUER} · ${RECEIPT_ISSUER_EMAIL}`}
        </AppText>

        <View style={[styles.lines, { borderTopColor: colors.border }]}>
          <Line label={t('receipt.booking')} value={booking.code} first />
          <Line label={t('receipt.listing')} value={booking.listing_name} />
          {booking.provider_name && <Line label={t('receipt.provider')} value={booking.provider_name} />}
          <Line label={t('receipt.when')} value={bookingWhen(t, booking)} />
          {!refund && <Line label={priceLine} value={jod(booking.total_fils)} />}
        </View>

        <View style={[styles.total, { borderTopColor: colors.border }]}>
          <AppText variant="strong" tone="text">
            {refund ? t('receipt.refunded') : t('receipt.totalPaid')}
          </AppText>
          <AppText variant="title" tone="highlight">
            {jod(payment.amount_fils)}
          </AppText>
        </View>
        {payment.method && (
          <Line label={refund ? t('receipt.backTo') : t('receipt.paidBy')} value={payment.method} first />
        )}

        <AppText variant="small" tone="muted" style={styles.gapTop}>
          {booking.provider_name
            ? t('receipt.serviceBy', { provider: booking.provider_name })
            : t('receipt.serviceByProvider')}{' '}
          {t('receipt.rule')}
        </AppText>
        {payment.sandbox && (
          <AppText variant="small" tone="highlight" style={styles.gapTop}>
            {t('receipt.sandbox')}
          </AppText>
        )}
      </Card>
      <AppText variant="small" tone="muted" style={styles.kept}>
        {t('receipt.kept')}
      </AppText>
    </Screen>
  );
}

function Line({ label, value, first = false }: { label: string; value: string; first?: boolean }) {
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
  loading: { marginTop: space['8'] },
  card: { gap: space['1'] },
  issuer: { marginTop: space['3'] },
  lines: { marginTop: space['4'], borderTopWidth: StyleSheet.hairlineWidth },
  total: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space['3'],
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: space['3'],
    marginTop: space['1'],
  },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space['3'],
    minHeight: touchTargetMin,
    paddingVertical: space['2'],
  },
  lineLabel: { flexShrink: 1 },
  lineValue: { flexShrink: 1, textAlign: 'right' },
  gapTop: { marginTop: space['3'] },
  kept: { marginTop: space['3'], textAlign: 'center' },
});
