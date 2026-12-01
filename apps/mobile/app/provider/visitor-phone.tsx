// Provider Mode → Phone for visitors (C4.1; Mohamad 2026-11-29, Q263; canvas board 9): the phone a provider's visitors
// see on confirmed bookings once their free cancellation ends, until 3 days after the service. It is needed before
// their listings take bookings; the phone and WhatsApp on their application stay with Petra City.
import { Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { fieldText, formText } from '../../src/account/errors';
import { AppText, Button, Notice, Screen, layout } from '../../src/ui';
import { Problem, TextField } from '../../src/ui/form';

export default function VisitorPhone() {
  const { t } = useTranslation();
  const { state, authed, refresh } = useAccount();
  const provider = state.status === 'signed_in' ? state.view.provider : null;
  const [phone, setPhone] = useState(provider?.visitor_phone ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const r = await authed<{ visitor_phone: string }>('/account/provider/visitor-phone', {
        method: 'POST',
        body: { phone },
      });
      setPhone(r.visitor_phone);
      setSaved(true);
      // Today and Account read it from the account.
      await refresh();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          <Problem text={formText(t, error, ['phone'])} />
          <Button label={t('visitorPhone.save')} onPress={() => void save()} disabled={busy} />
        </View>
      }
    >
      <Stack.Screen options={{ title: t('visitorPhone.title') }} />
      <View style={layout.gap}>
        <AppText variant="body" tone="muted">
          {t('visitorPhone.intro')}
        </AppText>
        {!provider?.visitor_phone && (
          <AppText variant="small" tone="highlight">
            {t('visitorPhone.needed')}
          </AppText>
        )}
        {saved && (
          <Notice>
            <AppText>{t('visitorPhone.saved')}</AppText>
          </Notice>
        )}
        <TextField
          label={t('visitorPhone.label')}
          hint={t('visitorPhone.hint')}
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          maxLength={32}
          error={fieldText(t, error, 'phone')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: space['2'] },
});
