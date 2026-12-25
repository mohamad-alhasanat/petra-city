// Book a ride → Seats, for a shared seat (Stage H3; Mohamad, 2026-12-21 to 2026-12-24, Q306, Q312, Q323, Q325, Q334,
// Q338; his notes of 2026-12-23 on luggage; design approved 2026-12-24, All designs → Transportation, board 17): the
// route's departures read live, each with its seats as icons (booked, yours, free), its seats and bags left and whether
// it runs; the party's passengers and seats for luggage (paid seats with their own bag allowance, counting toward the
// fewest passengers); the luggage each seat may bring (the car's bags ÷ its seats, rounded up, while the departure has
// bags left), with the lap note; and the departure's rule (runs, runs with these seats, or needs more by its deadline,
// else everyone is refunded in full, automatically).
import { Info, User } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { radius, space } from '@petra-city/shared';
import type { DepartureView } from '@petra-city/shared';
import type { TFunction } from 'i18next';
import { formText } from '../account/errors';
import { useTheme } from '../theme';
import { AppText, Button, Card, layout } from '../ui';
import { Problem } from '../ui/form';
import { StepButton } from './bookParts';
import { momentWords, shortDay } from './parts';
import { bagCapReason, freeSeats, seatIcons, seatRule } from './seats';
import type { BagCap, SeatIcon } from './seats';

/** "Allowed: 1 large + 1 small bag per seat"; no bags at all when the car has no luggage space. */
export function allowanceWords(t: TFunction, allowance: { readonly large: number; readonly small: number }): string {
  const parts = [
    allowance.large > 0 ? t('pages.ride.allowLarge', { count: allowance.large }) : null,
    allowance.small > 0 ? t('pages.ride.allowSmall', { count: allowance.small }) : null,
  ].filter((p): p is string => p !== null);
  return parts.length > 0 ? t('pages.ride.allowed', { list: parts.join(' + ') }) : t('pages.ride.noSeatBags');
}

/** The departure's rule in words, with the party's seats (design board 17). */
export function seatRuleWords(t: TFunction, d: DepartureView, mine: number): string {
  const rule = seatRule(d, mine);
  if (rule.kind === 'runs') return t('pages.ride.rule.runs', { count: rule.min });
  if (rule.kind === 'reaches') return t('pages.ride.rule.reaches', { count: rule.min });
  return t('pages.ride.rule.needs', {
    count: rule.min,
    booked: rule.count,
    deadline: momentWords(rule.deadline),
  });
}

/** "Runs: 3 booked, 3 needed" or "Needs 1 more by Wed 13 Jan, 09:00". */
const runsWords = (t: TFunction, d: DepartureView): string =>
  d.status === 'runs' || d.booked >= d.min_passengers
    ? t('pages.ride.runs', { booked: Math.min(d.booked, d.seats), min: d.min_passengers })
    : t('pages.ride.needs', { count: d.min_passengers - d.booked, deadline: momentWords(d.decides_at) });

/** Why the + of one kind of bag stops, in words (design board 17). */
function capWords(t: TFunction, cap: BagCap, size: 'large' | 'small', seats: number): string {
  const sized = (key: string, count: number) =>
    t(`pages.ride.${key}${size === 'large' ? 'Large' : 'Small'}`, { count });
  if (cap.kind === 'none_left') return sized('capNone', 0);
  if (cap.kind === 'only_left') return sized('capOnly', cap.left);
  const bags = sized('count', cap.cap);
  const allow = seats === 1 ? t('pages.ride.capSeat', { bags }) : t('pages.ride.capSeats', { count: seats, bags });
  return cap.extraSeat ? `${allow} ${t('pages.ride.extraSeat')}` : allow;
}

/** One seat's icon: filled for booked (muted) and yours (gold), an outline for free. */
function Seat({ icon }: { icon: SeatIcon }) {
  const { colors } = useTheme();
  const ink = icon === 'mine' ? colors.highlight : colors.textMuted;
  // Yours: filled with the sand fill, so it stands apart from the grey booked seats in the light theme too (H3 try-out).
  const fill = icon === 'free' ? 'transparent' : icon === 'mine' ? colors.highlightFill : ink;
  return <User color={ink} fill={fill} size={26} strokeWidth={2} />;
}

