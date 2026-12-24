// A booking, as its visitor sees it (C2.1, Mohamad 2026-11-10; the canvas's "A booking"): where it stands, the booking
// code and its QR code to show on arrival (without signal too: the phone keeps it), the details (when, guests, meeting
// point, who hosts it, the total), "Email Petra City about this booking" (Q97: no messages), cancelling while it is
// ahead (the refund rule, Q79), and "Go to the meeting point" with Go (Q99). From C2.2: the provider's reason when they
// declined or cancelled it, and when the visitor was checked in. From D1: once checked in, "Write a review" (or the
// visitor's review of it, to change). From Part 6 (the canvas's "5 · The booking, paid" and "7 · Cancelled: the
// refund"): its Payment, with the receipt and any refund and its receipt; one still being paid goes to its payment.
// A ride with the new Driver (Stage H2, design board 16): its two points on the map, as booked (1A), each with "See it
// on the map", and "Go to the meeting point" in the phone's maps app (Q316 B).
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { CircleX, Mail, ReceiptText, Star } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, Linking, StyleSheet, View } from 'react-native';
import {
  FREE_CANCELLATION_HOURS,
  doneRefunds,
  fullRefundUntil,
  paidCharge,
  reviewRuleOf,
  space,
  touchTargetMin,
  transportOf,
} from '@petra-city/shared';
import { ContactCard } from '../../src/bookings/contacts';
import type { BookingView } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { formText } from '../../src/account/errors';
import {
  clockWords,
  dayMonth,
  isActive,
  jod,
  lineAmount,
  lineWords,
  momentWords,
  shortDay,
  StatusChip,
  bookingWhen,
  stayDatesWords,
  stayGuestsWords,
  stayRoomsWords,
  useCountWords,
} from '../../src/bookings/parts';
import { saveBooking, useAccountId, useBooking } from '../../src/bookings/store';
import { reportEmail } from '../../src/config';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord } from '../../src/content/db';
import { useMyReviews } from '../../src/reviews/store';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../../src/ui';
import { Problem } from '../../src/ui/form';
import { QrCode } from '../../src/ui/qr';
import { Row, RowGroup } from '../../src/ui/rows';
import { aboutWords } from '../../src/content/trips';
import { durationWords } from '../../src/ui/pages';
import { DepartureNote } from '../../src/bookings/departureParts';
import { PointsCard, openInMaps, pointScreen } from '../../src/ui/ride';
import type { PointShown } from '../../src/ui/ride';

