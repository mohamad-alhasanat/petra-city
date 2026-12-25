// Cancelling a shared departure that has seats booked (Stage H3; Mohamad, 2026-12-24, Q332 A; Q116): the departure in a
// line, what happens (each visitor gets a full refund and reads the driver's reason, in Notifications and by email; it
// counts as a cancellation by the driver), the reason in a few words (no phone numbers, links or emails: Q89), and one
// button. A reason is needed once a seat is paid; seats only being paid for are let go without one. Back on step 8 once
// it is done: the list is read again there.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { BOOKING_REASON_MAX, space } from '@petra-city/shared';
import type { ListingDeparturesView } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { fieldText, formText } from '../../src/account/errors';
import { AppText, Button, Card, Screen } from '../../src/ui';
import { Problem, TextField } from '../../src/ui/form';

export default function DepartureCancel() {
  const { t } = useTranslation();
  const router = useRouter();
  const { authed } = useAccount();
  const params = useLocalSearchParams<{
    listing: string;
    departure: string;
    when?: string;
    route?: string;
    booked?: string;
    paid?: string;
  }>();
  const booked = Number(params.booked ?? 0);
  const paid = Number(params.paid ?? 0);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await authed<ListingDeparturesView>(
        `/account/listings/amenities/${params.listing}/departures/${params.departure}/cancel`,
        { method: 'POST', body: reason.trim() ? { reason: reason.trim() } : {} },
      );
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
          label={busy ? t('common.wait') : t('provider.departures.cancelYes')}
          disabled={busy || (paid > 0 && reason.trim().length === 0)}
          onPress={() => void send()}
        />
      }
    >
      <Stack.Screen options={{ title: t('provider.departures.cancelTitle') }} />
      <Card style={styles.departure}>
        {params.route ? (
          <AppText variant="strong" tone="text">
            {params.route}
          </AppText>
        ) : null}
        {params.when ? <AppText tone="muted">{params.when}</AppText> : null}
        <AppText tone="muted">{t('provider.departures.seatsBooked', { count: booked })}</AppText>
      </Card>
      <AppText tone="body" style={styles.text}>
        {t(paid > 0 ? 'provider.departures.cancelText' : 'provider.departures.cancelTextPaying')}
      </AppText>
      <TextField
        label={paid > 0 ? t('providerBookings.reasonLabel') : t('provider.departures.reasonOptional')}
        hint={t('providerBookings.reasonHint')}
        value={reason}
        onChangeText={setReason}
        multiline
        maxLength={BOOKING_REASON_MAX}
        // No keyboard at first: it would hide the departure (H3 try-out, 2026-12-25).
        error={fieldText(t, error, 'reason')}
      />
      <View style={styles.count}>
        <AppText variant="small" tone="muted">
          {t('providerBookings.chars', { count: reason.length, max: BOOKING_REASON_MAX })}
        </AppText>
      </View>
      <Problem text={formText(t, error, ['reason'])} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  departure: { gap: space['1'] },
  text: { marginTop: space['5'], marginBottom: space['4'] },
  count: { alignItems: 'flex-end', marginTop: space['1'] },
});
