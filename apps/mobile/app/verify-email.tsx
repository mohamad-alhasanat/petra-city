// The 6-digit code sent by email after a sign-up (or a sign-in before the email was confirmed) (step M1.3).
// The password stays in memory from the screen before; if the app was closed in between, it is asked again.
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useAccount } from '../src/account/AccountProvider';
import { fieldText, formText } from '../src/account/errors';
import { AppText, Button, Notice, Screen, layout } from '../src/ui';
import { TextLink } from '../src/ui/detail';
import { Problem, TextField } from '../src/ui/form';

export default function VerifyEmail() {
  const { t } = useTranslation();
  const router = useRouter();
  const { pending, verify, resend } = useAccount();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [resent, setResent] = useState(false);

  if (!pending) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('verify.title') }} />
        <AppText>{t('verify.lost')}</AppText>
        <View style={layout.section}>
          <TextLink label={t('signIn.title')} onPress={() => router.replace('/sign-in')} />
        </View>
      </Screen>
    );
  }
  const askPassword = pending.password === null;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await verify(code.trim(), askPassword ? password : undefined);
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
      await resend();
      setResent(true);
    } catch (e) {
      setError(e);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: t('verify.title') }} />
      <AppText style={layout.gapBelow}>{t('verify.sent', { email: pending.email })}</AppText>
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
      {askPassword && (
        <TextField
          label={t('verify.password')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          error={fieldText(t, error, 'password')}
        />
      )}
      <Problem text={formText(t, error, ['code', 'password'])} />
      {resent && (
        <Notice>
          <AppText>{t('verify.resent')}</AppText>
        </Notice>
      )}
      <View style={layout.section}>
        <Button
          label={busy ? t('common.wait') : t('verify.submit')}
          onPress={() => void submit()}
          disabled={busy || code.length !== 6 || (askPassword && password === '')}
        />
      </View>
      <View style={[layout.section, layout.gap]}>
        <TextLink label={t('verify.resend')} onPress={() => void again()} />
        <AppText variant="small" tone="muted">
          {t('verify.taken')}
        </AppText>
      </View>
    </Screen>
  );
}
