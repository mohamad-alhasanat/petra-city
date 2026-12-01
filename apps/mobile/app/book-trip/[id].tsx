// Book a transport trip (Stage F7; Mohamad, 2026-11-21, Q212–Q219; canvas boards 6 and 7, approved the same day): which
// way (a transfer that runs both ways), a day from the driver's calendar, who's travelling (passengers, babies too; bags;
// the free child seats they need, Q218), the hours (by the hour, Q217), then each vehicle with its price for the whole
// vehicle and its pickup times, struck out when the vehicle is out on another trip (Q216) or too small for the party;
// a return the same day also asks the pickup time back. Then the check: where the driver picks them up and drops them
// off, in their words (Q214), their flight if they fly (optional, Q219 B), the price, who confirms, the cancellation
// rule as a date and "Pay". Paying keeps the vehicle for 15 minutes and goes on in the payment screen (pay/[id]).
// Needs a connection and a signed-in account.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import type { TFunction } from 'i18next';
import {
  BOOKING_DAYS_AHEAD,
  FLIGHT_PATTERN,
  TRIP_WORDS_MAX,
  addDays,
  availabilityId,
  bookingRulesOf,
  cancellationOf,
  contactInText,
  hoursRange,
  isTransfer,
  normalFlight,
  petraDate,
  radius,
  space,
  startsAtOf,
  touchTargetMin,
  transportBookable,
  transportOf,
  tripEnds,
  tripQuote,
  vehicleReady,
} from '@petra-city/shared';
import type {
  AvailabilityStatus,
  BookingTime,
  BookingTimesView,
  BookingView,
  TransportAnswers,
  TripDirection,
  Vehicle,
} from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { AccountApiError } from '../../src/account/api';
import { fieldText, formText } from '../../src/account/errors';
import { CancellationLines, ContactPhoneField, Line, MonthButton, StepButton } from '../../src/bookings/bookParts';
import { jod, lineAmount, lineWords, shortDay, travellersWords } from '../../src/bookings/parts';
import { saveBooking, useAccountId } from '../../src/bookings/store';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord } from '../../src/content/db';
import { en } from '../../src/content/text';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../../src/ui';
import { addMonths, monthName, monthOf } from '../../src/ui/calendar';
import { DayLegend, MonthGrid } from '../../src/ui/days';
import { TextLink } from '../../src/ui/detail';
import { ChoiceList, Problem, TextField } from '../../src/ui/form';
import { StepHeader } from '../../src/ui/steps';
import { vehicleWords } from '../../src/ui/trip';

/** Refusals that mean the day, time, vehicle or party changed: back to step 1, with the times read again. */
const BACK_TO_CHOOSING = new Set([
  'day_unavailable',
  'time_unavailable',
  'too_late',
  'vehicle_taken',
  'version_unavailable',
  'too_many_passengers',
  'too_many_bags',
  'too_many_child_seats',
  'hours_out_of_range',
  'time_required',
]);

/** A vehicle's pickup times that day, from the API. */
const timesOfVehicle = (times: BookingTimesView | null, v: Vehicle): readonly BookingTime[] =>
  times?.versions?.find((x) => x.id === v.id)?.times ?? [];

interface Party {
  readonly passengers: number;
  readonly bags: number;
  readonly childSeats: number;
}

/** Why a vehicle cannot take the party, in words (canvas board 6: "Up to 3 passengers: too small for 5."); null when it can. */
function tooSmall(t: TFunction, v: Vehicle, party: Party): string | null {
  if (v.seats !== null && party.passengers > v.seats) {
    return t('bookings.trip.tooFewSeats', { count: v.seats, n: party.passengers });
  }
  if (v.bags !== null && party.bags > v.bags) return t('bookings.trip.tooFewBags', { count: v.bags, n: party.bags });
  if (v.child_seats !== null && party.childSeats > v.child_seats) {
    return t('bookings.trip.tooFewChildSeats', { count: v.child_seats });
  }
  return null;
}

