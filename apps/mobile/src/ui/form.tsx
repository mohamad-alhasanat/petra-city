// Form parts for the account screens (step M1.3): a labelled text box with its hint and problem, and a row of choices.
// Tokens only; touch targets at least 44 pt. A problem is shown with an icon in the attention colour and the text in
// the body colour, so it stays readable in both themes.
import { CircleAlert } from 'lucide-react-native';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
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

export function TextField({
  label,
  hint,
  error,
  style,
  multiline,
  ...input
}: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  const { colors } = useTheme();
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
        {...input}
      />
      <Problem text={error} />
    </View>
  );
}

/** One choice among a few (a provider's category). */
export function ChoiceList<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
}: {
  label: string;
  options: readonly { readonly value: T; readonly label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  error?: string | null;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <AppText variant="strong" tone="text">
        {label}
      </AppText>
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
            </Pressable>
          );
        })}
      </View>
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
    paddingHorizontal: space['4'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
