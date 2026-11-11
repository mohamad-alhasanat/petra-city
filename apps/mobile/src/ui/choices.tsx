// Choices as cards, one chosen (Walking preferences, Theme; 2026-11-08): each card is the whole tap target, at least
// 44 pt tall; the chosen one has a highlight border and a filled check. Choosing applies at once.
import { Check } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText, layout } from './index';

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

/** Two or three options side by side in one pill (Tourist Mode | Provider Mode, Listings | Offers). */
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
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[styles.segmented, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      {items.map((item) => {
        const on = item.key === selected;
        return (
          <Pressable
            key={item.key}
            onPress={() => {
              if (!on) onSelect(item.key);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            style={({ pressed }) => [
              styles.segment,
              on && { backgroundColor: colors.highlightFill },
              pressed && !on && styles.pressed,
            ]}
          >
            <AppText
              variant="strong"
              numberOfLines={1}
              fit
              style={{ color: on ? colors.onHighlightFill : colors.textBody }}
            >
              {item.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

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
