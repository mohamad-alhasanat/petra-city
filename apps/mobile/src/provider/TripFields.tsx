// A transport listing's own boxes in Provider Mode (Stage F7; Mohamad, 2026-11-21, Q212–Q218; canvas boards 1 and 2,
// approved the same day). The trip: what the driver offers (one service per listing), a transfer's two ends in words
// with both ways and the drive time, or the area with the fewest hours or the day's hours. Price and booking, for a
// service booked in the app: the vehicles (each opens its own screen), when visitors can be picked up, how late they
// can book and who confirms. The words are the driver's; the API keeps only what the service uses.
import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  MAX_BOOK_UNTIL_HOURS,
  MAX_DAY_HOURS,
  MAX_TRIP_HOURS,
  MAX_VEHICLES,
  TRANSPORT_SERVICES,
  TRIP_WORDS_MAX,
  aboutDriveMinutes,
  formatJod,
  isTransfer,
  parseJod,
  radius,
  space,
  touchTargetMin,
} from '@petra-city/shared';
import type { TFunction } from 'i18next';
import { fieldText } from '../account/errors';
import { useTheme } from '../theme';
import { AppText } from '../ui';
import { TextLink } from '../ui/detail';
import { ChoiceList, Problem, SwitchField, TextField } from '../ui/form';
import { durationWords } from '../ui/pages';
import { driveOf, newVehicle, wholeNumber } from './draft';
import type { ListingDraft, SetDraft, TripDraft, VehicleDraft } from './draft';
import { FormHeading, NumberStepper, StartTimes } from './ListingFields';
import { priceForOf, vehicleField, vehicleNumbers, VEHICLE_FIELDS } from './vehicles';
import type { VehicleBox } from './vehicles';

interface TripProps {
  readonly form: ListingDraft;
  readonly set: SetDraft;
  readonly error: unknown;
}

/** How long each booking keeps a vehicle, in the driver's words (Q216). */
export function keptWords(t: TFunction, trip: Pick<TripDraft, 'service' | 'dayHours'>, drive: number | null): string {
  switch (trip.service) {
    case 'one_way':
      return drive
        ? t('provider.trip.keptOneWay', { kept: durationWords(2 * drive, t), drive: durationWords(drive, t) })
        : t('provider.trip.keptTwice');
    case 'return':
      return t('provider.trip.keptReturn');
    case 'by_hour':
      return t('provider.trip.keptByHour');
    case 'full_day': {
      const hours = wholeNumber(trip.dayHours);
      return hours ? t('provider.trip.keptFullDay', { count: hours }) : t('provider.trip.keptDay');
    }
    default:
      return '';
  }
}