export default function Booking() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { authed } = useAccount();
  const accountId = useAccountId();
  const count = useCountWords();
  const { data: booking, setData, offline, error, reload } = useBooking(id);
  // A transport trip's listing is a service (Stage F7), a stay's a place (Stage F9); every other booking's an experience.
  const type = booking?.trip ? 'amenities' : booking?.stay ? 'places' : 'activities';
  // Go walks to the listing's pin: only while the listing is in the guide on this phone.
  const listing = useQuery(
    (db) => (booking?.listing_id ? getRecord(db, type, booking.listing_id) : Promise.resolve(null)),
    [booking?.listing_id, type],
  );
  const [busy, setBusy] = useState(false);
  const [cancelError, setCancelError] = useState<unknown>(null);
  // Its review, once checked in (D1): the visitor's own, or the button to write one.
  const reviews = useMyReviews();

  if (!booking) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('bookings.title') }} />
        {error !== null ? (
          <>
            <Notice kind="attention">
              <AppText tone="onAttention">{formText(t, error)}</AppText>
            </Notice>
            <View style={layout.section}>
              <Button kind="secondary" label={t('provider.retry')} onPress={() => void reload()} />
            </View>
          </>
        ) : (
          <ActivityIndicator color={colors.highlight} style={styles.loading} />
        )}
      </Screen>
    );
  }

  const now = new Date();
  const active = isActive(booking, now);
  const review = reviews.data?.reviews.find((r) => r.booking_id === booking.id) ?? null;
  const canReview =
    booking.status === 'checked_in' &&
    review === null &&
    listing !== null &&
    listing !== undefined &&
    reviewRuleOf(type, listing) === 'booking';
  const writeReview = () =>
    router.push({
      pathname: '/write-review',
      params: review
        ? { type, listing: review.listing_id, review: review.id }
        : { type, listing: booking.listing_id ?? '', booking: booking.id },
    });
  // A transport trip (Stage F7, canvas board 9): its pickup and drop-off are words, so no Go; about how long it drives.
  const trip = booking.trip;
  // A ride with the new Driver (Stage H2): its points and route as booked, whatever the driver changed since (1A).
  const ride = trip?.ride ?? null;
  const meeting: PointShown | null = ride
    ? { words: ride.meeting.words, at: [ride.meeting.lng, ride.meeting.lat] }
    : null;
  const dropoff: PointShown | null = ride
    ? { words: ride.dropoff.words, at: [ride.dropoff.lng, ride.dropoff.lat] }
    : null;
  const routeLabel = trip && ride ? t('pages.trip.way', { from: trip.from, to: trip.to }) : '';
  const answers = trip && listing ? transportOf(listing) : null;
  const drive = answers?.drive_min ?? null;
  // Its own rule, as booked (Stage F5, Q156): a non-refundable booking never refunds the visitor's cancelling.
  // Until when it is free to cancel, as booked (a place to stay's up to 14 days before check-in, Stage F9).
  const freeUntil = booking.free_until ? new Date(booking.free_until) : fullRefundUntil(new Date(booking.starts_at));
  const refundFull = booking.cancellation !== 'non_refundable' && Date.now() <= freeUntil.getTime();
  // A place to stay (Stage F9, canvas board 5): its dates, times, rooms and guests.
  const stay = booking.stay;
  const lines = booking.lines ?? [];
  // Its payment and refunds (Part 6); none for bookings made before payments.
  const payments = booking.payments ?? [];
  const paid = paidCharge(payments);
  const refunds = doneRefunds(payments);
  const openReceipt = (receipt: string | null) => {
    if (receipt) router.push({ pathname: '/receipt/[id]', params: { id: booking.id, receipt } });
  };

  function email(b: BookingView) {
    if (!reportEmail) return;
    const subject = encodeURIComponent(t('bookings.emailSubject', { code: b.code }));
    const body = encodeURIComponent(
      t('bookings.emailBody', { code: b.code, name: b.listing_name, when: bookingWhen(t, b), count: count(b) }),
    );
    void Linking.openURL(`mailto:${reportEmail}?subject=${subject}&body=${body}`);
  }

  function confirmCancel(b: BookingView) {
    const none = b.cancellation === 'non_refundable' ? t('bookings.cancelNonRefundable') : t('bookings.cancelNone');
    Alert.alert(t('bookings.cancelTitle'), refundFull ? t('bookings.cancelFull') : none, [
      { text: t('bookings.cancelNo'), style: 'cancel' },
      { text: t('bookings.cancelYes'), style: 'destructive', onPress: () => void cancel(b) },
    ]);
  }

  async function cancel(b: BookingView) {
    setBusy(true);
    setCancelError(null);
    try {
      const updated = await authed<BookingView>(`/account/bookings/${b.id}/cancel`, { method: 'POST', body: {} });
      if (accountId) saveBooking(accountId, updated);
      setData(updated);
    } catch (e) {
      setCancelError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      footer={
        booking.status === 'paying' ? (
          <Button
            label={t('payment.finish')}
            onPress={() => router.push({ pathname: '/pay/[id]', params: { id: booking.id } })}
          />
        ) : active && meeting ? (
          <Button label={t('bookings.goMeeting')} onPress={() => void openInMaps(meeting, true)} />
        ) : active && listing && !trip ? (
          <View style={styles.footer}>
            <Button
              label={stay ? t('stays.goToPlace') : t('bookings.goMeeting')}
              onPress={() =>
                router.push({
                  pathname: '/go',
                  params: { kind: stay ? 'places' : 'activities', id: booking.listing_id ?? '' },
                })
              }
            />
            <AppText variant="small" tone="muted" style={styles.center}>
              {t('bookings.goHint')}
            </AppText>
          </View>
        ) : canReview ? (
          <Button label={t('reviews.write')} onPress={writeReview} />
        ) : undefined
      }
    >
      <Stack.Screen options={{ title: t('bookings.title') }} />
      {offline && (
        <AppText variant="small" tone="muted" style={styles.offline}>
          {t('bookings.savedOffline')}
        </AppText>
      )}
      <StatusChip booking={booking} />
      <AppText variant="display" tone="text" style={styles.name}>
        {booking.listing_name}
      </AppText>
      {booking.status === 'waiting' && booking.reply_by && (
        <AppText tone="muted">{t('bookings.replyBy', { date: momentWords(booking.reply_by) })}</AppText>
      )}
      {booking.status === 'paying' && booking.pay_by && (
        <AppText tone="muted">
          {t(booking.stay ? 'stays.waitingText' : 'payment.waitingText', { time: momentWords(booking.pay_by) })}
        </AppText>
      )}
      {booking.status === 'unpaid' && (
        <AppText tone="muted">{t(booking.stay ? 'stays.unpaidText' : 'payment.unpaidText')}</AppText>
      )}
      {(booking.status === 'declined' || (booking.cancelled_by === 'provider' && !booking.no_show)) &&
        booking.cancel_reason && (
          <AppText tone="muted">{t('bookings.providerReason', { reason: booking.cancel_reason })}</AppText>
        )}
      {(booking.cancelled_by === 'petra_city' || booking.no_show) && booking.cancel_reason && (
        <AppText tone="muted">{t('bookings.petraCityReason', { reason: booking.cancel_reason })}</AppText>
      )}

      {(booking.status === 'confirmed' || booking.status === 'waiting' || booking.status === 'checked_in') && (
        <Card style={[styles.codeCard, { borderColor: colors.highlight }]}>
          <AppText variant="eyebrow" tone="highlight">
            {t('bookings.codeTitle')}
          </AppText>
          <AppText variant="display" tone="highlight" style={styles.code}>
            {booking.code}
          </AppText>
          <QrCode value={booking.code} size={150} label={t('bookings.qr', { code: booking.code })} />
          <AppText tone="muted" style={styles.center}>
            {trip
              ? t('bookings.trip.codeHint')
              : stay
                ? t('stays.codeHint', { date: shortDay(booking.day) })
                : t('bookings.codeHint')}
          </AppText>
        </Card>
      )}

      {/* The provider's name and phone once the contact details open (C4, Q262–Q264). */}
      <View style={styles.contactCard}>
        <ContactCard
          side="visitor"
          status={booking.status}
          contacts={booking.contacts}
          otherName={booking.provider_name ?? ''}
          freeUntil={booking.free_until}
          now={now}
        />
      </View>

      {/* A ride's two points as booked (Stage H2, design board 16). */}
      {meeting && dropoff && (
        <>
          <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
            {t('pages.ride.pointsTitle')}
          </AppText>
          <PointsCard
            meeting={meeting}
            dropoff={dropoff}
            onSee={(letter) => router.push(pointScreen(letter, meeting, dropoff, routeLabel, 'booking'))}
          />
        </>
      )}

      {/* Seats on a shared departure (Stage H3): whether it runs, or what it still needs by its deadline. */}
      {booking.trip?.departure && active && <DepartureNote departure={booking.trip.departure} />}

      <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
        {t('bookings.details')}
      </AppText>
      <Card style={styles.details}>
        {trip && ride ? (
          // A ride with the new Driver (Stage H2, design board 16): the route and the whole car, when and about how
          // long, who's travelling and their bags.
          <>
            <Line
              label={t('bookings.ride.route')}
              value={t(ride.kind === 'seat' ? 'bookings.ride.routeLineShared' : 'bookings.ride.routeLine', {
                route: routeLabel,
              })}
              first
            />
            <Line
              label={t('bookings.when')}
              value={t('bookings.ride.when', {
                day: shortDay(booking.day),
                time: booking.start_time,
                length: durationWords(ride.minutes, t),
              })}
            />
            <Line label={t('bookings.trip.who.title')} value={count(booking)} />
          </>
        ) : trip ? (
          // A transport trip (Stage F7, canvas board 9): its vehicle, pickup time, who's travelling, where the driver
          // picks them up and drops them off, the time back, the hours and the flight.
          <>
            {booking.version_name && <Line label={t('bookings.trip.vehicle')} value={booking.version_name} first />}
            <Line
              label={t('bookings.when')}
              value={[
                `${shortDay(booking.day)} · ${t('bookings.trip.pickupAt', { time: booking.start_time })}`,
                drive && (trip.service === 'one_way' || trip.service === 'return') ? aboutWords(drive, t, true) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              first={!booking.version_name}
            />
            <Line label={t('bookings.trip.who.title')} value={count(booking)} />
            <Line label={t('bookings.trip.pickupLabel')} value={[trip.from, trip.pickup].filter(Boolean).join(' · ')} />
            {trip.dropoff && (
              <Line
                label={t('bookings.trip.dropoffLabel')}
                value={[trip.to, trip.dropoff].filter(Boolean).join(' · ')}
              />
            )}
            {trip.back_time && <Line label={t('bookings.trip.backTime')} value={trip.back_time} />}
            {trip.service === 'by_hour' && trip.hours !== null && (
              <Line label={t('bookings.trip.hours')} value={t('bookings.trip.hoursCount', { count: trip.hours })} />
            )}
            {trip.flight && <Line label={t('bookings.trip.flightShort')} value={trip.flight} />}
          </>
        ) : stay ? (
          // A place to stay (Stage F9, canvas board 5): its dates, check-in and check-out with the arrival given, its
          // rooms and guests.
          <>
            <Line label={t('stays.dates')} value={stayDatesWords(t, booking.day, stay)} first />
            <Line
              label={t('stays.times')}
              value={[
                stay.check_in_until
                  ? t('stays.checkInRange', { from: booking.start_time, until: stay.check_in_until })
                  : t('stays.checkInFrom', { from: booking.start_time }),
                t('stays.checkOut', { until: stay.check_out_until }),
                stay.arrival ? t('stays.youArrive', { time: stay.arrival }) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
            <Line label={t('stays.roomsLabel')} value={stayRoomsWords(t, stay)} />
            <Line
              label={t('stays.guests')}
              value={stayGuestsWords(t, booking.adults ?? booking.guests, stay.children_ages)}
            />
          </>
        ) : (
          <>
            {booking.version_name && <Line label={t('bookings.version')} value={booking.version_name} first />}
            <Line label={t('bookings.when')} value={bookingWhen(t, booking)} first={!booking.version_name} />
            <Line label={t('bookings.howMany')} value={count(booking)} />
          </>
        )}
        {booking.meeting_point && <Line label={t('bookings.meetingPoint')} value={booking.meeting_point} />}
        {booking.provider_name && <Line label={t('bookings.hostedBy')} value={booking.provider_name} />}
        {/* Its price lines as booked (Stage F5): adults, children, free infants, or one price for the group. */}
        {lines.map((l, i) => (
          <Line
            key={`${l.kind}-${i}`}
            label={lineWords(
              t,
              l,
              l.kind === 'group' ? booking.guests : undefined,
              booking.version_name,
              Boolean(booking.trip?.ride),
            )}
            value={lineAmount(t, l)}
          />
        ))}
        <Line label={t('bookings.totalLabel')} value={jod(booking.total_fils)} />
        {booking.checked_in_at && <Line label={t('bookings.checkedInAt')} value={clockWords(booking.checked_in_at)} />}
      </Card>

      {paid && (
        <>
          <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
            {t('payment.title')}
          </AppText>
          <Card style={styles.details}>
            <Line
              label={t('payment.paidOn', { date: dayMonth(paid.done_at ?? paid.created_at) })}
              value={jod(paid.amount_fils)}
              first
            />
            {paid.method && <Line label={t('payment.how')} value={paid.method} />}
            {refunds.map((r) => (
              <Line
                key={r.id}
                label={t('payment.refundedOn', { date: dayMonth(r.done_at ?? r.created_at) })}
                value={jod(r.amount_fils)}
              />
            ))}
          </Card>
          {refunds.length > 0 && (
            <AppText variant="small" tone="muted" style={styles.note}>
              {t('payment.backToCard', { method: refunds[0]?.method ?? paid.method ?? '' })}
            </AppText>
          )}
          <RowGroup style={styles.receipts}>
            <Row
              icon={ReceiptText}
              title={t('payment.view')}
              hint={paid.receipt ? t('payment.receipt', { receipt: paid.receipt }) : null}
              onPress={() => openReceipt(paid.receipt)}
            />
            {refunds.map((r) => (
              <Row
                key={r.id}
                icon={ReceiptText}
                title={t('payment.viewRefund')}
                hint={r.receipt ? t('payment.refundReceipt', { receipt: r.receipt }) : null}
                onPress={() => openReceipt(r.receipt)}
              />
            ))}
          </RowGroup>
          {refunds.length > 0 && (
            <AppText variant="small" tone="muted" style={styles.note}>
              {t('payment.alwaysFull')}
            </AppText>
          )}
        </>
      )}

      <RowGroup style={styles.section}>
        {review && (
          <Row
            icon={Star}
            title={t('reviews.yours')}
            hint={t('reviews.yoursHint', { count: review.stars })}
            onPress={writeReview}
          />
        )}
        {reportEmail && (
          <Row
            icon={Mail}
            title={t('bookings.emailPetraCity')}
            hint={t('bookings.emailHint')}
            onPress={() => email(booking)}
          />
        )}
        {active && (
          <Row
            icon={CircleX}
            title={busy ? t('common.wait') : t('bookings.cancel')}
            hint={
              booking.cancellation === 'non_refundable'
                ? t('bookings.cancelNonRefundableHint')
                : refundFull
                  ? stay
                    ? t('stays.cancelFullHint', {
                        date: momentWords(freeUntil.toISOString()),
                        rule: t('stays.daysBefore', {
                          count: (FREE_CANCELLATION_HOURS[booking.cancellation] ?? 24) / 24,
                        }),
                      })
                    : t('bookings.cancelFullHint', { date: momentWords(freeUntil.toISOString()) })
                  : t('bookings.cancelNoneHint')
            }
            onPress={() => confirmCancel(booking)}
            disabled={busy}
          />
        )}
      </RowGroup>
      <Problem text={cancelError !== null ? formText(t, cancelError) : null} />
      {active && stay && (
        <AppText variant="small" tone="muted" style={styles.changeNote}>
          {t('stays.changeLater')}
        </AppText>
      )}
      {active && !trip && !listing && booking.listing_id === null && (
        <AppText variant="small" tone="muted" style={styles.offline}>
          {t('bookings.noGo')}
        </AppText>
      )}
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
  contactCard: { marginTop: space['5'] },
  changeNote: { marginTop: space['4'] },
  loading: { marginTop: space['8'] },
  offline: { marginBottom: space['3'] },
  name: { marginTop: space['3'], marginBottom: space['1'] },
  codeCard: { marginTop: space['5'], alignItems: 'center', gap: space['3'], paddingVertical: space['5'] },
  code: { letterSpacing: 4 },
  center: { textAlign: 'center' },
  heading: { marginTop: space['6'], marginBottom: space['3'] },
  details: { paddingVertical: 0 },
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
  section: { marginTop: space['5'] },
  receipts: { marginTop: space['3'] },
  note: { marginTop: space['2'] },
  footer: { gap: space['2'] },
});
