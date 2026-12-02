// A forgotten password (step M1.3): the email, then the 6-digit code it receives and a new password. Signs in, and
// signs out every other phone. Account settings opens it as "Set a password" for an account made with Google (M1.4),
// with its address filled in.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ACCOUNT_PASSWORD_MIN_LENGTH } from '@petra-city/shared';
import { useAccount } from '../src/account/AccountProvider';
import { fieldText, formText } from '../src/account/errors';
import { AppText, Button, Screen, layout } from '../src/ui';
import { TextLink } from '../src/ui/detail';
import { Problem, TextField } from '../src/ui/form';

export default function ForgotPassword() {
  const { t } = useTranslation();
  const router = useRouter();
  const { forgot, reset } = useAccount();
  const params = useLocalSearchParams<{ email?: string; set?: string }>();
  const setting = params.set === '1';
  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email : '');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await forgot(email.trim());
      setSentTo(email.trim());
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!sentTo) return;
    setBusy(true);
    setError(null);
    try {
      await reset(sentTo, code.trim(), password);
      router.dismissTo('/account');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: setting ? t('settings.setPassword') : t('forgot.title') }} />
      {sentTo === null ? (
        <>
          <AppText style={layout.gapBelow}>{setting ? t('forgot.setIntro') : t('forgot.intro')}</AppText>
          <TextField
            label={t('forgot.email')}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            error={fieldText(t, error, 'email')}
          />
          <Problem text={formText(t, error, ['email'])} />
          <View style={layout.section}>
            <Button
              label={busy ? t('common.wait') : t('forgot.send')}
              onPress={() => void send()}
              disabled={busy || email.trim() === ''}
            />
          </View>
        </>
      ) : (
        <>
          <AppText style={layout.gapBelow}>{t('forgot.sent', { email: sentTo })}</AppText>
          <TextField
            label={t('forgot.code')}
            value={code}
            onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            error={fieldText(t, error, 'code')}
          />
          <TextField
            label={t('forgot.password')}
            hint={t('signUp.passwordHint', { count: ACCOUNT_PASSWORD_MIN_LENGTH })}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            error={fieldText(t, error, 'password')}
          />
          <Problem text={formText(t, error, ['code', 'password'])} />
          <View style={layout.section}>
            <Button
              label={busy ? t('common.wait') : setting ? t('forgot.setSubmit') : t('forgot.submit')}
              onPress={() => void save()}
              disabled={busy || code.length !== 6 || password === ''}
            />
          </View>
          {setting ? null : (
            <View style={layout.section}>
              <TextLink label={t('forgot.again')} onPress={() => setSentTo(null)} />
            </View>
          )}
        </>
      )}
    </Screen>
  );
}
