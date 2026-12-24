// The new Driver's shared departures, at step 8, Hours and departures (Stage H3; Mohamad, 2026-12-21 to 2026-12-24,
// Q306, Q312, Q314, Q323, Q324, Q332, Q340 B; design approved 2026-12-24, All designs → Transportation, board 8): each
// departure with its seats booked, its bags left and whether it runs yet; X removes one nobody has booked, or cancels
// one with seats booked (each visitor refunded in full and told, with the driver's reason: Q116); and Add a departure:
// a route visitors book seats on, a day the driver works, a time inside its working hours, the fewest passengers it
// runs with and how many hours before it leaves that is decided. A change applies at once, without review (Q332 A).
// The phone checks what it can first, in the design's words; the API checks again, with the car's whole-car rides.
// Needs a connection.
import { useFocusEffect, useRouter } from 'expo-router';
import { Users, X } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import {
  BOOKING_DAYS_AHEAD,
  DECIDE_HOURS_MAX,
  DECIDE_HOURS_MIN,
  DECIDE_HOURS_START,
  DECIDE_HOURS_STEP,
  MAX_CAR_PASSENGERS,
  MIN_PASSENGERS_START,
  RIDE_KEEPS_ROUTES,
  addDays,
  petraDate,
  radius,
  space,
  touchTargetMin,
} from '@petra-city/shared';
import type { AvailabilityStatus, DepartureView, ListingDeparturesView } from '@petra-city/shared';
import type { TFunction } from 'i18next';
import { useAccount } from '../account/AccountProvider';
import { AccountApiError } from '../account/api';
import { formText } from '../account/errors';
import { MonthButton, StepButton } from '../bookings/bookParts';
import { momentWords, shortDay } from '../bookings/parts';
import { useTheme } from '../theme';
import { AppText, Button, Card } from '../ui';
import { addMonths, monthName, monthOf } from '../ui/calendar';
import { MonthGrid } from '../ui/days';
import { TextLink } from '../ui/detail';
import { Problem } from '../ui/form';
import { Sheet } from '../ui/Sheet';
import type { ListingDraft } from './draft';
import {
  departureDraftProblem,
  departureTimeOn,
  firstWorkingDay,
  keepsCar,
  minutesOfTime,
  routeLabel,
  seatRouteDrafts,
  stepDepartureTime,
  timeOfMinutes,
  workHoursOn,
} from './rides';
import type { DepartureDraft, DepartureProblem, RouteDraft } from './rides';

/** A listing's departures from today, read from the API, with what changed them. */
export interface DeparturesState {
  readonly view: ListingDeparturesView | null;
  readonly error: unknown;
  readonly load: () => Promise<void>;
  readonly setView: (view: ListingDeparturesView) => void;
}

