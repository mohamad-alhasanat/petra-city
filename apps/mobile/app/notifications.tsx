// Notifications (B4, Mohamad 2026-11-09; Q98: in the app and by email, no push; the canvas's T10): an approved or
// refused application, a listing, offer or business profile published or sent back, and updates from Petra City,
// newest first in Today and Earlier, the new ones marked. Opening one marks it read and opens what it is about; "Mark
// all as read" clears the dots. Read again each time the screen opens. Needs a connection and a signed-in account.
import { Stack, useRouter } from 'expo-router';
import { BellOff } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { space } from '@petra-city/shared';
import type { AccountNotificationView } from '@petra-city/shared';
import { formText } from '../src/account/errors';
import { cameToday, notificationHref } from '../src/account/inbox';
import { NotificationRow } from '../src/account/notifications';
import { useNotifications } from '../src/account/useNotifications';
import { useTheme } from '../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../src/ui';
import { TextLink } from '../src/ui/detail';
import { RowGroup } from '../src/ui/rows';

export default function Notifications() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { data, error, reload, markRead } = useNotifications();
  const now = new Date();

  // It opens at once; marking it read goes on meanwhile (and is tried again next time if it fails).
  function open(n: AccountNotificationView) {
    if (!n.read) markRead([n.id]).catch(() => undefined);
    const href = notificationHref(n);
    if (href) router.push(href);
  }

  const header = (
    <Stack.Screen
      options={{
        title: t('notifications.title'),
        headerRight:
          data && data.unread > 0
            ? () => (
                <TextLink label={t('notifications.markAll')} onPress={() => void markRead().catch(() => undefined)} />
              )
            : undefined,
      }}
    />
  );

  if (error !== null && !data) {
    return (
      <Screen>
        {header}
        <Notice kind="attention">
          <AppText tone="onAttention">{formText(t, error)}</AppText>
        </Notice>
        <View style={layout.section}>
          <Button kind="secondary" label={t('provider.retry')} onPress={() => void reload()} />
        </View>
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen>
        {header}
        <View style={styles.center}>
          <ActivityIndicator color={colors.highlight} accessibilityLabel={t('notifications.loading')} />
        </View>
      </Screen>
    );
  }

  const today = data.items.filter((n) => cameToday(n.created_at, now));
  const earlier = data.items.filter((n) => !cameToday(n.created_at, now));
  const group = (title: string, items: readonly AccountNotificationView[]) =>
    items.length > 0 && (
      <RowGroup title={title} style={styles.group}>
        {items.map((n) => (
          <NotificationRow key={n.id} item={n} now={now} onPress={() => open(n)} />
        ))}
      </RowGroup>
    );

  return (
    <Screen>
      {header}
      {data.items.length === 0 ? (
        <Card style={styles.group}>
          <View style={styles.empty}>
            <BellOff color={colors.highlight} size={32} strokeWidth={2} />
            <AppText variant="title" tone="text">
              {t('notifications.empty.title')}
            </AppText>
            <AppText tone="muted" style={styles.centerText}>
              {t('notifications.empty.text')}
            </AppText>
          </View>
        </Card>
      ) : (
        <>
          {group(t('notifications.today'), today)}
          {group(t('notifications.earlier'), earlier)}
        </>
      )}
      <AppText variant="small" tone="muted" style={styles.note}>
        {t('notifications.emailToo')}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', paddingVertical: space['10'] },
  centerText: { textAlign: 'center' },
  empty: { alignItems: 'center', gap: space['2'], paddingVertical: space['4'] },
  group: { marginBottom: space['6'] },
  note: { textAlign: 'center', marginTop: space['2'] },
});
