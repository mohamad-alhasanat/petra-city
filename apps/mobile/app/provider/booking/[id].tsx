// Provider Mode → A booking (C2.2, Mohamad 2026-11-10; the canvas's P8): where it stands (while it waits, the time to
// answer by and the hours left), the listing, the details (the visitor as "Sara M." with no contact, Q115; guests,
// meeting point, booked on, checked in), the money (the total, Petra City's 20%, what the provider earns: 80%), "Email
// Petra City about this booking" (Q97: no messages), and the next step: Decline or Confirm while it waits; Check in on
// its day; Cancel with a reason before it starts (Q116). Saved on the phone, so it opens without signal too (Q118).
// A ride (Stage H2, design board 16): its two points as booked (1A), and the way to each in the phone's maps app
// (Q316 B).
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { CircleX, Mail } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, Linking, StyleSheet, View } from 'react-native';
import { checkInOutcome, radius, space } from '@petra-city/shared';
import { MoneyLine } from '../../../src/provider/money';
import { ContactCard } from '../../../src/bookings/contacts';
import type { ProviderBookingView } from '@petra-city/shared';
import {
  clockWords,
  jod,
  lineAmount,
  lineWords,
  momentWords,
  useCountWords,
  bookingWhen,
  shortDay,
  stayDatesWords,
  stayGuestsWords,
  stayRoomsWords,
} from '../../../src/bookings/parts';
import { durationWords } from '../../../src/ui/pages';
import { DetailLine, ProviderStatusChip, bookingErrorText } from '../../../src/bookings/providerParts';
import { hoursLeft, providerStatus } from '../../../src/bookings/providerRules';
import { useBookingAction, useCheckIn, useProviderBooking } from '../../../src/bookings/providerStore';
import { reportEmail } from '../../../src/config';
import { useQuery } from '../../../src/content/ContentProvider';
import { getRecord } from '../../../src/content/db';
import { useTheme } from '../../../src/theme';
import { AppText, Button, Card, MediaImage, Notice, Screen, layout } from '../../../src/ui';
import { Problem } from '../../../src/ui/form';
import { Row, RowGroup } from '../../../src/ui/rows';
import { DepartureSeats } from '../../../src/bookings/departureParts';
import { PointsCard, openInMaps, pointScreen } from '../../../src/ui/ride';
import type { PointShown } from '../../../src/ui/ride';

