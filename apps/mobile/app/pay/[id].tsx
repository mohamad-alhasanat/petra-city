// Paying for a booking (Part 6, Mohamad approved 2026-11-17; the canvas's "3 · The payment page (sandbox)", "4 · Paid:
// the booking and its code" and "8 · The payment did not go through"). The payment page (the sandbox's, for now: Q102)
// opens in the phone's browser; its "Back to Petra City" comes back here (petracity://pay/<booking>), and this screen
// also looks again whenever the app comes back to the front, and every few seconds while a page is open. Paid: the
// booking code, the payment and its receipt. Not paid: nothing was charged; while the places are kept (15 minutes from
// booking, Q152 A), "Try again" opens a new page; "Back to the listing" gives the places back at once.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ReceiptText } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, AppState, Linking, StyleSheet, View } from 'react-native';
import { lastCharge, paidCharge, radius, space, touchTargetMin } from '@petra-city/shared';
import type { BookingView, PayStartView } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { formText } from '../../src/account/errors';
import {
  StatusChip,
  bookingWhen,
  dayMonth,
  jod,
  momentWords,
  rideRouteWords,
  useCountWords,
} from '../../src/bookings/parts';
import { saveBooking, useAccountId, useBooking } from '../../src/bookings/store';
import { apiUrl } from '../../src/config';
import { fontFamily, useTheme } from '../../src/theme';
import { AppText, Button, Card, Notice, Screen } from '../../src/ui';
import { Problem } from '../../src/ui/form';
import { QrCode } from '../../src/ui/qr';
import { Row, RowGroup } from '../../src/ui/rows';

/** How often the screen looks again while a payment page is open. */
const LOOK_AGAIN_MS = 4000;

