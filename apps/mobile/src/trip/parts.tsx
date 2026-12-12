// Small parts of Plan my trip (Stage G1, the G canvas boards 3): a counter with − and +, and a time box ("08:00").
import { Clock } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, View } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import { StepButton } from '../bookings/bookParts';
import { fontFamily, useTheme } from '../theme';
import { AppText } from '../ui';
import { Problem } from '../ui/form';
import { normalTime } from './words';

/** A number with − and + (days, adults, children, a child's age). */
export function Counter({
  label,
  hint,
  value,
  min,
  max,
  onChange,
  unit,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** Words after the number ("9 years"). */
  unit?: (value: number) => string;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.counter} accessible={false}>
      <View style={styles.counterText}>
        <AppText variant="strong" tone="text">
          {label}
        </AppText>
        {hint ? (
          <AppText variant="small" tone="muted">
            {hint}
          </AppText>
        ) : null}
      </View>
      <StepButton
        label={t('plan.less', { what: label })}
        disabled={value <= min}
        onPress={() => onChange(Math.max(min, value - 1))}
        minus
      />
      <AppText variant="title" tone="text" style={styles.count}>
        {unit ? unit(value) : String(value)}
      </AppText>
      <StepButton
        label={t('plan.more', { what: label })}
        disabled={value >= max}
        onPress={() => onChange(Math.min(max, value + 1))}
      />
    </View>
  );
}

/** A time of day, typed: tidied when the box is left; `onChange` gets null while it is not a time. */
export function TimeBox({
  label,
  hint,
  value,
  onChange,
  error,
}: {
  label: string;
  hint?: string;
  value: string | null;
  onChange: (value: string | null) => void;
  error?: string | null;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [text, setText] = useState(value ?? '');
  useEffect(() => {
    if (value !== null && value !== normalTime(text)) setText(value);
    // Only a new value from outside replaces what is typed.
  }, [value]);
  const wrong = text.trim() !== '' && normalTime(text) === null;
  return (
    <View style={styles.field}>
      <AppText variant="strong" tone="text">
        {label}
      </AppText>
      <View
        style={[
          styles.timeBox,
          { backgroundColor: colors.surface, borderColor: wrong || error ? colors.attention : colors.border },
        ]}
      >
        <Clock color={colors.highlight} size={20} strokeWidth={2} />
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={hint}
          value={text}
          placeholder="08:00"
          placeholderTextColor={colors.textMuted}
          keyboardType="numbers-and-punctuation"
          maxLength={5}
          onChangeText={(next) => {
            setText(next);
            onChange(normalTime(next));
          }}
          onBlur={() => {
            const tidy = normalTime(text);
            if (tidy) setText(tidy);
          }}
          style={[styles.timeInput, { color: colors.text }]}
        />
      </View>
      {hint ? (
        <AppText variant="small" tone="muted">
          {hint}
        </AppText>
      ) : null}
      <Problem text={wrong ? t('plan.timeWrong') : error} />
    </View>
  );
}

const styles = StyleSheet.create({
  counter: { flexDirection: 'row', alignItems: 'center', gap: space['2'], minHeight: touchTargetMin + space['2'] },
  counterText: { flex: 1, gap: space['1'] / 2 },
  count: { minWidth: space['10'], textAlign: 'center' },
  field: { gap: space['2'], flex: 1, minWidth: 0 },
  timeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
    minHeight: touchTargetMin + space['1'],
    paddingHorizontal: space['3'],
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  timeInput: { flex: 1, minWidth: 0, fontFamily: fontFamily.uiSemiBold, fontSize: 17, paddingVertical: space['2'] },
});
