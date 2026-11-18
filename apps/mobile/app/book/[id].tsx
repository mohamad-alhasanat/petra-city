// Book a listing (C2.1, Mohamad 2026-11-10; Part 6, 2026-11-17; the canvas's "1 · How many, in the listing's unit" and
// "2 · Check, then pay"): a day from the provider's calendar (sold-out and not-operating days cannot be chosen, nor days
// past a year, Q114), a start time with the places left (Q112, Q113), how many, counted in the listing's price unit
// (Q147 A: guests per person or per hour, families per family…), up to the listing's most, and the total (Q111, Q146);
// then the check: when, how many, meeting point, who hosts it, who confirms (Q106), the refund rule (Q79) and the Terms
// of Use, and "Pay". Paying keeps the places for 15 minutes (Q152 A) and goes on in the payment screen (pay/[id]).
// Booking stays off for real visitors until the real payment company (Q109), except the accounts Mohamad names (Q153 A).
// Needs a connection and a signed-in account.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import {
  BOOKING_DAYS_AHEAD,
  addDays,
  availabilityId,
  bookingRulesOf,
  bookingTotalFils,
  countsGuests,
  fullRefundUntil,
  petraDate,
  radius,
  space,
  startsAtOf,
  touchTargetMin,
} from '@petra-city/shared';
import type { AvailabilityStatus, BookingTimesView, BookingView } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { AccountApiError } from '../../src/account/api';
import { fieldText, formText } from '../../src/account/errors';
import { countWords, jod, momentWords, shortDay, unitLabel, unitNoun } from '../../src/bookings/parts';
import { saveBooking, useAccountId } from '../../src/bookings/store';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord } from '../../src/content/db';
import { useHost } from '../../src/content/hosts';
import { useOptionLabels } from '../../src/content/options';
import { en } from '../../src/content/text';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../../src/ui';
import { addMonths, monthName, monthOf } from '../../src/ui/calendar';
import { DayLegend, MonthGrid } from '../../src/ui/days';
import { TextLink } from '../../src/ui/detail';
import { Problem } from '../../src/ui/form';
import { StepHeader } from '../../src/ui/steps';

/** Refusals that mean the day, time or places changed: back to step 1, with the times read again. */
const BACK_TO_CHOOSING = new Set(['day_unavailable', 'time_unavailable', 'too_late', 'places_left']);

