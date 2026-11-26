// Dates and guests (Stage F9; Mohamad, 2026-11-26, Q169, Q232, Q237; canvas board 2): the day guests arrive and the
// day they leave on a month (up to 30 nights, from today to a year ahead), the rooms (up to 5), the adults and the
// children, each child's age on the day they arrive. "Show places" goes back to Accommodation with them; from a stay's
// page, "Show rooms" goes back to its rooms.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  BOOKING_DAYS_AHEAD,
  MAX_CHILD_AGE,
  MAX_STAY_NIGHTS,
  MAX_STAY_ROOMS,
  addDays,
  nightsBetween,
  petraDate,
  radius,
  space,
  touchTargetMin,
} from '@petra-city/shared';
import { MonthButton, StepButton } from '../src/bookings/bookParts';
import { stayDatesWords } from '../src/bookings/parts';
import { MAX_SEARCH_PEOPLE, setStaySearch, useStayParty, useStaySearch } from '../src/bookings/staySearch';
import { useTheme } from '../src/theme';
import { AppText, Button, Screen, layout } from '../src/ui';
import { addMonths, monthName, monthOf } from '../src/ui/calendar';
import { MonthGrid } from '../src/ui/days';
import { ChoiceList } from '../src/ui/form';
import { Sheet } from '../src/ui/Sheet';

const AGES = Array.from({ length: MAX_CHILD_AGE + 1 }, (_, age) => age);

