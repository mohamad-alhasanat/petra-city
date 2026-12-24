// A seat booking's departure as it stands (Stage H3; design approved 2026-12-24, All designs → Transportation, boards
// 10 and 17): for the visitor, whether it runs, or how many more passengers it needs by its deadline (else they're
// refunded in full, automatically); for the driver, the departure's seats as icons (this booking's highlighted), with
// its seats booked and its bags left.
import { Info } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { radius, space } from '@petra-city/shared';
import type { DepartureView } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText } from '../ui';
import { momentWords, shortDay } from './parts';
import { SeatRow } from './SeatsStep';
import { seatIcons } from './seats';

/** The visitor's line under their booking: it runs, or it needs more by its deadline (design board 17, step 6). */
export function DepartureNote({ departure }: { departure: DepartureView }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (departure.status === 'cancelled') return null;
  // Its paid seats count at the deadline (seats still being paid for may lapse).
  const runs = departure.status === 'runs' || departure.paid >= departure.min_passengers;
  return (
    <View style={[styles.note, { borderColor: colors.border }]}>
      <Info color={colors.highlight} size={20} strokeWidth={2} />
      <AppText variant="small" tone="body" style={styles.shrink}>
        {runs
          ? t('bookings.ride.runs', { count: departure.min_passengers })
          : t('bookings.ride.runsIf', {
              count: departure.min_passengers,
              deadline: momentWords(departure.decides_at),
              booked: departure.paid,
            })}
      </AppText>
    </View>
  );
}

/** The driver's card for a seat booking: the departure's seats, this booking's highlighted (design board 10). */
export function DepartureSeats({ departure, mine }: { departure: DepartureView; mine: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const booked = Math.min(departure.booked, departure.seats);
  const others = { seats: departure.seats, booked: Math.max(0, booked - mine) };
  return (
    <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <AppText variant="eyebrow" tone="highlight">
        {t('providerBookings.departure.title')}
      </AppText>
      <SeatRow
        icons={seatIcons(others, mine)}
        label={t('providerBookings.departure.seatsA11y', { booked, seats: departure.seats, mine })}
      />
      <AppText variant="small" tone="text">
        {t('providerBookings.departure.line', {
          when: t('pages.ride.departureWhen', { day: shortDay(departure.day), time: departure.start_time }),
          booked,
          seats: departure.seats,
          large: departure.large_left,
          small: departure.small_left,
        })}
      </AppText>
      <AppText variant="small" tone="muted">
        {departure.status === 'cancelled'
          ? t(
              departure.cancelled_by === 'minimum'
                ? 'provider.departures.cancelledMinimum'
                : 'provider.departures.cancelledProvider',
              { count: departure.min_passengers },
            )
          : departure.status === 'runs' || departure.paid >= departure.min_passengers
            ? t('provider.departures.runs', { booked, min: departure.min_passengers })
            : t('provider.departures.needs', {
                count: departure.min_passengers - departure.paid,
                deadline: momentWords(departure.decides_at),
              })}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  note: {
    flexDirection: 'row',
    gap: space['3'],
    alignItems: 'flex-start',
    padding: space['4'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: space['3'],
  },
  card: {
    gap: space['2'],
    padding: space['4'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: space['3'],
  },
});