export default function Pay() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { id, start } = useLocalSearchParams<{ id: string; start?: string }>();
  const { authed } = useAccount();
  const accountId = useAccountId();
  const count = useCountWords();
  const { data: booking, setData, error, reload } = useBooking(id);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<unknown>(null);
  const [leaving, setLeaving] = useState(false);
  const started = useRef(false);

  // Back from the browser: look again.
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void reload();
    });
    return () => listener.remove();
  }, [reload]);

  const payments = booking?.payments ?? [];
  const charge = lastCharge(payments);
  const paying = booking?.status === 'paying';
  const pageOpen = paying && charge?.status === 'pending';

  // While a payment page is open, look again every few seconds.
  useEffect(() => {
    if (!pageOpen) return;
    const timer = setInterval(() => void reload(), LOOK_AGAIN_MS);
    return () => clearInterval(timer);
  }, [pageOpen, reload]);

  const openPage = useCallback(async () => {
    setOpening(true);
    setOpenError(null);
    try {
      const page = await authed<PayStartView>(`/account/bookings/${id}/pay`, { method: 'POST', body: {} });
      // The sandbox's page is the API's own: its address is given from the API's.
      await Linking.openURL(page.url.startsWith('/') ? `${apiUrl}${page.url}` : page.url);
    } catch (e) {
      setOpenError(e);
    } finally {
      setOpening(false);
      void reload();
    }
  }, [authed, id, reload]);

  // Straight from "Pay": the payment page opens at once.
  useEffect(() => {
    if (start === '1' && paying && !started.current) {
      started.current = true;
      void openPage();
    }
  }, [start, paying, openPage]);

  /** Leaves the booking being paid: its places go back at once, nothing is charged; back to the listing. */
  async function leave(b: BookingView) {
    setLeaving(true);
    try {
      const left = await authed<BookingView>(`/account/bookings/${b.id}/cancel`, { method: 'POST', body: {} });
      if (accountId) saveBooking(accountId, left);
      setData(left);
    } catch {
      // Not reached: its 15 minutes give the places back anyway.
    } finally {
      setLeaving(false);
    }
    backToListing(b);
  }

  function backToListing(b: BookingView) {
    if (router.canGoBack()) router.back();
    else if (b.listing_id) router.replace({ pathname: '/experience/[id]', params: { id: b.listing_id } });
    else router.replace('/');
  }

  if (!booking) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('pay.title') }} />
        {error !== null ? (
          <>
            <Notice kind="attention">
              <AppText tone="onAttention">{formText(t, error)}</AppText>
            </Notice>
            <View style={styles.section}>
              <Button kind="secondary" label={t('provider.retry')} onPress={() => void reload()} />
            </View>
          </>
        ) : (
          <ActivityIndicator color={colors.highlight} style={styles.loading} />
        )}
      </Screen>
    );
  }

  const paid = paidCharge(payments);
  // A ride (Stage H2): its route, and the car kept rather than places.
  const route = rideRouteWords(t, booking.trip);
  // Seats on a shared departure (Stage H3) are kept, not the car.
  const seats = booking.trip?.ride?.kind === 'seat';
  const keptKey = booking.stay
    ? 'stays.keptUntil'
    : seats
      ? 'pay.seatsKeptUntil'
      : route
        ? 'pay.rideKeptUntil'
        : 'pay.keptUntil';
  const bookTitle = route ? t('pages.ride.bookRide') : t('bookings.book');
  const summary = (
    <Card style={styles.summary}>
      <AppText variant="title" tone="text">
        {booking.listing_name}
      </AppText>
      {route && <AppText tone="body">{route}</AppText>}
      <AppText tone="muted">{`${bookingWhen(t, booking)} · ${count(booking)}`}</AppText>
      <View style={styles.totalRow}>
        <AppText tone="muted">{t('bookings.totalLabel')}</AppText>
        <AppText variant="title" tone="highlight">
          {jod(booking.total_fils)}
        </AppText>
      </View>
    </Card>
  );

  // Paid, and the booking stands: its code (canvas 4). Cancelled since: the booking's own screen says how.
  const stands = booking.status === 'waiting' || booking.status === 'confirmed' || booking.status === 'checked_in';
  if (paid && stands) {
    return (
      <Screen footer={<Button label={t('pay.myBookings')} onPress={() => router.replace('/my-bookings')} />}>
        <Stack.Screen options={{ title: t('bookings.title') }} />
        <StatusChip booking={booking} />
        <AppText variant="display" tone="text" style={styles.name}>
          {booking.listing_name}
        </AppText>
        {route && <AppText tone="body">{route}</AppText>}
        <AppText tone="muted">
          {booking.status === 'waiting' ? t('pay.paidWaitingText') : t('pay.paidConfirmedText')}
        </AppText>
        {/* What was booked: its day and time, or a stay's dates (F9), and who's coming. */}
        <AppText tone="body" style={styles.gapTop}>{`${bookingWhen(t, booking)} · ${count(booking)}`}</AppText>
        {stands && (
          <Card style={[styles.codeCard, { borderColor: colors.highlight }]}>
            <AppText variant="eyebrow" tone="highlight">
              {t('bookings.codeTitle')}
            </AppText>
            <AppText variant="display" tone="highlight" style={styles.code}>
              {booking.code}
            </AppText>
            <QrCode value={booking.code} size={150} label={t('bookings.qr', { code: booking.code })} />
          </Card>
        )}
        <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
          {t('payment.title')}
        </AppText>
        <Card style={styles.lines}>
          <Line
            label={t('payment.paidOn', { date: dayMonth(paid.done_at ?? paid.created_at) })}
            value={jod(paid.amount_fils)}
            first
          />
          {paid.method && <Line label={t('payment.how')} value={paid.method} />}
        </Card>
        <RowGroup style={styles.gapTop}>
          <Row
            icon={ReceiptText}
            title={t('payment.view')}
            hint={paid.receipt ? t('payment.receipt', { receipt: paid.receipt }) : null}
            onPress={() => {
              if (paid.receipt) {
                router.push({ pathname: '/receipt/[id]', params: { id: booking.id, receipt: paid.receipt } });
              }
            }}
          />
        </RowGroup>
      </Screen>
    );
  }

  // Not paid in time, or left (nothing was charged).
  if (booking.status === 'unpaid') {
    return (
      <Screen footer={<Button label={t('pay.backToListing')} onPress={() => backToListing(booking)} />}>
        <Stack.Screen options={{ title: bookTitle }} />
        <AppText variant="display" tone="text" style={styles.name}>
          {t('pay.lapsedTitle')}
        </AppText>
        <AppText tone="body">
          {t(
            booking.stay
              ? 'stays.lapsedText'
              : seats
                ? 'pay.seatsLapsedText'
                : route
                  ? 'pay.rideLapsedText'
                  : 'pay.lapsedText',
          )}
        </AppText>
        {summary}
      </Screen>
    );
  }

  // Ended some other way meanwhile (the provider, or Petra City): the booking's own screen says how.
  if (!paying) {
    return (
      <Screen
        footer={
          <Button
            label={t('pay.seeBooking')}
            onPress={() => router.replace({ pathname: '/booking/[id]', params: { id: booking.id } })}
          />
        }
      >
        <Stack.Screen options={{ title: t('bookings.title') }} />
        <StatusChip booking={booking} />
        <AppText variant="display" tone="text" style={styles.name}>
          {booking.listing_name}
        </AppText>
      </Screen>
    );
  }

  // Waiting for the payment: the page is open, it did not go through, or it was left.
  const ended = charge?.status === 'failed' || charge?.status === 'cancelled';
  const until = booking.pay_by ? momentWords(booking.pay_by) : '';
  return (
    <Screen
      footer={
        <View style={styles.footer}>
          <Problem text={openError !== null ? formText(t, openError) : null} />
          <Button
            label={opening ? t('pay.opening') : ended ? t('pay.tryAgain') : t('pay.openAgain')}
            onPress={() => void openPage()}
            disabled={opening || leaving}
          />
          <Button
            kind="outline"
            label={leaving ? t('common.wait') : t('pay.backToListing')}
            onPress={() => void leave(booking)}
            disabled={opening || leaving}
          />
        </View>
      }
    >
      <Stack.Screen options={{ title: bookTitle }} />
      <View style={[styles.sandbox, { backgroundColor: colors.attention }]}>
        <AppText variant="small" style={[styles.sandboxText, { color: colors.onAttention }]}>
          {t('pay.sandbox')}
        </AppText>
      </View>
      <AppText variant="display" tone="text" style={styles.name}>
        {ended
          ? charge?.status === 'failed'
            ? t('pay.failedTitle')
            : t('pay.cancelledTitle')
          : opening && !charge
            ? t('pay.opening')
            : t('pay.openTitle')}
      </AppText>
      <AppText tone="body">
        {ended ? `${t('pay.nothingCharged')} ${t(keptKey, { time: until })}` : t('pay.openText')}
      </AppText>
      {!ended && (
        <AppText tone="muted" style={styles.gapTop}>
          {t(keptKey, { time: until })}
        </AppText>
      )}
      {summary}
      {pageOpen && <ActivityIndicator color={colors.highlight} style={styles.section} />}
    </Screen>
  );
}

/** A label and its value, on one line of a card. */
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
  heading: { marginTop: space['6'], marginBottom: space['3'] },
  lines: { paddingVertical: 0 },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space['3'],
    minHeight: touchTargetMin + space['1'],
    paddingVertical: space['2'],
  },
  lineLabel: { flexShrink: 1 },
  lineValue: { flexShrink: 1, textAlign: 'right' },
  section: { marginTop: space['6'] },
  gapTop: { marginTop: space['3'] },
  name: { marginTop: space['3'], marginBottom: space['2'] },
  summary: { marginTop: space['5'], gap: space['1'] },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: space['3'],
  },
  codeCard: { marginTop: space['5'], alignItems: 'center', gap: space['3'], paddingVertical: space['5'] },
  code: { letterSpacing: 4 },
  footer: { gap: space['2'] },
  sandbox: {
    alignSelf: 'flex-start',
    borderRadius: radius.full,
    paddingHorizontal: space['3'],
    paddingVertical: space['1'],
    marginTop: space['2'],
  },
  sandboxText: { fontFamily: fontFamily.uiSemiBold },
});
