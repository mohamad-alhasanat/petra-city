// The new Driver's listing and rides as visitors see them (Stage H2; design approved 2026-12-24, All designs →
// Transportation, board 16): its chips (passengers, bags, a seat's bags), Routes and prices (each route opens where it
// starts and ends, and is booked from there), Features and services, the bar with "From" its cheapest whole car and
// "Book a ride", a route's two points on the map with their words, and "Open in your maps app" (Q316 B). Visitors only
// see the points and book (Q327). Points outside the district need the map of Jordan, read online (Q330 A); offline
// their words still show.
import { useRouter } from 'expo-router';
import { ChevronRight, Car, Check, Clock, Luggage, Users } from 'lucide-react-native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, Platform, StyleSheet, View } from 'react-native';
import { PETRA_DISTRICT, containsPosition, formatJod, radius, space, touchTargetMin } from '@petra-city/shared';
import type { HoursInput, Position, Route, RoutePoint, TransportAnswers } from '@petra-city/shared';
import { optionLabel, useOptionLabels } from '../content/options';
import { en } from '../content/text';
import { RidePointsMap } from '../map';
import type { RidePoint } from '../map';
import { useJordanStyle } from '../map/jordan';
import type { JordanMapState } from '../map/jordan';
import type { StyleSpecification } from '@maplibre/maplibre-react-native';
import { fontFamily, useTheme } from '../theme';
import { AppText, Card } from './index';
import type { FactChip } from './listing-page';
import { HoursTable } from './detail';
import { SectionTitle } from './listing-page';
import { durationWords } from './pages';

/** A ride's point in words and on the map, as a route has it or as a booking keeps it (1A). */
export interface PointShown {
  readonly words: string;
  readonly at: Position;
}

/** A route's point as visitors see it. */
export const pointOf = (p: RoutePoint | null): PointShown | null =>
  p ? { words: en(p.words), at: [p.lng, p.lat] } : null;

/** A route in a line: "Wadi Musa → Queen Alia Airport". */
export const routeWords = (r: Pick<Route, 'from' | 'to'>, t: TFunction): string =>
  t('pages.trip.way', { from: en(r.from), to: en(r.to) });

