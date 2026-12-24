// Provider Mode → choose the spot (M2.3): the district map with a pin in the middle; the provider moves the map until
// the pin sits on their door, uses where they are, or pastes a Plus Code, coordinates or a map link (Part 3, read on
// the phone without the internet). Only a spot inside Petra District can be used (CLAUDE.md: scope).
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PETRA_DISTRICT, containsPosition, districtMapBounds, readPlace, space } from '@petra-city/shared';
import type { Position } from '@petra-city/shared';
import { isPinFor, pickPin } from '../../src/account/pin';
import { PinPicker, locateOnce } from '../../src/map';
import { useTheme } from '../../src/theme';
import { AppText, Button, Notice, Screen, useKeyboardOffset } from '../../src/ui';
import { TextLink } from '../../src/ui/detail';
import { Problem, TextField } from '../../src/ui/form';

/** The middle of the district map, until the map reports where it is. */
function districtCentre(): Position {
  const [west, south, east, north] = districtMapBounds();
  return [(west + east) / 2, (south + north) / 2];
}

export default function ChoosePin() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { lng, lat, for: purpose } = useLocalSearchParams<{ lng?: string; lat?: string; for?: string }>();
  // A tour's end or one of its stops (Stage F3), else the listing's own pin.
  const pinFor = isPinFor(purpose) ? purpose : 'listing';
  const title =
    pinFor === 'listing'
      ? t('provider.pin.title')
      : pinFor === 'venue'
        ? t('provider.experience.pinTitle')
        : t('provider.tour.pinTitle');
  const start: Position | null = lng && lat ? [Number(lng), Number(lat)] : null;
  const [centre, setCentre] = useState<Position>(start ?? districtCentre());
  const [where, setWhere] = useState<string | null>(null);
  // The paste box, open after "Paste a place".
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState('');
  // Starting from where the phone is moves the map there (it opens again centred on that spot).
  const [opened, setOpened] = useState<{ key: number; start: Position | null }>({ key: 0, start });
  const keyboardOffset = useKeyboardOffset();

  if (!PinPicker) {
    return (
      <Screen>
        <Stack.Screen options={{ title }} />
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
    moveTo(fix.position);
  }

  function moveTo(position: Position) {
    setCentre(position);
    setOpened((o) => ({ key: o.key + 1, start: position }));
  }

  function readPasted() {
    setWhere(null);
    if (pasted.trim() === '') return;
    const reading = readPlace(pasted);
    if (!reading.ok) {
      setWhere(t(`provider.pin.paste.problem.${reading.problem}`));
      return;
    }
    moveTo(reading.position);
    setPasted('');
    setPasting(false);
  }

  return (
    <SafeAreaView edges={['bottom']} style={[styles.fill, { backgroundColor: colors.bg }]}>
      <Stack.Screen options={{ title }} />
      {/* The bar moves up above the keyboard while the paste box is open (Android too: the window keeps its size), by
          the header's height too (H1 try-out, 2026-12-24). */}
      <KeyboardAvoidingView style={styles.fill} behavior="padding" keyboardVerticalOffset={keyboardOffset}>
        <View style={styles.fill}>
          <PinPicker key={opened.key} start={opened.start} onChange={setCentre} />
        </View>
        <View style={[styles.bar, { borderTopColor: colors.border, backgroundColor: colors.bg }]}>
          <AppText tone="muted">{pinFor === 'listing' ? t('provider.pin.hint') : t('provider.tour.pinHint')}</AppText>
          <View style={styles.links}>
            <TextLink label={t('provider.pin.here')} onPress={() => void showWhereIAm()} />
            {!pasting && (
              <TextLink
                label={t('provider.pin.paste.open')}
                onPress={() => {
                  setWhere(null);
                  setPasting(true);
                }}
              />
            )}
          </View>
          {pasting && (
            <>
              <TextField
                label={t('provider.pin.paste.label')}
                hint={t('provider.pin.paste.hint')}
                placeholder={t('provider.pin.paste.placeholder')}
                value={pasted}
                onChangeText={(text) => {
                  setPasted(text);
                  setWhere(null);
                }}
                autoFocus
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="go"
                onSubmitEditing={readPasted}
              />
              <Button
                kind="outline"
                label={t('provider.pin.paste.go')}
                disabled={pasted.trim() === ''}
                onPress={readPasted}
              />
            </>
          )}
          <Problem text={where ?? (inside ? null : t('provider.pin.outside'))} />
          <Button
            label={t('provider.pin.use')}
            disabled={!inside}
            onPress={() => {
              pickPin(centre, pinFor);
              router.back();
            }}
          />
        </View>
      </KeyboardAvoidingView>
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
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space['5'] },
});
