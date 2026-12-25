// The Provider Agreement changed (Stage F6, Q209; canvas board 8, approved 2026-11-20): what changed in four lines, the
// text itself, and Accept and continue once the provider confirms they read it. The acceptance is recorded with its date
// and version, as when they applied. Closing the screen is fine: Send stays off until they accept.
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, View } from 'react-native';
import { LEGAL_VERSION, space } from '@petra-city/shared';
import type { AccountView } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { AccountApiError } from '../../src/account/api';
import { formText } from '../../src/account/errors';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Screen, layout } from '../../src/ui';
import { Problem } from '../../src/ui/form';
import { LegalLink } from '../../src/ui/legal';

// What changed in the agreement of 2026-12-25 (Stage H3): rides and shared departures.
const CHANGES = ['rides', 'departures'] as const;

export default function NewAgreement() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { authed, refresh } = useAccount();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      await authed<AccountView>('/account/provider/agreement', { method: 'POST', body: { version: LEGAL_VERSION } });
      await refresh();
      router.back();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const outdatedApp = error instanceof AccountApiError && error.code === 'agreement_outdated';
  const footer = (
    <Button
      label={busy ? t('common.wait') : t('agreement.accept')}
      onPress={() => void accept()}
      disabled={busy || !agreed}
    />
  );

  return (
    <Screen footer={footer}>
      <Stack.Screen options={{ title: t('legal.provider') }} />
      <AppText variant="display" tone="text" header>
        {t('agreement.title')}
      </AppText>
      <AppText tone="muted" style={styles.lede}>
        {t('agreement.lede')}
      </AppText>

      <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
        {t('agreement.whatChanged')}
      </AppText>
      <Card>
        <View style={layout.gap}>
          {CHANGES.map((key) => (
            <View key={key} style={styles.bullet}>
              <View style={[styles.dot, { backgroundColor: colors.highlight }]} />
              <AppText style={styles.grow}>{t(`agreement.changes.${key}`)}</AppText>
            </View>
          ))}
        </View>
      </Card>

      <View style={styles.read}>
        <LegalLink document="provider" label={t('agreement.read')} />
      </View>

      <View style={styles.agree}>
        <Switch
          value={agreed}
          onValueChange={setAgreed}
          accessibilityLabel={t('agreement.agree')}
          trackColor={{ false: colors.border, true: colors.highlightFill }}
          thumbColor={agreed ? colors.onHighlightFill : colors.textMuted}
        />
        <AppText style={styles.grow}>{t('agreement.agree')}</AppText>
      </View>
      <Problem text={outdatedApp ? t('agreement.updateApp') : error ? formText(t, error) : null} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  lede: { marginTop: space['3'] },
  heading: { marginTop: space['8'], marginBottom: space['3'] },
  bullet: { flexDirection: 'row', alignItems: 'flex-start', gap: space['3'] },
  dot: { width: space['2'], height: space['2'], borderRadius: space['1'], marginTop: space['2'] },
  grow: { flex: 1 },
  read: { marginTop: space['6'] },
  agree: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    marginTop: space['6'],
    marginBottom: space['4'],
  },
});
