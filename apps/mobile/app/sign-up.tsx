// Create a visitor account (step M1.3): name, email and a password of at least 8 characters, then a code by email.
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ACCOUNT_PASSWORD_MIN_LENGTH } from '@petra-city/shared';
import { useAccount } from '../src/account/AccountProvider';
import { fieldText, formText } from '../src/account/errors';
import { AppText, Button, Screen, layout } from '../src/ui';
import { TextLink } from '../src/ui/detail';
import { Problem, TextField } from '../src/ui/form';
import { LegalLink } from '../src/ui/legal';

export default function SignUp() {
  const { t } = useTranslation();
  const router = useRouter();
  const { signUp } = useAccount();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await signUp(name.trim(), email.trim(), password);
      router.replace('/verify-email');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: t('signUp.title') }} />
      <AppText style={layout.gapBelow}>{t('signUp.intro')}</AppText>
      <TextField
        label={t('signUp.name')}
        value={name}
        onChangeText={setName}
        autoComplete="name"
        textContentType="name"
        error={fieldText(t, error, 'name')}
      />
      <TextField
        label={t('signUp.email')}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        error={fieldText(t, error, 'email')}
      />
      <TextField
        label={t('signUp.password')}
        hint={t('signUp.passwordHint', { count: ACCOUNT_PASSWORD_MIN_LENGTH })}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        error={fieldText(t, error, 'password')}
      />
      <Problem text={formText(t, error, ['name', 'email', 'password'])} />
      <AppText variant="small" tone="muted">
        {t('signUp.agreeStart')}
        <LegalLink document="terms" label={t('legal.terms')} />
        {t('signUp.agreeAnd')}
        <LegalLink document="privacy" label={t('legal.privacy')} />
        {t('signUp.agreeEnd')}
      </AppText>
      <View style={layout.section}>
        <Button
          label={busy ? t('common.wait') : t('signUp.submit')}
          onPress={() => void submit()}
          disabled={busy || name.trim() === '' || email.trim() === '' || password === ''}
        />
      </View>
      <View style={layout.section}>
        <TextLink label={t('signUp.haveAccount')} onPress={() => router.replace('/sign-in')} />
      </View>
    </Screen>
  );
}