/** A departure's seats as icons, read out as one sentence (design boards 10 and 17). */
export function SeatRow({ icons, label }: { icons: readonly SeatIcon[]; label: string }) {
  return (
    <View style={styles.seats} accessible accessibilityRole="image" accessibilityLabel={label}>
      {icons.map((icon, i) => (
        <Seat key={i} icon={icon} />
      ))}
    </View>
  );
}

/** A row with its words, its number and − / +. */
export function Counter({
  label,
  sub,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  sub?: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  const { t } = useTranslation();
  return (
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
          onPress={() => onChange(value - 1)}
          minus
        />
        <AppText variant="title" tone="text" style={styles.count}>
          {String(value)}
        </AppText>
        <StepButton
          label={t('bookings.who.more', { who: label })}
          disabled={value >= max}
          onPress={() => onChange(value + 1)}
        />
      </View>
    </View>
  );
}

export function SeatsStep({
  routeWords,
  departures,
  loadError,
  onRetry,
  chosen,
  onChoose,
  seats,
  passengers,
  luggageSeats,
  large,
  small,
  caps,
  allowance,
  setPassengers,
  setLuggageSeats,
  setLarge,
  setSmall,
  error,
}: {
  routeWords: string;
  departures: readonly DepartureView[] | null;
  loadError: unknown;
  onRetry: () => void;
  chosen: DepartureView | null;
  onChoose: (id: string) => void;
  /** The car's seats (its passengers, Q334 A). */
  seats: number;
  passengers: number;
  luggageSeats: number;
  large: number;
  small: number;
  caps: { readonly large: number; readonly small: number };
  allowance: { readonly large: number; readonly small: number };
  setPassengers: (n: number) => void;
  setLuggageSeats: (n: number) => void;
  setLarge: (n: number) => void;
  setSmall: (n: number) => void;
  error: unknown;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const mine = passengers + luggageSeats;
  const free = chosen ? freeSeats(chosen) : seats;
  const noBags = allowance.large + allowance.small === 0;
  const legend = (icon: SeatIcon, words: string): ReactNode => (
    <View style={styles.legendItem}>
      <Seat icon={icon} />
      <AppText variant="small" tone="muted">
        {words}
      </AppText>
    </View>
  );
  const atCap = (size: 'large' | 'small') => {
    const value = size === 'large' ? large : small;
    const cap = size === 'large' ? caps.large : caps.small;
    if (value < cap || !chosen) return null;
    return capWords(t, bagCapReason(chosen, size, mine), size, mine);
  };

  return (
    <>
      <AppText variant="display" tone="text" style={styles.title}>
        {t('pages.ride.seatsTitle')}
      </AppText>
      <AppText tone="body">{t('pages.ride.seatsLede', { route: routeWords })}</AppText>
      <View style={styles.legend} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {legend('booked', t('pages.ride.legendBooked'))}
        {legend('mine', t('pages.ride.legendMine'))}
        {legend('free', t('pages.ride.legendFree'))}
      </View>

      {loadError !== null ? (
        <View style={styles.gapTop}>
          <Problem text={formText(t, loadError)} />
          <Button kind="secondary" label={t('provider.retry')} onPress={onRetry} />
        </View>
      ) : departures === null ? (
        <ActivityIndicator color={colors.highlight} style={styles.gapTop} />
      ) : departures.length === 0 ? (
        <Card style={styles.gapTop}>
          <AppText variant="strong" tone="text">
            {t('pages.ride.noDeparturesTitle')}
          </AppText>
          <AppText variant="small" tone="muted">
            {t('pages.ride.noDeparturesText')}
          </AppText>
        </Card>
      ) : (
        <View style={styles.list} accessibilityRole="radiogroup">
          {departures.map((d) => {
            const on = chosen?.id === d.id;
            const left = freeSeats(d);
            const full = left === 0;
            const when = t('pages.ride.departureWhen', { day: shortDay(d.day), time: d.start_time });
            const icons = seatIcons(d, on ? mine : 0);
            const booked = Math.min(d.booked, d.seats);
            const seatLabel = on
              ? t('pages.ride.seatA11yMine', { booked, free: left, seats: d.seats, mine: Math.min(mine, left) })
              : t('pages.ride.seatA11y', { booked, free: left, seats: d.seats });
            const leftWords = t('pages.ride.seatsLeft', {
              free: left,
              seats: d.seats,
              large: d.large_left,
              small: d.small_left,
            });
            return (
              <Pressable
                key={d.id}
                onPress={() => onChoose(d.id)}
                disabled={full}
                accessibilityRole="radio"
                accessibilityState={{ checked: on, disabled: full }}
                accessibilityLabel={[when, full ? t('pages.ride.full') : null, seatLabel, leftWords, runsWords(t, d)]
                  .filter(Boolean)
                  .join(', ')}
                style={({ pressed }) => [
                  styles.departure,
                  {
                    borderColor: on ? colors.highlight : colors.border,
                    borderWidth: on ? 2 : StyleSheet.hairlineWidth,
                    backgroundColor: colors.surface,
                  },
                  full && styles.closed,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.departureHead}>
                  <AppText variant="strong" tone="text" style={styles.shrink}>
                    {when}
                  </AppText>
                  {full && (
                    <AppText variant="small" tone="muted">
                      {t('pages.ride.full')}
                    </AppText>
                  )}
                </View>
                <View style={styles.seats}>
                  {icons.map((icon, i) => (
                    <Seat key={i} icon={icon} />
                  ))}
                </View>
                <AppText variant="small" tone="text">
                  {leftWords}
                </AppText>
                <AppText variant="small" tone="muted">
                  {runsWords(t, d)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Who's travelling: everyone counts, babies too (Q334); a seat for luggage is a paid seat of its own. */}
      <Card style={styles.gapTop}>
        <Counter
          label={t('pages.ride.yourPassengers')}
          sub={t('pages.ride.passengersHint', { count: seats })}
          value={passengers}
          min={1}
          max={Math.max(1, Math.min(seats, free - luggageSeats))}
          onChange={setPassengers}
        />
        <Counter
          label={t('pages.ride.luggageSeats')}
          sub={t('pages.ride.luggageSeatsHint')}
          value={luggageSeats}
          min={0}
          max={Math.max(0, Math.min(seats, free) - passengers)}
          onChange={setLuggageSeats}
        />
      </Card>

      {/* The luggage each seat may bring, while the departure has bags left (his notes, 2026-12-23). */}
      <Card style={[styles.gapTop, styles.block]}>
        <AppText variant="strong" tone="text">
          {t('pages.ride.yourLuggage')}
        </AppText>
        <AppText variant="strong" tone="highlight">
          {allowanceWords(t, allowance)}
        </AppText>
        {!noBags && (
          <>
            <AppText variant="small" tone="muted">
              {t('pages.ride.lapNote')}
            </AppText>
            <AppText variant="small" tone="muted">
              {chosen
                ? t('pages.ride.upToDeparture', { count: mine, large: caps.large, small: caps.small })
                : t('pages.ride.upTo', { count: mine, large: caps.large, small: caps.small })}
            </AppText>
            <Counter label={t('pages.ride.largeLabel')} value={large} min={0} max={caps.large} onChange={setLarge} />
            {atCap('large') && (
              <AppText variant="small" tone="muted">
                {atCap('large')}
              </AppText>
            )}
            <Counter label={t('pages.ride.smallLabel')} value={small} min={0} max={caps.small} onChange={setSmall} />
            {atCap('small') && (
              <AppText variant="small" tone="muted">
                {atCap('small')}
              </AppText>
            )}
          </>
        )}
      </Card>

      {chosen && (
        <View style={[styles.rule, { borderColor: colors.border }]}>
          <Info color={colors.highlight} size={20} strokeWidth={2} />
          <AppText variant="small" tone="body" style={styles.shrink}>
            {seatRuleWords(t, chosen, mine)}
          </AppText>
        </View>
      )}
      <View style={layout.section}>
        <Problem text={formText(t, error, [])} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: space['4'], marginBottom: space['2'] },
  gapTop: { marginTop: space['3'] },
  block: { gap: space['2'] },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space['4'], marginTop: space['3'] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space['1'] },
  list: { gap: space['3'], marginTop: space['3'] },
  departure: { borderRadius: radius.xl, padding: space['4'], gap: space['2'] },
  departureHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space['2'] },
  seats: { flexDirection: 'row', flexWrap: 'wrap', gap: space['1'] },
  closed: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
  shrink: { flexShrink: 1 },
  counter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space['3'],
    marginTop: space['3'],
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  count: { minWidth: space['8'], textAlign: 'center' },
  rule: {
    flexDirection: 'row',
    gap: space['3'],
    alignItems: 'flex-start',
    padding: space['4'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: space['3'],
  },
});
