// Provider Mode → Bookings (C2.2, Mohamad 2026-11-10; the canvas's P7): the provider's bookings in three views. To
// confirm: the ones waiting for their answer (within 24 hours, Q107), with Decline (a reason the visitor reads) and
// Confirm. Upcoming: today's and the coming ones, however far ahead, with the day pills All (on when the tab opens),
// Today, Tomorrow, Next 7 days and Later, each with its count, and a date line over each day (Mohamad 2026-12-27, Q348 A;
// the canvas's Provider Mode board 19). Past: the rest, by day too. A search by code or name, and "Check in a visitor"
// within thumb reach. Saved on the phone: without signal it shows what the phone saved, and the check-ins made then are
// sent later (Q118). Only for the kinds visitors can book (Q104).
import { useRouter } from 'expo-router';
import { Search, TicketCheck } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import type { ProviderBookingView } from '@petra-city/shared';
import { shortDay, shortDayYear } from '../../../src/bookings/parts';
import { bookingErrorText } from '../../../src/bookings/providerParts';
import { ProviderBookingCard } from '../../../src/bookings/providerParts';
import {
  QUICK_DAYS,
  byDay,
  coming,
  dayLine,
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
  // All when the tab opens, so a booking months ahead is never hidden (Q348 A).
  const [days, setDays] = useState<QuickDays>('all');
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
  const inDays = lists[view].filter((b) => view !== 'coming' || onQuickDays(b, days, now));
  const filtered = inDays.filter((b) => matchesSearch(b, search));
  // Each pill's count, over all the coming bookings (the search aside).
  const counts = (d: QuickDays) => lists.coming.filter((b) => onQuickDays(b, d, now)).length;

  /** A day's date line: "Today · Sun 27 Dec", "Thu 31 Dec", "Sat 9 Jan 2027". */
  function lineOf(day: string): string {
    const { when, withYear } = dayLine(day, now);
    const date = withYear ? shortDayYear(day) : shortDay(day);
    return when ? t(`providerBookings.dayLine.${when}`, { date }) : date;
  }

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

  const card = (b: ProviderBookingView) => (
    <ProviderBookingCard
      key={b.id}
      booking={b}
      now={now}
      onPress={() => openBooking(b.id)}
      onConfirm={() => void confirm(b.id)}
      onDecline={() => decline(b.id)}
      busy={busyId === b.id}
    />
  );

  const emptyTitle = {
    confirm: t('providerBookings.empty.confirm'),
    coming: t('providerBookings.empty.coming'),
    past: t('providerBookings.empty.past'),
  }[view];
  const filteredOut = lists[view].length > 0;
  // Nothing on the chosen days: Show all; nothing for the search: Clear search (Q348 A).
  const emptyAction = !filteredOut
    ? null
    : inDays.length === 0
      ? { label: t('providerBookings.empty.showAll'), onPress: () => setDays('all') }
      : { label: t('providerBookings.empty.clearSearch'), onPress: () => setSearch('') };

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
                  count={counts(d)}
                  on={days === d}
                  onPress={() => setDays(d)}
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
                {emptyAction && (
                  <View style={styles.emptyAction}>
                    <Button kind="outline" label={emptyAction.label} onPress={emptyAction.onPress} />
                  </View>
                )}
              </View>
            </Card>
          ) : view === 'confirm' ? (
            <View style={styles.list}>{filtered.map(card)}</View>
          ) : (
            // Upcoming and Past: each day's bookings under its date line (Q348 A).
            <View style={styles.days}>
              {byDay(filtered).map((group) => (
                <View key={group.day} style={styles.day}>
                  <View style={styles.dayLine} accessibilityRole="header">
                    <AppText variant="eyebrow" tone="highlight" style={styles.grow}>
                      {lineOf(group.day)}
                    </AppText>
                    <AppText variant="small" tone="muted">
                      {t('providerBookings.dayCount', { count: group.bookings.length })}
                    </AppText>
                  </View>
                  {group.bookings.map(card)}
                </View>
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

/** A day pill over the coming bookings, with how many it holds (Q348 A). */
function QuickPill({ label, count, on, onPress }: { label: string; count: number; on: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const color = on ? colors.onHighlightFill : colors.textBody;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('providerBookings.quickLabel', { label, count })}
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [
        styles.pill,
        on
          ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
          : { borderColor: colors.border },
        pressed && styles.pressed,
      ]}
    >
      <AppText variant="segment" style={{ color }}>
        {label}
      </AppText>
      <AppText variant="segment" style={[styles.pillCount, { color }]}>
        {t('providerBookings.quickCount', { count })}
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['1'],
  },
  pillCount: { fontFamily: fontFamily.ui },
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
  days: { marginTop: space['5'], gap: space['5'] },
  day: { gap: space['3'] },
  dayLine: { flexDirection: 'row', alignItems: 'baseline', gap: space['3'] },
  grow: { flex: 1 },
  empty: { alignItems: 'center', gap: space['2'], paddingVertical: space['4'] },
  emptyAction: { alignSelf: 'stretch', marginTop: space['2'] },
  center: { textAlign: 'center' },
  rule: { marginTop: space['4'], textAlign: 'center' },
  refreshing: { marginTop: space['4'] },
});
