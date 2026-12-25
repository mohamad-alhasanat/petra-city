// Form parts for the account screens (step M1.3): a labelled text box with its hint and problem, and a row of choices.
// Tokens only; touch targets at least 44 pt. A problem is shown with an icon in the attention colour and the text in
// the body colour, so it stays readable in both themes.
import { Check, CircleAlert, Clock } from 'lucide-react-native';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import { radius, space, touchTargetMin, westernDigits } from '@petra-city/shared';
import { fontFamily, useTheme } from '../theme';
import { AppText, typeScale } from './index';

/** A problem under a box, or above a button. */
export function Problem({ text }: { text: string | null | undefined }) {
  const { colors } = useTheme();
  if (!text) return null;
  return (
    <View accessibilityRole="alert" style={styles.problem}>
      <CircleAlert color={colors.attention} size={18} strokeWidth={2} />
      <AppText variant="small" tone="text" style={styles.problemText}>
        {text}
      </AppText>
    </View>
  );
}

/** Keyboards for numbers: what they type is read as 0–9, so an Arabic keyboard's ١٠٠ is 100 (Q341, 2026-12-25). */
const NUMBER_KEYBOARDS: ReadonlySet<TextInputProps['keyboardType']> = new Set([
  'number-pad',
  'decimal-pad',
  'numeric',
  'phone-pad',
]);

export function TextField({
  label,
  hint,
  error,
  style,
  multiline,
  onChangeText,
  ...input
}: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  const { colors } = useTheme();
  const numbers = NUMBER_KEYBOARDS.has(input.keyboardType);
  return (
    <View style={styles.field}>
      <AppText variant="strong" tone="text">
        {label}
      </AppText>
      {hint && (
        <AppText variant="small" tone="muted">
          {hint}
        </AppText>
      )}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        multiline={multiline}
        style={[
          styles.input,
          multiline && styles.multiline,
          {
            color: colors.text,
            backgroundColor: colors.surface,
            borderColor: error ? colors.attention : colors.border,
          },
          style,
        ]}
        onChangeText={onChangeText && numbers ? (text) => onChangeText(westernDigits(text)) : onChangeText}
        {...input}
      />
      <Problem text={error} />
    </View>
  );
}

/**
 * One choice among a few (a provider's category); `footer` ends the list ("Not in the list? Add it", Part 4). An option
 * may say more under its name (a transport listing's services, Stage F7).
 */
