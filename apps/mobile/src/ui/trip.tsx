// A transport listing's trip as visitors see it (Stage F7; Mohamad, 2026-11-21; canvas boards 4 and 5, approved the same
// day): its chips (the service, both ways, about how long it drives or how many hours), The trip (its two ends, or the
// area, in the driver's words), its Vehicles (passengers, bags, free child seats, comfort and the price for the whole
// vehicle), its line on the category's cards, and the bar of a listing not booked in the app: its price and those
// words, with Go when it has a pin. A trip's places are words: no map and no Go on a trip booked in the app.
import { useRouter } from 'expo-router';
import { ArrowLeftRight, Car, Clock } from 'lucide-react-native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import {
  MAX_TRIP_HOURS,
  formatJod,
  hoursRange,
  isBookedService,
  isTransfer,
  space,
  transportOf,
} from '@petra-city/shared';
import type { BookedService, TransportAnswers, Vehicle } from '@petra-city/shared';
import { en } from '../content/text';
import { aboutWords } from '../content/trips';
import { AppText, Button, Card } from './index';
import type { FactChip } from './listing-page';
import { SectionTitle, priceOfRecord } from './listing-page';
import { useOptionLabels } from '../content/options';

type Values = Readonly<Record<string, unknown>>;

/** A trip visitors book in the app: one of the four booked services (Q213). */
export const tripOf = (record: Values): TransportAnswers | null => transportOf(record);
export const isBookedTrip = (
  trip: TransportAnswers | null,
): trip is TransportAnswers & { readonly service: BookedService } => trip !== null && isBookedService(trip.service);

/** A trip's chips (canvas board 4): its service, both ways, about how long it drives, or how many hours. */
export function tripChips(trip: TransportAnswers | null, t: TFunction): FactChip[] {
  if (!trip || !trip.service) return [];
  return [
    trip.service !== 'not_booked' ? { icon: Car, label: t(`pages.trip.services.${trip.service}`) } : null,
    trip.service === 'one_way' && trip.both_ways ? { icon: ArrowLeftRight, label: t('pages.trip.bothWays') } : null,
    isTransfer(trip.service) && trip.drive_min !== null ? { icon: Clock, label: aboutWords(trip.drive_min, t) } : null,
    trip.service === 'by_hour'
      ? { icon: Clock, label: t('pages.trip.hoursRange', { from: hoursRange(trip).min, to: MAX_TRIP_HOURS }) }
      : null,
    trip.service === 'full_day' && trip.day_hours !== null
      ? { icon: Clock, label: t('pages.trip.dayOf', { count: trip.day_hours }) }
      : null,
  ].filter((c): c is FactChip => c !== null);
}

/** How the trip goes, in a sentence or two (canvas board 4). */
function howWords(trip: TransportAnswers, t: TFunction): string {
  const drive = trip.drive_min !== null ? aboutWords(trip.drive_min, t) : null;
  switch (trip.service) {
    case 'one_way':
      return [
        t(trip.both_ways ? 'pages.trip.howBothWays' : 'pages.trip.howOneWay'),
        drive ? t(trip.both_ways ? 'pages.trip.eachWay' : 'pages.trip.driveIs', { time: drive }) : null,
      ]
        .filter(Boolean)
        .join(' ');
    case 'return':
      return [t('pages.trip.howReturn'), drive ? t('pages.trip.eachWay', { time: drive }) : null]
        .filter(Boolean)
        .join(' ');
    case 'by_hour':
      return t('pages.trip.howByHour', { from: hoursRange(trip).min, to: MAX_TRIP_HOURS });
    case 'full_day':
      return trip.day_hours !== null
        ? t('pages.trip.howFullDay', { count: trip.day_hours })
        : t('pages.trip.howFullDayOnly');
    default:
      return '';
  }
}

