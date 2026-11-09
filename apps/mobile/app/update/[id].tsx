// An update from Petra City (B4, Mohamad 2026-11-09; Q100), opened from Today or Notifications: its title, when it was
// sent, and the message. Only a provider who received it can read it. Needs a connection.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { PETRA_TIME_ZONE, space } from '@petra-city/shared';
import type { ProviderUpdateMessage } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { formText } from '../../src/account/errors';
import { useTheme } from '../../src/theme';
import { AppText, Button, Notice, Screen, layout } from '../../src/ui';

export default function Update() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { authed } = useAccount();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [update, setUpdate] = useState<ProviderUpdateMessage | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setUpdate(await authed<ProviderUpdateMessage>(`/account/updates/${id}`));
    } catch (e) {
      setError(e);
    }
  }, [authed, id]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Screen>
      <Stack.Screen options={{ title: t('notifications.kinds.update.title') }} />
      {error !== null && (
        <>
          <Notice kind="attention">
            <AppText tone="onAttention">{formText(t, error)}</AppText>
          </Notice>
          <View style={layout.section}>
            <Button kind="secondary" label={t('provider.retry')} onPress={() => void load()} />
          </View>
        </>
      )}
      {!update && error === null && (
        <View style={styles.center}>
          <ActivityIndicator color={colors.highlight} />
        </View>
      )}
      {update && (
        <>
          <AppText variant="eyebrow" tone="highlight">
            {new Date(update.created_at).toLocaleDateString('en-GB', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
              timeZone: PETRA_TIME_ZONE,
            })}
          </AppText>
          <AppText variant="display" tone="text" style={styles.title}>
            {update.title}
          </AppText>
          {update.message
            .split(/\n{2,}/)
            .filter((p) => p.trim())
            .map((p, i) => (
              <AppText key={i} style={styles.paragraph}>
                {p}
              </AppText>
            ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', paddingVertical: space['8'] },
  title: { marginTop: space['1'] },
  paragraph: { marginTop: space['4'] },
});