/** The trip step (canvas board 1): what the driver offers, then where it goes and how long it takes. */
export function TripFields({ form, set, error }: TripProps) {
  const { t } = useTranslation();
  const trip = form.trip;
  const setTrip = (patch: Partial<TripDraft>) => set('trip', { ...trip, ...patch });
  const problem = (key: string) => fieldText(t, error, `transport.${key}`);
  const transfer = isTransfer(trip.service);
  const hired = trip.service === 'by_hour' || trip.service === 'full_day';
  const drive = driveOf(trip);
  const driveTyped =
    (trip.driveHours.trim() === '' || wholeNumber(trip.driveHours) !== null) &&
    (trip.driveMinutes.trim() === '' || wholeNumber(trip.driveMinutes) !== null);
  return (
    <>
      <ChoiceList
        label={t('provider.trip.service')}
        // The new Driver's rides (Stage H) have their own steps, and replace the services booked here before (Q317 A):
        // only "not booked in the app" is chosen here now (Q336 A), or the service the listing still has.
        options={TRANSPORT_SERVICES.filter((value) => value === 'not_booked' || value === trip.service).map(
          (value) => ({
            value,
            label: t(`provider.trip.services.${value}`),
            hint: t(`provider.trip.serviceHints.${value}`),
          }),
        )}
        value={trip.service}
        onChange={(service) => setTrip({ service })}
        error={problem('service')}
      />

      {transfer && (
        <>
          <FormHeading>{t('provider.trip.where')}</FormHeading>
          <TextField
            label={t('provider.trip.from')}
            value={trip.from}
            onChangeText={(from) => setTrip({ from })}
            maxLength={TRIP_WORDS_MAX}
            error={problem('from')}
          />
          <TextField
            label={t('provider.trip.to')}
            value={trip.to}
            onChangeText={(to) => setTrip({ to })}
            maxLength={TRIP_WORDS_MAX}
            error={problem('to')}
          />
          {trip.service === 'one_way' && (
            <SwitchField
              label={t('provider.trip.bothWays')}
              hint={t('provider.trip.bothWaysHint')}
              value={trip.bothWays}
              onChange={(bothWays) => setTrip({ bothWays })}
              error={problem('both_ways')}
            />
          )}
          <AppText variant="small" tone="muted" style={styles.note}>
            {t('provider.trip.wordsNote')}
          </AppText>

          <FormHeading>{t('provider.trip.howLong')}</FormHeading>
          <AppText variant="strong" tone="text">
            {t('provider.trip.drive')}
          </AppText>
          <View style={styles.row}>
            <View style={styles.grow}>
              <TextField
                label={t('provider.versions.hours')}
                value={trip.driveHours}
                onChangeText={(driveHours) => setTrip({ driveHours })}
                keyboardType="number-pad"
                maxLength={2}
              />
            </View>
            <View style={styles.grow}>
              <TextField
                label={t('provider.versions.minutes')}
                value={trip.driveMinutes}
                onChangeText={(driveMinutes) => setTrip({ driveMinutes })}
                keyboardType="number-pad"
                maxLength={3}
              />
            </View>
          </View>
          {/* Its problem, then the note: stacked, so they never overlap. */}
          <View style={styles.driveNote}>
            <Problem text={!driveTyped ? t('accountErrors.fields.number_invalid') : problem('drive_min')} />
            <AppText variant="small" tone="muted">
              {[
                drive ? t('provider.trip.seenAs', { time: durationWords(aboutDriveMinutes(drive), t) }) : null,
                keptWords(t, trip, drive),
              ]
                .filter(Boolean)
                .join(' ')}
            </AppText>
          </View>
        </>
      )}

      {hired && (
        <>
          <FormHeading>{t('provider.trip.areaTitle')}</FormHeading>
          <TextField
            label={t('provider.trip.area')}
            hint={t('provider.trip.areaHint')}
            value={trip.area}
            onChangeText={(area) => setTrip({ area })}
            maxLength={TRIP_WORDS_MAX}
            error={problem('area')}
          />
          {trip.service === 'by_hour' ? (
            <NumberStepper
              label={t('provider.trip.minHours')}
              hint={t('provider.trip.minHoursHint', { max: MAX_TRIP_HOURS })}
              value={trip.minHours}
              onChange={(minHours) => setTrip({ minHours })}
              min={1}
              max={MAX_TRIP_HOURS}
              suffix={t('provider.trip.hoursSuffix')}
              error={
                trip.minHours.trim() !== '' && wholeNumber(trip.minHours) === null
                  ? t('accountErrors.fields.number_invalid')
                  : problem('min_hours')
              }
            />
          ) : (
            <NumberStepper
              label={t('provider.trip.dayHours')}
              hint={t('provider.trip.dayHoursHint')}
              value={trip.dayHours}
              onChange={(dayHours) => setTrip({ dayHours })}
              min={1}
              max={MAX_DAY_HOURS}
              suffix={t('provider.trip.hoursSuffix')}
              error={
                trip.dayHours.trim() !== '' && wholeNumber(trip.dayHours) === null
                  ? t('accountErrors.fields.number_invalid')
                  : problem('day_hours')
              }
            />
          )}
          <AppText variant="small" tone="muted" style={styles.note}>
            {keptWords(t, trip, drive)}
          </AppText>
        </>
      )}

      {trip.service === 'not_booked' && (
        <AppText tone="muted" style={styles.note}>
          {t('provider.trip.notBookedNote')}
        </AppText>
      )}
    </>
  );
}

