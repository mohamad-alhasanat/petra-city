// Book the new Driver's whole car (Stage H2) or seats on a shared departure (Stage H3; Mohamad, 2026-12-21 to
// 2026-12-24, Q303–Q340; design approved 2026-12-24, All designs → Transportation, boards 16 and 17). The whole car in
// the design's three steps:
//   1 · Your ride: the route (Change shows the driver's others: only these can be booked, Q320), the ride (the whole car
//       or a shared seat) and the route's two points on the map, in the driver's words, each with "See it on the map"
//       (visitors only see them, Q327). Browsing: no account needed.
//   2 · Your price: the whole car for the party, all included, paid in the app, one way (Q311), and its cancellation rule
//       (Q337).
//   3 · Date and pickup time: a day the driver works, a pickup time every 30 minutes in the working hours, greyed while
//       the car is busy (each ride keeps it for twice the route's time, Q314, Q324), up to the pickup (Q338); the
//       passengers (everyone, babies too, Q334) and the luggage by size (Q325); no child seats and no flight (Q333 C);
//       the phone the driver may call (C4, Q266), then Pay.
// A shared seat has four: Your ride, then Seats (src/bookings/SeatsStep.tsx: a departure read live, the passengers and
// seats for luggage, the bags each seat may bring), Your price (each seat the route's seat price, whoever else books),
// and the departure's time with the phone, then Pay. Seats are confirmed at once (Stage H3); a departure without its
// fewest passengers at its deadline is cancelled and everyone refunded in full, automatically (Q312, Q323).
// Paying keeps the car (or the seats) for 15 minutes and goes on in the payment screen (pay/[id]). Booking needs a
// connection and a signed-in account.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import {
  BOOKING_DAYS_AHEAD,
  addDays,
  availabilityId,
  bookingRulesOf,
  cancellationOf,
  carRouteReady,
  carRoutesOf,
  formatJod,
  petraDate,
  radius,
  rideQuote,
  ridesBookable,
  seatAllowance,
  seatQuote,
  seatRouteReady,
  space,
  startTimesOn,
  startsAtOf,
  touchTargetMin,
} from '@petra-city/shared';
import type {
  AvailabilityStatus,
  BookingTime,
  BookingTimesView,
  BookingView,
  HoursInput,
  RideDeparturesView,
} from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { AccountApiError } from '../../src/account/api';
import { fieldText, formText } from '../../src/account/errors';
import { CancellationLines, ContactPhoneField, Line, MonthButton, StepButton } from '../../src/bookings/bookParts';
import { jod, shortDay } from '../../src/bookings/parts';
import { SeatsStep, seatRuleWords } from '../../src/bookings/SeatsStep';
import { fitSeats, freeSeats, packDeparturesOf, seatBagCaps } from '../../src/bookings/seats';
import { saveBooking, useAccountId, useBookingsOpenState } from '../../src/bookings/store';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord } from '../../src/content/db';
import { ridesTripOf } from '../../src/content/trips';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Screen, layout } from '../../src/ui';
import { addMonths, monthName, monthOf } from '../../src/ui/calendar';
import { DayLegend, MonthGrid } from '../../src/ui/days';
import { TextLink } from '../../src/ui/detail';
import { Problem } from '../../src/ui/form';
import { PointsCard, pointOf, pointScreen, routePriceWords, routeWords } from '../../src/ui/ride';
import { durationWords } from '../../src/ui/pages';
import { StepHeader } from '../../src/ui/steps';

/** Refusals that mean the day, the time or the car changed: back to the day and time, with the times read again. */
const BACK_TO_TIMES = new Set(['day_unavailable', 'time_unavailable', 'too_late', 'car_taken']);
/** Refusals that mean the departure changed (Stage H3): back to Seats, with the departures read again. */
const BACK_TO_SEATS = new Set([
  'departure_unavailable',
  'departure_cancelled',
  'too_late',
  'day_unavailable',
  'seats_left',
  'too_many_bags',
]);

/** The steps of each ride: a shared seat chooses its departure and seats first (design boards 16 and 17). */
type RideStep = 'ride' | 'seats' | 'price' | 'pay';
const CAR_STEPS: readonly RideStep[] = ['ride', 'price', 'pay'];
const SEAT_STEPS: readonly RideStep[] = ['ride', 'seats', 'price', 'pay'];

