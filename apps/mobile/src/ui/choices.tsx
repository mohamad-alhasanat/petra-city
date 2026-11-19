// Choices as cards, one chosen (Walking preferences, Theme; 2026-11-08): each card is the whole tap target, at least
// 44 pt tall; the chosen one has a highlight border and a filled check. Choosing applies at once.
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText, layout, typeScale } from './index';

export interface Choice<K extends string> {
  readonly key: K;
  readonly title: string;
  /** A line under the title. */
  readonly text?: string;
}

export function Choices<K extends string>({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string;
  options: readonly Choice<K>[];
  /** Null while nothing is chosen yet. */
  selected: K | null;
  onSelect: (key: K) => void;
}) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={layout.gap}>
      {options.map((option) => {
        const on = option.key === selected;
        return (
          <Pressable
            key={option.key}
            onPress={() => onSelect(option.key)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={option.text ? `${option.title}. ${option.text}` : option.title}
            style={({ pressed }) => [
              styles.option,
              { backgroundColor: colors.surface, borderColor: on ? colors.highlight : colors.border },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.text}>
              <AppText variant="strong" tone="text">
                {option.title}
              </AppText>
              {option.text ? (
                <AppText variant="small" tone="muted">
                  {option.text}
                </AppText>
              ) : null}
            </View>
            <View
              style={[
                styles.radio,
                on
                  ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
                  : { borderColor: colors.textMuted },
              ]}
            >
              {on && <Check color={colors.onHighlightFill} size={14} strokeWidth={3} />}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Two to four options side by side in one pill (Tourist Mode | Provider Mode, Listings | Offers; Fitness, how visitors
 * take part). Four or more share one smaller label size, shrunk together when the widest does not fit (a 360 dp
 * phone), so no label looks smaller than the others.
 */
export function Segmented<K extends string>({
  label,
  items,
  selected,
  onSelect,
}: {
  label: string;
  items: readonly { key: K; label: string }[];
  selected: K;
  onSelect: (key: K) => void;
}) {
  const { colors } = useTheme();
  const many = items.length > 3;
  // Four or more: each label's width at the full size, and the room one segment leaves for its label.
  const [widths, setWidths] = useState<Readonly<Record<string, number>>>({});
  const [room, setRoom] = useState<number | null>(null);
  const widest = Math.max(0, ...items.map((item) => widths[item.key] ?? 0));
  const measured = many && room !== null && items.every((item) => widths[item.key] !== undefined);
  // A little room kept spare: text drawn smaller is not exactly in proportion, and a pixel over cuts the label.
  const fits = (room ?? 0) * FIT_SHARE;
  const scale = measured && widest > fits ? Math.max(MIN_SCALE, fits / widest) : 1;
  const size = typeScale.segment;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[styles.segmented, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      {many && (
        // Measured once, out of sight: the labels at their full size.
        <View
          style={styles.measure}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {items.map((item) => (
            <Text
              key={item.key}
              style={typeScale.segment}
              numberOfLines={1}
              onLayout={(e) => {
                const width = e.nativeEvent.layout.width;
                setWidths((all) => (all[item.key] === width ? all : { ...all, [item.key]: width }));
              }}
            >
              {item.label}
            </Text>
          ))}
        </View>
      )}
      {items.map((item, i) => {
        const on = item.key === selected;
        return (
          <Pressable
            key={item.key}
            onPress={() => {
              if (!on) onSelect(item.key);
            }}
            onLayout={
              many && i === 0
                ? (e) => {
                    const free = e.nativeEvent.layout.width - 2 * styles.segmentMany.paddingHorizontal;
                    setRoom((was) => (was === free ? was : free));
                  }
                : undefined
            }
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            style={({ pressed }) => [
              styles.segment,
              many && styles.segmentMany,
              on && { backgroundColor: colors.highlightFill },
              pressed && !on && styles.pressed,
            ]}
          >
            <AppText
              variant={many ? 'segment' : 'strong'}
              numberOfLines={1}
              // Until the labels are measured (and with fewer options), each fits on its own.
              fit={!measured}
              style={[
                { color: on ? colors.onHighlightFill : colors.textBody },
                scale < 1 && { fontSize: size.fontSize * scale, lineHeight: size.lineHeight * scale },
              ]}
            >
              {item.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The smallest a four-way switch's labels shrink to, as `fit` does. */
const MIN_SCALE = 0.7;
/** The share of a segment's room its widest label may take. */
const FIT_SHARE = 0.94;

const styles = StyleSheet.create({
  segmented: {
    flexDirection: 'row',
    gap: space['1'],
    padding: space['1'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segment: {
    flex: 1,
    minHeight: touchTargetMin,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space['3'],
  },
  segmentMany: { paddingHorizontal: space['1'] },
  measure: { position: 'absolute', opacity: 0, alignItems: 'flex-start' },
  option: {
    minHeight: touchTargetMin + space['5'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingHorizontal: space['4'],
    paddingVertical: space['3'],
    borderRadius: radius.xl,
    borderWidth: 1,
  },
  pressed: { opacity: 0.85 },
  text: { flex: 1, gap: space['1'] },
  radio: {
    width: space['6'],
    height: space['6'],
    borderRadius: radius.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