export default function Book() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { authed } = useAccount();
  const accountId = useAccountId();
  const labels = useOptionLabels();
  const record = useQuery((db) => getRecord(db, 'activities', id), [id]);
  const calendar = useQuery((db) => getRecord(db, 'availability', availabilityId('activities', id)), [id]);
  const host = useHost(record?.provider_id);

  const today = petraDate(new Date());
  const last = addDays(today, BOOKING_DAYS_AHEAD);
  const [step, setStep] = useState(1);
  const [month, setMonth] = useState(monthOf(today));
  const [day, setDay] = useState<string | null>(null);
  const [times, setTimes] = useState<BookingTimesView | null>(null);
  const [timesError, setTimesError] = useState<unknown>(null);
  const [time, setTime] = useState<string | null>(null);
  const [guests, setGuests] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const loadTimes = useCallback(
    async (chosen: string) => {
      setTimes(null);
      setTimesError(null);
      try {
        // Signed in: booking may be open for this account only (Q153 A).
        setTimes(await authed<BookingTimesView>(`/bookings/times?listing=${id}&day=${chosen}`));
      } catch (e) {
        setTimesError(e);
      }
    },
    [id, authed],
  );
  useEffect(() => {
    if (day) void loadTimes(day);
  }, [day, loadTimes]);

  if (record === undefined) return null;
  const rules = record ? bookingRulesOf(record) : null;
  if (!record || !rules) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('bookings.book') }} />
        <AppText>{t('record.missing')}</AppText>
      </Screen>
    );
  }
  if (!accountId) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('bookings.book') }} />
        <Card>
          <AppText variant="title" tone="text">
            {t('bookings.signInTitle')}
          </AppText>
          <AppText tone="muted" style={styles.gapTop}>
            {t('bookings.signInText')}
          </AppText>
          <View style={styles.gapTop}>
            <Button label={t('account.guest.signIn')} onPress={() => router.push('/sign-in')} />
          </View>
        </Card>
      </Screen>
    );
  }

  const name = en(record.title);
  const priceFils = typeof record.price_fils === 'number' ? record.price_fils : 0;
  const unit = typeof record.price_unit === 'string' ? record.price_unit : null;
  const duration = typeof record.duration_min === 'number' ? record.duration_min : null;
  const marks = (calendar?.days ?? {}) as Readonly<Record<string, AvailabilityStatus>>;
  const chosen = times?.times.find((x) => x.time === time) ?? null;
  const maxGuests = Math.max(1, Math.min(times?.max_guests ?? rules.max_guests ?? 1, chosen ? chosen.left : 99));
  const total = bookingTotalFils(unit, priceFils, guests, duration);
  const ready = day !== null && chosen !== null && chosen.closed === null && guests >= 1 && guests <= maxGuests;
  const hostName = host?.name ?? (typeof record.provider === 'string' ? record.provider : null);
  const meeting = en(rules.meeting_point);

  // How many, in the listing's unit (Q147 A): guests per person or per hour; otherwise the unit's own thing.
  const byGuests = countsGuests(unit);
  const label = unit ? unitLabel(t, labels, unit) : '';
  const noun = (count: number) => (byGuests || !unit ? null : unitNoun(label, count));
  const howManyTitle = byGuests
    ? t('bookings.guestsTitle')
    : noun(2)
      ? t('bookings.howManyThings', { things: noun(2) })
      : t('bookings.howMany');
  const upTo = byGuests
    ? t('bookings.upTo', { count: maxGuests })
    : noun(maxGuests)
      ? t('bookings.upToThings', {
          one: noun(1),
          count: maxGuests,
          things: noun(maxGuests),
          left: chosen?.left ?? 0,
          time: time ?? '',
        })
      : t('bookings.upToUnit', { unit: label, count: maxGuests, left: chosen?.left ?? 0, time: time ?? '' });
  const counted = countWords(t, labels, { guests, price_unit: unit });

  function pickDay(next: string) {
    setDay(next);
    setTime(null);
    setGuests(1);
    setError(null);
  }

  async function pay() {
    if (!day || !time) return;
    setBusy(true);
    setError(null);
    try {
      // The booking waits for its payment, its places kept for 15 minutes; the payment screen opens the page.
      const booking = await authed<BookingView>('/account/bookings', {
        method: 'POST',
        body: { listing_id: id, day, start_time: time, guests },
      });
      if (accountId) saveBooking(accountId, booking);
      router.replace({ pathname: '/pay/[id]', params: { id: booking.id, start: '1' } });
    } catch (e) {
      setError(e);
      if (e instanceof AccountApiError && e.fields.some((f) => BACK_TO_CHOOSING.has(f.message))) {
        setStep(1);
        void loadTimes(day);
      }
    } finally {
      setBusy(false);
    }
  }

  const footer =
    step === 1 ? (
      <Button label={t('apply.continue')} onPress={() => setStep(2)} disabled={!ready} />
    ) : (
      <View style={styles.footer}>
        <Problem text={formText(t, error, ['day', 'start_time', 'guests'])} />
        <View style={styles.buttons}>
          <View style={styles.back}>
            <Button kind="outline" label={t('apply.back')} onPress={() => setStep(1)} disabled={busy} />
          </View>
          <View style={styles.next}>
            <Button
              label={busy ? t('common.wait') : t('bookings.pay', { amount: total !== null ? jod(total) : '' })}
              onPress={() => void pay()}
              disabled={busy || !ready || total === null}
            />
          </View>
        </View>
      </View>
    );

  return (
    <Screen key={step} footer={footer}>
      <Stack.Screen options={{ title: name }} />
      <StepHeader step={step} total={2} name={t(step === 1 ? 'bookings.step1' : 'bookings.step2')} />

      {step === 1 && (
        <>
          <AppText variant="display" tone="text" style={styles.title}>
            {t('bookings.chooseDay')}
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
              disabled={month >= monthOf(last)}
              onPress={() => setMonth(addMonths(month, 1))}
            />
          </View>
          <MonthGrid
            month={month}
            today={today}
            first={today}
            last={last}
            marks={marks}
            selected={day ?? ''}
            onSelect={pickDay}
            blockMarked
          />
          <View style={styles.gapTop}>
            <DayLegend only={['sold_out', 'not_operating']} />
            <AppText variant="small" tone="muted">
              {t('bookings.markedHint')}
            </AppText>
          </View>
          <Problem text={fieldText(t, error, 'day')} />

          {day && (
            <View style={layout.section}>
              <AppText variant="strong" tone="text">
                {t('bookings.time', { day: shortDay(day) })}
              </AppText>
              {timesError !== null && (
                <View style={styles.gapTop}>
                  <Notice kind="attention">
                    <AppText tone="onAttention">{formText(t, timesError)}</AppText>
                  </Notice>
                  <View style={styles.gapTop}>
                    <Button kind="secondary" label={t('provider.retry')} onPress={() => void loadTimes(day)} />
                  </View>
                </View>
              )}
              {!times && timesError === null && <ActivityIndicator color={colors.highlight} style={styles.gapTop} />}
              {times && (times.day_closed || times.times.length === 0) && (
                <AppText tone="muted" style={styles.gapTop}>
                  {t('bookings.noTimes')}
                </AppText>
              )}
              {times && times.times.length > 0 && (
                <View style={styles.pills}>
                  {times.times.map((x) => {
                    const on = x.time === time;
                    const closed = x.closed !== null;
                    return (
                      <Pressable
                        key={x.time}
                        onPress={() => {
                          setTime(x.time);
                          setGuests((g) => Math.min(g, Math.max(1, x.left)));
                        }}
                        disabled={closed}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on, disabled: closed }}
                        accessibilityLabel={[
                          x.time,
                          closed ? t(`bookings.closed.${x.closed}`) : t('bookings.left', { count: x.left }),
                        ].join(', ')}
                        style={({ pressed }) => [
                          styles.pill,
                          on
                            ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
                            : { borderColor: colors.border, backgroundColor: colors.surface },
                          closed && styles.closed,
                          pressed && styles.pressed,
                        ]}
                      >
                        <AppText variant="strong" style={{ color: on ? colors.onHighlightFill : colors.text }}>
                          {x.time}
                        </AppText>
                        <AppText variant="small" style={{ color: on ? colors.onHighlightFill : colors.textMuted }}>
                          {closed ? t(`bookings.closed.${x.closed}`) : t('bookings.left', { count: x.left })}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              )}
              <Problem text={fieldText(t, error, 'start_time')} />
            </View>
          )}

          {chosen && chosen.closed === null && (
            <View style={layout.section}>
              <AppText variant="strong" tone="text">
                {howManyTitle}
              </AppText>
              {!byGuests && noun(1) && (
                <AppText variant="small" tone="muted">
                  {t('bookings.priceIsPer', { thing: noun(1) })}
                </AppText>
              )}
              <AppText variant="small" tone="muted">
                {upTo}
              </AppText>
              <View style={styles.stepper}>
                <StepButton
                  label={byGuests ? t('bookings.fewerGuests') : t('bookings.fewer')}
                  disabled={guests <= 1}
                  onPress={() => setGuests(guests - 1)}
                  minus
                />
                {/* The number, and under it what it counts ("2 families"). */}
                <View
                  style={styles.countBox}
                  accessible
                  accessibilityLabel={noun(guests) ? `${guests} ${noun(guests)}` : String(guests)}
                >
                  <AppText variant="title" tone="text" style={styles.count}>
                    {String(guests)}
                  </AppText>
                  {noun(guests) && (
                    <AppText variant="small" tone="muted" style={styles.count}>
                      {noun(guests)}
                    </AppText>
                  )}
                </View>
                <StepButton
                  label={byGuests ? t('bookings.moreGuests') : t('bookings.more')}
                  disabled={guests >= maxGuests}
                  onPress={() => setGuests(guests + 1)}
                />
              </View>
              <Problem text={fieldText(t, error, 'guests')} />
              {total !== null && (
                <Card style={[styles.gapTop, { borderColor: colors.highlight }]}>
                  <View style={styles.totalRow}>
                    <AppText tone="muted" style={styles.shrink}>
                      {unit === 'person'
                        ? t('bookings.perPerson', { count: guests, price: jod(priceFils) })
                        : !byGuests
                          ? t('bookings.unitTimes', { price: jod(priceFils), count: guests, unit: label })
                          : t('bookings.totalLabel')}
                    </AppText>
                    <AppText variant="title" tone="highlight">
                      {jod(total)}
                    </AppText>
                  </View>
                </Card>
              )}
            </View>
          )}
        </>
      )}

      {step === 2 && day && time && (
        <>
          <AppText variant="display" tone="text" style={styles.title}>
            {t('bookings.checkTitle')}
          </AppText>
          <Card style={styles.details}>
            <Line label={t('bookings.when')} value={`${shortDay(day)} · ${time}`} first />
            <Line label={t('bookings.howMany')} value={counted} />
            {meeting !== '' && <Line label={t('bookings.meetingPoint')} value={meeting} />}
            {hostName && <Line label={t('bookings.hostedBy')} value={hostName} />}
          </Card>
          <Card style={styles.gapTop}>
            <AppText variant="strong" tone="text">
              {rules.instant_confirm ? t('bookings.instant') : t('bookings.providerConfirms')}
            </AppText>
            {!rules.instant_confirm && (
              <AppText variant="small" tone="muted">
                {t('bookings.providerConfirmsHint')}
              </AppText>
            )}
            <AppText variant="strong" tone="text" style={styles.gapTop}>
              {fullRefundUntil(startsAtOf(day, time)).getTime() > Date.now()
                ? t('bookings.refundUntil', {
                    date: momentWords(fullRefundUntil(startsAtOf(day, time)).toISOString()),
                  })
                : t('bookings.noFreeCancellation')}
            </AppText>
            <AppText variant="small" tone="muted">
              {fullRefundUntil(startsAtOf(day, time)).getTime() > Date.now()
                ? t('bookings.refundHint')
                : t('bookings.noFreeCancellationHint')}
            </AppText>
          </Card>
          <View style={styles.totalBig}>
            <AppText variant="eyebrow" tone="highlight">
              {t('bookings.totalLabel')}
            </AppText>
            <AppText variant="display" tone="highlight">
              {total !== null ? jod(total) : '—'}
            </AppText>
          </View>
          <View style={styles.terms}>
            <AppText variant="small" tone="muted">
              {t('bookings.terms')}
            </AppText>
            <TextLink
              label={t('bookings.readTerms')}
              onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'terms' } })}
            />
          </View>
        </>
      )}
    </Screen>
  );
}

