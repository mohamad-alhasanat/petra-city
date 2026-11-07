// A provider's opening hours (Q85, Mohamad 2026-11-07): a simple week, each day open (from–to, Petra time) or closed,
// plus a short note. Seasons and exceptions stay in the dashboard. Tokens only; touch targets at least 44 pt. The week's
// rules are in src/content/week.ts.
import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, View } from 'react-native';
import { WEEK_DAYS, space } from '@petra-city/shared';
import type { WeekDay } from '@petra-city/shared';
import type { DayDraft, WeekDraft } from '../content/week';
import { useTheme } from '../theme';
import { AppText } from './index';
import { Problem, TextField } from './form';

export function WeekEditor({
  on,
  onToggle,
  week,
  onChange,
  note,
  onNote,
  problem,
}: {
  on: boolean;
  onToggle: (on: boolean) => void;
  week: WeekDraft;
  onChange: (week: WeekDraft) => void;
  note: string;
  onNote: (note: string) => void;
  problem?: string | null;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const track = { false: colors.border, true: colors.highlightFill };
  const set = (day: WeekDay, change: Partial<DayDraft>) => onChange({ ...week, [day]: { ...week[day], ...change } });
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <View style={styles.grow}>
          <AppText variant="strong" tone="text">
            {t('provider.form.hours')}
          </AppText>
          <AppText variant="small" tone="muted">
            {t('provider.form.hoursHint')}
          </AppText>
        </View>
        <Switch
          value={on}
          onValueChange={onToggle}
          accessibilityLabel={t('provider.form.hours')}
          trackColor={track}
          thumbColor={on ? colors.onHighlightFill : colors.textMuted}
        />
      </View>
      {on &&
        WEEK_DAYS.map((day) => {
          const d = week[day];
          return (
            <View key={day} style={[styles.day, { borderColor: colors.border }]}>
              <View style={styles.row}>
                <AppText variant="strong" tone="text" style={styles.grow}>
                  {t(`days.${day}`)}
                </AppText>
                <AppText tone="muted">{d.open ? t('provider.form.open') : t('provider.form.closed')}</AppText>
                <Switch
                  value={d.open}
                  onValueChange={(open) => set(day, { open })}
                  accessibilityLabel={t('provider.form.openOn', { day: t(`days.${day}`) })}
                  trackColor={track}
                  thumbColor={d.open ? colors.onHighlightFill : colors.textMuted}
                />
              </View>
              {d.open && (
                <View style={styles.times}>
                  <View style={styles.grow}>
                    <TextField
                      label={t('provider.form.from')}
                      value={d.from}
                      onChangeText={(from) => set(day, { from })}
                      placeholder="09:00"
                      keyboardType="numbers-and-punctuation"
                      maxLength={5}
                    />
                  </View>
                  <View style={styles.grow}>
                    <TextField
                      label={t('provider.form.to')}
                      value={d.to}
                      onChangeText={(to) => set(day, { to })}
                      placeholder="17:00"
                      keyboardType="numbers-and-punctuation"
                      maxLength={5}
                    />
                  </View>
                </View>
              )}
            </View>
          );
        })}
      {on && (
        <TextField
          label={t('provider.form.hoursNote')}
          hint={t('provider.form.hoursNoteHint')}
          value={note}
          onChangeText={onNote}
          maxLength={300}
        />
      )}
      <Problem text={problem} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginBottom: space['5'], gap: space['2'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  grow: { flex: 1 },
  day: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space['2'] },
  times: { flexDirection: 'row', gap: space['3'], marginTop: space['2'] },
});
