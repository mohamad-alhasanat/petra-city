// Provider Mode → one version of a bookable listing (Stage F5; Mohamad, 2026-11-19, Q160, Q163, Q194, Q195; canvas
// screens 2 and 3): its name, how long it takes, how its price counts and its price (a child price per person, or one
// price for the party up to N people), its start times, its places and its most in one booking. Saved into Price and
// booking, which sends it with the listing; the API checks it.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import {
  COMMISSION_PERCENT,
  MAX_GUESTS,
  MAX_PLACES,
  VERSION_NAME_MAX,
  formatJod,
  parseJod,
  priceCountOf,
  providerShareFils,
  space,
} from '@petra-city/shared';
import type { VersionDraft } from '../../src/provider/draft';
import { wholeNumber } from '../../src/provider/draft';
import { NumberStepper, StartTimes } from '../../src/provider/ListingFields';
import { hoursAndMinutes, minutesOf, saveVersion } from '../../src/provider/versions';
import type { VersionBox } from '../../src/provider/versions';
import { AppText, Button, Card, Screen } from '../../src/ui';
import { TextLink } from '../../src/ui/detail';
import { ChoiceList, Problem, TextField } from '../../src/ui/form';

/** A route parameter's JSON, or the fallback when it is missing or unreadable. */
function parsed<T>(text: string | undefined, fallback: T): T {
  try {
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function ListingVersion() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{
    index: string;
    fresh?: string;
    several?: string;
    timing?: string;
    version?: string;
    units?: string;
    problems?: string;
  }>();
  const index = Number(params.index ?? 0);
  const fresh = params.fresh === '1';
  const several = params.several === '1';
  const start = parsed<VersionDraft | null>(params.version, null);
  const units = parsed<{ value: string; label: string }[]>(params.units, []);
  /** Each box's problem from the last send (cleared once the box changes). */
  const [sent, setSent] = useState(parsed<Partial<Record<VersionBox, string>>>(params.problems, {}));
  const [name, setName] = useState(start?.name ?? '');
  const length = hoursAndMinutes(start?.duration ?? '');
  const [hours, setHours] = useState(length.hours);
  const [minutes, setMinutes] = useState(length.minutes);
  const [unit, setUnit] = useState<string | null>(start?.unit ?? null);
  const [price, setPrice] = useState(start?.price ?? '');
  const [childPrice, setChildPrice] = useState(start?.childPrice ?? '');
  const [groupSize, setGroupSize] = useState(start?.groupSize ?? '');
  const [startTimes, setStartTimes] = useState<readonly string[]>(start?.startTimes ?? []);
  const [places, setPlaces] = useState(start?.places ?? '');
  const [maxGuests, setMaxGuests] = useState(start?.maxGuests ?? '');
  const [checked, setChecked] = useState(false);

  const changed = (box: VersionBox) => setSent((s) => ({ ...s, [box]: undefined }));
  const count = priceCountOf(unit);
  const anyTime = params.timing === 'opening_hours';
  const duration = minutesOf(hours, minutes);
  const fils = parseJod(price);
  const notNumber = t('accountErrors.fields.number_invalid');
  const typedPrice = (text: string) => text.trim() === '' || parseJod(text) !== null;
  const typedWhole = (text: string) => text.trim() === '' || wholeNumber(text) !== null;

  // Only what is typed wrong stops saving; what is missing is named when the listing is sent.
  const problems = {
    name: several && name.trim() === '' ? t('accountErrors.fields.text_required') : null,
    duration: duration === null ? notNumber : null,
    price: typedPrice(price) ? null : notNumber,
    childPrice: typedPrice(childPrice) ? null : notNumber,
    groupSize: typedWhole(groupSize) ? null : notNumber,
    places: typedWhole(places) ? null : notNumber,
    maxGuests: typedWhole(maxGuests) ? null : notNumber,
  };
  const shown = (box: keyof typeof problems) => (checked ? problems[box] : null) ?? sent[box] ?? null;
  const blocked = Object.values(problems).some((p) => p !== null);

  function save() {
    setChecked(true);
    if (blocked || !start) return;
    saveVersion(index, {
      id: start.id,
      name: name.trim(),
      duration: duration ?? '',
      unit,
      price: price.trim(),
      childPrice: count === 'person' ? childPrice.trim() : '',
      groupSize: count === 'group' ? groupSize.trim() : '',
      startTimes: anyTime ? [] : [...startTimes],
      places: places.trim(),
      maxGuests: count === 'group' ? '' : maxGuests.trim(),
    });
    router.back();
  }

  const priceLabel =
    count === 'group'
      ? t('provider.versions.groupPrice')
      : count === 'hour'
        ? t('provider.versions.hourPrice')
        : count === 'person'
          ? t('provider.versions.adultPrice')
          : t('provider.versions.price');

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          {checked && blocked && <Problem text={t('provider.versions.checkAbove')} />}
          <Button label={t('provider.versions.save')} onPress={save} />
          {!fresh && index > 0 && (
            <View style={styles.center}>
              <TextLink
                label={t('provider.versions.remove')}
                onPress={() => {
                  saveVersion(index, null);
                  router.back();
                }}
              />
            </View>
          )}
        </View>
      }
    >
      <Stack.Screen options={{ title: t('provider.versions.number', { n: index + 1 }) }} />
      <AppText tone="muted" style={styles.intro}>
        {t('provider.versions.intro')}
      </AppText>
      <TextField
        label={t('provider.versions.name')}
        hint={several ? t('provider.versions.nameHint') : t('provider.versions.nameOptional')}
        value={name}
        onChangeText={(v) => {
          setName(v);
          changed('name');
        }}
        maxLength={VERSION_NAME_MAX}
        error={shown('name')}
      />

      <AppText variant="strong" tone="text">
        {t('provider.versions.length')}
      </AppText>
      <View style={styles.row}>
        <View style={styles.grow}>
          <TextField
            label={t('provider.versions.hours')}
            value={hours}
            onChangeText={(v) => {
              setHours(v);
              changed('duration');
            }}
            keyboardType="number-pad"
            maxLength={3}
          />
        </View>
        <View style={styles.grow}>
          <TextField
            label={t('provider.versions.minutes')}
            value={minutes}
            onChangeText={(v) => {
              setMinutes(v);
              changed('duration');
            }}
            keyboardType="number-pad"
            maxLength={4}
          />
        </View>
      </View>
      <Problem text={shown('duration')} />

      <ChoiceList
        label={t('provider.versions.count')}
        hint={t('provider.versions.countHint')}
        options={units}
        value={unit}
        onChange={(v) => {
          setUnit(v);
          changed('unit');
        }}
        error={sent.unit ?? null}
      />
      <TextField
        label={priceLabel}
        value={price}
        onChangeText={(v) => {
          setPrice(v);
          changed('price');
        }}
        keyboardType="decimal-pad"
        error={shown('price')}
      />
      {fils !== null && fils > 0 && (
        <Card style={styles.block}>
          <AppText variant="small" tone="muted">
            {t('provider.form.splitTitle')}
          </AppText>
          <AppText variant="strong" tone="text">
            {t('provider.form.split', {
              price: formatJod(fils),
              percent: COMMISSION_PERCENT,
              yours: formatJod(providerShareFils(fils)),
            })}
          </AppText>
        </Card>
      )}
      {count === 'person' && (
        <TextField
          label={t('provider.versions.childPrice')}
          hint={t('provider.versions.childHint')}
          value={childPrice}
          onChangeText={(v) => {
            setChildPrice(v);
            changed('childPrice');
          }}
          keyboardType="decimal-pad"
          error={shown('childPrice')}
        />
      )}
      {count === 'group' && (
        <NumberStepper
          label={t('provider.versions.groupSize')}
          hint={t('provider.versions.groupHint')}
          value={groupSize}
          onChange={(v) => {
            setGroupSize(v);
            changed('groupSize');
          }}
          min={1}
          max={MAX_GUESTS}
          error={shown('groupSize')}
        />
      )}

      {!anyTime && (
        <StartTimes
          times={startTimes}
          onChange={(v) => {
            setStartTimes(v);
            changed('startTimes');
          }}
          error={sent.startTimes ?? null}
        />
      )}
      <NumberStepper
        label={
          count === 'group'
            ? t('provider.versions.groupsLabel')
            : anyTime
              ? t('provider.versions.placesDay')
              : t('provider.versions.placesLabel')
        }
        hint={count === 'group' ? t('provider.versions.groupsHint') : t('provider.versions.placesHint')}
        value={places}
        onChange={(v) => {
          setPlaces(v);
          changed('places');
        }}
        min={1}
        max={MAX_PLACES}
        error={shown('places')}
      />
      {count !== 'group' && (
        <NumberStepper
          label={t('provider.versions.most')}
          value={maxGuests}
          onChange={(v) => {
            setMaxGuests(v);
            changed('maxGuests');
          }}
          min={1}
          max={MAX_GUESTS}
          error={shown('maxGuests')}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { marginBottom: space['4'] },
  row: { flexDirection: 'row', gap: space['3'] },
  grow: { flex: 1 },
  block: { marginBottom: space['5'], gap: space['1'] },
  footer: { gap: space['3'] },
  center: { alignItems: 'center' },
});