function Line({ label, value, first = false }: { label: string; value: string; first?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.line, !first && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
      <AppText tone="muted">{label}</AppText>
      <AppText tone="text" style={styles.lineValue}>
        {value}
      </AppText>
    </View>
  );
}

function MonthButton({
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

function StepButton({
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
  title: { marginTop: space['4'], marginBottom: space['4'] },
  gapTop: { marginTop: space['3'] },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space['2'] },
  round: {
    width: touchTargetMin,
    height: touchTargetMin,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bordered: { borderWidth: StyleSheet.hairlineWidth },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2'], marginTop: space['3'] },
  pill: {
    minHeight: touchTargetMin + space['2'],
    minWidth: touchTargetMin * 2,
    paddingHorizontal: space['4'],
    paddingVertical: space['2'],
    borderRadius: radius.xl,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closed: { opacity: 0.5 },
  pressed: { opacity: 0.85 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space['4'], marginTop: space['3'] },
  countBox: { minWidth: space['16'], alignItems: 'center' },
  count: { textAlign: 'center' },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space['3'] },
  shrink: { flexShrink: 1 },
  details: { paddingVertical: 0 },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space['3'],
    minHeight: touchTargetMin + space['1'],
    paddingVertical: space['2'],
  },
  lineValue: { flexShrink: 1, textAlign: 'right' },
  totalBig: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: space['6'] },
  terms: { marginTop: space['4'], gap: space['1'] },
  footer: { gap: space['2'] },
  buttons: { flexDirection: 'row', gap: space['3'] },
  back: { flex: 1 },
  next: { flex: 2 },
});
