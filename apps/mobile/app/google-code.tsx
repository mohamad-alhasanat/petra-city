// "Check your email" (M1.4, Q274 A; the canvas, board 4): a Google account on an address Google cannot vouch for (not
// Gmail, not a work account) that already has a Petra City account links to it once, with the 6-digit code sent to that
// address. Next time, Google opens the account at once. The Google account waits in memory only: if the app was closed
// in between, Sign in starts again.
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useAccount } from '../src/account/AccountProvider';
import { fieldText, formText } from '../src/account/errors';
import { AppText, Button, Notice, Screen, layout } from '../src/ui';
import { TextLink } from '../src/ui/detail';
import { Problem, TextField } from '../src/ui/form';

export default function GoogleCode() {
  const { t } = useTranslation();
  const router = useRouter();
  const { googlePending, verifyGoogle, signInWithGoogle } = useAccount();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [resent, setResent] = useState(false);

  if (!googlePending) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('googleCode.title') }} />
        <AppText>{t('googleCode.lost')}</AppText>
        <View style={layout.section}>
          <TextLink label={t('signIn.title')} onPress={() => router.replace('/sign-in')} />
        </View>
      </Screen>
    );
  }
  const pending = googlePending;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await verifyGoogle(code.trim());
      router.dismissTo('/account');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function again() {
    setError(null);
    setResent(false);
    try {
      // The same Google account again: a new code (or, if it was linked meanwhile, signed in).
      if ((await signInWithGoogle(pending.idToken)) === 'signed_in') router.dismissTo('/account');
      else setResent(true);
    } catch (e) {
      setError(e);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: t('googleCode.title') }} />
      <AppText style={layout.gapBelow}>
        {pending.email ? t('googleCode.intro', { email: pending.email }) : t('googleCode.introNoEmail')}
      </AppText>
      <AppText style={layout.gapBelow}>{t('googleCode.how')}</AppText>
      <TextField
        label={t('verify.code')}
        value={code}
        onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
        error={fieldText(t, error, 'code')}
      />
      <Problem text={formText(t, error, ['code'])} />
      {resent && (
        <Notice>
          <AppText>{t('verify.resent')}</AppText>
        </Notice>
      )}
      <View style={layout.section}>
        <Button
          label={busy ? t('common.wait') : t('googleCode.submit')}
          onPress={() => void submit()}
          disabled={busy || code.length !== 6}
        />
      </View>
      <View style={[layout.section, layout.gap]}>
        <TextLink label={t('verify.resend')} onPress={() => void again()} />
        <AppText variant="small" tone="text">
          {t('googleCode.whyTitle')}
        </AppText>
        <AppText variant="small" tone="muted">
          {t('googleCode.why')}
        </AppText>
      </View>
    </Screen>
  );
}
