// Declining or cancelling a booking, with a reason (C2.2, Mohamad 2026-11-10; Q116): the booking in a line, what
// happens (the visitor gets a full refund and reads the reason, in Notifications and by email), the reason in a few
// words (no phone numbers, links or emails: Q89), and one button. Back on the booking (or the list) once it is done.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { BOOKING_REASON_MAX, space } from '@petra-city/shared';
import { fieldText } from '../../src/account/errors';
import { bookingErrorText, whenWho } from '../../src/bookings/providerParts';
import { useBookingAction, useProviderBooking } from '../../src/bookings/providerStore';
import { AppText, Button, Card, Screen } from '../../src/ui';
import { Problem, TextField } from '../../src/ui/form';

export default function BookingReason() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id, action: actionParam } = useLocalSearchParams<{ id: string; action: string }>();
  const action = actionParam === 'cancel' ? 'cancel' : 'decline';
  const { data: booking } = useProviderBooking(id);
  const act = useBookingAction();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const words = action === 'cancel' ? 'cancel' : 'decline';

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await act(id, action, reason);
      router.back();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      footer={
        <Button
          kind="attention"
          label={busy ? t('common.wait') : t(`providerBookings.${words}Yes`)}
          disabled={busy || reason.trim().length === 0}
          onPress={() => void send()}
        />
      }
    >
      <Stack.Screen options={{ title: t(`providerBookings.${words}Title`) }} />
      {booking && (
        <Card style={styles.booking}>
          <AppText variant="strong" tone="text">
            {t('providerBookings.listingGuests', { name: booking.listing_name, count: booking.guests })}
          </AppText>
          <AppText tone="muted">{`${whenWho(t, booking)} · ${booking.code}`}</AppText>
        </Card>
      )}
      <AppText tone="body" style={styles.text}>
        {t(`providerBookings.${words}Text`)}
      </AppText>
      <TextField
        label={t('providerBookings.reasonLabel')}
        hint={t('providerBookings.reasonHint')}
        value={reason}
        onChangeText={setReason}
        multiline
        maxLength={BOOKING_REASON_MAX}
        error={fieldText(t, error, 'reason')}
        autoFocus
      />
      <View style={styles.count}>
        <AppText variant="small" tone="muted">
          {t('providerBookings.chars', { count: reason.length, max: BOOKING_REASON_MAX })}
        </AppText>
      </View>
      <Problem text={error !== null ? bookingErrorText(t, error) : null} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  booking: { gap: space['1'] },
  text: { marginTop: space['5'], marginBottom: space['4'] },
  count: { alignItems: 'flex-end', marginTop: space['1'] },
});
