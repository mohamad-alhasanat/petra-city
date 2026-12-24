// A ride's meeting or drop-off point on its own screen (Stage H2; design approved 2026-12-24, All designs →
// Transportation, board 16): the map on the point with the other one faded, the driver's words, what happens there,
// and "Open in your maps app" (Q316 B: the phone's own maps app, never Go). Opened from a route (the driver's listing,
// booking a ride) or from a booking (the visitor's or the driver's): the point comes with it, so its words show without
// signal too. Visitors only see the points (Q327).
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { space } from '@petra-city/shared';
import type { Position } from '@petra-city/shared';
import { useJordanStyle } from '../src/map/jordan';
import { useTheme } from '../src/theme';
import { AppText, Button } from '../src/ui';
import { PointBadge, PointMap, openInMaps, pointNeedsJordan } from '../src/ui/ride';
import type { PointShown } from '../src/ui/ride';

/** A position from the screen's words, or null when they are not numbers. */
function positionOf(lng: string | undefined, lat: string | undefined): Position | null {
  const x = Number(lng);
  const y = Number(lat);
  return lng && lat && Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
}

export default function RidePointScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    letter?: string;
    words?: string;
    lng?: string;
    lat?: string;
    other_lng?: string;
    other_lat?: string;
    route?: string;
    from?: string;
  }>();
  const letter = params.letter === 'B' ? 'B' : 'A';
  const at = positionOf(params.lng, params.lat);
  const otherAt = positionOf(params.other_lng, params.other_lat);
  const point: PointShown | null = at ? { words: params.words ?? '', at } : null;
  const other: PointShown | null = otherAt ? { words: '', at: otherAt } : null;
  const outside = (point !== null && pointNeedsJordan(point)) || (other !== null && pointNeedsJordan(other));
  const jordan = useJordanStyle(outside);
  const title = letter === 'A' ? t('pages.ride.meeting') : t('pages.ride.dropoff');
  // Opened by the driver from their booking: words for the driver, not the visitor.
  const driver = params.from === 'driver';
  const back = driver
    ? t('pages.ride.backDriver')
    : params.from === 'booking'
      ? t('pages.ride.backBooking')
      : t('pages.ride.backRoute');
  const happens =
    letter === 'A'
      ? t(driver ? 'pages.ride.driverMeets' : 'pages.ride.carWaits')
      : t(driver ? 'pages.ride.driverEnds' : 'pages.ride.rideEnds');

  return (
    <SafeAreaView edges={['bottom']} style={[styles.fill, { backgroundColor: colors.bg }]}>
      <Stack.Screen options={{ title }} />
      {!point ? (
        <View style={styles.top}>
          <AppText tone="muted">{t('record.missing')}</AppText>
        </View>
      ) : (
        <>
          {params.route ? (
            <View style={styles.top}>
              <AppText variant="small" tone="muted">
                {params.route}
              </AppText>
            </View>
          ) : null}
          <View style={[styles.fill, styles.map, { borderColor: colors.border }]}>
            <PointMap point={point} other={other} letter={letter} jordan={jordan} />
          </View>
          <View style={[styles.bar, { borderTopColor: colors.border, backgroundColor: colors.bg }]}>
            {/* The driver's words and what happens there, then the phone's maps app (design board 16). */}
            <View style={styles.head}>
              <PointBadge letter={letter} />
              <View style={styles.grow}>
                <AppText variant="strong" tone="text">
                  {point.words}
                </AppText>
                <AppText variant="small" tone="muted">
                  {happens}
                </AppText>
              </View>
            </View>
            {outside && jordan.state === 'offline' && (
              <AppText variant="small" tone="muted">
                {t('pages.ride.mapOffline')}
              </AppText>
            )}
            <Button kind="outline" label={t('pages.ride.openMaps')} onPress={() => void openInMaps(point)} />
            <Button label={back} onPress={() => router.back()} />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { paddingHorizontal: space['4'], paddingVertical: space['3'] },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space['3'] },
  grow: { flex: 1 },
  // The map gives up its room first, so the words and buttons stay in view on small phones.
  map: { minHeight: 0, overflow: 'hidden', borderTopWidth: StyleSheet.hairlineWidth },
  bar: {
    paddingHorizontal: space['4'],
    paddingTop: space['3'],
    paddingBottom: space['4'],
    gap: space['3'],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
