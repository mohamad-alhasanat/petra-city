// My bookings (C2.1, Mohamad 2026-11-10; the canvas's "My bookings"): the visitor's bookings, upcoming (the next first)
// and past, each with its status, listing, day, time, guests and code. Kept on the phone, so the codes show without
// signal. Needs a signed-in account.
import { Stack, useRouter } from 'expo-router';
import { CalendarDays } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { space } from '@petra-city/shared';
import type { BookingView } from '@petra-city/shared';
import { formText } from '../src/account/errors';
import { BookingCard, isActive } from '../src/bookings/parts';
import { useMyBookings } from '../src/bookings/store';
import { useTheme } from '../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../src/ui';
import { Segmented } from '../src/ui/choices';

type Shown = 'upcoming' | 'past';

export default function MyBookings() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { data, offline, error, reload } = useMyBookings();
  const [view, setView] = useState<Shown>('upcoming');
  const now = new Date();

  if (!data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('bookings.myTitle') }} />
        {error !== null ? (
          <>
            <Notice kind="attention">
              <AppText tone="onAttention">{formText(t, error)}</AppText>
            </Notice>
            <View style={layout.section}>
              <Button kind="secondary" label={t('provider.retry')} onPress={() => void reload()} />
            </View>
          </>
        ) : (
          <ActivityIndicator color={colors.highlight} style={styles.loading} />
        )}
      </Screen>
    );
  }

  // One being paid is upcoming too (Part 6); one never paid is not a booking.
  const ahead = (b: BookingView) => isActive(b, now) || b.status === 'paying';
  const listed = data.filter((b) => b.status !== 'unpaid');
  const upcoming = listed.filter(ahead);
  const past = listed.filter((b) => !ahead(b));
  const shown = view === 'upcoming' ? upcoming : past;
  const open = (b: BookingView) =>
    router.push({ pathname: b.status === 'paying' ? '/pay/[id]' : '/booking/[id]', params: { id: b.id } });

  return (
    <Screen>
      <Stack.Screen options={{ title: t('bookings.myTitle') }} />
      <Segmented
        label={t('bookings.myTitle')}
        items={[
          { key: 'upcoming' as const, label: t('bookings.upcoming', { count: upcoming.length }) },
          { key: 'past' as const, label: t('bookings.past') },
        ]}
        selected={view}
        onSelect={setView}
      />
      {offline && (
        <AppText variant="small" tone="muted" style={styles.note}>
          {t('bookings.savedOffline')}
        </AppText>
      )}
      {shown.length === 0 ? (
        <Card style={styles.section}>
          <View style={styles.empty}>
            <CalendarDays color={colors.highlight} size={32} strokeWidth={2} />
            <AppText variant="title" tone="text">
              {view === 'upcoming' ? t('bookings.emptyTitle') : t('bookings.emptyPastTitle')}
            </AppText>
            <AppText tone="muted" style={styles.centerText}>
              {t('bookings.emptyText')}
            </AppText>
            {view === 'upcoming' && (
              <View style={styles.action}>
                <Button kind="outline" label={t('bookings.explore')} onPress={() => router.push('/')} />
              </View>
            )}
          </View>
        </Card>
      ) : (
        <View style={styles.list}>
          {shown.map((b) => (
            <BookingCard key={b.id} booking={b} onPress={() => open(b)} />
          ))}
        </View>
      )}
      {view === 'upcoming' && upcoming.length > 0 && (
        <AppText variant="small" tone="muted" style={styles.note}>
          {t('bookings.codesOffline')}
        </AppText>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space['8'] },
  note: { marginTop: space['3'], textAlign: 'center' },
  section: { marginTop: space['5'] },
  list: { marginTop: space['5'], gap: space['3'] },
  empty: { alignItems: 'center', gap: space['2'], paddingVertical: space['4'] },
  centerText: { textAlign: 'center' },
  action: { alignSelf: 'stretch', marginTop: space['3'] },
});