export function ChoiceList<T extends string>({
  label,
  hint,
  options,
  value,
  onChange,
  error,
  footer,
}: {
  label: string;
  hint?: string;
  options: readonly { readonly value: T; readonly label: string; readonly hint?: string }[];
  value: T | null;
  onChange: (value: T) => void;
  error?: string | null;
  footer?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <AppText variant="strong" tone="text">
        {label}
      </AppText>
      {hint ? (
        <AppText variant="small" tone="muted">
          {hint}
        </AppText>
      ) : null}
      <View accessibilityRole="radiogroup" style={styles.choices}>
        {options.map((option) => {
          const on = option.value === value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onChange(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={[
                styles.choice,
                on
                  ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
                  : { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <AppText variant="strong" style={{ color: on ? colors.onHighlightFill : colors.text }}>
                {option.label}
              </AppText>
              {option.hint ? (
                <AppText variant="small" style={{ color: on ? colors.onHighlightFill : colors.textMuted }}>
                  {option.hint}
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {footer}
      <Problem text={error} />
    </View>
  );
}

/**
 * A yes or no as a switch, its words beside it (a transport listing's both ways and vehicle comfort, Stage F7): the whole
 * row toggles it, and screen readers hear one switch.
 */
export function SwitchField({
  label,
  hint,
  value,
  onChange,
  error,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  error?: string | null;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <Pressable
        onPress={() => onChange(!value)}
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ checked: value }}
        style={({ pressed }) => [styles.switchRow, pressed && styles.pressed]}
      >
        <View style={styles.problemText}>
          <AppText variant="strong" tone="text">
            {label}
          </AppText>
          {hint ? (
            <AppText variant="small" tone="muted">
              {hint}
            </AppText>
          ) : null}
        </View>
        <Switch
          value={value}
          onValueChange={onChange}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          trackColor={{ false: colors.border, true: colors.highlightFill }}
          thumbColor={value ? colors.onHighlightFill : colors.text}
          ios_backgroundColor={colors.border}
        />
      </Pressable>
      <Problem text={error} />
    </View>
  );
}

/**
 * Several choices as chips that wrap (a listing's details, B1: what is included, languages): each chip toggles, the
 * chosen ones filled in gold with a check (a clock for the provider's own option waiting for Petra City's review,
 * Part 4). The values stay in the list's order; `footer` ends the chips ("Add your own").
 */
export function MultiChoiceList<T extends string>({
  label,
  hint,
  options,
  values,
  onChange,
  empty,
  error,
  footer,
  max,
  maxText,
  ordered = false,
}: {
  label: string;
  hint?: string;
  options: readonly { readonly value: T; readonly label: string; readonly waiting?: boolean }[];
  values: readonly T[];
  onChange: (values: T[]) => void;
  /** Shown instead of the chips when the list has no options yet. */
  empty?: string;
  error?: string | null;
  footer?: ReactNode;
  /** The most that may be chosen (Part 5: up to 3 types); `maxText` says so when one more is tapped. */
  max?: number;
  maxText?: string;
  /** Keep the values in the order tapped (a listing's types: the first is the main one), not the list's order. */
  ordered?: boolean;
}) {
  const { colors } = useTheme();
  const [full, setFull] = useState(false);
  const toggle = (value: T) => {
    if (values.includes(value)) {
      setFull(false);
      onChange(values.filter((v) => v !== value));
      return;
    }
    if (max !== undefined && values.length >= max) {
      setFull(true);
      return;
    }
    setFull(false);
    onChange(
      ordered ? [...values, value] : options.map((o) => o.value).filter((v) => v === value || values.includes(v)),
    );
  };
  return (
    <View style={styles.field}>
      <AppText variant="strong" tone="text">
        {label}
      </AppText>
      {hint ? (
        <AppText variant="small" tone="muted">
          {hint}
        </AppText>
      ) : null}
      {/* At the most (Part 5): said where the chips start, so it is seen where the person taps. */}
      <Problem text={full ? maxText : null} />
      {options.length === 0 && empty ? (
        <>
          <AppText tone="muted">{empty}</AppText>
          {footer}
        </>
      ) : (
        <View accessibilityLabel={label} style={styles.wrap}>
          {options.map((option) => {
            const on = values.includes(option.value);
            // At the most, the others fade until one is unticked.
            const waitsForRoom = !on && max !== undefined && values.length >= max;
            return (
              <Pressable
                key={option.value}
                onPress={() => toggle(option.value)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on, disabled: waitsForRoom }}
                style={({ pressed }) => [
                  styles.chip,
                  on
                    ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
                    : { backgroundColor: colors.surface, borderColor: colors.border },
                  waitsForRoom && styles.faded,
                  pressed && styles.pressed,
                ]}
              >
                {on &&
                  (option.waiting ? (
                    <Clock color={colors.onHighlightFill} size={16} strokeWidth={2} />
                  ) : (
                    <Check color={colors.onHighlightFill} size={16} strokeWidth={2.5} />
                  ))}
                <AppText
                  variant="strong"
                  style={[styles.chipText, { color: on ? colors.onHighlightFill : colors.text }]}
                >
                  {option.label}
                </AppText>
              </Pressable>
            );
          })}
          {footer}
        </View>
      )}
      <Problem text={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space['2'], marginBottom: space['5'] },
  input: {
    ...typeScale.body,
    fontFamily: fontFamily.ui,
    minHeight: touchTargetMin,
    paddingHorizontal: space['4'],
    paddingVertical: space['2'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  multiline: { minHeight: touchTargetMin * 3, textAlignVertical: 'top', paddingTop: space['3'] },
  problem: { flexDirection: 'row', alignItems: 'flex-start', gap: space['2'] },
  problemText: { flex: 1 },
  choices: { gap: space['2'] },
  choice: {
    minHeight: touchTargetMin,
    justifyContent: 'center',
    paddingVertical: space['2'],
    paddingHorizontal: space['4'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2'] },
  chip: {
    // A long option wraps inside the screen instead of running off its edge.
    maxWidth: '100%',
    minHeight: touchTargetMin,
    paddingVertical: space['2'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['1'] + space['1'] / 2,
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: { flexShrink: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space['3'], minHeight: touchTargetMin },
  faded: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
});