/** The trip (canvas board 4): its two ends or its area, then how it goes. */
export function TripSection({ trip }: { trip: TransportAnswers | null }) {
  const { t } = useTranslation();
  if (!isBookedTrip(trip)) return null;
  const transfer = isTransfer(trip.service);
  const ends = transfer
    ? [
        { label: t('pages.trip.from'), words: en(trip.from) },
        { label: t('pages.trip.to'), words: en(trip.to) },
      ]
    : [{ label: t('pages.trip.area'), words: en(trip.area) }];
  const shown = ends.filter((e) => e.words !== '');
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.trip.title')}</SectionTitle>
      {shown.length > 0 && (
        <Card style={styles.ends}>
          {shown.map((e) => (
            <View key={e.label}>
              <AppText variant="small" tone="muted">
                {e.label}
              </AppText>
              <AppText variant="strong" tone="text">
                {e.words}
              </AppText>
            </View>
          ))}
        </Card>
      )}
      <AppText tone="body">{howWords(trip, t)}</AppText>
    </View>
  );
}

/** One vehicle's lines (canvas board 4): "Up to 3 passengers · 2 bags", "1 child seat, free · air conditioning · per vehicle". */
export function vehicleWords(v: Vehicle, trip: TransportAnswers, t: TFunction): { room: string; more: string } {
  const room = [
    v.seats !== null ? t('pages.trip.upTo', { count: v.seats }) : null,
    v.bags !== null ? t('pages.trip.bags', { count: v.bags }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const more = [
    v.child_seats !== null ? t('pages.trip.childSeats', { count: v.child_seats }) : null,
    v.air_con ? t('pages.trip.airCon') : null,
    v.wheelchair ? t('pages.trip.wheelchair') : null,
    trip.service ? t(`pages.trip.unit.${trip.service}`) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return { room, more };
}

/** The vehicles (canvas board 4): each with its price for the whole vehicle. */
export function VehiclesSection({ trip }: { trip: TransportAnswers | null }) {
  const { t } = useTranslation();
  if (!isBookedTrip(trip)) return null;
  const vehicles = (trip.vehicles ?? []).filter((v) => v.name !== null || v.price_fils !== null);
  if (vehicles.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.trip.vehicles')}</SectionTitle>
      {vehicles.map((v, i) => {
        const lines = vehicleWords(v, trip, t);
        return (
          <Card key={v.id} style={styles.vehicle}>
            <View style={styles.vehicleHead}>
              <AppText variant="strong" tone="text" style={styles.grow}>
                {en(v.name) || t('pages.trip.vehicleNumber', { n: i + 1 })}
              </AppText>
              {v.price_fils !== null && (
                <AppText variant="strong" tone="text">
                  {t('pages.amount', { amount: formatJod(v.price_fils) })}
                </AppText>
              )}
            </View>
            {lines.room !== '' && <AppText tone="body">{lines.room}</AppText>}
            {lines.more !== '' && (
              <AppText variant="small" tone="muted">
                {lines.more}
              </AppText>
            )}
          </Card>
        );
      })}
    </View>
  );
}

/**
 * The bar of a transport listing not booked in the app (canvas board 4): its price and "Not booked in the app" where
 * Book would be, and Go when it has a pin, as its page had.
 */
export function NotBookedBar({ record, goTo }: { record: Values; goTo: string | null }) {
  const { t } = useTranslation();
  const router = useRouter();
  const labels = useOptionLabels();
  const price = priceOfRecord(record, labels, t);
  return (
    <View style={styles.bar}>
      <View style={styles.grow}>
        {price && (
          <AppText variant="strong" tone="text">
            {[price.amount, price.unit].filter(Boolean).join(' ')}
          </AppText>
        )}
        <AppText variant="small" tone="muted">
          {t('pages.trip.notBooked')}
        </AppText>
      </View>
      {goTo && (
        <View style={styles.go}>
          <Button
            label={t('record.go')}
            onPress={() => router.push({ pathname: '/go', params: { kind: 'amenities', id: goTo } })}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space['6'], gap: space['3'] },
  ends: { gap: space['3'] },
  vehicle: { gap: space['1'] },
  vehicleHead: { flexDirection: 'row', alignItems: 'baseline', gap: space['3'] },
  grow: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space['4'] },
  go: { flex: 1 },
});