/** A route's pickup times that day, from the API. */
const timesOfRoute = (times: BookingTimesView | null, routeId: string): readonly BookingTime[] =>
  times?.versions?.find((x) => x.id === routeId)?.times ?? [];

export default function BookRide() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ id: string; route?: string }>();
  const id = params.id;
  const { authed, refresh, state: accountState } = useAccount();
  const accountId = useAccountId();
  const openState = useBookingsOpenState();
  const bookingsOpen = openState === 'open' ? true : openState === 'closed' ? false : null;
  const record = useQuery((db) => getRecord(db, 'amenities', id), [id]);
  const calendar = useQuery((db) => getRecord(db, 'availability', availabilityId('amenities', id)), [id]);
  // The driver's departures still to leave, from the content pack (offline): whether a route has any (Stage H3).
  const packDepartures = useQuery((db) => getRecord(db, 'departures', id), [id]);

  const today = petraDate(new Date());
  const last = addDays(today, BOOKING_DAYS_AHEAD);
  const [step, setStep] = useState(1);
  const [routeId, setRouteId] = useState<string | null>(params.route ?? null);
  const [choosing, setChoosing] = useState(false);
  const [month, setMonth] = useState(monthOf(today));
  const [day, setDay] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [times, setTimes] = useState<BookingTimesView | null>(null);
  const [timesError, setTimesError] = useState<unknown>(null);
  const [passengers, setPassengers] = useState(1);
  const [large, setLarge] = useState(0);
  const [small, setSmall] = useState(0);
  // A shared seat (Stage H3): the ride chosen, the departure, its seats read live, and the seats for luggage.
  const [ride, setRide] = useState<'car' | 'seat' | null>(null);
  const [departureId, setDepartureId] = useState<string | null>(null);
  const [seatView, setSeatView] = useState<RideDeparturesView | null>(null);
  const [seatError, setSeatError] = useState<unknown>(null);
  const [luggageSeats, setLuggageSeats] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // The visitor's phone for the contact details (C4, Q266): the one kept in their account to start with.
  const [phone, setPhone] = useState(() =>
    accountState.status === 'signed_in' ? (accountState.view.account.phone ?? '') : '',
  );

  const trip = record ? ridesTripOf(record) : null;
  const routes = trip?.routes ?? [];
  const route = routes.find((r) => r.id === routeId) ?? (trip ? carRoutesOf(trip)[0] : undefined) ?? routes[0] ?? null;
  const hours = (record?.hours ?? null) as HoursInput | null;

  const loadTimes = useCallback(
    async (chosen: string) => {
      setTimes(null);
      setTimesError(null);
      try {
        setTimes(await authed<BookingTimesView>(`/bookings/times?listing=${id}&day=${chosen}`));
      } catch (e) {
        setTimesError(e);
      }
    },
    [id, authed],
  );
  useEffect(() => {
    if (day && accountId) void loadTimes(day);
  }, [day, accountId, loadTimes]);

  const routeKey = route?.id ?? null;
  const loadSeats = useCallback(async () => {
    if (!routeKey) return;
    setSeatView(null);
    setSeatError(null);
    try {
      setSeatView(await authed<RideDeparturesView>(`/bookings/departures?listing=${id}&route=${routeKey}`));
    } catch (e) {
      setSeatError(e);
    }
  }, [id, routeKey, authed]);

  // The days the driver does not work (no pickup times, as the API counts them) are greyed out like a day marked not
  // operating (design board 16).
  const marks = useMemo(() => {
    const marked = { ...((calendar?.days ?? {}) as Readonly<Record<string, AvailabilityStatus>>) };
    const timing = record ? bookingRulesOf(record) : null;
    if (!timing) return marked;
    for (let d = today; d <= last; d = addDays(d, 1)) {
      if (!marked[d] && startTimesOn(timing, hours, null, d).length === 0) marked[d] = 'not_operating';
    }
    return marked;
  }, [calendar, record, hours, today, last]);

  if (record === undefined) return <Stack.Screen options={{ title: t('pages.ride.bookRide') }} />;
  const rules = record ? bookingRulesOf(record) : null;
  if (!record || !trip || !route) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('pages.ride.bookRide') }} />
        <AppText>{t('record.missing')}</AppText>
      </Screen>
    );
  }

  const cancellation = cancellationOf(record);
  const meeting = pointOf(route.meeting);
  const dropoff = pointOf(route.dropoff);
  const carOk = carRouteReady(trip, route);
  // A shared seat needs the route's seat price, its two points and a departure that takes seats now (Stage H3).
  const routeDepartures = packDeparturesOf(packDepartures, route.id, new Date());
  const seatOk = seatRouteReady(trip, route) && routeDepartures.length > 0;
  // The ride: the one tapped, else the whole car when offered, else a seat.
  const chosen: 'car' | 'seat' = ride ?? (trip.private_rides ? 'car' : 'seat');
  const shared = chosen === 'seat';
  const flow = shared ? SEAT_STEPS : CAR_STEPS;
  const stepId: RideStep = flow[step - 1] ?? 'ride';
  const seats = trip.passengers ?? 1;
  // Seats on the departure chosen, as read live: the party kept within its free seats, its bags within its caps.
  const departure = seatView?.departures.find((d) => d.id === departureId && freeSeats(d) > 0) ?? null;
  const fit = departure ? fitSeats(departure, passengers, luggageSeats) : { passengers, luggageSeats };
  const mySeats = fit.passengers + fit.luggageSeats;
  const allowance = seatAllowance(trip);
  const caps = departure
    ? seatBagCaps(departure, mySeats)
    : { large: allowance.large * mySeats, small: allowance.small * mySeats };
  const seatLarge = Math.min(large, caps.large);
  const seatSmall = Math.min(small, caps.small);
  const quote = shared ? (seatOk ? seatQuote(route, mySeats) : null) : carOk ? rideQuote(route) : null;
  // Booked in the app when booking is open for this visitor (Q153 A) and the listing has all it needs.
  const bookable = bookingsOpen === true && rules !== null && ridesBookable(trip) && quote !== null;
  const mostLarge = trip.large_bags ?? 0;
  const mostSmall = trip.small_bags ?? 0;
  const bagsWords = t('pages.ride.bagsCount', { count: mostLarge + mostSmall, large: mostLarge, small: mostSmall });
  // Why the ride chosen can't be booked on this route (design board 16's words).
  const rideProblem = shared
    ? !trip.shared_rides
      ? t('pages.ride.noShared')
      : route.seat_fils === null
        ? t('pages.ride.noSeatPrice')
        : !meeting || !dropoff
          ? t('pages.ride.noPoints')
          : routeDepartures.length === 0
            ? t('pages.ride.noRouteDepartures')
            : null
    : !trip.private_rides
      ? t('pages.ride.noCar')
      : route.car_fils === null
        ? t('pages.ride.noCarPrice')
        : !meeting || !dropoff
          ? t('pages.ride.noPoints')
          : null;

  const slots = day ? timesOfRoute(times, route.id) : [];
  const slot = time ? slots.find((x) => x.time === time) : undefined;
  const timeChosen = shared ? departure !== null : day !== null && slot !== undefined && slot.closed === null;
  const seatsReady = departure !== null && mySeats <= freeSeats(departure) && fit.passengers >= 1;
  const ready = shared ? bookable && seatsReady : bookable && timeChosen && passengers >= 1 && passengers <= seats;
  const startsAt = shared
    ? departure
      ? new Date(departure.starts_at)
      : null
    : day && time
      ? startsAtOf(day, time)
      : null;

  function pickRoute(next: string) {
    setRouteId(next);
    setChoosing(false);
    setTime(null);
    setDepartureId(null);
    setSeatView(null);
    setError(null);
  }

  function pickRide(next: 'car' | 'seat') {
    setRide(next);
    setDepartureId(null);
    setError(null);
  }

  function pickDay(next: string) {
    setDay(next);
    setTime(null);
    setError(null);
  }

  function next() {
    if (step === 1 && !accountId) {
      router.push('/sign-in');
      return;
    }
    setError(null);
    // Seats are read live each time the step opens (others book meanwhile).
    if (flow[step] === 'seats') void loadSeats();
    setStep(step + 1);
  }

  /** Back one step; the step a refusal belongs to. */
  const stepOf = (id: RideStep) => flow.indexOf(id) + 1;

  async function pay() {
    if (!route || !ready) return;
    const when = shared
      ? departure
        ? { day: departure.day, start_time: departure.start_time }
        : null
      : day && time
        ? { day, start_time: time }
        : null;
    if (!when) return;
    setBusy(true);
    setError(null);
    try {
      // The booking waits for its payment, the car (or the seats) kept for 15 minutes; the payment screen opens the
      // page.
      const booking = await authed<BookingView>('/account/bookings', {
        method: 'POST',
        body: {
          listing_id: id,
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          version_id: route.id,
          ...when,
          ...(shared && departure
            ? {
                departure_id: departure.id,
                ride: {
                  passengers: fit.passengers,
                  large_bags: seatLarge,
                  small_bags: seatSmall,
                  luggage_seats: fit.luggageSeats,
                },
              }
            : { ride: { passengers, large_bags: large, small_bags: small } }),
        },
      });
      if (accountId) saveBooking(accountId, booking);
      // The API kept the phone in the account: read it again, so the next booking starts with it.
      if (phone.trim()) void refresh();
      router.replace({ pathname: '/pay/[id]', params: { id: booking.id, start: '1' } });
    } catch (e) {
      setError(e);
      if (e instanceof AccountApiError) {
        if (e.fields.some((f) => f.message === 'version_unavailable')) {
          setStep(1);
          setTime(null);
          setDepartureId(null);
        } else if (shared && e.fields.some((f) => BACK_TO_SEATS.has(f.message))) {
          setStep(stepOf('seats'));
          void loadSeats();
        } else if (!shared && day && e.fields.some((f) => BACK_TO_TIMES.has(f.message))) {
          setTime(null);
          void loadTimes(day);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  const openPoint = (letter: 'A' | 'B') => {
    if (meeting && dropoff) router.push(pointScreen(letter, meeting, dropoff, routeWords(route, t), 'route'));
  };

  const footer =
    stepId === 'ride' ? (
      <View style={styles.footer}>
        {bookingsOpen === false ? (
          <AppText variant="small" tone="muted">
            {t('pages.ride.notOpen')}
          </AppText>
        ) : (
          <>
            {/* Offline the route and its points still show; booking waits for a connection. */}
            {openState === 'unknown' && (
              <AppText variant="small" tone="muted">
                {t('pages.ride.offline')}
              </AppText>
            )}
            <Problem text={rideProblem} />
            {quote && (
              <View style={styles.summary}>
                <AppText variant="title" tone="highlight">
                  {shared && route.seat_fils !== null
                    ? t('pages.ride.perSeatPrice', { amount: formatJod(route.seat_fils) })
                    : jod(quote.total_fils)}
                </AppText>
                <AppText variant="small" tone="muted" style={styles.shrink}>
                  {t(shared ? 'pages.ride.seatSummary' : 'pages.ride.carSummary', { route: routeWords(route, t) })}
                </AppText>
              </View>
            )}
            <Button
              label={accountId ? t('apply.continue') : t('pages.ride.signInToBook')}
              onPress={next}
              disabled={!bookable}
            />
          </>
        )}
      </View>
    ) : stepId === 'seats' ? (
      <View style={styles.footer}>
        {departure === null ? (
          <AppText variant="small" tone="muted">
            {t('pages.ride.chooseDeparture')}
          </AppText>
        ) : (
          !seatsReady && <Problem text={t('pages.ride.seatsShort')} />
        )}
        <View style={styles.buttons}>
          <View style={styles.back}>
            <Button kind="outline" label={t('apply.back')} onPress={() => setStep(step - 1)} />
          </View>
          <View style={styles.next}>
            <Button label={t('pages.ride.nextPrice')} onPress={next} disabled={!bookable || !seatsReady} />
          </View>
        </View>
      </View>
    ) : stepId === 'price' ? (
      <View style={styles.buttons}>
        <View style={styles.back}>
          <Button kind="outline" label={t('apply.back')} onPress={() => setStep(step - 1)} />
        </View>
        <View style={styles.next}>
          <Button
            label={t(shared ? 'pages.ride.nextPay' : 'pages.ride.nextDate')}
            onPress={next}
            disabled={!bookable || (shared && !seatsReady)}
          />
        </View>
      </View>
    ) : (
      <View style={styles.footer}>
        <Problem text={formText(t, error, ['day', 'start_time', 'version_id', 'ride.', 'phone'])} />
        {!timeChosen && (
          <AppText variant="small" tone="muted">
            {shared
              ? t('pages.ride.chooseDeparture')
              : day
                ? t('pages.ride.chooseTime')
                : t('pages.ride.chooseDateTime')}
          </AppText>
        )}
        <View style={styles.buttons}>
          <View style={styles.back}>
            <Button kind="outline" label={t('apply.back')} onPress={() => setStep(step - 1)} disabled={busy} />
          </View>
          <View style={styles.next}>
            <Button
              label={busy ? t('common.wait') : t('bookings.pay', { amount: quote ? jod(quote.total_fils) : '' })}
              onPress={() => void pay()}
              disabled={busy || !ready}
            />
          </View>
        </View>
      </View>
    );

  /** One stepper: its words, its number and − / +. */
  const counter = (label: string, value: number, set: (n: number) => void, min: number, max: number, sub?: string) => (
    <View style={styles.counter}>
      <View style={styles.shrink}>
        <AppText variant="strong" tone="text">
          {label}
        </AppText>
        {sub && (
          <AppText variant="small" tone="muted">
            {sub}
          </AppText>
        )}
      </View>
      <View style={styles.stepper}>
        <StepButton
          label={t('bookings.who.fewer', { who: label })}
          disabled={value <= min}
          onPress={() => set(value - 1)}
          minus
        />
        <AppText variant="title" tone="text" style={styles.count}>
          {String(value)}
        </AppText>
        <StepButton
          label={t('bookings.who.more', { who: label })}
          disabled={value >= max}
          onPress={() => set(value + 1)}
        />
      </View>
    </View>
  );

  return (
    <Screen key={step} footer={footer}>
      <Stack.Screen options={{ title: t('pages.ride.bookRide') }} />
      <StepHeader
        step={step}
        total={flow.length}
        name={t(
          stepId === 'ride'
            ? 'pages.ride.step1'
            : stepId === 'seats'
              ? 'pages.ride.stepSeats'
              : stepId === 'price'
                ? 'pages.ride.step2'
                : shared
                  ? 'pages.ride.stepCheck'
                  : 'pages.ride.step3',
        )}
      />

      {stepId === 'ride' && (
        <>
          <AppText variant="display" tone="text" style={styles.title}>
            {t('pages.ride.yourRide')}
          </AppText>
          <AppText tone="body">{t('pages.ride.yourRideLede')}</AppText>

          {/* The route: the one tapped on the listing, or the first; Change shows the driver's others (Q320). */}
          <View style={[layout.section, styles.block]}>
            <AppText variant="strong" tone="text">
              {t('pages.ride.route')}
            </AppText>
            {!choosing ? (
              <Card style={[styles.choice, { borderColor: colors.highlight }]}>
                <View style={styles.choiceHead}>
                  <AppText variant="strong" tone="text" style={styles.shrink}>
                    {routeWords(route, t)}
                  </AppText>
                  {routes.length > 1 && <TextLink label={t('pages.ride.change')} onPress={() => setChoosing(true)} />}
                </View>
                <AppText variant="small" tone="muted">
                  {routePriceWords(trip, route, t)}
                </AppText>
              </Card>
            ) : (
              <View style={styles.list} accessibilityRole="radiogroup">
                {routes.map((r) => {
                  const on = r.id === route.id;
                  return (
                    <Pressable
                      key={r.id}
                      onPress={() => pickRoute(r.id)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={`${routeWords(r, t)}, ${routePriceWords(trip, r, t)}`}
                      style={({ pressed }) => [
                        styles.choice,
                        {
                          borderColor: on ? colors.highlight : colors.border,
                          backgroundColor: colors.surface,
                        },
                        pressed && styles.pressed,
                      ]}
                    >
                      <AppText variant="strong" tone="text">
                        {routeWords(r, t)}
                      </AppText>
                      <AppText variant="small" tone="muted">
                        {routePriceWords(trip, r, t)}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            )}
            <AppText variant="small" tone="muted">
              {t('pages.ride.onlyRoutes')}
            </AppText>
          </View>

          {/* The ride: the whole car; a shared seat needs one of the driver's departures (Stage H3). */}
          <View style={[layout.section, styles.block]}>
            <AppText variant="strong" tone="text">
              {t('pages.ride.ride')}
            </AppText>
            <View style={styles.rides} accessibilityRole="radiogroup">
              <RideOption
                label={t('pages.ride.wholeCarTitle')}
                sub={
                  !trip.private_rides
                    ? t('pages.ride.notOffered')
                    : route.car_fils !== null
                      ? t('pages.amount', { amount: formatJod(route.car_fils) })
                      : t('pages.ride.noPrice')
                }
                on={!shared}
                off={!trip.private_rides}
                onPress={() => pickRide('car')}
              />
              <RideOption
                label={t('pages.ride.sharedSeatTitle')}
                sub={
                  !trip.shared_rides
                    ? t('pages.ride.notOffered')
                    : route.seat_fils === null
                      ? t('pages.ride.noPrice')
                      : routeDepartures.length > 0
                        ? t('pages.ride.perSeatPrice', { amount: formatJod(route.seat_fils) })
                        : t('pages.ride.noDepartures')
                }
                on={shared}
                off={!trip.shared_rides}
                onPress={() => pickRide('seat')}
              />
            </View>
            {shared ? (
              <AppText variant="small" tone="muted">
                {t('pages.ride.seatHint')}
              </AppText>
            ) : (
              carOk && (
                <AppText variant="small" tone="muted">
                  {t('pages.ride.carHint', { count: seats, bags: bagsWords })}
                </AppText>
              )
            )}
          </View>

          {/* The route's two points, as the driver set them (Q327, Q328). */}
          {meeting && dropoff && (
            <View style={[layout.section, styles.block]}>
              <AppText variant="strong" tone="text">
                {t('pages.ride.pointsTitle')}
              </AppText>
              <PointsCard meeting={meeting} dropoff={dropoff} note={t('pages.ride.setByDriver')} onSee={openPoint} />
            </View>
          )}
        </>
      )}

      {stepId === 'seats' && (
        <SeatsStep
          routeWords={routeWords(route, t)}
          departures={seatView?.departures ?? null}
          loadError={seatError}
          onRetry={() => void loadSeats()}
          chosen={departure}
          onChoose={(next) => {
            setDepartureId(next);
            setError(null);
          }}
          seats={seats}
          passengers={fit.passengers}
          luggageSeats={fit.luggageSeats}
          large={seatLarge}
          small={seatSmall}
          caps={caps}
          allowance={departure?.allowance ?? allowance}
          setPassengers={(n) => {
            setPassengers(n);
            setError(null);
          }}
          setLuggageSeats={(n) => {
            setLuggageSeats(n);
            setError(null);
          }}
          setLarge={(n) => {
            setLarge(n);
            setError(null);
          }}
          setSmall={(n) => {
            setSmall(n);
            setError(null);
          }}
          error={error}
        />
      )}

      {stepId === 'price' && quote && (
        <>
          <AppText variant="display" tone="text" style={styles.title}>
            {t('pages.ride.yourPrice')}
          </AppText>
          <AppText tone="body">
            {t(shared ? 'pages.ride.priceShared' : 'pages.ride.priceRoute', { route: routeWords(route, t) })}
          </AppText>
          <Card style={[styles.gapTop, styles.details]}>
            {shared && route.seat_fils !== null ? (
              <>
                <Line
                  label={t('pages.ride.priceOneSeat')}
                  value={t('pages.amount', { amount: formatJod(route.seat_fils) })}
                  first
                />
                <Line label={t('pages.ride.priceSeats')} value={t('pages.ride.times', { count: mySeats })} />
              </>
            ) : (
              <Line
                label={t('pages.ride.priceCar', { count: seats })}
                value={t('pages.amount', { amount: formatJod(quote.total_fils) })}
                first
              />
            )}
            <Line label={t('pages.ride.totalAll')} value={jod(quote.total_fils)} strong />
          </Card>
          <AppText tone="muted" style={styles.gapTop}>
            {shared && route.seat_fils !== null
              ? fit.luggageSeats > 0
                ? t('pages.ride.totalNoteLuggage', {
                    count: mySeats,
                    price: formatJod(route.seat_fils),
                    extra: fit.luggageSeats,
                  })
                : t('pages.ride.totalNoteSeats', { count: mySeats, price: formatJod(route.seat_fils) })
              : t('pages.ride.priceNote', { count: seats, bags: bagsWords })}
          </AppText>
          <Card style={styles.gapTop}>
            <AppText tone="body">
              {`${t('pages.ride.paidInApp')} ${cancellation === 'non_refundable' ? t('pages.ride.ruleNone') : t('pages.ride.ruleFree')}`}
            </AppText>
          </Card>
        </>
      )}

      {stepId === 'pay' && shared && quote && departure && startsAt && (
        <>
          <AppText variant="display" tone="text" style={styles.title}>
            {t('pages.ride.checkTitle')}
          </AppText>
          <AppText tone="body">{t('pages.ride.sharedDateLede')}</AppText>
          {/* The departure, its rule and the party's bags (design board 17, step 5). */}
          <Card style={[styles.gapTop, styles.block]}>
            <AppText variant="strong" tone="text">
              {route.minutes !== null
                ? t('pages.ride.when', {
                    day: shortDay(departure.day),
                    time: departure.start_time,
                    length: durationWords(route.minutes, t),
                  })
                : t('pages.ride.departureWhen', { day: shortDay(departure.day), time: departure.start_time })}
            </AppText>
            <AppText variant="small" tone="muted">
              {seatRuleWords(t, departure, mySeats)}
            </AppText>
            <AppText variant="small" tone="muted">
              {fit.luggageSeats > 0
                ? t('pages.ride.bagsSummarySeats', { count: fit.luggageSeats, large: seatLarge, small: seatSmall })
                : seatLarge + seatSmall > 0
                  ? t('pages.ride.bagsSummary', { large: seatLarge, small: seatSmall })
                  : t('pages.ride.noBagsSummary')}
            </AppText>
          </Card>
          <Card style={styles.gapTop}>
            <AppText variant="strong" tone="text">
              {t('bookings.instant')}
            </AppText>
            <CancellationLines cancellation={cancellation} startsAt={startsAt} total={quote.total_fils} />
          </Card>
          <Card style={styles.gapTop}>
            <ContactPhoneField
              value={phone}
              onChange={setPhone}
              error={fieldText(t, error, 'phone')}
              cancellation={cancellation}
              startsAt={startsAt}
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

      {stepId === 'pay' && !shared && quote && (
        <>
          <AppText variant="display" tone="text" style={styles.title}>
            {t('pages.ride.dateTitle')}
          </AppText>
          <AppText tone="body">{t('pages.ride.dateLede')}</AppText>
          <View style={[styles.monthRow, styles.gapTop]}>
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

          {day && (
            <View style={layout.section}>
              <AppText variant="strong" tone="text">
                {t('pages.ride.pickupTime', { day: shortDay(day) })}
              </AppText>
              {timesError !== null && (
                <View style={styles.gapTop}>
                  <Problem text={formText(t, timesError)} />
                  <Button kind="secondary" label={t('provider.retry')} onPress={() => void loadTimes(day)} />
                </View>
              )}
              {!times && timesError === null && <ActivityIndicator color={colors.highlight} style={styles.gapTop} />}
              {times && (times.day_closed || slots.length === 0) && (
                <AppText tone="muted" style={styles.gapTop}>
                  {t('bookings.noTimes')}
                </AppText>
              )}
              {times && !times.day_closed && slots.length > 0 && (
                <>
                  {slots.some((x) => x.closed !== null) && (
                    <AppText variant="small" tone="muted" style={styles.gapTop}>
                      {t('pages.ride.greyedTimes')}
                    </AppText>
                  )}
                  {slots.every((x) => x.closed !== null) && (
                    <AppText tone="muted" style={styles.gapTop}>
                      {t('pages.ride.dayBusy')}
                    </AppText>
                  )}
                  <View style={styles.pills}>
                    {slots.map((x) => {
                      const on = time === x.time;
                      const closed = x.closed !== null;
                      return (
                        <Pressable
                          key={x.time}
                          onPress={() => {
                            setTime(x.time);
                            setError(null);
                          }}
                          disabled={closed}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on, disabled: closed }}
                          accessibilityLabel={[
                            x.time,
                            x.closed === 'full'
                              ? t('pages.ride.busyA11y')
                              : x.closed === 'too_late'
                                ? t('bookings.closed.too_late')
                                : null,
                          ]
                            .filter(Boolean)
                            .join(', ')}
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
                            style={[styles.pillText, { color: on ? colors.onHighlightFill : colors.text }]}
                          >
                            {x.time}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              )}
              <Problem text={fieldText(t, error, 'start_time') ?? fieldText(t, error, 'version_id')} />
              {timeChosen && time && route.minutes !== null && (
                <AppText variant="small" tone="muted" style={styles.gapTop}>
                  {t('pages.ride.when', {
                    day: shortDay(day),
                    time,
                    length: durationWords(route.minutes, t),
                  })}
                </AppText>
              )}
            </View>
          )}

          {/* Who's travelling: everyone counts, babies too (Q334); the luggage by size (Q325). */}
          <View style={layout.section}>
            <AppText variant="strong" tone="text">
              {t('pages.ride.yourPassengers')}
            </AppText>
            {counter(
              t('pages.ride.passengersLabel'),
              passengers,
              setPassengers,
              1,
              seats,
              t('pages.ride.passengersHint', { count: seats }),
            )}
            <Problem text={fieldText(t, error, 'ride.passengers')} />
          </View>
          <View style={layout.section}>
            <AppText variant="strong" tone="text">
              {t('pages.ride.yourLuggage')}
            </AppText>
            <AppText variant="small" tone="muted">
              {t('pages.ride.carTakes', { bags: bagsWords })}
            </AppText>
            {counter(t('pages.ride.largeLabel'), large, setLarge, 0, mostLarge)}
            {counter(t('pages.ride.smallLabel'), small, setSmall, 0, mostSmall)}
            <Problem text={fieldText(t, error, 'ride.large_bags') ?? fieldText(t, error, 'ride.small_bags')} />
          </View>

          {startsAt && timeChosen && (
            <>
              <Card style={styles.gapTop}>
                <AppText variant="strong" tone="text">
                  {t('bookings.instant')}
                </AppText>
                <CancellationLines cancellation={cancellation} startsAt={startsAt} total={quote.total_fils} />
              </Card>
              <Card style={styles.gapTop}>
                <ContactPhoneField
                  value={phone}
                  onChange={setPhone}
                  error={fieldText(t, error, 'phone')}
                  cancellation={cancellation}
                  startsAt={startsAt}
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
        </>
      )}
    </Screen>
  );
}

/**
 * One ride to choose (design board 16): the whole car or a shared seat, with its price or why it can't be booked. One
 * the driver doesn't offer can't be chosen; one offered without a price or departures shows why under the button.
 */
function RideOption({
  label,
  sub,
  on,
  off,
  onPress,
}: {
  label: string;
  sub: string;
  on: boolean;
  off: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="radio"
      accessibilityState={{ checked: on, disabled: off }}
      accessibilityLabel={`${label}, ${sub}`}
      style={({ pressed }) => [
        styles.rideOption,
        {
          borderColor: on ? colors.highlight : colors.border,
          backgroundColor: on ? colors.highlightFill : colors.surface,
        },
        off && styles.closed,
        pressed && styles.pressed,
      ]}
    >
      <AppText variant="strong" style={{ color: on ? colors.onHighlightFill : colors.text }}>
        {label}
      </AppText>
      <AppText variant="small" style={{ color: on ? colors.onHighlightFill : colors.textMuted }}>
        {sub}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: space['4'], marginBottom: space['2'] },
  gapTop: { marginTop: space['3'] },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space['2'] },
  list: { gap: space['2'] },
  block: { gap: space['2'] },
  choice: { borderWidth: 1, borderRadius: radius.xl, padding: space['4'], gap: space['1'] },
  choiceHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space['3'] },
  rides: { flexDirection: 'row', gap: space['3'] },
  rideOption: {
    flex: 1,
    minHeight: touchTargetMin + space['4'],
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: space['3'],
    gap: space['1'],
    justifyContent: 'center',
  },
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
  closed: { opacity: 0.45 },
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
  summary: { flexDirection: 'row', alignItems: 'baseline', gap: space['3'] },
  details: { paddingVertical: 0 },
  terms: { marginTop: space['4'], gap: space['1'] },
  footer: { gap: space['2'] },
  buttons: { flexDirection: 'row', gap: space['3'] },
  back: { flex: 1 },
  next: { flex: 2 },
});
