// Provider Mode → one stop of a tour (Stage F3; Mohamad, 2026-11-19, Q183; canvas screens 3 and 3b): its name, its spot
// pasted from Google Maps (a Plus Code, coordinates or a link with the numbers in it, read on the phone without the
// internet) or chosen on the map, and its minutes (optional). Only a spot inside Petra District can be used. Saved into
// the tour's step, which sends it with the listing.
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { CircleCheck } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import {
  MAX_STOP_MINUTES,
  PETRA_DISTRICT,
  STOP_NAME_MAX,
  containsPosition,
  readPlace,
  space,
} from '@petra-city/shared';
import type { Position } from '@petra-city/shared';
import { takePickedPin } from '../../src/account/pin';
import { PinMap } from '../../src/map/DistrictMap';
import { roundSpot, saveStop, stopMinutes } from '../../src/provider/tour';
import { useTheme } from '../../src/theme';
import { AppText, Button, Screen } from '../../src/ui';
import { TextLink } from '../../src/ui/detail';
import { Problem, TextField } from '../../src/ui/form';

export default function TourStop() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    index: string;
    fresh?: string;
    name?: string;
    lng?: string;
    lat?: string;
    minutes?: string;
  }>();
  const index = Number(params.index ?? 0);
  const fresh = params.fresh === '1';
  const [name, setName] = useState(params.name ?? '');
  const [spot, setSpot] = useState<Position | null>(
    params.lng && params.lat ? [Number(params.lng), Number(params.lat)] : null,
  );
  const [minutes, setMinutes] = useState(params.minutes ?? '');
  const [pasted, setPasted] = useState('');
  const [pasteProblem, setPasteProblem] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  // Back from the map: the spot chosen there.
  useFocusEffect(
    useCallback(() => {
      const picked = takePickedPin('stop');
      if (picked) {
        setSpot(picked);
        setPasteProblem(null);
      }
    }, []),
  );

  const inside = spot !== null && containsPosition(PETRA_DISTRICT, spot);
  const typedMinutes = stopMinutes(minutes);
  const minutesOk =
    typedMinutes === null || (Number.isInteger(typedMinutes) && typedMinutes >= 1 && typedMinutes <= MAX_STOP_MINUTES);

  function readPasted() {
    if (pasted.trim() === '') return;
    const reading = readPlace(pasted);
    if (!reading.ok) {
      setPasteProblem(t(`provider.pin.paste.problem.${reading.problem}`));
      return;
    }
    setSpot(reading.position);
    setPasted('');
    setPasteProblem(null);
  }

  function chooseOnMap() {
    router.push({
      pathname: '/provider/pin',
      params: spot ? { for: 'stop', lng: String(spot[0]), lat: String(spot[1]) } : { for: 'stop' },
    });
  }

  function save() {
    setChecked(true);
    if (name.trim() === '' || !spot || !inside || !minutesOk) return;
    saveStop(index, { name: name.trim(), location: roundSpot(spot), minutes: typedMinutes });
    router.back();
  }

  const nameProblem = checked && name.trim() === '' ? t('provider.tour.stopNameNeeded') : null;
  const spotProblem = checked && !spot ? t('provider.tour.stopSpotNeeded') : null;

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          <Problem text={spotProblem ?? nameProblem} />
          <Button label={t('provider.tour.saveStop')} onPress={save} />
          {!fresh && (
            <View style={styles.center}>
              <TextLink
                label={t('provider.tour.removeStop')}
                onPress={() => {
                  saveStop(index, null);
                  router.back();
                }}
              />
            </View>
          )}
        </View>
      }
    >
      <Stack.Screen options={{ title: t('provider.tour.stopTitle', { n: index + 1 }) }} />
      <TextField
        label={t('provider.tour.stopName')}
        hint={t('provider.tour.stopNameHint')}
        value={name}
        onChangeText={setName}
        maxLength={STOP_NAME_MAX}
        error={nameProblem}
      />

      <AppText variant="strong" tone="text" style={styles.heading}>
        {t('provider.tour.where')}
      </AppText>
      <TextField
        label={t('provider.pin.paste.label')}
        hint={t('provider.tour.pasteHint')}
        placeholder={t('provider.pin.paste.placeholder')}
        value={pasted}
        onChangeText={(text) => {
          setPasted(text);
          setPasteProblem(null);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="go"
        onSubmitEditing={readPasted}
        error={pasteProblem}
      />
      <Button kind="outline" label={t('provider.tour.putPin')} disabled={pasted.trim() === ''} onPress={readPasted} />

      <View style={styles.spot}>
        {spot ? (
          <>
            <PinMap position={spot} />
            {inside ? (
              <View style={styles.row}>
                <CircleCheck color={colors.highlight} size={18} strokeWidth={2} />
                <AppText tone="text" style={styles.grow}>
                  {t('provider.tour.pinSet')}
                </AppText>
              </View>
            ) : (
              <Problem text={t('provider.pin.outside')} />
            )}
            <TextLink label={t('provider.tour.moveOnMap')} onPress={chooseOnMap} />
          </>
        ) : (
          <>
            <AppText tone="muted">{t('provider.tour.noPin')}</AppText>
            <TextLink label={t('provider.tour.chooseOnMap')} onPress={chooseOnMap} />
          </>
        )}
      </View>

      <TextField
        label={t('provider.tour.stopMinutes')}
        hint={t('provider.tour.optional')}
        value={minutes}
        onChangeText={setMinutes}
        keyboardType="number-pad"
        maxLength={3}
        error={minutesOk ? null : t('provider.tour.minutesProblem', { max: MAX_STOP_MINUTES })}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: space['2'] },
  center: { alignItems: 'center' },
  heading: { marginTop: space['2'], marginBottom: space['2'] },
  spot: { gap: space['2'], marginTop: space['4'], marginBottom: space['5'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  grow: { flex: 1 },
});
