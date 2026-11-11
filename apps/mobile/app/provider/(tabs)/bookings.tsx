// Provider Mode → Bookings (C2.2, Mohamad 2026-11-10; the canvas's P7): the provider's bookings in three views. To
// confirm: the ones waiting for their answer (within 24 hours, Q107), with Decline (a reason the visitor reads) and
// Confirm. Upcoming: today's and the coming ones, with Today, Tomorrow and Next 7 days. Past: the rest. A search by code
// or name, and "Check in a visitor" within thumb reach. Saved on the phone: without signal it shows what the phone
// saved, and the check-ins made then are sent later (Q118). Things To Do and Tour Guides only for now (Q104).
import { useRouter } from 'expo-router';
import { Search, TicketCheck } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import { bookingErrorText } from '../../../src/bookings/providerParts';
import { ProviderBookingCard } from '../../../src/bookings/providerParts';
import {
  QUICK_DAYS,
  coming,
  matchesSearch,
  onQuickDays,
  past,
  providerStatus,
  toConfirm,
} from '../../../src/bookings/providerRules';
import type { QuickDays } from '../../../src/bookings/providerRules';
import { useBookingAction, useProviderBookings } from '../../../src/bookings/providerStore';
import { useBookingsOpen } from '../../../src/bookings/store';
import { LoadError } from '../../../src/provider/cards';
import { fontFamily, useTheme } from '../../../src/theme';
import { AppText, Button, Card, Notice, Screen, layout, typeScale } from '../../../src/ui';
import { Segmented } from '../../../src/ui/choices';
import { Problem } from '../../../src/ui/form';

type Shown = 'confirm' | 'coming' | 'past';

