// Sign in to a visitor account (step M1.3). A right password with an email not confirmed yet opens the code screen.
// "Continue with Google" above the email form (M1.4, the canvas, board 1), where Google sign-in is offered. A first tap
// with a new Google account makes the account here too, so the line under the button says continuing accepts the
// Terms of Use and the Privacy Policy, the same words as on Create an account (Q272 A).
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useAccount } from '../src/account/AccountProvider';
import { GoogleSection } from '../src/account/GoogleSection';
import { googleSignInOffered } from '../src/account/google';
import { fieldText, formText } from '../src/account/errors';
import { AppText, Button, Screen, layout } from '../src/ui';
import { TextLink } from '../src/ui/detail';
import { Problem, TextField } from '../src/ui/form';
import { LegalLink } from '../src/ui/legal';

export default function SignIn() {
  const { t } = useTranslation();
  const router = useRouter();
  const { signIn } = useAccount();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const result = await signIn(email.trim(), password);
      if (result === 'verify') router.replace('/verify-email');
      else router.dismissTo('/account');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: t('signIn.title') }} />
      <AppText style={layout.gapBelow}>{t('signIn.intro')}</AppText>
      <GoogleSection>
        <AppText variant="small" tone="muted">
          {t('google.agreeStart')}
          <LegalLink document="terms" label={t('legal.terms')} />
          {t('signUp.agreeAnd')}
          <LegalLink document="privacy" label={t('legal.privacy')} />
          {t('signUp.agreeEnd')}
        </AppText>
      </GoogleSection>
      <TextField
        label={t('signIn.email')}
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
        label={t('signIn.password')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        error={fieldText(t, error, 'password')}
      />
      {googleSignInOffered() && (
        <AppText variant="small" tone="muted">
          {t('google.signInHint')}
        </AppText>
      )}
      <Problem text={formText(t, error, ['email', 'password'])} />
      <View style={layout.section}>
        <Button
          label={busy ? t('common.wait') : t('signIn.submit')}
          onPress={() => void submit()}
          disabled={busy || email.trim() === '' || password === ''}
        />
      </View>
      <View style={[layout.section, layout.gap]}>
        <TextLink label={t('signIn.forgot')} onPress={() => router.push('/forgot-password')} />
        <TextLink label={t('signIn.create')} onPress={() => router.replace('/sign-up')} />
      </View>
    </Screen>
  );
}