/** A route's prices for the rides offered and its time: "Whole car 100 JOD · About 4 h". */
export function routePriceWords(trip: TransportAnswers, r: Route, t: TFunction): string {
  return [
    trip.private_rides && r.car_fils !== null ? t('pages.ride.wholeCar', { amount: formatJod(r.car_fils) }) : null,
    trip.shared_rides && r.seat_fils !== null ? t('pages.ride.oneSeat', { amount: formatJod(r.seat_fils) }) : null,
    r.minutes !== null ? t('pages.ride.about', { time: durationWords(r.minutes, t) }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** The driver's chips (design board 16): the car's passengers and bags, and a shared seat's bags (Q325). */
export function rideChips(trip: TransportAnswers, t: TFunction): FactChip[] {
  const large = trip.large_bags ?? null;
  const small = trip.small_bags ?? null;
  const bags = large !== null && small !== null ? large + small : null;
  const seats = trip.passengers ?? null;
  return [
    seats !== null ? { icon: Users, label: t('pages.ride.passengers', { count: seats }) } : null,
    bags !== null ? { icon: Luggage, label: t('pages.ride.bags', { count: bags, large, small }) } : null,
    // A seat may bring the car's bags ÷ its seats, rounded up (Q325).
    trip.shared_rides && seats && large !== null && small !== null
      ? {
          icon: Luggage,
          label: t('pages.ride.seatBags', { large: Math.ceil(large / seats), small: Math.ceil(small / seats) }),
        }
      : null,
  ].filter((c): c is FactChip => c !== null);
}

/**
 * Opens the phone's maps app at a ride's point (Q316 B): the place, or the way there (`directions`). Android's own
 * `geo:` link (the visitor's maps app), Apple Maps on an iPhone; when no app answers, OpenStreetMap in the browser.
 */
export async function openInMaps(point: PointShown, directions = false): Promise<void> {
  const [lng, lat] = point.at;
  const spot = `${lat.toFixed(6)},${lng.toFixed(6)}`;
  const name = encodeURIComponent(point.words);
  const app =
    Platform.OS === 'ios'
      ? directions
        ? `maps://?daddr=${spot}`
        : `maps://?ll=${spot}&q=${name}`
      : `geo:${spot}?q=${spot}(${name})`;
  try {
    await Linking.openURL(app);
  } catch {
    await Linking.openURL(
      `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lng.toFixed(6)}#map=17/${lat.toFixed(6)}/${lng.toFixed(6)}`,
    ).catch(() => undefined);
  }
}

/**
 * The point screen (app/ride-point) for one of a ride's points: the point comes with it, so its words show without
 * signal too. `from` names the screen it goes back to: the route, the visitor's booking, or the driver's.
 */
export function pointScreen(
  letter: 'A' | 'B',
  meeting: PointShown,
  dropoff: PointShown,
  route: string,
  from: 'route' | 'booking' | 'driver',
) {
  const [point, other] = letter === 'A' ? [meeting, dropoff] : [dropoff, meeting];
  return {
    pathname: '/ride-point' as const,
    params: {
      letter,
      words: point.words,
      lng: String(point.at[0]),
      lat: String(point.at[1]),
      other_lng: String(other.at[0]),
      other_lat: String(other.at[1]),
      route,
      from,
    },
  };
}

/** Routes and prices (design board 16): each route opens where it starts and ends, and is booked from there. */
export function RoutesSection({ listingId, trip }: { listingId: string; trip: TransportAnswers }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const routes = trip.routes ?? [];
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.ride.routes')}</SectionTitle>
      <AppText tone="body">{t('pages.ride.routesHint')}</AppText>
      {routes.length === 0 ? (
        <AppText tone="muted">{t('pages.ride.noRoutes')}</AppText>
      ) : (
        routes.map((r) => {
          const way = routeWords(r, t);
          const prices = routePriceWords(trip, r, t);
          return (
            <Card
              key={r.id}
              label={t('pages.ride.routeA11y', { route: way, prices })}
              onPress={() => router.push({ pathname: '/book-ride/[id]', params: { id: listingId, route: r.id } })}
            >
              <View style={styles.routeHead}>
                <AppText variant="strong" tone="text" style={styles.grow}>
                  {way}
                </AppText>
                <ChevronRight color={colors.textMuted} size={20} strokeWidth={2} />
              </View>
              <View style={styles.chips}>
                {trip.private_rides && r.car_fils !== null && (
                  <RouteChip icon={Car} label={t('pages.ride.wholeCar', { amount: formatJod(r.car_fils) })} />
                )}
                {trip.shared_rides && r.seat_fils !== null && (
                  <RouteChip icon={Users} label={t('pages.ride.oneSeat', { amount: formatJod(r.seat_fils) })} />
                )}
                {r.minutes !== null && (
                  <RouteChip icon={Clock} label={t('pages.ride.about', { time: durationWords(r.minutes, t) })} muted />
                )}
              </View>
            </Card>
          );
        })
      )}
    </View>
  );
}

function RouteChip({ icon: Icon, label, muted = false }: { icon: typeof Car; label: string; muted?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.chip, { borderColor: muted ? colors.border : colors.highlight }]}>
      <Icon color={muted ? colors.textMuted : colors.highlight} size={16} strokeWidth={2} />
      <AppText variant="small" tone={muted ? 'muted' : 'text'}>
        {label}
      </AppText>
    </View>
  );
}

/** Features and services (design board 16): the car's, from the Vehicle features list (Q339), as bullets. */
export function RideFeatures({ trip }: { trip: TransportAnswers }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const labels = useOptionLabels();
  const features = (trip.features ?? []).map((v) => optionLabel(labels, 'vehicle_feature', v, v.replaceAll('_', ' ')));
  if (features.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.ride.features')}</SectionTitle>
      {features.map((item) => (
        <View key={item} style={styles.line}>
          <Check color={colors.highlight} size={18} strokeWidth={2} />
          <AppText tone="text" style={styles.grow}>
            {item}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** The driver's working hours (design board 16), spaced as the page's other sections. */
export function RideHours({ hours }: { hours: HoursInput | null }) {
  const { t } = useTranslation();
  if (!hours) return null;
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.ride.workingHours')}</SectionTitle>
      <Card>
        <HoursTable hours={hours} bare />
      </Card>
    </View>
  );
}

/** A point's A or B badge: A in gold, B in the primary colour, as on the map. */
export function PointBadge({ letter }: { letter: 'A' | 'B' }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: letter === 'A' ? colors.highlightFill : colors.primary }]}>
      <AppText variant="strong" style={{ color: letter === 'A' ? colors.onHighlightFill : colors.onPrimary }}>
        {letter}
      </AppText>
    </View>
  );
}

/** Whether a point is inside Petra District, where the map in the app works offline. */
const inDistrict = (p: PointShown) => containsPosition(PETRA_DISTRICT, [p.at[0], p.at[1]]);

/**
 * A ride's two points (design board 16): the map of A and B, then each point in the driver's words with "See it on the
 * map". The map of Jordan needs a connection; without it, the district map shows the points inside the district and
 * the words say where the others are.
 */
