// The search bar of Accommodation (Stage F9; Mohamad, 2026-11-26, Q169; canvas board 1): "Add your dates" and the party
// before any dates; with them, the dates and nights, the party, and a way to clear them. Without signal it reads
// "Connect to search by dates" and every place shows as before. Under the cards, the places it leaves out and why.
import type { TFunction } from 'i18next';
import { BedDouble, CalendarDays, WifiOff, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import type { StaySearch } from '../bookings/staySearch';
import { searchDays, searchParty } from '../bookings/staySearch';
import { useTheme } from '../theme';
import { AppText, Button } from './index';

export function StaySearchBar({
  search,
  party,
  open,
  onOpen,
  onClear,
}: {
  search: StaySearch | null;
  party: Pick<StaySearch, 'rooms' | 'adults' | 'ages'>;
  /** Booking is open for this visitor (true), unknown or offline (null), or off (false: no bar). */
  open: boolean | null;
  onOpen: () => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (open === false) return null;
  if (open === null) {
    return (
      <View style={[styles.bar, styles.off, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <WifiOff color={colors.textMuted} size={20} strokeWidth={2} />
        <AppText variant="small" tone="muted" style={styles.grow}>
          {t('stays.search.offline')}
        </AppText>
      </View>
    );
  }
  const line1 = search ? searchDays(search) : t('stays.search.add');
  const line2 = search
    ? `${t('stays.nights', { count: search.nights })} · ${searchParty(t, search)}`
    : searchParty(t, party);
  return (
    <View
      style={[styles.bar, { borderColor: search ? colors.highlight : colors.border, backgroundColor: colors.surface }]}
    >
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${line1}, ${line2}`}
        accessibilityHint={t('stays.search.hint')}
        style={({ pressed }) => [styles.open, pressed && styles.pressed]}
      >
        <CalendarDays color={colors.highlight} size={22} strokeWidth={2} />
        <View style={styles.grow}>
          <AppText variant="strong" tone="text" numberOfLines={2}>
            {line1}
          </AppText>
          <AppText variant="small" tone="muted" numberOfLines={2}>
            {line2}
          </AppText>
        </View>
      </Pressable>
      {search && (
        <Pressable
          onPress={onClear}
          accessibilityRole="button"
          accessibilityLabel={t('stays.search.clear')}
          style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
        >
          <X color={colors.textMuted} size={20} strokeWidth={2} />
        </Pressable>
      )}
    </View>
  );
}

/** Why places are left out with the dates (canvas board 1): no room that fits, or not booked in the app yet. */
export function hiddenWords(t: TFunction, noRoom: number, notBooked: number): string | null {
  const total = noRoom + notBooked;
  if (total === 0) return null;
  const reasons = [
    noRoom > 0 ? t('stays.hidden.noRoom', { count: noRoom }) : null,
    notBooked > 0 ? t('stays.hidden.notBooked', { count: notBooked }) : null,
  ].filter(Boolean);
  return t('stays.hidden.line', { count: total, reasons: reasons.join(', ') });
}

export function HiddenStays({
  words,
  onClear,
  empty = false,
}: {
  words: string | null;
  onClear: () => void;
  /** No place has rooms for the party: the empty state, with its icon. */
  empty?: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.hidden, empty && styles.empty]}>
      {empty && <BedDouble color={colors.highlight} size={40} strokeWidth={2} />}
      {empty && (
        <AppText variant="title" tone="text" style={styles.emptyTitle}>
          {t('stays.search.noneTitle')}
        </AppText>
      )}
      {words && (
        <AppText variant="small" tone="muted">
          {words}
        </AppText>
      )}
      <Button kind="outline" label={t('stays.search.clearDates')} onPress={onClear} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    marginHorizontal: space['5'],
    marginTop: space['4'],
    minHeight: touchTargetMin + space['4'],
    borderRadius: radius.xl,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  off: { paddingHorizontal: space['4'], gap: space['3'] },
  open: {
    flex: 1,
    minHeight: touchTargetMin + space['4'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingStart: space['4'],
    paddingEnd: space['2'],
    paddingVertical: space['2'],
  },
  clear: {
    minWidth: touchTargetMin,
    minHeight: touchTargetMin,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: space['1'],
  },
  grow: { flex: 1 },
  pressed: { opacity: 0.85 },
  hidden: { paddingHorizontal: space['5'], paddingTop: space['4'], gap: space['3'] },
  empty: { alignItems: 'center', paddingTop: space['8'] },
  emptyTitle: { textAlign: 'center' },
});
