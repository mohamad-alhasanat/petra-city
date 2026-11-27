// A room type's prices for chosen dates in Provider Mode (Stage F9; Mohamad, 2026-11-26, Q233; canvas board 7):
// holidays or seasons at another price per night, up to 10, never overlapping; every other night uses the room's usual
// price. Each is its first and last night, picked on a month, and its price; changed or removed (asked once more).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  BOOKING_DAYS_AHEAD,
  MAX_SEASONS,
  MAX_STAY_NIGHTS,
  addDays,
  formatJod,
  parseJod,
  petraDate,
  radius,
  space,
  touchTargetMin,
} from '@petra-city/shared';
import { MonthButton } from '../bookings/bookParts';
import { useTheme } from '../theme';
import { AppText, Button, Card } from '../ui';
import { addMonths, monthName, monthOf } from '../ui/calendar';
import { MonthGrid } from '../ui/days';
import { TextLink } from '../ui/detail';
import { Problem, TextField } from '../ui/form';
import { Sheet } from '../ui/Sheet';
import type { SeasonDraft } from './draft';
import { RemoveAsk } from './RemoveAsk';

/** "20 Dec 2026" for a night (YYYY-MM-DD). */
export const nightWords = (day: string): string =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

/** A night picked on a month (in a sheet): its words, or "Choose a night". */
function NightBox({
  label,
  value,
  first,
  last,
  onChange,
  error,
}: {
  label: string;
  value: string;
  first: string;
  last: string;
  onChange: (day: string) => void;
  error?: string | null;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const today = petraDate(new Date());
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(monthOf(value || first));
  return (
    <View style={styles.box}>
      <AppText variant="strong" tone="text">
        {label}
      </AppText>
      <Pressable
        onPress={() => {
          setMonth(monthOf(value || first));
          setOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value ? nightWords(value) : t('provider.stay.chooseNight')}`}
        style={({ pressed }) => [
          styles.night,
          { borderColor: error ? colors.attention : colors.border, backgroundColor: colors.surface },
          pressed && styles.pressed,
        ]}
      >
        <AppText tone={value ? 'text' : 'muted'}>{value ? nightWords(value) : t('provider.stay.chooseNight')}</AppText>
      </Pressable>
      <Problem text={error} />
      <Sheet visible={open} title={label} onClose={() => setOpen(false)}>
        <View style={styles.monthBar}>
          <MonthButton
            label={t('calendar.previous')}
            disabled={month <= monthOf(first)}
            onPress={() => setMonth(addMonths(month, -1))}
            back
          />
          <AppText variant="title" tone="text">
            {monthName(month)}
          </AppText>
          <MonthButton
            label={t('calendar.next')}
            disabled={month >= monthOf(last)}
            onPress={() => setMonth(addMonths(month, 1))}
          />
        </View>
        <MonthGrid
          month={month}
          today={today}
          first={first}
          last={last}
          marks={{}}
          selected={value}
          onSelect={(day) => {
            onChange(day);
            setOpen(false);
          }}
        />
      </Sheet>
    </View>
  );
}

export function SeasonsField({
  seasons,
  onChange,
  error,
}: {
  seasons: readonly SeasonDraft[];
  onChange: (next: SeasonDraft[]) => void;
  /** A problem the API named with the dates, from the last send. */
  error?: string | null;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const today = petraDate(new Date());
  const last = addDays(today, BOOKING_DAYS_AHEAD + MAX_STAY_NIGHTS);
  // The dates being written: a new one (index = length) or one changed; null while none is open.
  const [editing, setEditing] = useState<number | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [price, setPrice] = useState('');
  const [checked, setChecked] = useState(false);

  function open(index: number) {
    const s = seasons[index];
    setEditing(index);
    setFrom(s?.from ?? '');
    setTo(s?.to ?? '');
    setPrice(s?.price ?? '');
    setChecked(false);
  }

  const others = seasons.filter((_, i) => i !== editing);
  const overlap = from && to ? others.find((o) => !(to < o.from || from > o.to)) : undefined;
  const problems = {
    from: from === '' ? t('provider.stay.seasonNeedNight') : null,
    to: to === '' ? t('provider.stay.seasonNeedNight') : from && to < from ? t('provider.stay.seasonEndsBefore') : null,
    overlap: overlap
      ? t('provider.stay.seasonOverlap', { from: nightWords(overlap.from), to: nightWords(overlap.to) })
      : null,
    price: parseJod(price) === null ? t('accountErrors.fields.number_invalid') : null,
  };
  const blocked = Object.values(problems).some((p) => p !== null);

  function keep() {
    setChecked(true);
    if (blocked || editing === null) return;
    const season: SeasonDraft = { from, to, price: price.trim() };
    const next = [...seasons];
    if (editing >= next.length) next.push(season);
    else next[editing] = season;
    onChange(next.sort((a, b) => a.from.localeCompare(b.from)));
    setEditing(null);
  }

  return (
    <View style={styles.field}>
      <AppText variant="small" tone="muted">
        {t('provider.stay.seasonsHint', { max: MAX_SEASONS })}
      </AppText>
      {seasons.map((s, i) =>
        editing === i ? null : (
          <Card key={`${s.from}-${s.to}`} style={styles.season}>
            <View style={styles.grow}>
              <AppText variant="strong" tone="text">
                {t('provider.stay.seasonDates', { from: nightWords(s.from), to: nightWords(s.to) })}
              </AppText>
              <AppText variant="small" tone="highlight">
                {parseJod(s.price) !== null
                  ? t('provider.stay.aNight', { price: formatJod(parseJod(s.price) ?? 0) })
                  : t('provider.stay.noPrice')}
              </AppText>
            </View>
            <TextLink label={t('provider.stay.seasonChange')} onPress={() => open(i)} />
          </Card>
        ),
      )}
      {editing !== null ? (
        <Card style={[styles.form, { borderColor: colors.highlight }]}>
          <AppText variant="strong" tone="text">
            {editing >= seasons.length
              ? t('provider.stay.seasonNew')
              : t('provider.stay.seasonNumber', { n: editing + 1 })}
          </AppText>
          <NightBox
            label={t('provider.stay.seasonFrom')}
            value={from}
            first={today}
            last={last}
            onChange={setFrom}
            error={checked ? problems.from : null}
          />
          <NightBox
            label={t('provider.stay.seasonTo')}
            value={to}
            first={from || today}
            last={last}
            onChange={setTo}
            error={checked ? problems.to : null}
          />
          {problems.overlap && <Problem text={problems.overlap} />}
          <TextField
            label={t('provider.stay.seasonPrice')}
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            error={checked ? problems.price : null}
          />
          <View style={styles.buttons}>
            <View style={styles.grow}>
              <Button kind="outline" label={t('common.cancel')} onPress={() => setEditing(null)} />
            </View>
            <View style={styles.grow}>
              <Button label={t('provider.stay.seasonKeep')} onPress={keep} />
            </View>
          </View>
          {editing < seasons.length && (
            <RemoveAsk
              label={t('provider.stay.seasonRemove')}
              question={t('provider.stay.seasonRemoveAsk')}
              onRemove={() => {
                onChange(seasons.filter((_, i) => i !== editing));
                setEditing(null);
              }}
            />
          )}
        </Card>
      ) : seasons.length < MAX_SEASONS ? (
        <TextLink label={t('provider.stay.seasonAdd')} onPress={() => open(seasons.length)} />
      ) : (
        <AppText variant="small" tone="muted">
          {t('provider.stay.seasonsFull', { max: MAX_SEASONS })}
        </AppText>
      )}
      <Problem text={error} />
      <AppText variant="small" tone="muted">
        {t('provider.stay.seasonsNote')}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space['3'], marginBottom: space['5'] },
  season: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  form: { gap: space['3'], borderWidth: 1 },
  box: { gap: space['2'] },
  night: {
    minHeight: touchTargetMin,
    paddingHorizontal: space['4'],
    borderRadius: radius.lg,
    borderWidth: 1,
    justifyContent: 'center',
  },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space['2'] },
  buttons: { flexDirection: 'row', gap: space['3'] },
  grow: { flex: 1 },
  pressed: { opacity: 0.85 },
});