export default function ProviderBooking() {
  const { t } = useTranslation();
  const count = useCountWords();
  const router = useRouter();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: booking, offline, error, reload } = useProviderBooking(id);
  const act = useBookingAction();
  const checkIn = useCheckIn();
  // The listing's first photo, from the guide on this phone (while the listing is in it).
  const listing = useQuery(
    (db) =>
      booking?.listing_id
        ? getRecord(db, booking.stay ? 'places' : booking.trip ? 'amenities' : 'activities', booking.listing_id)
        : Promise.resolve(null),
    [booking?.listing_id, booking?.stay, booking?.trip],
  );
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [note, setNote] = useState<string | null>(null);

  if (!booking) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('providerBookings.booking') }} />
        {error !== null ? (
          <>
            <Notice kind="attention">
              <AppText tone="onAttention">{bookingErrorText(t, error)}</AppText>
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

  const b = booking;
  const now = new Date();
  const status = providerStatus(b, now);
  // Its day, or a place to stay's any day from check-in to check-out (Stage F9).
  const canCheckIn = checkInOutcome(b, now) === 'checked_in';
  const stay = b.stay;
  const canCancel = b.status === 'confirmed' && Date.parse(b.starts_at) > now.getTime();
  const photo = (listing?.gallery as string[] | undefined)?.[0] ?? null;
  const reasonShown = (b.status === 'declined' || status === 'cancelled_provider') && b.cancel_reason;
  const refunded = b.money?.state === 'refunded' || b.money?.state === 'refund_due';
  // A ride (Stage H2): its points and route as booked (1A).
  const ride = b.trip?.ride ?? null;
  const meeting: PointShown | null = ride
    ? { words: ride.meeting.words, at: [ride.meeting.lng, ride.meeting.lat] }
    : null;
  const dropoff: PointShown | null = ride
    ? { words: ride.dropoff.words, at: [ride.dropoff.lng, ride.dropoff.lat] }
    : null;
  const routeLabel = b.trip && ride ? t('pages.trip.way', { from: b.trip.from, to: b.trip.to }) : '';
  const ahead =
    (b.status === 'confirmed' || b.status === 'checked_in') &&
    Date.parse(b.trip?.kept_until ?? b.starts_at) > now.getTime();

  async function run(step: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    setNote(null);
    try {
      await step();
    } catch (e) {
      setActionError(e);
      void reload();
    } finally {
      setBusy(false);
    }
  }

  function askCheckIn(item: ProviderBookingView) {
    Alert.alert(
      t('providerBookings.checkInTitle', { name: item.visitor ?? t('providerBookings.aVisitor') }),
      t('providerBookings.checkInText', { code: item.code }),
      [
        { text: t('providerBookings.checkInNo'), style: 'cancel' },
        {
          text: t('providerBookings.checkInYes'),
          onPress: () =>
            void run(async () => {
              const result = await checkIn(item.code);
              if (result.outcome === 'checked_in') {
                if (result.offline) setNote(t('checkIn.offlineSaved'));
              } else setNote(t(`checkIn.outcome.${result.outcome}`, { day: bookingWhen(t, item) }));
            }),
        },
      ],
    );
  }

  function email(item: ProviderBookingView) {
    if (!reportEmail) return;
    const subject = encodeURIComponent(t('providerBookings.emailSubject', { code: item.code }));
    const body = encodeURIComponent(
      t('providerBookings.emailBody', {
        code: item.code,
        name: item.listing_name,
        when: bookingWhen(t, item),
        guests: count(item),
      }),
    );
    void Linking.openURL(`mailto:${reportEmail}?subject=${subject}&body=${body}`);
  }

  const footer =
    status === 'waiting' ? (
      <View style={styles.footerRow}>
        <View style={styles.footerSmall}>
          <Button
            kind="outline"
            label={t('providerBookings.decline')}
            disabled={busy}
            onPress={() =>
              router.push({ pathname: '/provider/booking-reason', params: { id: b.id, action: 'decline' } })
            }
          />
        </View>
        <View style={styles.footerBig}>
          <Button
            label={busy ? t('common.wait') : stay ? t('stays.provider.accept') : t('providerBookings.confirmBooking')}
            disabled={busy}
            onPress={() => void run(() => act(b.id, 'confirm'))}
          />
        </View>
      </View>
    ) : canCheckIn ? (
      <Button
        label={busy ? t('common.wait') : t('providerBookings.checkInNow')}
        disabled={busy}
        onPress={() => askCheckIn(b)}
      />
    ) : meeting && ahead ? (
      <Button label={t('providerBookings.ride.toMeeting')} onPress={() => void openInMaps(meeting, true)} />
    ) : undefined;

  return (
    <Screen footer={footer}>
      <Stack.Screen options={{ title: t('providerBookings.bookingTitle', { code: b.code }) }} />
      {offline && (
        <AppText variant="small" tone="muted" style={styles.gapBelow}>
          {t('providerBookings.savedOffline')}
        </AppText>
      )}
      <View style={styles.statusRow}>
        <ProviderStatusChip booking={b} now={now} />
        {status === 'waiting' && b.reply_by && (
          <AppText tone="text" style={styles.statusText}>
            {t('providerBookings.replyByLeft', { date: momentWords(b.reply_by), count: hoursLeft(b.reply_by, now) })}
          </AppText>
        )}
      </View>
      {/* A place to stay waiting for its answer (Stage F9, canvas board 5): accept if there is a room. */}
      {status === 'waiting' && stay && (
        <AppText tone="muted" style={styles.reason}>
          {t('stays.provider.acceptHint')}
        </AppText>
      )}
      {reasonShown && (
        <AppText tone="muted" style={styles.reason}>
          {t('providerBookings.reasonShown', { reason: b.cancel_reason })}
        </AppText>
      )}
      {(status === 'cancelled_petra_city' || status === 'no_show') && b.cancel_reason && (
        <AppText tone="muted" style={styles.reason}>
          {t('providerBookings.petraCityReason', { reason: b.cancel_reason })}
        </AppText>
      )}

      <Card style={styles.listing}>
        {photo && <MediaImage id={photo} alt="" style={styles.photo} />}
        <View style={styles.grow}>
          <AppText variant="title" tone="text">
            {b.listing_name}
          </AppText>
          <AppText tone="body">{bookingWhen(t, b)}</AppText>
        </View>
      </Card>

      {/* A ride's two points as booked (Stage H2, design board 16). */}
      {meeting && dropoff && (
        <>
          <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
            {t('pages.ride.pointsTitle')}
          </AppText>
          <View style={styles.points}>
            <PointsCard
              meeting={meeting}
              dropoff={dropoff}
              onSee={(letter) => router.push(pointScreen(letter, meeting, dropoff, routeLabel, 'driver'))}
            />
            {ahead && (
              <Button
                kind="outline"
                label={t('providerBookings.ride.toDropoff')}
                onPress={() => void openInMaps(dropoff, true)}
              />
            )}
          </View>
        </>
      )}

      {/* Seats on a shared departure (Stage H3, design board 10): the departure's seats, this booking's highlighted. */}
      {b.trip?.departure && (
        <DepartureSeats departure={b.trip.departure} mine={b.guests + (b.trip.ride?.luggage_seats ?? 0)} />
      )}

      <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
        {t('providerBookings.details')}
      </AppText>
      <Card style={styles.details}>
        <DetailLine
          label={t('providerBookings.visitor')}
          value={b.visitor ?? t('providerBookings.visitorGone')}
          first
        />
        {ride && (
          <DetailLine
            label={t('bookings.ride.route')}
            value={t(ride.kind === 'seat' ? 'bookings.ride.routeLineShared' : 'bookings.ride.routeLine', {
              route: routeLabel,
            })}
          />
        )}
        {b.version_name && (
          <DetailLine label={b.trip ? t('bookings.trip.vehicle') : t('bookings.version')} value={b.version_name} />
        )}
        {stay ? (
          // A place to stay (Stage F9, canvas board 5): its dates, rooms with their extra beds, guests and arrival.
          <>
            <DetailLine label={t('stays.dates')} value={stayDatesWords(t, b.day, stay)} />
            <DetailLine label={t('stays.roomsLabel')} value={stayRoomsWords(t, stay)} />
            <DetailLine
              label={t('stays.guests')}
              value={[
                stayGuestsWords(t, b.adults ?? b.guests, stay.children_ages),
                stay.cribs ? t('stays.cribs', { count: stay.cribs }) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
            <DetailLine
              label={t('stays.arrivalLabel')}
              value={stay.arrival ? t('stays.around', { time: stay.arrival }) : t('stays.arrivalNotSaid')}
            />
          </>
        ) : (
          <DetailLine label={b.trip ? t('bookings.trip.who.title') : t('providerBookings.howMany')} value={count(b)} />
        )}
        {b.meeting_point && <DetailLine label={t('providerBookings.meetingPoint')} value={b.meeting_point} />}
        {/* A transport trip (Stage F7, canvas board 9): where the visitor is picked up and dropped off, in their
            words; the time back, the hours and their flight. Only the driver and Petra City see them. */}
        {b.trip && !ride && (
          <>
            <DetailLine
              label={t('bookings.trip.pickupLabel')}
              value={[b.trip.from, b.trip.pickup].filter(Boolean).join(' · ')}
            />
            {b.trip.dropoff && (
              <DetailLine
                label={t('bookings.trip.dropoffLabel')}
                value={[b.trip.to, b.trip.dropoff].filter(Boolean).join(' · ')}
              />
            )}
            {b.trip.back_time && <DetailLine label={t('bookings.trip.backTime')} value={b.trip.back_time} />}
            {b.trip.service === 'by_hour' && b.trip.hours !== null && (
              <DetailLine
                label={t('bookings.trip.hours')}
                value={t('bookings.trip.hoursCount', { count: b.trip.hours })}
              />
            )}
            {b.trip.flight && <DetailLine label={t('bookings.trip.flightShort')} value={b.trip.flight} />}
          </>
        )}
        <DetailLine label={t('providerBookings.bookedOn')} value={momentWords(b.created_at)} />
        {b.checked_in_at && (
          <DetailLine label={t('providerBookings.checkedInAt')} value={clockWords(b.checked_in_at)} />
        )}
      </Card>
      {/* The calendar counts a place to stay's rooms from the booking on (Stage F9, Q230). */}
      {stay && (b.status === 'waiting' || b.status === 'confirmed' || b.status === 'checked_in') && (
        <AppText tone="muted" style={styles.kept}>
          {t('stays.provider.counted', {
            rooms: stayRoomsWords(t, stay),
            from: shortDay(b.day),
            nights: t('stays.nights', { count: stay.nights }),
          })}
        </AppText>
      )}
      {stay && b.status === 'confirmed' && (
        <AppText tone="muted" style={styles.kept}>
          {t('stays.provider.checkInFrom', { date: shortDay(b.day) })}
        </AppText>
      )}
      {/* How long the vehicle is kept for this trip (Q216): nobody else can book it then. */}
      {b.trip?.kept_until && (
        <AppText tone="muted" style={styles.kept}>
          {t(ride ? 'providerBookings.ride.kept' : 'providerBookings.kept', {
            vehicle: b.version_name ?? t('providerBookings.yourVehicle'),
            from: b.start_time,
            to: clockWords(b.trip.kept_until),
            length: durationWords(Math.round((Date.parse(b.trip.kept_until) - Date.parse(b.starts_at)) / 60_000), t),
          })}
        </AppText>
      )}

      {/* The visitor's full name and phone once the contact details open (C4, Q262–Q264). */}
      <View style={styles.contactCard}>
        <ContactCard
          side="provider"
          status={b.status}
          contacts={b.contacts}
          otherName={b.visitor ?? ''}
          freeUntil={b.free_until}
          now={now}
        />
      </View>

      <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
        {t('providerBookings.money')}
      </AppText>
      <Card style={styles.details}>
        {/* Its price lines as booked (Stage F5). */}
        {(b.lines ?? []).map((l, i) => (
          <DetailLine
            key={`${l.kind}-${i}`}
            label={lineWords(t, l, l.kind === 'group' ? b.guests : undefined, b.version_name, Boolean(ride))}
            value={lineAmount(t, l)}
            first={i === 0}
          />
        ))}
        <DetailLine
          label={t('providerBookings.total')}
          value={jod(b.total_fils)}
          first={(b.lines ?? []).length === 0}
        />
        {/* Refunded (C4.2): nothing is paid out, and Petra City keeps nothing. */}
        <DetailLine label={t('providerBookings.commission')} value={refunded ? '—' : `−${jod(b.commission_fils)}`} />
        <DetailLine label={t('providerBookings.earn')} value={refunded ? '—' : jod(b.provider_fils)} />
        {/* When they are paid for it (C4). */}
        {b.money && <MoneyLine money={b.money} />}
      </Card>

      <RowGroup style={styles.section}>
        {reportEmail && (
          <Row
            icon={Mail}
            title={t('providerBookings.emailPetraCity')}
            hint={t('providerBookings.emailHint')}
            onPress={() => email(b)}
          />
        )}
        {canCancel && (
          <Row
            icon={CircleX}
            title={t('providerBookings.cancel')}
            hint={
              // Cancelling once contact details were shared is recorded (C4, Q265).
              b.contacts?.contact
                ? `${t('providerBookings.cancelHint')} ${t('contacts.cancelShared')}`
                : t('providerBookings.cancelHint')
            }
            onPress={() =>
              router.push({ pathname: '/provider/booking-reason', params: { id: b.id, action: 'cancel' } })
            }
            disabled={busy}
          />
        )}
      </RowGroup>
      {note && (
        <AppText tone="muted" style={styles.note}>
          {note}
        </AppText>
      )}
      <Problem text={actionError !== null ? bookingErrorText(t, actionError) : null} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  contactCard: { marginTop: space['5'] },
  points: { gap: space['3'] },
  loading: { marginTop: space['8'] },
  kept: { marginTop: space['3'] },
  gapBelow: { marginBottom: space['3'] },
  statusRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space['3'] },
  statusText: { flexShrink: 1 },
  reason: { marginTop: space['3'] },
  listing: { marginTop: space['4'], flexDirection: 'row', alignItems: 'center', gap: space['4'] },
  photo: { width: space['16'], height: space['16'], borderRadius: radius.lg },
  grow: { flex: 1, gap: space['1'] },
  heading: { marginTop: space['6'], marginBottom: space['3'] },
  details: { paddingVertical: 0 },
  section: { marginTop: space['5'] },
  note: { marginTop: space['4'] },
  footerRow: { flexDirection: 'row', gap: space['3'] },
  footerSmall: { flex: 1 },
  footerBig: { flex: 2 },
});