/** The departures of one of the driver's listings, read again each time the wizard shows (after a cancel, too). */
export function useListingDepartures(listingId: string | null): DeparturesState {
  const { authed } = useAccount();
  const [view, setView] = useState<ListingDeparturesView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(async () => {
    if (!listingId) return;
    setError(null);
    try {
      setView(await authed<ListingDeparturesView>(`/account/listings/amenities/${listingId}/departures`));
    } catch (e) {
      // Not a Driver listing as saved yet (it is chosen at step 1): nothing to show.
      if (e instanceof AccountApiError && e.code === 'not_found') setView({ departures: [] });
      else setError(e);
    }
  }, [authed, listingId]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  return { view, error, load, setView };
}

/** "08:00" from minutes; past midnight, "01:30 next day". */
function clockWords(t: TFunction, minutes: number): string {
  return minutes >= 24 * 60
    ? t('provider.departures.nextDay', { time: timeOfMinutes(minutes - 24 * 60) })
    : timeOfMinutes(minutes);
}

/** "Thu 14 Jan, 09:00–11:00": the day, when it leaves and when it arrives (its route's time). */
export function departureWhen(t: TFunction, d: Pick<DepartureView, 'day' | 'start_time'>, minutes: number | null) {
  const start = minutesOfTime(d.start_time) ?? 0;
  const arrive = minutes !== null ? clockWords(t, start + minutes) : null;
  return arrive
    ? t('provider.departures.when', { day: shortDay(d.day), from: d.start_time, to: arrive })
    : t('provider.departures.whenStart', { day: shortDay(d.day), from: d.start_time });
}

/** Whether a departure runs, or how many more it needs and by when; a cancelled one says why (design board 8). */
export function departureState(t: TFunction, d: DepartureView): string {
  if (d.status === 'cancelled') {
    return d.cancelled_by === 'minimum'
      ? t('provider.departures.cancelledMinimum', { count: d.min_passengers })
      : t('provider.departures.cancelledProvider');
  }
  // It runs once its paid seats reach its fewest passengers; seats still being paid for may lapse.
  if (d.status === 'runs' || d.paid >= d.min_passengers) {
    return t('provider.departures.runs', { booked: d.booked, min: d.min_passengers });
  }
  return t('provider.departures.needs', {
    count: d.min_passengers - d.paid,
    deadline: momentWords(d.decides_at),
  });
}

/** Step 8's Shared departures card (design board 8). */
export function DeparturesFields({
  listingId,
  form,
  departures,
  beforeAdd,
}: {
  listingId: string | null;
  form: ListingDraft;
  departures: DeparturesState;
  /** Saves the draft first, so the API checks the same hours and routes the driver sees (none: it waits for review). */
  beforeAdd: (() => Promise<void>) | null;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { authed } = useAccount();
  const today = petraDate(new Date());
  const last = addDays(today, BOOKING_DAYS_AHEAD);
  const rides = form.rides;
  const seatRoutes = useMemo(() => seatRouteDrafts(rides), [rides]);
  const passengers = Math.max(1, Math.min(MAX_CAR_PASSENGERS, rides.passengers ?? MAX_CAR_PASSENGERS));
  const [draft, setDraft] = useState<DepartureDraft>(() => {
    const day = firstWorkingDay(form.week, today) ?? addDays(today, 1);
    return {
      routeId: seatRoutes[0]?.id ?? null,
      day,
      time: departureTimeOn(form.week, day),
      min: MIN_PASSENGERS_START,
      decide: DECIDE_HOURS_START,
    };
  });
  const [picking, setPicking] = useState<'route' | 'day' | null>(null);
  const [month, setMonth] = useState(() => monthOf(draft.day));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<DepartureProblem | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState<string | null>(null);

  const list = departures.view?.departures ?? [];
  const routeOf = (id: string): RouteDraft | undefined => rides.routes.find((r) => r.id === id);
  const route = seatRoutes.find((r) => r.id === draft.routeId) ?? seatRoutes[0] ?? null;
  const min = Math.min(draft.min, passengers);
  const change = (patch: Partial<DepartureDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setProblem(null);
    setError(null);
    setDone(null);
  };
  const weekday = (day: string) =>
    new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });

  // Days the driver doesn't work are greyed out in the calendar, like a day marked not operating.
  const marks = useMemo(() => {
    const marked: Record<string, AvailabilityStatus> = {};
    for (let d = today; d <= last; d = addDays(d, 1)) if (!workHoursOn(form.week, d)) marked[d] = 'not_operating';
    return marked;
  }, [form.week, today, last]);

  function problemWords(p: DepartureProblem): string {
    switch (p.kind) {
      case 'no_route':
        return t('provider.departures.problem.no_route');
      case 'not_working_day':
        return t('provider.departures.problem.not_working_day', { weekday: weekday(draft.day) });
      case 'outside_hours':
        return t('provider.departures.problem.outside_hours', {
          weekday: weekday(draft.day),
          from: timeOfMinutes(p.from),
          to: timeOfMinutes(p.to),
        });
      case 'too_late':
        return t('provider.departures.problem.too_late');
      case 'deadline_passed':
        return t('provider.departures.problem.deadline_passed');
      case 'car_busy': {
        const other = routeOf(p.with.route_id);
        const start = minutesOfTime(p.with.start_time) ?? 0;
        return t('provider.departures.problem.car_busy', {
          route: other ? routeLabel(other) : t('provider.departures.routeGone'),
          time: p.with.start_time,
          back: clockWords(t, start + RIDE_KEEPS_ROUTES * (other?.minutes ?? 0)),
        });
      }
    }
  }

  async function add() {
    if (!listingId) return;
    const found = departureDraftProblem(
      { ...draft, routeId: route?.id ?? null, min },
      form.week,
      seatRoutes,
      list,
      new Date(),
    );
    setProblem(found);
    setError(null);
    setDone(null);
    if (found || !route) return;
    setBusy(true);
    try {
      if (beforeAdd) await beforeAdd();
      const view = await authed<ListingDeparturesView>(`/account/listings/amenities/${listingId}/departures`, {
        method: 'POST',
        body: {
          route_id: route.id,
          day: draft.day,
          start_time: timeOfMinutes(draft.time),
          min_passengers: min,
          decide_hours: draft.decide,
        },
      });
      departures.setView(view);
      setDone(
        t('provider.departures.added', {
          when: departureWhen(t, { day: draft.day, start_time: timeOfMinutes(draft.time) }, null),
        }),
      );
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function remove(d: DepartureView) {
    if (!listingId) return;
    const r = routeOf(d.route_id);
    const when = departureWhen(t, d, r?.minutes ?? null);
    // Seats booked: cancelled on a screen of its own, with the driver's reason (Q116).
    if (d.booked > 0) {
      router.push({
        pathname: '/provider/departure-cancel',
        params: {
          listing: listingId,
          departure: d.id,
          when,
          route: r ? routeLabel(r) : '',
          booked: String(d.booked),
          paid: String(d.paid),
        },
      });
      return;
    }
    setBusy(true);
    setError(null);
    setProblem(null);
    setDone(null);
    try {
      departures.setView(
        await authed<ListingDeparturesView>(`/account/listings/amenities/${listingId}/departures/${d.id}/cancel`, {
          method: 'POST',
          body: {},
        }),
      );
      setDone(t('provider.departures.removed', { when }));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const ruleWords = t('provider.departures.rule', { count: min, hours: draft.decide });
  const stepper = (
    label: string,
    value: string,
    less: { label: string; disabled: boolean; onPress: () => void },
    more: { label: string; disabled: boolean; onPress: () => void },
  ) => (
    <View style={styles.stepRow}>
      <AppText tone="body" style={styles.grow}>
        {label}
      </AppText>
      <View style={styles.stepper}>
        <StepButton label={less.label} disabled={less.disabled || busy} onPress={less.onPress} minus />
        <AppText variant="strong" tone="text" style={styles.stepValue}>
          {value}
        </AppText>
        <StepButton label={more.label} disabled={more.disabled || busy} onPress={more.onPress} />
      </View>
    </View>
  );

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Users color={colors.highlight} size={18} strokeWidth={2} />
        <AppText variant="eyebrow" tone="highlight">
          {t('provider.departures.title')}
        </AppText>
      </View>
      <AppText variant="small" tone="muted">
        {t('provider.departures.intro')}
      </AppText>

      {departures.error !== null ? (
        <View style={styles.gap}>
          <Problem text={formText(t, departures.error)} />
          <TextLink label={t('provider.retry')} onPress={() => void departures.load()} />
        </View>
      ) : !departures.view && listingId ? (
        <ActivityIndicator color={colors.highlight} style={styles.gap} />
      ) : list.length === 0 ? (
        <AppText tone="text" style={styles.gap}>
          {t('provider.departures.none')}
        </AppText>
      ) : (
        <View>
          {list.map((d) => {
            const r = routeOf(d.route_id);
            const when = departureWhen(t, d, r?.minutes ?? null);
            const started = Date.parse(d.starts_at) <= Date.now();
            const canChange = keepsCar(d) && !started;
            return (
              <View key={d.id} style={[styles.item, { borderTopColor: colors.border }]}>
                <View style={styles.grow}>
                  <AppText tone="text">{r ? routeLabel(r) : t('provider.departures.routeGone')}</AppText>
                  <AppText variant="small" tone="muted">
                    {when}
                  </AppText>
                  {keepsCar(d) && (
                    <AppText variant="small" tone="muted">
                      {t('provider.departures.booked', {
                        booked: d.booked,
                        seats: d.seats,
                        large: d.large_left,
                        small: d.small_left,
                      })}
                    </AppText>
                  )}
                  <AppText variant="small" tone={d.status === 'cancelled' ? 'muted' : 'highlight'}>
                    {departureState(t, d)}
                  </AppText>
                </View>
                {canChange && (
                  <Pressable
                    onPress={() => void remove(d)}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel={t(
                      d.booked > 0 ? 'provider.departures.cancelA11y' : 'provider.departures.removeA11y',
                      { when },
                    )}
                    style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
                  >
                    <X color={colors.textMuted} size={18} strokeWidth={2} />
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Add a departure (design board 8). */}
      <View style={[styles.addBox, { borderTopColor: colors.border }]}>
        <AppText variant="strong" tone="text">
          {t('provider.departures.addTitle')}
        </AppText>
        {!listingId ? (
          <AppText variant="small" tone="muted">
            {t('provider.departures.saveFirst')}
          </AppText>
        ) : seatRoutes.length === 0 ? (
          <AppText variant="small" tone="muted">
            {t('provider.departures.noSeatRoutes')}
          </AppText>
        ) : (
          <>
            <View style={styles.gap}>
              <AppText variant="small" tone="body">
                {t('provider.departures.route')}
              </AppText>
              <PickButton
                label={route ? routeLabel(route) : t('provider.departures.problem.no_route')}
                a11y={t('provider.departures.routeA11y', { route: route ? routeLabel(route) : '' })}
                onPress={() => setPicking('route')}
                disabled={busy}
              />
            </View>
            <View style={styles.gap}>
              <AppText variant="small" tone="body">
                {t('provider.departures.day')}
              </AppText>
              <PickButton
                label={shortDay(draft.day)}
                a11y={t('provider.departures.dayA11y', { day: shortDay(draft.day) })}
                onPress={() => {
                  setMonth(monthOf(draft.day));
                  setPicking('day');
                }}
                disabled={busy}
              />
            </View>
            {stepper(
              t('provider.departures.time'),
              timeOfMinutes(draft.time),
              {
                label: t('provider.departures.earlier'),
                disabled: draft.time <= 0,
                onPress: () => change({ time: stepDepartureTime(draft.time, -1) }),
              },
              {
                label: t('provider.departures.later'),
                disabled: draft.time >= 23 * 60 + 30,
                onPress: () => change({ time: stepDepartureTime(draft.time, 1) }),
              },
            )}
            {stepper(
              t('provider.departures.min'),
              String(min),
              {
                label: t('provider.departures.fewer'),
                disabled: min <= 1,
                onPress: () => change({ min: Math.max(1, min - 1) }),
              },
              {
                label: t('provider.departures.more'),
                disabled: min >= passengers,
                onPress: () => change({ min: Math.min(passengers, min + 1) }),
              },
            )}
            {stepper(
              t('provider.departures.decide'),
              t('provider.departures.decideValue', { count: draft.decide }),
              {
                label: t('provider.departures.decideLater'),
                disabled: draft.decide <= DECIDE_HOURS_MIN,
                onPress: () => change({ decide: Math.max(DECIDE_HOURS_MIN, draft.decide - DECIDE_HOURS_STEP) }),
              },
              {
                label: t('provider.departures.decideEarlier'),
                disabled: draft.decide >= DECIDE_HOURS_MAX,
                onPress: () => change({ decide: Math.min(DECIDE_HOURS_MAX, draft.decide + DECIDE_HOURS_STEP) }),
              },
            )}
            <AppText variant="small" tone="muted">
              {ruleWords}
            </AppText>
            <Button
              kind="secondary"
              label={busy ? t('common.wait') : t('provider.departures.add')}
              onPress={() => void add()}
              disabled={busy}
            />
          </>
        )}
        <Problem text={problem ? problemWords(problem) : null} />
        <Problem text={formText(t, error, [])} />
        {done && (
          <View accessibilityLiveRegion="polite">
            <AppText variant="small" tone="highlight">
              {done}
            </AppText>
          </View>
        )}
      </View>

      <Sheet
        visible={picking === 'route'}
        title={t('provider.departures.chooseRoute')}
        onClose={() => setPicking(null)}
      >
        <View style={styles.sheetList} accessibilityRole="radiogroup">
          {seatRoutes.map((r) => {
            const on = r.id === route?.id;
            return (
              <Pressable
                key={r.id}
                onPress={() => {
                  change({ routeId: r.id });
                  setPicking(null);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={routeLabel(r)}
                style={({ pressed }) => [
                  styles.option,
                  { borderColor: on ? colors.highlight : colors.border, backgroundColor: colors.surface },
                  pressed && styles.pressed,
                ]}
              >
                <AppText variant="strong" tone="text">
                  {routeLabel(r)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </Sheet>

      <Sheet visible={picking === 'day'} title={t('provider.departures.chooseDay')} onClose={() => setPicking(null)}>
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
          selected={draft.day}
          onSelect={(day) => {
            // A new day starts at that day's first working time when the time chosen is outside its hours.
            const hours = workHoursOn(form.week, day);
            const time = hours && (draft.time < hours.from || draft.time >= hours.to) ? hours.from : draft.time;
            change({ day, time });
            setPicking(null);
          }}
          blockMarked
        />
        <AppText variant="small" tone="muted" style={styles.gap}>
          {t('provider.departures.greyedDays')}
        </AppText>
      </Sheet>
    </Card>
  );
}

/** A box that opens a list (design board 8: Route and Day). */
function PickButton({
  label,
  a11y,
  onPress,
  disabled,
}: {
  label: string;
  a11y: string;
  onPress: () => void;
  disabled: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => [
        styles.pick,
        { borderColor: colors.border, backgroundColor: colors.bg },
        pressed && styles.pressed,
      ]}
    >
      <AppText tone="text" style={styles.grow}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: space['2'], marginTop: space['4'] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  grow: { flex: 1 },
  gap: { gap: space['1'], marginTop: space['2'] },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingVertical: space['3'],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  iconButton: { minWidth: touchTargetMin, minHeight: touchTargetMin, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  addBox: { gap: space['3'], paddingTop: space['3'], marginTop: space['2'], borderTopWidth: StyleSheet.hairlineWidth },
  pick: {
    minHeight: touchTargetMin,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: space['4'],
    paddingVertical: space['2'],
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  // As wide as its longest words ("72 h before"), so the + button never moves.
  stepValue: { width: space['24'], textAlign: 'center' },
  sheetList: { gap: space['2'] },
  option: { borderWidth: 1, borderRadius: radius.xl, padding: space['4'], minHeight: touchTargetMin },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space['2'] },
});
