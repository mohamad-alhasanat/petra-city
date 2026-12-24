// Provider Mode → a route's meeting or drop-off point (Stage H; Mohamad, 2026-12-23, Q327: the driver sets both, in
// words and exactly on the map, anywhere in Jordan; design board 2, approved 2026-12-24). The driver names the point
// and taps the map where it is: on our map of Jordan when it answers (Q330 A), else on the district map, with "Use where
// I am" and a pasted Plus Code, coordinates or map link (Q331 A, read on the phone). Visitors see both before they book
// and can't move them.
// The map fills the screen like Choose the spot (a map inside a scrolling page fights the scroll), and gives up room to
// the rest on small phones and while the keyboard is open: what the map says (placed, or a problem) sits above it, and
// pasting a place hides the words above, so the paste box and its button stay above the keyboard (H1 try-out,
// 2026-12-24, a 360×800 phone), with the header's height as the keyboard's offset (useKeyboardOffset).
import { Stack, useRouter } from 'expo-router';
import { CircleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { JORDAN_BOUNDS, POINT_WORDS_MAX, inJordan, radius, readPlace, space, touchTargetMin } from '@petra-city/shared';
import type { Position } from '@petra-city/shared';
import { PointPicker, locateOnce } from '../../src/map';
import { useJordanStyle } from '../../src/map/jordan';
import { givePoint, pointOpening } from '../../src/provider/points';
import { pointProblem } from '../../src/provider/rides';
import { fontFamily, useTheme } from '../../src/theme';
import { AppText, Button, Notice, Screen, useKeyboardOffset } from '../../src/ui';
import { TextLink } from '../../src/ui/detail';
import { TextField } from '../../src/ui/form';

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
  const [centre, setCentre] = useState<Position | null>(opening?.point?.position ?? opening?.near ?? null);
  // Moving the map to a spot (where the phone is, or a pasted place) opens it again centred there.
  const [opened, setOpened] = useState<{ key: number; start: Position | null }>({
    key: 0,
    start: opening?.point?.position ?? null,
  });
  const [tried, setTried] = useState(false);
  const [where, setWhere] = useState<string | null>(null);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState('');
  const keyboardOffset = useKeyboardOffset();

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

  function closePaste() {
    setPasting(false);
    setPasted('');
    setWhere(null);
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
  // What the map says, above it so it is always in view: a problem first, else whether the pin is placed.
  const mapProblem = where ?? pinProblem;

  return (
    <SafeAreaView edges={['bottom']} style={[styles.fill, { backgroundColor: colors.bg }]}>
      <Stack.Screen options={{ title }} />
      <KeyboardAvoidingView style={styles.fill} behavior="padding" keyboardVerticalOffset={keyboardOffset}>
        {!pasting && (
          <View style={styles.top}>
            <AppText variant="small" tone="muted">
              {lede}
            </AppText>
            {opening.live && opening.point && (
              <Notice>
                <AppText variant="small">{t('provider.rides.point.changeNote')}</AppText>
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
          </View>
        )}
        <View style={styles.head}>
          <AppText variant="strong" tone="text">
            {t('provider.rides.point.map')}
          </AppText>
          {mapProblem ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={[
                styles.status,
                styles.statusProblem,
                { backgroundColor: colors.surface, borderColor: colors.attention },
              ]}
            >
              <CircleAlert color={colors.attention} size={18} strokeWidth={2} />
              <AppText variant="small" tone="text" style={styles.statusText}>
                {mapProblem}
              </AppText>
            </View>
          ) : (
            <View
              accessibilityLiveRegion="polite"
              style={[
                styles.status,
                pin
                  ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
                  : { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <AppText
                variant="small"
                style={[
                  styles.statusText,
                  styles.statusCentred,
                  { color: pin ? colors.onHighlightFill : colors.textMuted },
                ]}
              >
                {pin ? t('provider.rides.point.placed') : t(`provider.rides.point.${end}Tap`)}
              </AppText>
            </View>
          )}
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
              near={opening.near}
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
          {pasting ? (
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
              <View style={styles.row}>
                <View style={styles.grow}>
                  <Button
                    kind="outline"
                    label={t('provider.pin.paste.go')}
                    disabled={pasted.trim() === ''}
                    onPress={readPasted}
                  />
                </View>
                <TextLink label={t('provider.rides.point.pasteClose')} onPress={closePaste} />
              </View>
            </>
          ) : (
            <>
              {jordan.state === 'offline' && (
                <AppText variant="small" tone="muted">
                  {t('provider.rides.point.offline')}
                </AppText>
              )}
              <View style={styles.links}>
                <TextLink label={t('provider.pin.here')} onPress={() => void goToWhereIAm()} />
                <TextLink
                  label={t('provider.rides.point.pasteOpen')}
                  onPress={() => {
                    setWhere(null);
                    setPasting(true);
                  }}
                />
              </View>
              <Button label={t('provider.rides.point.save')} onPress={save} />
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', gap: space['3'] },
  top: { paddingHorizontal: space['4'], paddingTop: space['3'], gap: space['2'] },
  head: { paddingHorizontal: space['4'], paddingTop: space['3'], paddingBottom: space['2'], gap: space['2'] },
  // The design's line over the map (board 2): what to do, then "Pin placed", in one box a thumb's height tall.
  status: {
    minHeight: touchTargetMin,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
    paddingHorizontal: space['3'],
    paddingVertical: space['2'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statusProblem: { borderWidth: 1 },
  statusText: { flex: 1 },
  statusCentred: { textAlign: 'center', fontFamily: fontFamily.uiSemiBold },
  // The map gives up its room first, so the boxes and buttons below it stay in view on small phones.
  // Clipped, so its credit line stays inside when the keyboard leaves it only a thin strip.
  map: { minHeight: 0, overflow: 'hidden', borderTopWidth: StyleSheet.hairlineWidth },
  bar: {
    paddingHorizontal: space['4'],
    paddingTop: space['3'],
    paddingBottom: space['4'],
    gap: space['3'],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space['4'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space['4'] },
  grow: { flex: 1 },
});
