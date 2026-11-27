// Days as the calendar shows them (B2, Mohamad 2026-11-09; the canvas's Calendar screen, P3), for the provider's month
// and the visitor's next two weeks. Sold out is filled in gold; not operating has an ember outline and its number
// crossed out with a line, so it never depends on colour alone; today has a dot. Every day can be told apart in words too.
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import type { AvailabilityStatus } from '@petra-city/shared';
import { fontFamily, useTheme } from '../theme';
import { AppText } from './index';
import { WEEK_FROM_SUNDAY, dayNumber, longDay, monthWeeks, shortWeekday } from './calendar';

type Marks = Readonly<Record<string, AvailabilityStatus>>;

/** One day: its number, how it is marked, and whether it is today, chosen, or out of reach. */
export function DayCell({
  day,
  status,
  today,
  selected = false,
  inRange = false,
  disabled = false,
  onPress,
}: {
  day: string;
  status: AvailabilityStatus | undefined;
  today: boolean;
  selected?: boolean;
  /** A night between the chosen arrival and departure (a stay's dates, Stage F9). */
  inRange?: boolean;
  disabled?: boolean;
  /** None: the day is only shown (the visitor's two weeks). */
  onPress?: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const soldOut = status === 'sold_out';
  const label = [longDay(day), status ? t(`calendar.${status}`) : null, today ? t('calendar.today') : null]
    .filter(Boolean)
    .join(', ');
  const box = [
    styles.cell,
    inRange && !soldOut && { backgroundColor: colors.surface },
    soldOut && { backgroundColor: colors.highlightFill },
    status === 'not_operating' && { borderColor: colors.attention, borderWidth: 1.5 },
  ];
  const ink = soldOut ? colors.onHighlightFill : disabled ? colors.textMuted : inRange ? colors.highlight : colors.text;
  const number = (
    <>
      <AppText style={[styles.number, { color: ink }]}>{dayNumber(day)}</AppText>
      {/* Crossed out with a line of its own: a text strike-through is not redrawn reliably on Android. */}
      {status === 'not_operating' && <View pointerEvents="none" style={[styles.strike, { backgroundColor: ink }]} />}
      {today && <View style={[styles.dot, { backgroundColor: soldOut ? colors.onHighlightFill : colors.highlight }]} />}
      {selected && <View pointerEvents="none" style={[styles.selected, { borderColor: colors.text }]} />}
    </>
  );
  if (!onPress) {
    return (
      <View style={box} accessible accessibilityLabel={label}>
        {number}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [...box, pressed && styles.pressed]}
    >
      {number}
    </Pressable>
  );
}

/** The names over seven columns of days. */
export function WeekNames({ days }: { days: readonly string[] }) {
  return (
    <View style={styles.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {days.map((day) => (
        <AppText key={day} variant="small" tone="muted" style={styles.weekday}>
          {shortWeekday(day)}
        </AppText>
      ))}
    </View>
  );
}

/** A month in weeks from Sunday; days before `first` or after `last` cannot be chosen. */
export function MonthGrid({
  month,
  today,
  first,
  last,
  marks,
  selected,
  onSelect,
  blockMarked = false,
  range = null,
}: {
  month: string;
  today: string;
  first: string;
  last: string;
  marks: Marks;
  selected: string;
  onSelect: (day: string) => void;
  /** A visitor booking (C2.1): a day marked sold out or not operating cannot be chosen. */
  blockMarked?: boolean;
  /** A stay's dates (Stage F9): the day guests arrive and the day they leave, both chosen, and the nights between. */
  range?: { readonly from: string; readonly to: string | null } | null;
}) {
  return (
    <View style={styles.grid}>
      <WeekNames days={WEEK_FROM_SUNDAY} />
      {monthWeeks(month).map((week, i) => (
        <View key={i} style={styles.row}>
          {week.map((day, j) =>
            day ? (
              <DayCell
                key={day}
                day={day}
                status={marks[day]}
                today={day === today}
                selected={day === selected || (range !== null && (day === range.from || day === range.to))}
                inRange={range !== null && range.to !== null && day > range.from && day < range.to}
                disabled={day < first || day > last || (blockMarked && marks[day] !== undefined)}
                onPress={() => onSelect(day)}
              />
            ) : (
              <View key={`empty-${j}`} style={styles.cell} />
            ),
          )}
        </View>
      ))}
    </View>
  );
}

/** What the marks mean; `only` keeps the ones a view shows. */
export function DayLegend({
  only = ['available', 'sold_out', 'not_operating'],
}: {
  only?: readonly ('available' | AvailabilityStatus)[];
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const swatch = {
    available: { borderColor: colors.border, borderWidth: 1 },
    sold_out: { backgroundColor: colors.highlightFill },
    not_operating: { borderColor: colors.attention, borderWidth: 1.5 },
  } as const;
  return (
    <View style={styles.legend}>
      {only.map((key) => (
        <View key={key} style={styles.legendItem}>
          <View style={[styles.swatch, swatch[key]]} />
          <AppText variant="small" tone="body">
            {t(`calendar.${key}`)}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: space['1'] },
  row: { flexDirection: 'row', gap: space['1'] },
  weekday: { flex: 1, textAlign: 'center' },
  cell: {
    flex: 1,
    height: touchTargetMin,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  number: { fontFamily: fontFamily.uiSemiBold, fontSize: 15, lineHeight: 20 },
  strike: { position: 'absolute', width: space['6'], height: 1.5, borderRadius: radius.full },
  dot: { position: 'absolute', bottom: space['1'], width: space['1'], height: space['1'], borderRadius: radius.full },
  selected: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, borderRadius: radius.lg, borderWidth: 2 },
  pressed: { opacity: 0.85 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space['4'], rowGap: space['2'] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  swatch: { width: space['4'], height: space['4'], borderRadius: radius.sm },
});