export default function StayDates() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { listing } = useLocalSearchParams<{ listing?: string }>();
  const search = useStaySearch();
  const party = useStayParty();
  const today = petraDate(new Date());
  const last = addDays(today, BOOKING_DAYS_AHEAD);
  const [from, setFrom] = useState<string | null>(search?.check_in ?? null);
  const [to, setTo] = useState<string | null>(search ? addDays(search.check_in, search.nights) : null);
  const [month, setMonth] = useState(monthOf(search?.check_in ?? today));
  const [rooms, setRooms] = useState(party.rooms);
  const [adults, setAdults] = useState(party.adults);
  const [ages, setAges] = useState<(number | null)[]>([...party.ages]);
  const [asking, setAsking] = useState<number | null>(null);

  const nights = from && to ? nightsBetween(from, to) : null;
  const choosingEnd = from !== null && to === null;
  const people = adults + ages.length;
  const ready = from !== null && nights !== null && ages.every((a) => a !== null);

  /** The first tap is the day they arrive; the second, a later day up to 30 nights on, the day they leave. */
  function pickDay(day: string) {
    if (choosingEnd && from && day > from && nightsBetween(from, day) !== null) {
      setTo(day);
      return;
    }
    if (day > last) return;
    setFrom(day);
    setTo(null);
  }

  function show() {
    if (!ready || !from || nights === null) return;
    setStaySearch({ check_in: from, nights, rooms, adults, ages: ages as number[] });
    router.back();
  }

  /** A row with its name, a hint, and minus and plus (44 pt). */
  const counter = (
    key: 'rooms' | 'adults' | 'children',
    value: number,
    set: (n: number) => void,
    min: number,
    max: number,
  ) => (
    <View style={styles.counter} key={key}>
      <View style={styles.shrink}>
        <AppText variant="strong" tone="text">
          {t(`stays.sheet.${key}`)}
        </AppText>
        <AppText variant="small" tone="muted">
          {t(`stays.sheet.${key}Hint`, { max })}
        </AppText>
      </View>
      <View style={styles.stepper}>
        <StepButton
          label={t('bookings.who.fewer', { who: t(`stays.sheet.${key}`) })}
          disabled={value <= min}
          onPress={() => set(value - 1)}
          minus
        />
        <AppText variant="title" tone="text" style={styles.count}>
          {String(value)}
        </AppText>
        <StepButton
          label={t('bookings.who.more', { who: t(`stays.sheet.${key}`) })}
          disabled={value >= max}
          onPress={() => set(value + 1)}
        />
      </View>
    </View>
  );

  const footer = (
    <View style={styles.footer}>
      {!ready && (
        <AppText variant="small" tone="muted">
          {from === null || nights === null ? t('stays.sheet.needDates') : t('stays.sheet.needAges')}
        </AppText>
      )}
      <Button
        label={listing ? t('stays.sheet.showRooms') : t('stays.sheet.showPlaces')}
        onPress={show}
        disabled={!ready}
      />
    </View>
  );

  return (
    <Screen footer={footer}>
      <Stack.Screen options={{ title: t('stays.sheet.title') }} />
      <AppText variant="display" tone="text" style={styles.title}>
        {t('stays.sheet.dates')}
      </AppText>
      <View style={styles.monthRow}>
        <MonthButton
          label={t('bookings.previousMonth')}
          disabled={month <= monthOf(today)}
          onPress={() => setMonth(addMonths(month, -1))}
          back
        />
        <AppText variant="title" tone="text">
          {monthName(month)}
        </AppText>
        <MonthButton
          label={t('bookings.nextMonth')}
          disabled={month >= monthOf(addDays(last, MAX_STAY_NIGHTS))}
          onPress={() => setMonth(addMonths(month, 1))}
        />
      </View>
      <MonthGrid
        month={month}
        today={today}
        first={today}
        last={choosingEnd && from ? addDays(from, MAX_STAY_NIGHTS) : last}
        marks={{}}
        selected=""
        onSelect={pickDay}
        range={from ? { from, to } : null}
      />
      <View style={styles.datesLine} accessibilityLiveRegion="polite">
        {from && nights !== null ? (
          <AppText variant="strong" tone="highlight">
            {stayDatesWords(t, from, { check_out: addDays(from, nights), nights })}
          </AppText>
        ) : (
          <AppText variant="small" tone="muted">
            {choosingEnd ? t('stays.sheet.pickEnd', { max: MAX_STAY_NIGHTS }) : t('stays.sheet.pickStart')}
          </AppText>
        )}
      </View>

      <View style={layout.section}>
        <AppText variant="title" tone="text" header>
          {t('stays.sheet.party')}
        </AppText>
        {counter(
          'rooms',
          rooms,
          (n) => {
            setRooms(n);
            if (adults < n) setAdults(n);
          },
          1,
          MAX_STAY_ROOMS,
        )}
        {counter('adults', adults, setAdults, rooms, MAX_SEARCH_PEOPLE - ages.length)}
        {counter(
          'children',
          ages.length,
          (n) => setAges((list) => (n > list.length ? [...list, null] : list.slice(0, n))),
          0,
          Math.min(MAX_SEARCH_PEOPLE - adults, 10),
        )}
        {ages.map((age, i) => (
          <Pressable
            key={i}
            onPress={() => setAsking(i)}
            accessibilityRole="button"
            accessibilityLabel={`${t('stays.sheet.childAge', { n: i + 1 })}, ${
              age === null ? t('stays.sheet.chooseAge') : t('stays.ageYears', { count: age })
            }`}
            style={({ pressed }) => [
              styles.ageRow,
              { borderColor: age === null ? colors.highlight : colors.border, backgroundColor: colors.surface },
              pressed && styles.pressed,
            ]}
          >
            <AppText tone="text">{t('stays.sheet.childAge', { n: i + 1 })}</AppText>
            <AppText variant="strong" tone={age === null ? 'highlight' : 'text'}>
              {age === null ? t('stays.sheet.chooseAge') : t('stays.ageYears', { count: age })}
            </AppText>
          </Pressable>
        ))}
        <AppText variant="small" tone="muted" style={styles.gapTop}>
          {t('stays.sheet.agesHint')}
        </AppText>
        {people >= MAX_SEARCH_PEOPLE || rooms >= MAX_STAY_ROOMS ? (
          <AppText variant="small" tone="muted" style={styles.gapTop}>
            {t('stays.sheet.more', { rooms: MAX_STAY_ROOMS, nights: MAX_STAY_NIGHTS })}
          </AppText>
        ) : null}
      </View>

      <Sheet
        visible={asking !== null}
        title={asking !== null ? t('stays.sheet.childAge', { n: asking + 1 }) : ''}
        subtitle={t('stays.sheet.ageOnArrival')}
        onClose={() => setAsking(null)}
      >
        <ChoiceList
          label={t('stays.sheet.ageLabel')}
          options={AGES.map((a) => ({ value: String(a), label: t('stays.ageYears', { count: a }) }))}
          value={asking !== null && ages[asking] !== null && ages[asking] !== undefined ? String(ages[asking]) : null}
          onChange={(value) => {
            if (asking === null) return;
            setAges((list) => list.map((a, n) => (n === asking ? Number(value) : a)));
            setAsking(null);
          }}
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: space['4'], marginBottom: space['4'] },
  gapTop: { marginTop: space['3'] },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space['2'] },
  datesLine: { marginTop: space['3'], minHeight: touchTargetMin / 2 },
  counter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space['3'],
    marginTop: space['3'],
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  count: { minWidth: space['8'], textAlign: 'center' },
  shrink: { flexShrink: 1 },
  ageRow: {
    minHeight: touchTargetMin,
    marginTop: space['3'],
    paddingHorizontal: space['4'],
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space['3'],
  },
  pressed: { opacity: 0.85 },
  footer: { gap: space['2'] },
});
