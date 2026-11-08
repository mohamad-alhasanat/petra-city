// Grouped rows (Account, 2026-11-08): a quiet card of rows split by hairlines. A row is at least 56 pt tall, with an
// icon, a title, an optional line under it, a value, and a chevron when it opens another screen.
import { ChevronRight } from 'lucide-react-native';
import { Children, isValidElement } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import { fontFamily, useTheme } from '../theme';
import { AppText } from './index';

type Icon = typeof ChevronRight;

/** Rows in one card, with an optional heading above it. */
export function RowGroup({
  title,
  children,
  style,
}: {
  title?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={style}>
      {title && (
        <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
          {title}
        </AppText>
      )}
      <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {rows.map((row, i) => (
          <View key={row.key ?? i} style={i > 0 && [styles.divider, { borderTopColor: colors.border }]}>
            {row}
          </View>
        ))}
      </View>
    </View>
  );
}

/** A row's icon in its round frame. */
export function RowIcon({ icon: IconShape }: { icon: Icon }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.icon, { backgroundColor: colors.bg }]}>
      <IconShape color={colors.highlight} size={20} strokeWidth={2} />
    </View>
  );
}

export function Row({
  icon,
  title,
  hint,
  value,
  onPress,
  disabled,
  accessibilityHint,
  chevron,
}: {
  icon?: Icon;
  title: string;
  /** A line under the title. */
  hint?: string | null;
  /** A short value on the right (the current choice, a size). */
  value?: string | null;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityHint?: string;
  /** Shown when the row opens something, unless set to false (a row that acts in place). */
  chevron?: boolean;
}) {
  const { colors } = useTheme();
  const body = (
    <>
      {icon && <RowIcon icon={icon} />}
      <View style={styles.text}>
        <AppText tone="text">{title}</AppText>
        {hint ? (
          <AppText variant="small" tone="muted">
            {hint}
          </AppText>
        ) : null}
      </View>
      {value ? (
        <AppText variant="small" tone="muted" style={styles.value}>
          {value}
        </AppText>
      ) : null}
      {(chevron ?? onPress !== undefined) && <ChevronRight color={colors.textMuted} size={20} strokeWidth={2} />}
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={[title, hint, value].filter(Boolean).join(', ')}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.bg }, disabled && styles.disabled]}
    >
      {body}
    </Pressable>
  );
}

/**
 * The account's picture: the first letter of its name in a gold ring. A business (`square`) shows the first letters of
 * its first two words in a rounded square.
 */
export function Monogram({
  name,
  size = space['12'] + space['2'],
  square = false,
}: {
  name: string;
  size?: number;
  square?: boolean;
}) {
  const { colors } = useTheme();
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letter =
    (square ? words.slice(0, 2) : words.slice(0, 1))
      .map((word) => Array.from(word)[0] ?? '')
      .join('')
      .toLocaleUpperCase('en') || '?';
  return (
    <View
      style={[
        styles.monogram,
        square && styles.square,
        { width: size, height: size, borderColor: colors.highlight, backgroundColor: colors.surface },
      ]}
    >
      <Text
        style={{
          fontFamily: fontFamily.display,
          fontSize: Math.round(size * (letter.length > 1 ? 0.32 : 0.4)),
          lineHeight: Math.round(size * 0.52),
          color: colors.highlight,
        }}
      >
        {letter}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { marginBottom: space['3'] },
  group: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  row: {
    minHeight: touchTargetMin + space['3'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingHorizontal: space['4'],
    paddingVertical: space['3'],
  },
  disabled: { opacity: 0.6 },
  icon: {
    width: space['8'] + space['1'],
    height: space['8'] + space['1'],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: space['1'] / 2 },
  value: { flexShrink: 1, maxWidth: '45%', textAlign: 'right' },
  monogram: {
    borderRadius: radius.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  square: { borderRadius: radius.xl },
});