export default function BookTrip() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { authed, refresh, state: accountState } = useAccount();
  const accountId = useAccountId();
  const record = useQuery((db) => getRecord(db, 'amenities', id), [id]);
  const calendar = useQuery((db) => getRecord(db, 'availability', availabilityId('amenities', id)), [id]);

  const today = petraDate(new Date());
  const last = addDays(today, BOOKING_DAYS_AHEAD);
  const [step, setStep] = useState(1);
  const [direction, setDirection] = useState<TripDirection>('out');
  const [month, setMonth] = useState(monthOf(today));
  const [day, setDay] = useState<string | null>(null);
  const [passengers, setPassengers] = useState(1);
  const [bags, setBags] = useState(0);
  const [childSeats, setChildSeats] = useState(0);
  const [hours, setHours] = useState<number | null>(null);
  const [times, setTimes] = useState<BookingTimesView | null>(null);
  const [timesError, setTimesError] = useState<unknown>(null);
  /** The vehicle and pickup time chosen, and a return's pickup time back. */
  const [pick, setPick] = useState<{ vehicle: string; time: string } | null>(null);
  const [backTimes, setBackTimes] = useState<BookingTimesView | null>(null);
  const [back, setBack] = useState<string | null>(null);
  const [pickup, setPickup] = useState('');
  const [dropoff, setDropoff] = useState('');
  const [flight, setFlight] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // The visitor's phone for the contact details (C4, Q266): the one kept in their account to start with.
  const [phone, setPhone] = useState(() =>
    accountState.status === 'signed_in' ? (accountState.view.account.phone ?? '') : '',
  );
  const phoneBody = phone.trim() ? { phone: phone.trim() } : {};

  const trip = record ? transportOf(record) : null;
  const service = trip?.service ?? null;
  const range = trip ? hoursRange(trip) : null;
  const shownHours = service === 'by_hour' ? (hours ?? range?.min ?? 1) : null;

  const loadTimes = useCallback(
    async (chosen: string, forHours: number | null) => {
      setTimes(null);
      setTimesError(null);
      try {
        const query = forHours !== null ? `&hours=${forHours}` : '';
        setTimes(await authed<BookingTimesView>(`/bookings/times?listing=${id}&day=${chosen}${query}`));
      } catch (e) {
        setTimesError(e);
      }
    },
    [id, authed],
  );
  useEffect(() => {
    if (day) void loadTimes(day, shownHours);
  }, [day, shownHours, loadTimes]);

  // A return the same day: the times back for the time out chosen (once the visitor can have arrived).
  const out = service === 'return' ? (pick?.time ?? null) : null;
  useEffect(() => {
    setBackTimes(null);
    setBack(null);
    if (!day || !out) return;
    let active = true;
    authed<BookingTimesView>(`/bookings/times?listing=${id}&day=${day}&out=${out}`).then(
      (view) => active && setBackTimes(view),
      () => active && setBackTimes(null),
    );
    return () => {
      active = false;
    };
  }, [day, out, id, authed]);

  if (record === undefined) return null;
  const rules = record ? bookingRulesOf(record) : null;
  if (!record || !rules || !trip || !transportBookable(trip)) {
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

  const answers: TransportAnswers = trip;
  const name = en(record.name);
  const marks = (calendar?.days ?? {}) as Readonly<Record<string, AvailabilityStatus>>;
  const vehicles = (answers.vehicles ?? []).filter(vehicleReady);
  const party: Party = { passengers, bags, childSeats };
  const mostSeats = Math.max(1, ...vehicles.map((v) => v.seats ?? 0));
  const mostBags = Math.max(0, ...vehicles.map((v) => v.bags ?? 0));
  const mostChildSeats = Math.max(0, ...vehicles.map((v) => v.child_seats ?? 0));
  const bothWays = answers.service === 'one_way' && answers.both_ways === true;
  const transfer = isTransfer(answers.service);
  const ends = tripEnds(answers, bothWays ? direction : 'out');
  const cancellation = cancellationOf(record);

  // The choice, while it still fits: the party, the vehicle's time and, for a return, the time back.
  const vehicle = pick ? (vehicles.find((v) => v.id === pick.vehicle) ?? null) : null;
  const quote = vehicle ? tripQuote(answers, vehicle, shownHours) : null;
  const slot = vehicle && pick ? timesOfVehicle(times, vehicle).find((x) => x.time === pick.time) : undefined;
  const backSlot =
    vehicle && back && backTimes ? timesOfVehicle(backTimes, vehicle).find((x) => x.time === back) : undefined;
  const chosen =
    day !== null &&
    vehicle !== null &&
    quote !== null &&
    tooSmall(t, vehicle, party) === null &&
    slot !== undefined &&
    slot.closed === null &&
    (answers.service !== 'return' || (backSlot !== undefined && backSlot.closed === null));
  const time = chosen ? (pick?.time ?? null) : null;

  // The visitor's words (Q214): no phone number, link or email (Q89); a flight like RJ 183.
  const pickupContact = contactInText(pickup);
  const dropoffContact = contactInText(dropoff);
  const flightWords = flight.trim() === '' ? null : normalFlight(flight);
  const flightWrong = flightWords !== null && !FLIGHT_PATTERN.test(flightWords);
  const wordsReady =
    pickup.trim() !== '' && !pickupContact && (!transfer || (dropoff.trim() !== '' && !dropoffContact)) && !flightWrong;

  function pickDay(next: string) {
    setDay(next);
    setPick(null);
    setError(null);
  }

  async function pay() {
    if (!day || !time || !vehicle) return;
    setBusy(true);
    setError(null);
    try {
      // The booking waits for its payment, its vehicle kept for 15 minutes; the payment screen opens the page.
      const booking = await authed<BookingView>('/account/bookings', {
        method: 'POST',
        body: {
          listing_id: id,
          ...phoneBody,
          version_id: vehicle.id,
          day,
          start_time: time,
          trip: {
            direction: bothWays ? direction : 'out',
            passengers,
            bags,
            child_seats: childSeats,
            hours: shownHours,
            back_time: answers.service === 'return' ? back : null,
            pickup: pickup.trim(),
            dropoff: transfer ? dropoff.trim() : null,
            flight: flightWords,
          },
        },
      });
      if (accountId) saveBooking(accountId, booking);
      // The API kept the phone in the account: read it again, so the next booking starts with it.
      if (phoneBody.phone) void refresh();
      router.replace({ pathname: '/pay/[id]', params: { id: booking.id, start: '1' } });
    } catch (e) {
      setError(e);
      if (e instanceof AccountApiError && e.fields.some((f) => BACK_TO_CHOOSING.has(f.message))) {
        setStep(1);
        setPick(null);
        void loadTimes(day, shownHours);
      }
    } finally {
      setBusy(false);
    }
  }

  const vehicleName = (v: Vehicle, i: number) => en(v.name) || t('pages.trip.vehicleNumber', { n: i + 1 });
  const summary =
    chosen && vehicle && day && time
      ? [vehicleName(vehicle, vehicles.indexOf(vehicle)), shortDay(day), time].join(' · ')
      : null;

  const footer =
    step === 1 ? (
      <View style={styles.footer}>
        {chosen && quote && summary && (
          <View style={styles.summary}>
            <AppText variant="title" tone="highlight">
              {jod(quote.total_fils)}
            </AppText>
            <AppText variant="small" tone="muted" style={styles.shrink}>
              {summary}
            </AppText>
          </View>
        )}
        <Button label={t('apply.continue')} onPress={() => setStep(2)} disabled={!chosen} />
      </View>
    ) : (
      <View style={styles.footer}>
        <Problem text={formText(t, error, ['day', 'start_time', 'version_id', 'trip.'])} />
        {!wordsReady && (
          <AppText variant="small" tone="muted">
            {transfer ? t('bookings.trip.payOpens') : t('bookings.trip.payOpensPickup')}
          </AppText>
        )}
        <View style={styles.buttons}>
          <View style={styles.back}>
            <Button kind="outline" label={t('apply.back')} onPress={() => setStep(1)} disabled={busy} />
          </View>
          <View style={styles.next}>
            <Button
              label={busy ? t('common.wait') : t('bookings.pay', { amount: quote ? jod(quote.total_fils) : '' })}
              onPress={() => void pay()}
              disabled={busy || !chosen || quote === null || !wordsReady}
            />
          </View>
        </View>
      </View>
    );

  /** Who's travelling: one stepper each, from its lowest to its highest. */
  const counter = (
    key: 'passengers' | 'bags' | 'childSeats' | 'hours',
    value: number,
    set: (n: number) => void,
    min: number,
    max: number,
    sub?: string,
  ) => (
    <View style={styles.counter} key={key}>
      <View style={styles.shrink}>
        <AppText variant="strong" tone="text">
          {t(`bookings.trip.who.${key}`)}
        </AppText>
        {sub && (
          <AppText variant="small" tone="muted">
            {sub}
          </AppText>
        )}
      </View>
      <View style={styles.stepper}>
        <StepButton
          label={t('bookings.who.fewer', { who: t(`bookings.trip.who.${key}`) })}
          disabled={value <= min}
          onPress={() => set(value - 1)}
          minus
        />
        <AppText variant="title" tone="text" style={styles.count}>
          {String(value)}
        </AppText>
        <StepButton
          label={t('bookings.who.more', { who: t(`bookings.trip.who.${key}`) })}
          disabled={value >= max}
          onPress={() => set(value + 1)}
        />
      </View>
    </View>
  );

  /** A row of pickup times: struck out when the vehicle is out or the time is too late, or the vehicle is too small. */
  const timePills = (
    slots: readonly BookingTime[],
    selected: string | null,
    onPick: (time: string) => void,
    off: boolean,
    spokenPrefix: string,
  ) => (
    <View style={styles.pills}>
      {slots.map((x) => {
        const on = selected === x.time;
        const closed = off || x.closed !== null;
        const state = x.closed !== null ? t(`bookings.trip.closed.${x.closed}`) : null;
        return (
          <Pressable
            key={x.time}
            onPress={() => onPick(x.time)}
            disabled={closed}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, disabled: closed }}
            accessibilityLabel={[spokenPrefix, x.time, state].filter(Boolean).join(', ')}
            style={({ pressed }) => [
              styles.pill,
              on
                ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
                : { borderColor: colors.border, backgroundColor: colors.surface },
              closed && styles.closed,
              pressed && styles.pressed,
            ]}
          >
            <AppText
              variant="strong"
              style={[
                styles.pillText,
                { color: on ? colors.onHighlightFill : colors.text },
                x.closed !== null && styles.struck,
              ]}
            >
              {x.time}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );

  const wayWords = (d: TripDirection) => {
    const e = tripEnds(answers, d);
    return t('bookings.trip.way', { from: e.from ?? '', to: e.to ?? '' });
  };

  return (
    <Screen key={step} footer={footer}>
      <Stack.Screen options={{ title: name }} />
      <StepHeader step={step} total={2} name={t(step === 1 ? 'bookings.trip.step1' : 'bookings.step2')} />

      {step === 1 && (
        <>
          {bothWays && (
            <View style={styles.gapTop}>
              <ChoiceList
                label={t('bookings.trip.whichWay')}
                options={(['out', 'back'] as const).map((value) => ({ value, label: wayWords(value) }))}
                value={direction}
                onChange={(d) => {
                  setDirection(d);
                  setError(null);
                }}
                error={fieldText(t, error, 'trip.direction')}
              />
            </View>
          )}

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
          </View>
          <Problem text={fieldText(t, error, 'day')} />

          {/* Who's travelling (Q218): everyone counts as a passenger, babies too; child seats are free. */}
          <View style={layout.section}>
            <AppText variant="strong" tone="text">
              {t('bookings.trip.who.title')}
            </AppText>
            {counter(
              'passengers',
              passengers,
              (n) => {
                setPassengers(n);
                setChildSeats((c) => Math.min(c, n));
              },
              1,
              mostSeats,
              t('bookings.trip.who.passengersHint'),
            )}
            {mostBags > 0 && counter('bags', bags, setBags, 0, mostBags)}
            {mostChildSeats > 0 &&
              counter(
                'childSeats',
                childSeats,
                setChildSeats,
                0,
                Math.min(mostChildSeats, passengers),
                t('bookings.trip.who.childSeatsHint'),
              )}
            {answers.service === 'by_hour' &&
              range &&
              shownHours !== null &&
              counter(
                'hours',
                shownHours,
                (n) => {
                  setHours(n);
                  setPick(null);
                },
                range.min,
                range.max,
                t('bookings.trip.who.hoursHint', { from: range.min, to: range.max }),
              )}
            <Problem
              text={
                fieldText(t, error, 'trip.passengers') ??
                fieldText(t, error, 'trip.bags') ??
                fieldText(t, error, 'trip.child_seats') ??
                fieldText(t, error, 'trip.hours')
              }
            />
          </View>

          {day && (
            <View style={layout.section}>
              <AppText variant="strong" tone="text">
                {t('bookings.trip.chooseVehicle', { day: shortDay(day) })}
              </AppText>
              {timesError !== null && (
                <View style={styles.gapTop}>
                  <Notice kind="attention">
                    <AppText tone="onAttention">{formText(t, timesError)}</AppText>
                  </Notice>
                  <View style={styles.gapTop}>
                    <Button
                      kind="secondary"
                      label={t('provider.retry')}
                      onPress={() => void loadTimes(day, shownHours)}
                    />
                  </View>
                </View>
              )}
              {!times && timesError === null && <ActivityIndicator color={colors.highlight} style={styles.gapTop} />}
              {times && (times.day_closed || vehicles.every((v) => timesOfVehicle(times, v).length === 0)) && (
                <AppText tone="muted" style={styles.gapTop}>
                  {t('bookings.noTimes')}
                </AppText>
              )}
              {times &&
                !times.day_closed &&
                vehicles.map((v, i) => {
                  const slots = timesOfVehicle(times, v);
                  if (slots.length === 0) return null;
                  const small = tooSmall(t, v, party);
                  const vQuote = tripQuote(answers, v, shownHours);
                  const off = small !== null || vQuote === null;
                  const chosenHere = pick?.vehicle === v.id;
                  const lines = vehicleWords(v, answers, t);
                  return (
                    <Card
                      key={v.id}
                      style={[
                        styles.vehicle,
                        { borderColor: chosenHere && chosen ? colors.highlight : colors.border },
                        off && styles.closed,
                      ]}
                    >
                      <View style={styles.vehicleHead}>
                        <View style={styles.shrink}>
                          <AppText variant="strong" tone="text">
                            {vehicleName(v, i)}
                          </AppText>
                          <AppText variant="small" tone="muted">
                            {small ?? [lines.room, lines.more].filter(Boolean).join(' · ')}
                          </AppText>
                          {!off && vQuote && answers.service === 'by_hour' && vQuote.lines[0] && (
                            <AppText variant="small" tone="muted">
                              {lineWords(t, vQuote.lines[0])}
                            </AppText>
                          )}
                        </View>
                        {!off && vQuote && (
                          <AppText variant="title" tone="highlight">
                            {jod(vQuote.total_fils)}
                          </AppText>
                        )}
                      </View>
                      {timePills(
                        slots,
                        chosenHere ? (pick?.time ?? null) : null,
                        (time) => {
                          setPick({ vehicle: v.id, time });
                          setError(null);
                        },
                        off,
                        vehicleName(v, i),
                      )}
                      {/* A return the same day: the pickup time back, for this vehicle (canvas board 6). */}
                      {chosenHere && answers.service === 'return' && pick && (
                        <View style={styles.gapTop}>
                          <AppText variant="strong" tone="text">
                            {t('bookings.trip.backTime')}
                          </AppText>
                          {!backTimes ? (
                            <ActivityIndicator color={colors.highlight} style={styles.gapTop} />
                          ) : timesOfVehicle(backTimes, v).length === 0 ? (
                            <AppText variant="small" tone="muted">
                              {t('bookings.trip.noBackTimes')}
                            </AppText>
                          ) : (
                            timePills(
                              timesOfVehicle(backTimes, v),
                              back,
                              (time) => {
                                setBack(time);
                                setError(null);
                              },
                              false,
                              t('bookings.trip.backTime'),
                            )
                          )}
                          <Problem text={fieldText(t, error, 'trip.back_time')} />
                        </View>
                      )}
                    </Card>
                  );
                })}
              <Problem text={fieldText(t, error, 'start_time') ?? fieldText(t, error, 'version_id')} />
            </View>
          )}
        </>
      )}

      {step === 2 && day && time && vehicle && quote && (
        <>
          <AppText variant="display" tone="text" style={styles.title}>
            {t('bookings.checkTitle')}
          </AppText>
          <Card style={styles.details}>
            <Line label={t('bookings.trip.vehicle')} value={vehicleName(vehicle, vehicles.indexOf(vehicle))} first />
            <Line
              label={t('bookings.when')}
              value={[
                `${shortDay(day)} · ${t('bookings.trip.pickupAt', { time })}`,
                back ? t('bookings.trip.backAt', { time: back }) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
            {(ends.from || ends.to) && (
              <Line
                label={transfer ? t('bookings.trip.wayLabel') : t('bookings.trip.areaLabel')}
                value={
                  transfer ? t('bookings.trip.way', { from: ends.from ?? '', to: ends.to ?? '' }) : (ends.from ?? '')
                }
              />
            )}
            <Line
              label={t('bookings.trip.who.title')}
              value={travellersWords(t, passengers, { bags, child_seats: childSeats })}
            />
          </Card>

          {/* Where the driver picks them up and drops them off, in their words (Q214); their flight (Q219 B). */}
          <View style={layout.section}>
            <AppText variant="strong" tone="text" style={styles.heading}>
              {transfer ? t('bookings.trip.wordsTitle') : t('bookings.trip.pickupTitle')}
            </AppText>
            <TextField
              label={t('bookings.trip.pickup')}
              hint={
                transfer && ends.from
                  ? t('bookings.trip.pickupHint', { place: ends.from })
                  : ends.from
                    ? t('bookings.trip.pickupAreaHint', { place: ends.from })
                    : undefined
              }
              value={pickup}
              onChangeText={setPickup}
              maxLength={TRIP_WORDS_MAX}
              error={pickupContact ? t('bookings.trip.noContact') : fieldText(t, error, 'trip.pickup')}
            />
            {transfer && (
              <TextField
                label={t('bookings.trip.dropoff')}
                hint={ends.to ? t('bookings.trip.dropoffHint', { place: ends.to }) : undefined}
                value={dropoff}
                onChangeText={setDropoff}
                maxLength={TRIP_WORDS_MAX}
                error={dropoffContact ? t('bookings.trip.noContact') : fieldText(t, error, 'trip.dropoff')}
              />
            )}
            <TextField
              label={t('bookings.trip.flight')}
              hint={t('bookings.trip.flightHint')}
              value={flight}
              onChangeText={setFlight}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={12}
              error={flightWrong ? t('accountErrors.fields.flight_invalid') : fieldText(t, error, 'trip.flight')}
            />
            <AppText variant="small" tone="muted">
              {t('bookings.trip.onlyDriver')}
            </AppText>
          </View>

          {/* The price as it will be booked: the whole vehicle, or its hours (Q159, Q217). */}
          <Card style={[styles.gapTop, styles.details]}>
            {quote.lines.map((l, i) => (
              <Line
                key={l.kind}
                label={lineWords(t, l, undefined, en(vehicle.name) || null)}
                value={lineAmount(t, l)}
                first={i === 0}
              />
            ))}
            <Line label={t('bookings.totalLabel')} value={jod(quote.total_fils)} strong />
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
            <CancellationLines cancellation={cancellation} startsAt={startsAtOf(day, time)} total={quote.total_fils} />
          </Card>
          <Card style={styles.gapTop}>
            <ContactPhoneField
              value={phone}
              onChange={setPhone}
              error={fieldText(t, error, 'phone')}
              cancellation={cancellation}
              startsAt={startsAtOf(day, time)}
            />
          </Card>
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

const styles = StyleSheet.create({
  title: { marginTop: space['4'], marginBottom: space['4'] },
  heading: { marginBottom: space['3'] },
  gapTop: { marginTop: space['3'] },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space['2'] },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2'], marginTop: space['3'] },
  pill: {
    minWidth: touchTargetMin + space['6'],
    minHeight: touchTargetMin,
    paddingHorizontal: space['3'],
    borderRadius: radius.xl,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillText: { textAlign: 'center' },
  struck: { textDecorationLine: 'line-through' },
  closed: { opacity: 0.5 },
  pressed: { opacity: 0.85 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  count: { minWidth: space['8'], textAlign: 'center' },
  shrink: { flexShrink: 1 },
  counter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space['3'],
    marginTop: space['3'],
  },
  vehicle: { marginTop: space['3'], borderWidth: 1 },
  vehicleHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space['3'] },
  summary: { flexDirection: 'row', alignItems: 'baseline', gap: space['3'] },
  details: { paddingVertical: 0 },
  terms: { marginTop: space['4'], gap: space['1'] },
  footer: { gap: space['2'] },
  buttons: { flexDirection: 'row', gap: space['3'] },
  back: { flex: 1 },
  next: { flex: 2 },
});
