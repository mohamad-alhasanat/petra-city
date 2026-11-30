// Provider Mode → Earnings → Payout details (C4.1; Mohamad 2026-11-29, Q247; canvas board 5): where Petra City sends the
// provider's 80%: an IBAN for a bank transfer, a CliQ alias, or the mobile number linked to CliQ, with the account
// holder's name, and their password once more. The API keeps them sealed; here only the last 4 characters show, and an
// email tells the provider each time they change.
import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { PAYOUT_METHODS, space } from '@petra-city/shared';
import type { PayoutDetailsView, PayoutMethod } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { fieldText, formText } from '../../src/account/errors';
import { AppText, Button, Card, Notice, Screen, layout } from '../../src/ui';
import { Segmented } from '../../src/ui/choices';
import { Problem, TextField } from '../../src/ui/form';

export default function PayoutDetails() {
  const { t } = useTranslation();
  const { authed } = useAccount();
  const [current, setCurrent] = useState<PayoutDetailsView | null>(null);
  const [method, setMethod] = useState<PayoutMethod>('iban');
  const [holder, setHolder] = useState('');
  const [bank, setBank] = useState('');
  const [iban, setIban] = useState('');
  const [alias, setAlias] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);

  useFocusEffect(
    useCallback(() => {
      authed<{ details: PayoutDetailsView | null }>('/account/provider/payout-details')
        .then((r) => {
          setCurrent(r.details);
          if (r.details) setMethod(r.details.method);
        })
        .catch(() => undefined);
    }, [authed]),
  );

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const where =
        method === 'iban'
          ? { bank_name: bank.trim() === '' ? null : bank.trim(), iban }
          : method === 'cliq_alias'
            ? { alias }
            : { mobile };
      const r = await authed<{ details: PayoutDetailsView }>('/account/provider/payout-details', {
        method: 'POST',
        body: { method, holder_name: holder, ...where, password },
      });
      setCurrent(r.details);
      setPassword('');
      setSaved(true);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const methodWords = (m: PayoutMethod) => t(`payoutDetails.methods.${m}`);
  return (
    <Screen
      footer={
        <View style={styles.footer}>
          <Problem text={formText(t, error, ['holder_name', 'bank_name', 'iban', 'alias', 'mobile', 'password'])} />
          <Button label={t('payoutDetails.save')} onPress={() => void save()} disabled={busy} />
        </View>
      }
    >
      <Stack.Screen options={{ title: t('payoutDetails.title') }} />
      <View style={layout.gap}>
        <AppText variant="body" tone="muted">
          {t('payoutDetails.intro')}
        </AppText>
        {current && (
          <Card>
            <AppText variant="strong" tone="text">
              {t('payoutDetails.current', { method: methodWords(current.method), ending: current.ending })}
            </AppText>
          </Card>
        )}
        {saved && (
          <Notice>
            <AppText>{t('payoutDetails.saved')}</AppText>
          </Notice>
        )}
        <Segmented
          label={t('payoutDetails.how')}
          items={PAYOUT_METHODS.map((m) => ({ key: m, label: methodWords(m) }))}
          selected={method}
          onSelect={setMethod}
        />
        <TextField
          label={t('payoutDetails.holder')}
          hint={t('payoutDetails.holderHint')}
          value={holder}
          onChangeText={setHolder}
          autoComplete="name"
          maxLength={100}
          error={fieldText(t, error, 'holder_name')}
        />
        {method === 'iban' && (
          <>
            <TextField
              label={t('payoutDetails.bank')}
              value={bank}
              onChangeText={setBank}
              maxLength={100}
              error={fieldText(t, error, 'bank_name')}
            />
            <TextField
              label={t('payoutDetails.iban')}
              hint={t('payoutDetails.ibanHint')}
              value={iban}
              onChangeText={setIban}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={60}
              error={fieldText(t, error, 'iban')}
            />
          </>
        )}
        {method === 'cliq_alias' && (
          <TextField
            label={t('payoutDetails.alias')}
            value={alias}
            onChangeText={setAlias}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={40}
            error={fieldText(t, error, 'alias')}
          />
        )}
        {method === 'cliq_mobile' && (
          <TextField
            label={t('payoutDetails.mobile')}
            hint={t('payoutDetails.mobileHint')}
            value={mobile}
            onChangeText={setMobile}
            keyboardType="phone-pad"
            maxLength={32}
            error={fieldText(t, error, 'mobile')}
          />
        )}
        <TextField
          label={t('payoutDetails.password')}
          hint={t('payoutDetails.passwordHint')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          error={fieldText(t, error, 'password')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: space['2'] },
});