/** A vehicle's card lines (canvas board 2): "45 JOD per trip · you have 2", "Up to 3 passengers · 2 bags · 1 child seat". */
function vehicleLines(t: TFunction, trip: TripDraft, v: VehicleDraft) {
  const n = vehicleNumbers(v);
  const fils = parseJod(v.price);
  const price = [
    fils === null
      ? t('provider.trip.noPrice')
      : t(`provider.trip.priceFor.${priceForOf(trip.service)}`, { price: formatJod(fils) }),
    n.count !== null ? t('provider.trip.youHave', { count: n.count }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const room = [
    n.seats !== null ? t('provider.trip.upTo', { count: n.seats }) : null,
    n.bags !== null ? t('provider.trip.bags', { count: n.bags }) : null,
    n.childSeats !== null ? t('provider.trip.childSeats', { count: n.childSeats }) : null,
    v.wheelchair ? t('provider.trip.wheelchair') : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return { price, room };
}

/** Price and booking, for a service booked in the app: its vehicles, up to 3 (canvas board 2). */
export function TripVehiclesFields({ form, error }: Omit<TripProps, 'set'>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const trip = form.trip;
  const vehicles = trip.vehicles;
  /** Each box's problem from the last send, for its screen. */
  const problemsOf = (index: number) =>
    Object.fromEntries(
      (Object.keys(VEHICLE_FIELDS) as VehicleBox[]).flatMap((box) => {
        const text = fieldText(t, error, vehicleField(index, box));
        return text ? [[box, text]] : [];
      }),
    );
  const open = (index: number, vehicle: VehicleDraft, fresh = false) =>
    router.push({
      pathname: '/provider/vehicle',
      params: {
        index: String(index),
        fresh: fresh ? '1' : '0',
        service: trip.service ?? '',
        drive: String(driveOf(trip) ?? ''),
        dayHours: trip.dayHours,
        vehicle: JSON.stringify(vehicle),
        problems: JSON.stringify(problemsOf(index)),
      },
    });
  return (
    <View style={styles.field}>
      <AppText variant="small" tone="muted">
        {t('provider.trip.vehiclesHint', { max: MAX_VEHICLES })}
      </AppText>
      {vehicles.map((v, i) => {
        const lines = vehicleLines(t, trip, v);
        const problem = Object.keys(problemsOf(i)).length > 0;
        const name = v.name.trim() || t('provider.trip.vehicleNumber', { n: i + 1 });
        return (
          <Pressable
            key={v.id}
            onPress={() => open(i, v)}
            accessibilityRole="button"
            accessibilityLabel={`${t('provider.trip.vehicleNumber', { n: i + 1 })}: ${name}. ${lines.price}`}
            accessibilityHint={t('provider.trip.openHint')}
            style={({ pressed }) => [
              styles.vehicle,
              { borderColor: problem ? colors.attention : colors.border, backgroundColor: colors.surface },
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.vehicleNumber, { borderColor: colors.highlight }]}>
              <AppText variant="strong" tone="highlight">
                {String(i + 1)}
              </AppText>
            </View>
            <View style={styles.grow}>
              <AppText variant="strong" tone="text">
                {name}
              </AppText>
              <AppText variant="small" tone="body">
                {lines.price}
              </AppText>
              {lines.room ? (
                <AppText variant="small" tone="muted">
                  {lines.room}
                </AppText>
              ) : null}
              {problem && <Problem text={t('provider.versions.toFix')} />}
            </View>
            <ChevronRight color={colors.textMuted} size={20} strokeWidth={2} />
          </Pressable>
        );
      })}
      {vehicles.length < MAX_VEHICLES ? (
        <>
          <TextLink label={t('provider.trip.addVehicle')} onPress={() => open(vehicles.length, newVehicle(), true)} />
          <AppText variant="small" tone="muted">
            {t('provider.trip.morePossible', { count: MAX_VEHICLES - vehicles.length })}
          </AppText>
        </>
      ) : (
        <AppText variant="small" tone="muted">
          {t('provider.trip.full', { max: MAX_VEHICLES })}
        </AppText>
      )}
      <Problem text={fieldText(t, error, 'transport.vehicles')} />
    </View>
  );
}

/** When visitors can be picked up (canvas board 2): any time in the hours, every 30 minutes, or at set times. */
export function TripPickupFields({ form, set, error }: TripProps) {
  const { t } = useTranslation();
  return (
    <>
      <ChoiceList
        label={t('provider.trip.pickupTiming')}
        options={(['opening_hours', 'start_times'] as const).map((value) => ({
          value,
          label: t(`provider.trip.timings.${value}`),
          hint: t(`provider.trip.timingHints.${value}`),
        }))}
        value={form.timing}
        onChange={(v) => set('timing', v)}
        error={fieldText(t, error, 'booking_timing')}
      />
      {form.timing === 'start_times' && (
        <StartTimes
          label={t('provider.trip.pickupTimes')}
          hint={t('provider.trip.pickupTimesHint')}
          addLabel={t('provider.trip.addPickupTime')}
          times={form.startTimes}
          onChange={(v) => set('startTimes', v)}
          error={fieldText(t, error, 'start_times')}
        />
      )}
    </>
  );
}

/** How visitors book a trip (canvas board 2): how late, and whether bookings are confirmed at once. */
export function TripRulesFields({ form, set, error }: TripProps) {
  const { t } = useTranslation();
  return (
    <>
      <NumberStepper
        label={t('provider.form.booking.until')}
        value={form.bookUntil}
        onChange={(v) => set('bookUntil', v)}
        min={0}
        max={MAX_BOOK_UNTIL_HOURS}
        suffix={t('provider.trip.untilSuffix')}
        error={
          form.bookUntil.trim() !== '' && wholeNumber(form.bookUntil) === null
            ? t('accountErrors.fields.number_invalid')
            : fieldText(t, error, 'book_until_hours')
        }
      />
      <SwitchField
        label={t('provider.trip.confirmAtOnce')}
        hint={t('provider.trip.confirmAtOnceHint')}
        value={form.instantConfirm}
        onChange={(v) => set('instantConfirm', v)}
        error={fieldText(t, error, 'instant_confirm')}
      />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space['3'] },
  grow: { flex: 1 },
  note: { marginTop: -space['2'], marginBottom: space['5'] },
  driveNote: { marginTop: -space['3'], marginBottom: space['5'], gap: space['2'] },
  field: { gap: space['2'], marginBottom: space['5'] },
  vehicle: {
    minHeight: touchTargetMin,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    padding: space['4'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  vehicleNumber: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
});
