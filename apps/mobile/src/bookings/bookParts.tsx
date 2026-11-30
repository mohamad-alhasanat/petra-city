// Parts shared by the booking screens (C2.1, Stage F5; a transport trip's, Stage F7): the cancellation rule as a date and
// what comes back, a line of the check (label and value), and the round month and minus/plus buttons (44 pt).
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { freeUntilOf, radius, space, touchTargetMin } from '@petra-city/shared';
import type { BookingCancellation } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText } from '../ui';
import { TextField } from '../ui/form';
import { jod, momentWords } from './parts';

/** The listing's cancellation rule for this booking (Q156): a date and what comes back. */
export function CancellationLines({
  cancellation,
  startsAt,
  total,
}: {
  cancellation: BookingCancellation;
  startsAt: Date;
  total: number;
}) {
  const { t } = useTranslation();
  const until = freeUntilOf(cancellation, startsAt);
  const [title, hint] =
    cancellation === 'non_refundable'
      ? [t('bookings.nonRefundable'), t('bookings.nonRefundableBack', { amount: jod(total) })]
      : until && until.getTime() > Date.now()
        ? [
            t('bookings.refundUntil', { date: momentWords(until.toISOString()) }),
            t('bookings.freeCancelBack', { amount: jod(total) }),
          ]
        : [t('bookings.noFreeCancellation'), t('bookings.noFreeCancellationHint')];
  return (
    <>
      <AppText variant="strong" tone="text" style={styles.gapTop}>
        {title}
      </AppText>
      <AppText variant="small" tone="muted">
        {hint}
      </AppText>
      <AppText variant="small" tone="muted">
        {t('bookings.noRefundStarted')}
      </AppText>
    </>
  );
}

/**
 * The visitor's phone on the check step (C4, Q266), and what is shared with it (Q262–Q264): their name and phone go to
 * the provider once the booking is confirmed and its free cancellation ends (at confirmation when none is left), until
 * 3 days after it ends; before that, questions go through Petra City.
 */
export function ContactPhoneField({
  value,
  onChange,
  error,
  cancellation,
  startsAt,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  cancellation: BookingCancellation;
  startsAt: Date;
}) {
  const { t } = useTranslation();
  const until = freeUntilOf(cancellation, startsAt);
  const shared =
    until && until.getTime() > Date.now()
      ? t('bookings.contactShared', { date: momentWords(until.toISOString()) })
      : t('bookings.contactSharedNow');
  return (
    <View style={styles.contact}>
      <TextField
        label={t('bookings.phone')}
        hint={t('bookings.phoneHint')}
        value={value}
        onChangeText={onChange}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        maxLength={32}
        error={error}
      />
      <AppText variant="small" tone="muted">
        {shared}
      </AppText>
    </View>
  );
}

/** One line of the check: its label, and its value at the end. */
export function Line({
  label,
  value,
  first = false,
  strong = false,
}: {
  label: string;
  value: string;
  first?: boolean;
  strong?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.line, !first && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
      <AppText tone={strong ? 'text' : 'muted'} variant={strong ? 'strong' : undefined} style={styles.lineLabel}>
        {label}
      </AppText>
      <AppText tone={strong ? 'highlight' : 'text'} variant={strong ? 'title' : undefined} style={styles.lineValue}>
        {value}
      </AppText>
    </View>
  );
}

export function MonthButton({
  label,
  disabled,
  onPress,
  back = false,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
  back?: boolean;
}) {
  const { colors } = useTheme();
  const Icon = back ? ChevronLeft : ChevronRight;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.round, { opacity: disabled ? 0.35 : pressed ? 0.7 : 1 }]}
    >
      <Icon color={colors.text} size={22} strokeWidth={2} />
    </Pressable>
  );
}

export function StepButton({
  label,
  disabled,
  onPress,
  minus = false,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
  minus?: boolean;
}) {
  const { colors } = useTheme();
  const Icon = minus ? Minus : Plus;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.round,
        styles.bordered,
        { borderColor: colors.border, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      <Icon color={colors.text} size={18} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  contact: { gap: space['2'] },
  gapTop: { marginTop: space['3'] },
  round: {
    width: touchTargetMin,
    height: touchTargetMin,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bordered: { borderWidth: StyleSheet.hairlineWidth },
  // A long label wraps; a short value ("60 JOD") stays on one line, a long one wraps in its share.
  lineLabel: { flex: 1 },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space['3'],
    minHeight: touchTargetMin + space['1'],
    paddingVertical: space['2'],
  },
  lineValue: { flexShrink: 0, maxWidth: '65%', textAlign: 'right' },
});
