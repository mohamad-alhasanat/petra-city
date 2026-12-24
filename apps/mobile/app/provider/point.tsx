// Provider Mode → a route's meeting or drop-off point (Stage H; Mohamad, 2026-12-23, Q327: the driver sets both, in
// words and exactly on the map, anywhere in Jordan; design board 2, approved 2026-12-24). The driver names the point
// and taps the map where it is: on our map of Jordan when it answers (Q330 A), else on the district map, with "Use where
// I am" and a pasted Plus Code, coordinates or map link (Q331 A, read on the phone). Visitors see both before they book
// and can't move them.
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { JORDAN_BOUNDS, POINT_WORDS_MAX, inJordan, readPlace, space } from '@petra-city/shared';
import type { Position } from '@petra-city/shared';
import { PointPicker, locateOnce } from '../../src/map';
import { useJordanStyle } from '../../src/map/jordan';
import { givePoint, pointOpening } from '../../src/provider/points';
import { pointProblem } from '../../src/provider/rides';
import { useTheme } from '../../src/theme';
import { AppText, Button, Notice, Screen } from '../../src/ui';
import { TextLink } from '../../src/ui/detail';
import { Problem, TextField } from '../../src/ui/form';

/** Map points are kept to 6 decimals (about 10 cm), as the pin screen and the dashboard do. */
const round6 = (value: number) => Math.round(value * 1e6) / 1e6;
const spot = (p: Position): Position => [round6(p[0]), round6(p[1])];

/** The middle of Jordan's outline, where a short Plus Code is read until the map has moved. */
const JORDAN_MIDDLE: Position = [(JORDAN_BOUNDS[0] + JORDAN_BOUNDS[2]) / 2, (JORDAN_BOUNDS[1] + JORDAN_BOUNDS[3]) / 2];

export default function RoutePoint() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const opening = pointOpening();
  const jordan = useJordanStyle();
  const [words, setWords] = useState(opening?.point?.words ?? '');
  const [pin, setPin] = useState<Position | null>(opening?.point?.position ?? null);
  const [centre, setCentre] = useState<Position | null>(opening?.point?.position ?? null);
  // Moving the map to a spot (where the phone is, or a pasted place) opens it again centred there.
  const [opened, setOpened] = useState<{ key: number; start: Position | null }>({
    key: 0,
    start: opening?.point?.position ?? null,
  });
  const [tried, setTried] = useState(false);
  const [where, setWhere] = useState<string | null>(null);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState('');

  if (!opening || !PointPicker) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('provider.rides.meeting') }} />
        <Notice>
          <AppText>{t('map.needsBuild')}</AppText>
        </Notice>
      </Screen>
    );
  }
  const end = opening.end;
  const title = t(`provider.rides.${end}`);
  const lede = [
    opening.label ? t(`provider.rides.point.${end}Lede`, { route: opening.label }) : null,
    t('provider.rides.point.seen'),
  ]
    .filter(Boolean)
    .join(' ');
  const problem = pointProblem(words, pin);

  function moveTo(position: Position) {
    setPin(spot(position));
    setCentre(position);
    setOpened((o) => ({ key: o.key + 1, start: position }));
  }

  async function goToWhereIAm() {
    setWhere(null);
    const fix = locateOnce ? await locateOnce() : 'unknown';
    if (fix === 'denied' || fix === 'unknown') {
      setWhere(t(`provider.pin.${fix}`));
      return;
    }
    if (!inJordan(fix.position)) {
      setWhere(t('provider.rides.point.hereOutside'));
      return;
    }
    moveTo(fix.position);
  }

  function readPasted() {
    setWhere(null);
    if (pasted.trim() === '') return;
    const reading = readPlace(pasted, { within: inJordan, near: centre ?? JORDAN_MIDDLE });
    if (!reading.ok) {
      setWhere(
        reading.problem === 'outside'
          ? t('provider.rides.point.pasteOutside')
          : t(`provider.pin.paste.problem.${reading.problem}`),
      );
      return;
    }
    moveTo(reading.position);
    setPasted('');
    setPasting(false);
  }

  function save() {
    if (problem || !pin) {
      setTried(true);
      return;
    }
    givePoint(opening!.route, end, { words: words.trim(), position: spot(pin) });
    router.back();
  }

  const wordsProblem =
    tried && problem === 'words'
      ? t('provider.rides.point.wordsNeeded')
      : problem === 'contact'
        ? t('provider.rides.point.contact')
        : null;
  const pinProblem =
    problem === 'outside'
      ? t('provider.rides.point.outside')
      : tried && problem === 'pin'
        ? t('provider.rides.point.pinNeeded')
        : null;

  return (
    <SafeAreaView edges={['bottom']} style={[styles.fill, { backgroundColor: colors.bg }]}>
      <Stack.Screen options={{ title }} />
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <View style={styles.top}>
          <AppText tone="muted">{lede}</AppText>
          {opening.live && opening.point && (
            <Notice>
              <AppText>{t('provider.rides.point.changeNote')}</AppText>
            </Notice>
          )}
          <TextField
            label={t('provider.rides.point.words')}
            placeholder={t(`provider.rides.point.${end}Placeholder`)}
            value={words}
            onChangeText={setWords}
            maxLength={POINT_WORDS_MAX}
            error={wordsProblem}
          />
          <AppText variant="strong" tone="text">
            {t('provider.rides.point.map')}
          </AppText>
          <AppText variant="small" tone={pin ? 'highlight' : 'muted'}>
            {pin ? t('provider.rides.point.placed') : t(`provider.rides.point.${end}Tap`)}
          </AppText>
        </View>
        <View style={[styles.fill, styles.map, { borderColor: colors.border }]}>
          {jordan.state === 'checking' ? (
            <View style={[styles.fill, styles.center, { backgroundColor: colors.surface }]}>
              <ActivityIndicator color={colors.highlight} />
              <AppText tone="muted">{t('provider.rides.point.checking')}</AppText>
            </View>
          ) : (
            <PointPicker
              key={`${jordan.state}:${opened.key}`}
              jordan={jordan.style}
              start={opened.start}
              pin={pin}
              letter={end === 'meeting' ? 'A' : 'B'}
              onPress={(position) => {
                setWhere(null);
                setPin(spot(position));
              }}
              onMove={setCentre}
            />
          )}
        </View>
        <View style={[styles.bar, { borderTopColor: colors.border, backgroundColor: colors.bg }]}>
          {jordan.state === 'offline' && (
            <AppText variant="small" tone="muted">
              {t('provider.rides.point.offline')}
            </AppText>
          )}
          <View style={styles.links}>
            <TextLink label={t('provider.pin.here')} onPress={() => void goToWhereIAm()} />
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
          <Problem text={where ?? pinProblem} />
          <Button label={t('provider.rides.point.save')} onPress={save} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', gap: space['3'] },
  top: { paddingHorizontal: space['4'], paddingTop: space['3'], paddingBottom: space['2'], gap: space['2'] },
  map: { minHeight: space['16'] * 3, borderTopWidth: StyleSheet.hairlineWidth },
  bar: {
    paddingHorizontal: space['4'],
    paddingTop: space['3'],
    paddingBottom: space['4'],
    gap: space['2'],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space['5'] },
});