export function PointsCard({
  meeting,
  dropoff,
  note,
  onSee,
}: {
  meeting: PointShown;
  dropoff: PointShown;
  /** A line under the points: who set them ("Set by the driver…"). */
  note?: string;
  onSee: (letter: 'A' | 'B') => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  // Points all inside the district need no connection: the bundled map shows them.
  const outside = !inDistrict(meeting) || !inDistrict(dropoff);
  const jordan = useJordanStyle(outside);
  const points: RidePoint[] = [
    { letter: 'A', at: meeting.at },
    { letter: 'B', at: dropoff.at },
  ];
  // Offline, the district map shows only the points inside the district: its words name only those.
  const showsA = jordan.state === 'online' || inDistrict(meeting);
  const showsB = jordan.state === 'online' || inDistrict(dropoff);
  const label =
    showsA && showsB
      ? t('pages.ride.mapA11y', { meeting: meeting.words, dropoff: dropoff.words })
      : showsA
        ? t('pages.ride.mapA11yA', { words: meeting.words })
        : showsB
          ? t('pages.ride.mapA11yB', { words: dropoff.words })
          : t('pages.ride.mapA11yNone');
  return (
    <View style={styles.points}>
      {RidePointsMap &&
        (jordan.state === 'checking' ? (
          <View style={[styles.mapWait, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <ActivityIndicator color={colors.highlight} />
            <AppText tone="muted">{t('pages.ride.mapChecking')}</AppText>
          </View>
        ) : (
          <RidePointsMap key={jordan.state} jordan={jordan.style} points={points} still label={label} />
        ))}
      {jordan.state === 'offline' && outside && (
        <AppText variant="small" tone="muted">
          {t('pages.ride.mapOffline')}
        </AppText>
      )}
      <PointRow letter="A" title={t('pages.ride.meeting')} words={meeting.words} onSee={() => onSee('A')} />
      <PointRow letter="B" title={t('pages.ride.dropoff')} words={dropoff.words} onSee={() => onSee('B')} />
      {note && (
        <AppText variant="small" tone="muted">
          {note}
        </AppText>
      )}
    </View>
  );
}

function PointRow({
  letter,
  title,
  words,
  onSee,
}: {
  letter: 'A' | 'B';
  title: string;
  words: string;
  onSee: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Card label={t('pages.ride.seeA11y', { point: title, words })} onPress={onSee}>
      <View style={styles.pointRow}>
        <PointBadge letter={letter} />
        <View style={styles.grow}>
          <AppText variant="strong" tone="text">
            {title}
          </AppText>
          <AppText tone="body">{words}</AppText>
          <AppText variant="small" tone="highlight" style={styles.see}>
            {t('pages.ride.seeOnMap')}
          </AppText>
        </View>
        <ChevronRight color={colors.textMuted} size={20} strokeWidth={2} />
      </View>
    </Card>
  );
}

/**
 * The ride's point on its own screen (design board 16): the map on that point, the other one faded. `jordan` is the
 * screen's `useJordanStyle`, asked only when a point is outside the district.
 */
export function PointMap({
  point,
  other,
  letter,
  jordan,
}: {
  point: PointShown;
  other: PointShown | null;
  letter: 'A' | 'B';
  jordan: { style: StyleSpecification | null; state: JordanMapState };
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (!RidePointsMap) return null;
  const points: RidePoint[] = [
    { letter, at: point.at },
    ...(other ? [{ letter: letter === 'A' ? ('B' as const) : ('A' as const), at: other.at }] : []),
  ];
  if (jordan.state === 'checking') {
    return (
      <View style={[styles.grow, styles.mapWaitFull, { backgroundColor: colors.surface }]}>
        <ActivityIndicator color={colors.highlight} />
        <AppText tone="muted">{t('pages.ride.mapChecking')}</AppText>
      </View>
    );
  }
  return (
    <RidePointsMap
      key={jordan.state}
      jordan={jordan.style}
      points={points}
      focus={letter}
      label={t('pages.ride.pointA11y', { words: point.words })}
    />
  );
}

/** Whether a point needs the map of Jordan, which is read online: it is outside the district. */
export const pointNeedsJordan = (p: PointShown): boolean => !inDistrict(p);

const styles = StyleSheet.create({
  section: { marginTop: space['6'], gap: space['3'] },
  routeHead: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2'], marginTop: space['3'] },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['1'],
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: space['3'],
    paddingVertical: space['1'],
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  grow: { flex: 1 },
  badge: {
    width: touchTargetMin - space['3'],
    height: touchTargetMin - space['3'],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  points: { gap: space['3'] },
  pointRow: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  see: { fontFamily: fontFamily.uiSemiBold },
  mapWait: {
    height: space['16'] * 4,
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['3'],
  },
  mapWaitFull: { alignItems: 'center', justifyContent: 'center', gap: space['3'] },
});
