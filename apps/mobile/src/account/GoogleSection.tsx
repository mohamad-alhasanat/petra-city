// The top of Sign in and Create an account (M1.4; the canvas, boards 1, 2 and 6): Google's button, one message under it
// when something goes wrong, then "or with your email" above the email form, which always works. Shown only where Google
// sign-in is offered (Android, with Petra City's Google client set, in a build that has it).
import { useRouter } from 'expo-router';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@petra-city/shared';
import { Problem } from '../ui/form';
import { GoogleButton, OrDivider } from '../ui/GoogleButton';
import { useAccount } from './AccountProvider';
import { formText } from './errors';
import { googleSignInOffered, pickGoogleAccount } from './google';
import type { GoogleProblem } from './google';

const PROBLEM_WORDS: Readonly<Record<GoogleProblem, string>> = {
  no_account: 'google.problems.noAccount',
  no_play_services: 'google.problems.noPlayServices',
  unavailable: 'google.problems.unavailable',
};

export function GoogleSection({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { signInWithGoogle } = useAccount();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (!googleSignInOffered()) return null;

  async function start() {
    setBusy(true);
    setProblem(null);
    try {
      const pick = await pickGoogleAccount();
      // Closing Google's sheet shows nothing.
      if (pick.kind === 'cancelled') return;
      if (pick.kind === 'problem') {
        setProblem(t(PROBLEM_WORDS[pick.problem]));
        return;
      }
      const result = await signInWithGoogle(pick.idToken);
      if (result === 'verify_google') router.push('/google-code');
      else router.dismissTo('/account');
    } catch (error) {
      setProblem(formText(t, error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View>
      <GoogleButton
        label={busy ? t('common.wait') : t('google.continue')}
        onPress={() => void start()}
        disabled={busy}
      />
      <Problem text={problem} />
      {children ? <View style={styles.below}>{children}</View> : null}
      <OrDivider label={t('google.orEmail')} />
    </View>
  );
}

const styles = StyleSheet.create({ below: { marginTop: space['3'] } });