export default function Bookings() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { data, offline, error, loading, reload, waiting, problems, clearProblems } = useProviderBookings();
  const act = useBookingAction();
  const open = useBookingsOpen();
  const [picked, setPicked] = useState<Shown | null>(null);
  const [days, setDays] = useState<QuickDays | null>(null);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const now = new Date();

  const all = data ?? [];
  const lists: Record<Shown, typeof all> = {
    confirm: toConfirm(all, now),
    coming: coming(all, now),
    past: past(all, now),
  };
  // Opens on what needs an answer, when something does.
  const view: Shown = picked ?? (lists.confirm.length > 0 ? 'confirm' : 'coming');
  const filtered = lists[view].filter(
    (b) => (view !== 'coming' || !days || onQuickDays(b, days, now)) && matchesSearch(b, search),
  );

  const openBooking = (id: string) => router.push({ pathname: '/provider/booking/[id]', params: { id } });
  const decline = (id: string) =>
    router.push({ pathname: '/provider/booking-reason', params: { id, action: 'decline' } });
  async function confirm(id: string) {
    setBusyId(id);
    setActionError(null);
    try {
      await act(id, 'confirm');
    } catch (e) {
      setActionError(e);
      void reload();
    } finally {
      setBusyId(null);
    }
  }

  const emptyTitle = {
    confirm: t('providerBookings.empty.confirm'),
    coming: t('providerBookings.empty.coming'),
    past: t('providerBookings.empty.past'),
  }[view];
  const filteredOut = lists[view].length > 0;

  return (
    <Screen
      eyebrow={t('account.mode.provider')}
      title={t('providerBookings.title')}
      footer={<Button label={t('providerBookings.checkIn')} onPress={() => router.push('/provider/check-in')} />}
    >
      {offline && (
        <AppText variant="small" tone="muted" style={styles.gapBelow}>
          {t('providerBookings.savedOffline')}
        </AppText>
      )}
      {waiting > 0 && (
        <AppText variant="small" tone="muted" style={styles.gapBelow}>
          {t('providerBookings.waitingToSend', { count: waiting })}
        </AppText>
      )}
      {problems.length > 0 && (
        <Notice kind="attention">
          <AppText variant="strong" tone="onAttention">
            {t('providerBookings.problemsTitle')}
          </AppText>
          {problems.map((p) => (
            <AppText key={`${p.code}-${p.outcome}`} tone="onAttention">
              {t('providerBookings.problem', {
                code: p.code,
                // What happened to it (the visitor cancelled it meanwhile), or why it could not be checked in.
                reason:
                  p.outcome === 'not_valid' && p.booking
                    ? t(`providerBookings.status.${providerStatus(p.booking, now)}`)
                    : t(`checkIn.later.${p.outcome}`),
              })}
            </AppText>
          ))}
          <View style={layout.section}>
            <Button kind="secondary" label={t('providerBookings.problemsOk')} onPress={clearProblems} />
          </View>
        </Notice>
      )}

      {!data && error === null && (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.highlight} />
          <AppText tone="muted">{t('providerBookings.loading')}</AppText>
        </View>
      )}
      {!data && error !== null && <LoadError error={error} onRetry={() => void reload()} />}

      {data && (
        <>
          {error !== null && <Problem text={bookingErrorText(t, error)} />}
          <Segmented
            label={t('providerBookings.title')}
            items={[
              { key: 'confirm' as const, label: t('providerBookings.views.confirm', { count: lists.confirm.length }) },
              { key: 'coming' as const, label: t('providerBookings.views.coming') },
              { key: 'past' as const, label: t('providerBookings.views.past') },
            ]}
            selected={view}
            onSelect={setPicked}
          />
          {view === 'coming' && (
            <View style={styles.quick}>
              {QUICK_DAYS.map((d) => (
                <QuickPill
                  key={d}
                  label={t(`providerBookings.quick.${d}`)}
                  on={days === d}
                  onPress={() => setDays(days === d ? null : d)}
                />
              ))}
            </View>
          )}
          <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Search color={colors.textMuted} size={20} strokeWidth={2} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={t('providerBookings.search')}
              placeholderTextColor={colors.textMuted}
              accessibilityLabel={t('providerBookings.search')}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              style={[styles.searchInput, { color: colors.text }]}
            />
          </View>
          <Problem text={actionError !== null ? bookingErrorText(t, actionError) : null} />

          {filtered.length === 0 ? (
            <Card style={styles.section}>
              <View style={styles.empty}>
                <TicketCheck color={colors.highlight} size={32} strokeWidth={2} />
                <AppText variant="title" tone="text" style={styles.center}>
                  {filteredOut ? t('providerBookings.empty.noMatch') : emptyTitle}
                </AppText>
                {!filteredOut && (
                  <AppText tone="muted" style={styles.center}>
                    {open === false ? t('providerBookings.empty.closed') : t(`providerBookings.empty.${view}Text`)}
                  </AppText>
                )}
              </View>
            </Card>
          ) : (
            <View style={styles.list}>
              {filtered.map((b) => (
                <ProviderBookingCard
                  key={b.id}
                  booking={b}
                  now={now}
                  onPress={() => openBooking(b.id)}
                  onConfirm={() => void confirm(b.id)}
                  onDecline={() => decline(b.id)}
                  busy={busyId === b.id}
                />
              ))}
            </View>
          )}
          {view === 'confirm' && lists.confirm.length > 0 && (
            <AppText variant="small" tone="muted" style={styles.rule}>
              {t('providerBookings.rule')}
            </AppText>
          )}
          {loading && <ActivityIndicator color={colors.highlight} style={styles.refreshing} />}
        </>
      )}
    </Screen>
  );
}

/** A day filter over the coming bookings: on, or off again with a second tap. */
function QuickPill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [
        styles.pill,
        on
          ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
          : { borderColor: colors.border },
        pressed && styles.pressed,
      ]}
    >
      <AppText variant="strong" style={{ color: on ? colors.onHighlightFill : colors.textBody }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  gapBelow: { marginBottom: space['3'] },
  loading: { alignItems: 'center', gap: space['3'], marginTop: space['8'] },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2'], marginTop: space['4'] },
  pill: {
    minHeight: touchTargetMin,
    paddingHorizontal: space['3'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
  search: {
    marginTop: space['4'],
    minHeight: touchTargetMin + space['1'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
    paddingHorizontal: space['4'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: { flex: 1, minHeight: touchTargetMin, ...typeScale.body, fontFamily: fontFamily.ui },
  section: { marginTop: space['5'] },
  list: { marginTop: space['5'], gap: space['3'] },
  empty: { alignItems: 'center', gap: space['2'], paddingVertical: space['4'] },
  center: { textAlign: 'center' },
  rule: { marginTop: space['4'], textAlign: 'center' },
  refreshing: { marginTop: space['4'] },
});
