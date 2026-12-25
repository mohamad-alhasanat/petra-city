// The inbox's parts (B4, Mohamad 2026-11-09; the canvas's Notifications screen, T10): a notification's icon, its row
// (Notifications and Provider Mode's Today), and the bell on the Account tab with its dot. Its words, where it opens
// and when it came are in inbox.ts.
import {
  Bell,
  CalendarCheck,
  CalendarClock,
  CalendarX,
  CircleAlert,
  CircleCheck,
  Megaphone,
  MessageSquare,
  ShieldCheck,
  Star,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import type { AccountNotificationView, NotificationKind } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText } from '../ui';
import { needsChange, notificationWords, readInFull, whenLabel } from './inbox';

export function kindIcon(kind: NotificationKind): LucideIcon {
  if (kind === 'update') return Megaphone;
  if (kind === 'booking_confirmed' || kind === 'booking_new') return CalendarCheck;
  // A shared departure decided at its deadline (Stage H3).
  if (kind === 'shared_ride_runs' || kind === 'departure_runs') return CalendarCheck;
  if (kind === 'shared_ride_cancelled' || kind === 'departure_cancelled') return CalendarX;
  if (kind === 'booking_waiting' || kind === 'booking_request') return CalendarClock;
  if (kind.startsWith('booking_')) return CalendarX;
  if (kind === 'review_new') return Star;
  if (kind === 'review_replied') return MessageSquare;
  if (kind === 'application_approved') return ShieldCheck;
  return needsChange(kind) ? CircleAlert : CircleCheck;
}

/**
 * One notification, for a RowGroup: its icon (gold, or ember when it asks for a change), title, line and when it came,
 * and a gold dot while it is new.
 */
export function NotificationRow({
  item,
  now,
  onPress,
}: {
  item: AccountNotificationView;
  now: Date;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const Icon = kindIcon(item.kind);
  const warn = needsChange(item.kind);
  const words = notificationWords(t, item);
  const when = whenLabel(t, item.created_at, now);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      // Read out as sentences: a line that ends its own sentence gets no second full stop (H3 try-out, 2026-12-25).
      accessibilityLabel={[words.title, words.text, when, item.read ? null : t('notifications.new')]
        .filter(Boolean)
        .map((part) => String(part).replace(/[.!?…]+$/, ''))
        .join('. ')}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.bg }]}
    >
      <View style={[styles.icon, { backgroundColor: warn ? colors.attention : colors.bg }]}>
        <Icon color={warn ? colors.onAttention : colors.highlight} size={20} strokeWidth={2} />
      </View>
      <View style={styles.text}>
        <AppText variant="strong" tone="text">
          {words.title}
        </AppText>
        {words.text !== '' && <AppText numberOfLines={readInFull(item.kind) ? undefined : 3}>{words.text}</AppText>}
        <AppText variant="small" tone="muted">
          {item.read ? when : `${when} · ${t('notifications.new')}`}
        </AppText>
      </View>
      {!item.read && <View style={[styles.newDot, { backgroundColor: colors.highlightFill }]} />}
    </Pressable>
  );
}

/** The bell over the Account tab's photo, with a dot when something is new. */
export function NotificationsBell({ unread, onPress }: { unread: number; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? t('notifications.bellNew', { count: unread }) : t('notifications.title')}
      style={({ pressed }) => [
        styles.bell,
        { backgroundColor: colors.surface, borderColor: colors.border },
        pressed && styles.pressed,
      ]}
    >
      <Bell color={colors.text} size={22} strokeWidth={2} />
      {unread > 0 && (
        <View style={[styles.bellDot, { backgroundColor: colors.highlightFill, borderColor: colors.surface }]} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space['3'],
    minHeight: touchTargetMin + space['3'],
    paddingVertical: space['4'],
    paddingHorizontal: space['4'],
  },
  icon: {
    width: space['8'] + space['1'],
    height: space['8'] + space['1'],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: space['1'] },
  newDot: {
    width: space['2'] + space['1'] / 2,
    height: space['2'] + space['1'] / 2,
    borderRadius: radius.full,
    marginTop: space['2'],
  },
  bell: {
    width: touchTargetMin,
    height: touchTargetMin,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellDot: {
    position: 'absolute',
    top: space['2'],
    end: space['2'],
    width: space['3'],
    height: space['3'],
    borderRadius: radius.full,
    borderWidth: 2,
  },
  pressed: { opacity: 0.85 },
});
