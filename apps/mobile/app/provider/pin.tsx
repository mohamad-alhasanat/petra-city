// Provider Mode → choose the spot (M2.3): the district map with a pin in the middle; the provider moves the map until
// the pin sits on their door, or uses where they are. Only a spot inside Petra District can be used (CLAUDE.md: scope).
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PETRA_DISTRICT, containsPosition, districtMapBounds, space } from '@petra-city/shared';
import type { Position } from '@petra-city/shared';
import { pickPin } from '../../src/account/pin';
import { PinPicker, locateOnce } from '../../src/map';
import { useTheme } from '../../src/theme';
import { AppText, Button, Notice, Screen } from '../../src/ui';
import { TextLink } from '../../src/ui/detail';
import { Problem } from '../../src/ui/form';

/** The middle of the district map, until the map reports where it is. */
function districtCentre(): Position {
  const [west, south, east, north] = districtMapBounds();
  return [(west + east) / 2, (south + north) / 2];
}

export default function ChoosePin() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { lng, lat } = useLocalSearchParams<{ lng?: string; lat?: string }>();
  const start: Position | null = lng && lat ? [Number(lng), Number(lat)] : null;
  const [centre, setCentre] = useState<Position>(start ?? districtCentre());
  const [where, setWhere] = useState<string | null>(null);
  // Starting from where the phone is moves the map there (it opens again centred on that spot).
  const [opened, setOpened] = useState<{ key: number; start: Position | null }>({ key: 0, start });

  if (!PinPicker) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('provider.pin.title') }} />
        <Notice>
          <AppText>{t('map.needsBuild')}</AppText>
        </Notice>
      </Screen>
    );
  }

  const inside = containsPosition(PETRA_DISTRICT, centre);

  async function showWhereIAm() {
    setWhere(null);
    const fix = locateOnce ? await locateOnce() : 'unknown';
    if (fix === 'denied' || fix === 'unknown') {
      setWhere(t(`provider.pin.${fix}`));
      return;
    }
    if (!containsPosition(PETRA_DISTRICT, fix.position)) {
      setWhere(t('provider.pin.outside'));
      return;
    }
    setCentre(fix.position);
    setOpened((o) => ({ key: o.key + 1, start: fix.position }));
  }

  return (
    <SafeAreaView edges={['bottom']} style={[styles.fill, { backgroundColor: colors.bg }]}>
      <Stack.Screen options={{ title: t('provider.pin.title') }} />
      <View style={styles.fill}>
        <PinPicker key={opened.key} start={opened.start} onChange={setCentre} />
      </View>
      <View style={[styles.bar, { borderTopColor: colors.border, backgroundColor: colors.bg }]}>
        <AppText tone="muted">{t('provider.pin.hint')}</AppText>
        <TextLink label={t('provider.pin.here')} onPress={() => void showWhereIAm()} />
        <Problem text={where ?? (inside ? null : t('provider.pin.outside'))} />
        <Button
          label={t('provider.pin.use')}
          disabled={!inside}
          onPress={() => {
            pickPin(centre);
            router.back();
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: {
    paddingHorizontal: space['4'],
    paddingTop: space['3'],
    paddingBottom: space['4'],
    gap: space['2'],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
