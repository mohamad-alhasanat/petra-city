// Provider Mode → one vehicle of a transport listing (Stage F7; Mohamad, 2026-11-21, Q212, Q216, Q218; canvas board 3):
// the name visitors see, its passengers (babies too), bags and free child seats, air conditioning, wheelchair access,
// how many of it the driver has, and its price for the whole vehicle. Saved into Price and booking, which sends it
// with the listing; the API checks it.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import {
  COMMISSION_PERCENT,
  MAX_CHILD_SEATS,
  MAX_VEHICLE_BAGS,
  MAX_VEHICLE_COUNT,
  MAX_VEHICLE_SEATS,
  VERSION_NAME_MAX,
  formatJod,
  parseJod,
  providerShareFils,
  space,
} from '@petra-city/shared';
import type { TransportService } from '@petra-city/shared';
import type { VehicleDraft } from '../../src/provider/draft';
import { wholeNumber } from '../../src/provider/draft';
import { NumberStepper } from '../../src/provider/ListingFields';
import { keptWords } from '../../src/provider/TripFields';
import { priceForOf, saveVehicle } from '../../src/provider/vehicles';
import type { VehicleBox } from '../../src/provider/vehicles';
import { AppText, Button, Card, Screen } from '../../src/ui';
import { TextLink } from '../../src/ui/detail';
import { Problem, SwitchField, TextField } from '../../src/ui/form';

/** A route parameter's JSON, or the fallback when it is missing or unreadable. */
function parsed<T>(text: string | undefined, fallback: T): T {
  try {
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    return fallback;
  }
}

const SERVICES: readonly string[] = ['one_way', 'return', 'by_hour', 'full_day', 'not_booked'];

export default function ListingVehicle() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{
    index: string;
    fresh?: string;
    service?: string;
    drive?: string;
    dayHours?: string;
    vehicle?: string;
    problems?: string;
  }>();
  const index = Number(params.index ?? 0);
  const fresh = params.fresh === '1';
  const service = SERVICES.includes(params.service ?? '') ? (params.service as TransportService) : null;
  const drive = wholeNumber(params.drive ?? '');
  const start = parsed<VehicleDraft | null>(params.vehicle, null);
  /** Each box's problem from the last send (cleared once the box changes). */
  const [sent, setSent] = useState(parsed<Partial<Record<VehicleBox, string>>>(params.problems, {}));
  const [name, setName] = useState(start?.name ?? '');
  const [seats, setSeats] = useState(start?.seats ?? '');
  const [bags, setBags] = useState(start?.bags ?? '');
  const [childSeats, setChildSeats] = useState(start?.childSeats ?? '');
  const [airCon, setAirCon] = useState(start?.airCon ?? false);
  const [wheelchair, setWheelchair] = useState(start?.wheelchair ?? false);
  const [count, setCount] = useState(start?.count ?? '1');
  const [price, setPrice] = useState(start?.price ?? '');
  const [checked, setChecked] = useState(false);

  const changed = (box: VehicleBox) => setSent((s) => ({ ...s, [box]: undefined }));
  const fils = parseJod(price);
  const notNumber = t('accountErrors.fields.number_invalid');
  const typedWhole = (text: string) => text.trim() === '' || wholeNumber(text) !== null;
  // Only what is typed wrong stops saving; what is missing is named when the listing is sent.
  const problems = {
    seats: typedWhole(seats) ? null : notNumber,
    bags: typedWhole(bags) ? null : notNumber,
    childSeats: typedWhole(childSeats) ? null : notNumber,
    count: typedWhole(count) ? null : notNumber,
    price: price.trim() === '' || fils !== null ? null : notNumber,
  };
  const shown = (box: keyof typeof problems) => (checked ? problems[box] : null) ?? sent[box] ?? null;
  const blocked = Object.values(problems).some((p) => p !== null);

  function save() {
    setChecked(true);
    if (blocked || !start) return;
    saveVehicle(index, {
      id: start.id,
      name: name.trim(),
      seats: seats.trim(),
      bags: bags.trim(),
      childSeats: childSeats.trim(),
      airCon,
      wheelchair,
      count: count.trim(),
      price: price.trim(),
    });
    router.back();
  }

  const kept = keptWords(t, { service, dayHours: params.dayHours ?? '' }, drive);
  return (
    <Screen
      footer={
        <View style={styles.footer}>
          {checked && blocked && <Problem text={t('provider.versions.checkAbove')} />}
          <Button label={t('provider.trip.saveVehicle')} onPress={save} />
          {!fresh && (
            <View style={styles.center}>
              <TextLink
                label={t('provider.trip.removeVehicle')}
                onPress={() => {
                  saveVehicle(index, null);
                  router.back();
                }}
              />
            </View>
          )}
        </View>
      }
    >
      <Stack.Screen options={{ title: t('provider.trip.vehicleNumber', { n: index + 1 }) }} />
      <TextField
        label={t('provider.trip.vehicleName')}
        hint={t('provider.trip.vehicleNameHint')}
        value={name}
        onChangeText={(v) => {
          setName(v);
          changed('name');
        }}
        maxLength={VERSION_NAME_MAX}
        error={sent.name ?? null}
      />
      <NumberStepper
        label={t('provider.trip.seats')}
        value={seats}
        onChange={(v) => {
          setSeats(v);
          changed('seats');
        }}
        min={1}
        max={MAX_VEHICLE_SEATS}
        error={shown('seats')}
      />
      <NumberStepper
        label={t('provider.trip.bagsLabel')}
        value={bags}
        onChange={(v) => {
          setBags(v);
          changed('bags');
        }}
        min={0}
        max={MAX_VEHICLE_BAGS}
        error={shown('bags')}
      />
      <NumberStepper
        label={t('provider.trip.childSeatsLabel')}
        value={childSeats}
        onChange={(v) => {
          setChildSeats(v);
          changed('childSeats');
        }}
        min={0}
        max={MAX_CHILD_SEATS}
        error={shown('childSeats')}
      />
      <AppText variant="small" tone="muted" style={styles.note}>
        {t('provider.trip.seatsNote')}
      </AppText>
      <SwitchField
        label={t('provider.trip.airCon')}
        value={airCon}
        onChange={(v) => {
          setAirCon(v);
          changed('airCon');
        }}
        error={sent.airCon ?? null}
      />
      <SwitchField
        label={t('provider.trip.wheelchairLabel')}
        hint={t('provider.trip.wheelchairHint')}
        value={wheelchair}
        onChange={(v) => {
          setWheelchair(v);
          changed('wheelchair');
        }}
        error={sent.wheelchair ?? null}
      />
      <NumberStepper
        label={t('provider.trip.count')}
        value={count}
        onChange={(v) => {
          setCount(v);
          changed('count');
        }}
        min={1}
        max={MAX_VEHICLE_COUNT}
        error={shown('count')}
      />
      {kept !== '' && (
        <AppText variant="small" tone="muted" style={styles.note}>
          {`${kept} ${t('provider.trip.countNote')}`}
        </AppText>
      )}
      <TextField
        label={t(`provider.trip.priceLabel.${priceForOf(service)}`)}
        hint={t('provider.trip.priceHint')}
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { marginTop: -space['3'], marginBottom: space['5'] },
  block: { marginBottom: space['5'], gap: space['1'] },
  footer: { gap: space['3'] },
  center: { alignItems: 'center' },
});
