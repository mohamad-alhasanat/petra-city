// The new Driver's steps in Provider Mode (Stage H; Mohamad, 2026-12-21 to 2026-12-24, Q303–Q339; design approved
// 2026-12-24, All designs → Transportation, board 15): the rides offered, the routes with their prices, time and two
// points, the vehicle's features and what is included, its capacity, the languages, the description and the working
// hours with the cancellation rule, then Check and send. The words are the driver's; rides.ts keeps the logic.
import { useFocusEffect, useRouter } from 'expo-router';
import {
  Backpack,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock,
  Luggage,
  Minus,
  Plus,
  Route as RouteIcon,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import type { TFunction } from 'i18next';
import {
  MAX_CAR_BAGS,
  MAX_CAR_PASSENGERS,
  MAX_ROUTES,
  MAX_ROUTE_MINUTES,
  MIN_ROUTE_MINUTES,
  POINT_WORDS_MAX,
  radius,
  space,
  touchTargetMin,
} from '@petra-city/shared';
import type { OptionList, OptionLists, OptionView, WeekDay } from '@petra-city/shared';
import { fieldProblem } from '../account/api';
import { fieldText } from '../account/errors';
import { useTheme } from '../theme';
import { AppText, Button, Card, Notice } from '../ui';
import { TextLink } from '../ui/detail';
import { ChoiceList, MultiChoiceList, Problem, SwitchField, TextField } from '../ui/form';
import { durationWords } from '../ui/pages';
import { AddOwnOption, WaitingNote } from './AddOwnOption';
import { Chip } from './cards';
import { wholeNumber } from './draft';
import type { ListingDraft, SetDraft } from './draft';
import { CancellationFields, ContactFields, FormHeading, NumberStepper, choices, waitingLabels } from './ListingFields';
import { openPoint, takePointResult } from './points';
import type { PointEnd } from './points';
import {
  WORK_DAYS,
  bagAllowance,
  routeLabel,
  routeMissing,
  routeProblem,
  stepMinutes,
  wholeJodFils,
  withDayOn,
  withDayTime,
  withRoute,
} from './rides';
import type { RidesCheck, RidesDraft, RouteDraft } from './rides';

interface RidesProps {
  readonly form: ListingDraft;
  readonly set: SetDraft;
  readonly error: unknown;
}

const setRides = (form: ListingDraft, set: SetDraft, patch: Partial<RidesDraft>) =>
  set('rides', { ...form.rides, ...patch });

/** "Queen Alia Airport, the seat price and the meeting point" joined the English way. */
function joinAnd(t: TFunction, parts: readonly string[]): string {
  if (parts.length < 2) return parts.join('');
  return t('provider.rides.and', { list: parts.slice(0, -1).join(', '), last: parts[parts.length - 1] });
}

/** Q336 A: what a new transport listing offers, before its steps. */
export function RidesChoice({
  value,
  onChange,
}: {
  value: 'routes' | 'not_booked' | null;
  onChange: (value: 'routes' | 'not_booked') => void;
}) {
  const { t } = useTranslation();
  return (
    <ChoiceList
      label={t('provider.rides.choose.title')}
      hint={t('provider.rides.choose.intro')}
      options={[
        { value: 'routes', label: t('provider.rides.choose.routes'), hint: t('provider.rides.choose.routesHint') },
        {
          value: 'not_booked',
          label: t('provider.rides.choose.notBooked'),
          hint: t('provider.rides.choose.notBookedHint'),
        },
      ]}
      value={value}
      onChange={onChange}
    />
  );
}

/** Step 1, Rides you offer (design board 1): private rides, shared rides or both, and what visitors see. */
export function RidesOfferedFields({ form, set, error, tried }: RidesProps & { tried: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const rides = form.rides;
  const none = !rides.privateRides && !rides.sharedRides;
  return (
    <>
      <SwitchField
        label={t('provider.rides.private')}
        hint={t('provider.rides.privateHint')}
        value={rides.privateRides}
        onChange={(privateRides) => setRides(form, set, { privateRides })}
      />
      <SwitchField
        label={t('provider.rides.shared')}
        hint={t('provider.rides.sharedHint')}
        value={rides.sharedRides}
        onChange={(sharedRides) => setRides(form, set, { sharedRides })}
      />
      <Problem
        text={
          (tried && none) || fieldProblem(error, 'transport.private_rides')
            ? t('provider.rides.ridesNeeded')
            : // Shared rides stay on while departures are coming (Stage H3).
              (fieldText(t, error, 'transport.shared_rides') ?? null)
        }
      />
      <Card style={styles.block}>
        <AppText variant="eyebrow" tone="highlight">
          {t('provider.rides.sampleTitle')}
        </AppText>
        <AppText variant="strong" tone="text">
          {t('provider.rides.sampleRoute')}
        </AppText>
        <View style={styles.chips}>
          {(rides.privateRides || none) && <Chip label={t('provider.rides.sampleCar')} look="line" />}
          {(rides.sharedRides || none) && <Chip label={t('provider.rides.sampleSeat')} look="line" />}
        </View>
        <AppText variant="small" tone="muted">
          {t('provider.rides.sampleNote')}
        </AppText>
      </Card>
      {rides.privateRides && rides.sharedRides && (
        <View style={[styles.note, { borderColor: colors.border }]}>
          <ShieldCheck color={colors.highlight} size={20} strokeWidth={2} />
          <AppText variant="small" tone="body" style={styles.grow}>
            {t('provider.rides.oneCar')}
          </AppText>
        </View>
      )}
    </>
  );
}

/** A route's card lines: its prices, how long it takes, its two points, and what it still lacks. */
function RouteCard({
  route,
  rides,
  editing,
  onEdit,
  onRemove,
}: {
  route: RouteDraft;
  rides: RidesDraft;
  editing: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const label = routeLabel(route);
  const car = wholeJodFils(route.car);
  const seat = wholeJodFils(route.seat);
  const missing = routeMissing(route, rides);
  return (
    <View
      style={[
        styles.routeCard,
        { backgroundColor: colors.surface, borderColor: editing ? colors.highlight : colors.border },
        editing && styles.editing,
      ]}
    >
      <View style={styles.row}>
        <RouteIcon color={colors.highlight} size={20} strokeWidth={2} />
        <AppText variant="strong" tone="text" style={styles.grow} numberOfLines={3}>
          {label}
        </AppText>
        <TextLink label={t('provider.rides.edit')} onPress={onEdit} />
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={t('provider.rides.removeA11y', { route: label })}
          hitSlop={space['2']}
          style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
        >
          <X color={colors.textMuted} size={20} strokeWidth={2} />
        </Pressable>
      </View>
      <View style={styles.chips}>
        {rides.privateRides && car !== null && (
          <Chip label={t('provider.rides.car', { price: car / 1000 })} look="gold" />
        )}
        {rides.sharedRides && seat !== null && (
          <Chip label={t('provider.rides.seat', { price: seat / 1000 })} look="gold" />
        )}
        <View style={styles.time}>
          <Clock color={colors.textMuted} size={16} strokeWidth={2} />
          <AppText variant="small" tone="muted">
            {t('provider.rides.about', { time: durationWords(route.minutes, t) })}
          </AppText>
        </View>
      </View>
      {route.meeting && <PointLine letter="A" text={t('provider.rides.meetingLine', { words: route.meeting.words })} />}
      {route.dropoff && <PointLine letter="B" text={t('provider.rides.dropoffLine', { words: route.dropoff.words })} />}
      {missing.length > 0 && (
        <Problem
          text={t('provider.rides.missing', {
            what: joinAnd(
              t,
              missing.map((m) => t(`provider.rides.missingParts.${m}`)),
            ),
          })}
        />
      )}
      {editing && (
        <AppText variant="small" tone="highlight">
          {t('provider.rides.editingBelow')}
        </AppText>
      )}
    </View>
  );
}

/** The A or B badge of a route's two points. */
function Badge({ letter }: { letter: 'A' | 'B' }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: letter === 'A' ? colors.highlightFill : colors.primary }]}>
      <AppText variant="small" style={{ color: letter === 'A' ? colors.onHighlightFill : colors.onPrimary }}>
        {letter}
      </AppText>
    </View>
  );
}

function PointLine({ letter, text }: { letter: 'A' | 'B'; text: string }) {
  return (
    <View style={styles.row}>
      <Badge letter={letter} />
      <AppText variant="small" tone="body" style={styles.grow}>
        {text}
      </AppText>
    </View>
  );
}

/** Something typed in the route form that is not added yet. */
export const routeTyped = (r: RouteDraft, saved: RouteDraft | undefined): boolean =>
  saved
    ? JSON.stringify(saved) !== JSON.stringify(r)
    : r.from.trim() !== '' ||
      r.to.trim() !== '' ||
      r.car.trim() !== '' ||
      r.seat.trim() !== '' ||
      !!r.meeting ||
      !!r.dropoff;

/**
 * Step 2, Routes and prices (design board 2): the routes so far, each with Edit and remove, and the form below them
 * that adds one or saves the one being edited. Each point is set on its own screen (point.tsx).
 */
export function RoutesFields({
  form,
  set,
  error,
  edit,
  setEdit,
  fresh,
  live,
}: RidesProps & {
  /** The route in the form below the list: a new one, or a copy of the one being edited. */
  edit: RouteDraft;
  setEdit: (route: RouteDraft) => void;
  /** A new empty route, for after Add or Cancel. */
  fresh: () => RouteDraft;
  /** The listing is in the app: a moved point is for new bookings only (his 1A, 2026-12-24). */
  live: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const rides = form.rides;
  const routes = rides.routes;
  const editingSaved = routes.some((r) => r.id === edit.id);
  const [problem, setProblem] = useState<string | null>(null);
  const [removed, setRemoved] = useState<string | null>(null);

  // Back from a point's screen: its words and pin go into the route being written.
  useFocusEffect(
    useCallback(() => {
      const result = takePointResult(edit.id);
      if (result) {
        setEdit({ ...edit, [result.end]: result.point });
        setProblem(null);
      }
    }, [edit, setEdit]),
  );

  const full = !editingSaved && routes.length >= MAX_ROUTES;

  function save() {
    const found = routeProblem(edit, routes, rides);
    if (found) {
      setProblem(t(`provider.rides.routeProblems.${found}`));
      return;
    }
    setProblem(null);
    setRemoved(null);
    const clean = { ...edit, from: edit.from.trim(), to: edit.to.trim(), car: edit.car.trim(), seat: edit.seat.trim() };
    setRides(form, set, { routes: withRoute(routes, edit.id, clean) });
    setEdit(fresh());
  }

  function remove(route: RouteDraft) {
    setRides(form, set, { routes: withRoute(routes, route.id, null) });
    if (edit.id === route.id) setEdit(fresh());
    setRemoved(t('provider.rides.removed', { route: routeLabel(route) }));
  }

  function setPoint(end: PointEnd) {
    openPoint({
      route: edit.id,
      end,
      point: edit[end],
      label: edit.from.trim() && edit.to.trim() ? routeLabel(edit) : '',
      live,
      near: edit[end === 'meeting' ? 'dropoff' : 'meeting']?.position ?? null,
    });
    router.push('/provider/point');
  }

  const listProblem = fieldProblem(error, 'transport.routes');
  return (
    <>
      <View style={styles.row}>
        <AppText variant="strong" tone="text" style={styles.grow}>
          {t('provider.rides.yourRoutes')}
        </AppText>
        <AppText variant="small" tone="muted">
          {t('provider.rides.routesCount', { count: routes.length, max: MAX_ROUTES })}
        </AppText>
      </View>
      {routes.length === 0 ? (
        <Card style={[styles.block, styles.empty]}>
          <RouteIcon color={colors.highlight} size={28} strokeWidth={1.5} />
          <AppText variant="strong" tone="text" style={styles.centred}>
            {t('provider.rides.noRoutes')}
          </AppText>
          <AppText tone="muted" style={styles.centred}>
            {t('provider.rides.noRoutesText')}
          </AppText>
        </Card>
      ) : (
        <View style={styles.list}>
          {routes.map((route) => (
            <RouteCard
              key={route.id}
              route={route}
              rides={rides}
              editing={route.id === edit.id}
              onEdit={() => {
                setProblem(null);
                setEdit(route);
              }}
              onRemove={() => remove(route)}
            />
          ))}
        </View>
      )}
      <Problem text={listProblem ? fieldText(t, error, 'transport.routes') : null} />
      {removed ? (
        <AppText variant="small" tone="muted" style={styles.small}>
          {removed}
        </AppText>
      ) : null}

      {full ? (
        <Notice>
          <AppText>{t('provider.rides.routeProblems.full')}</AppText>
        </Notice>
      ) : (
        <Card style={[styles.block, styles.form]}>
          <AppText variant="title" tone="text">
            {editingSaved ? t('provider.rides.editTitle', { route: routeLabel(edit) }) : t('provider.rides.addTitle')}
          </AppText>
          <TextField
            label={t('provider.rides.from')}
            placeholder={t('provider.rides.fromPlaceholder')}
            value={edit.from}
            onChangeText={(from) => setEdit({ ...edit, from })}
            maxLength={POINT_WORDS_MAX}
          />
          <TextField
            label={t('provider.rides.to')}
            placeholder={t('provider.rides.toPlaceholder')}
            value={edit.to}
            onChangeText={(to) => setEdit({ ...edit, to })}
            maxLength={POINT_WORDS_MAX}
          />
          {rides.privateRides && (
            <TextField
              label={t('provider.rides.carPrice')}
              placeholder={t('provider.rides.carPlaceholder')}
              value={edit.car}
              onChangeText={(car) => setEdit({ ...edit, car })}
              keyboardType="number-pad"
              maxLength={5}
            />
          )}
          {rides.sharedRides && (
            <TextField
              label={t('provider.rides.seatPrice')}
              placeholder={t('provider.rides.seatPlaceholder')}
              value={edit.seat}
              onChangeText={(seat) => setEdit({ ...edit, seat })}
              keyboardType="number-pad"
              maxLength={5}
            />
          )}
          <MinutesStepper minutes={edit.minutes} onChange={(minutes) => setEdit({ ...edit, minutes })} />
          <AppText variant="small" tone="muted">
            {t('provider.rides.timeNote')}
          </AppText>

          <FormHeading>{t('provider.rides.pointsTitle')}</FormHeading>
          <AppText variant="small" tone="muted">
            {t('provider.rides.pointsText')}
          </AppText>
          {(['meeting', 'dropoff'] as const).map((end) => {
            const point = edit[end];
            const name = t(`provider.rides.${end}`);
            return (
              <View key={end} style={[styles.pointRow, { borderColor: colors.border }]}>
                <Badge letter={end === 'meeting' ? 'A' : 'B'} />
                <View style={styles.grow}>
                  <AppText variant="strong" tone="text">
                    {name}
                  </AppText>
                  <AppText variant="small" tone={point ? 'body' : 'muted'} numberOfLines={2}>
                    {point ? point.words : t('provider.rides.notSet')}
                  </AppText>
                  <AppText variant="small" tone="muted">
                    {point ? t('provider.rides.pinPlaced') : t('provider.rides.noPin')}
                  </AppText>
                </View>
                <Pressable
                  onPress={() => setPoint(end)}
                  accessibilityRole="button"
                  accessibilityLabel={t(point ? 'provider.rides.changeA11y' : 'provider.rides.setA11y', {
                    point: name.toLowerCase(),
                  })}
                  style={({ pressed }) => [
                    styles.setButton,
                    { borderColor: colors.highlight },
                    pressed && styles.pressed,
                  ]}
                >
                  <AppText variant="strong" tone="highlight">
                    {point ? t('provider.rides.change') : t('provider.rides.set')}
                  </AppText>
                </Pressable>
              </View>
            );
          })}
          <Problem text={problem} />
          {/* A second button, as the design's (board 2): the step's one main button is Next, in the footer. */}
          <Button
            kind="outline"
            label={editingSaved ? t('provider.rides.saveRoute') : t('provider.rides.addRoute')}
            onPress={save}
          />
          {(editingSaved || routeTyped(edit, undefined)) && (
            <View style={styles.center}>
              <TextLink
                label={t('provider.rides.cancelChange')}
                onPress={() => {
                  setProblem(null);
                  setEdit(fresh());
                }}
              />
            </View>
          )}
        </Card>
      )}
    </>
  );
}

/** How long a route takes, in 30-minute steps from 30 minutes to 12 hours (design board 2). */
function MinutesStepper({ minutes, onChange }: { minutes: number; onChange: (minutes: number) => void }) {
  const { t } = useTranslation();
  const label = t('provider.rides.time');
  return (
    <View style={styles.field}>
      <AppText variant="strong" tone="text">
        {label}
      </AppText>
      <View style={styles.row}>
        <StepButton
          icon="minus"
          label={`${t('provider.rides.shorter')}: ${label}`}
          disabled={minutes <= MIN_ROUTE_MINUTES}
          onPress={() => onChange(stepMinutes(minutes, -1))}
        />
        <AppText variant="title" tone="text" style={styles.stepValue}>
          {durationWords(minutes, t)}
        </AppText>
        <StepButton
          icon="plus"
          label={`${t('provider.rides.longer')}: ${label}`}
          disabled={minutes >= MAX_ROUTE_MINUTES}
          onPress={() => onChange(stepMinutes(minutes, 1))}
        />
      </View>
    </View>
  );
}

function StepButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: 'minus' | 'plus';
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const Icon = icon === 'minus' ? Minus : Plus;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.stepButton,
        { borderColor: colors.border, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      <Icon color={colors.text} size={18} strokeWidth={2} />
    </Pressable>
  );
}

/** Several options as chips, with "Add your own" and the provider's own waiting for review (Part 4). */
function ChipGroup({
  label,
  hint,
  list,
  lists,
  values,
  onChange,
  addOption,
  addLabel,
  exclude = [],
  error,
}: {
  label: string;
  hint: string;
  list: OptionList;
  lists: OptionLists;
  values: readonly string[];
  onChange: (values: string[]) => void;
  addOption?: (list: OptionList, words: string) => Promise<OptionView>;
  addLabel: string;
  exclude?: readonly string[];
  error?: string | null;
}) {
  const { t } = useTranslation();
  return (
    <>
      <MultiChoiceList
        label={label}
        hint={hint}
        options={choices(lists, list).filter((o) => !exclude.includes(o.value))}
        values={values}
        onChange={onChange}
        empty={t('provider.form.listEmpty')}
        error={error}
        footer={
          addOption && (
            <AddOwnOption
              shape="chip"
              fieldLabel={addLabel}
              onAdd={async (words) => {
                const option = await addOption(list, words);
                if (!values.includes(option.value)) onChange([...values, option.value]);
              }}
            />
          )
        }
      />
      <WaitingNote labels={waitingLabels(lists, list, values)} />
    </>
  );
}

interface ListsProps extends RidesProps {
  readonly lists: OptionLists;
  readonly addOption?: (list: OptionList, words: string) => Promise<OptionView>;
}

/** Step 4, Features, included, not included (design board 4): three lists of chips, each with Add your own. */
export function RideFeaturesFields({ form, set, error, lists, addOption }: ListsProps) {
  const { t } = useTranslation();
  return (
    <>
      <ChipGroup
        label={t('provider.rides.featuresTitle')}
        hint={t('provider.rides.featuresHint')}
        list="vehicle_feature"
        lists={lists}
        values={form.rides.features}
        onChange={(features) => setRides(form, set, { features })}
        addOption={addOption}
        addLabel={t('provider.rides.addOwnFeature')}
        error={fieldText(t, error, 'transport.features')}
      />
      <ChipGroup
        label={t('provider.rides.includedTitle')}
        hint={t('provider.rides.includedHint')}
        list="included_item"
        lists={lists}
        values={form.included}
        onChange={(v) => set('included', v)}
        addOption={addOption}
        addLabel={t('provider.form.addOwn.item')}
        error={fieldText(t, error, 'included')}
      />
      <ChipGroup
        label={t('provider.rides.notIncludedTitle')}
        hint={t('provider.rides.notIncludedHint')}
        list="included_item"
        lists={lists}
        values={form.notIncluded}
        onChange={(v) => set('notIncluded', v)}
        addOption={addOption}
        addLabel={t('provider.form.addOwn.item')}
        exclude={form.included}
        error={fieldText(t, error, 'not_included')}
      />
    </>
  );
}

/** A count box of the car (design board 5), its icon beside its name. */
function CountField({
  icon,
  label,
  value,
  min,
  max,
  onChange,
  error,
}: {
  icon: ReactNode;
  label: string;
  value: number | null;
  min: number;
  max: number;
  onChange: (value: number | null) => void;
  error: string | null;
}) {
  return (
    <View style={styles.countRow}>
      <View style={styles.countIcon}>{icon}</View>
      <View style={styles.grow}>
        <NumberStepper
          label={label}
          value={value === null ? '' : String(value)}
          onChange={(text) => {
            const n = wholeNumber(text);
            onChange(text.trim() === '' || n === null ? null : Math.min(max, Math.max(min, n)));
          }}
          min={min}
          max={max}
          error={error}
        />
      </View>
    </View>
  );
}

/**
 * Step 5, Capacity (design board 5): passengers, then large and small bags, and a shared seat's allowance. While shared
 * departures are coming, the car can't go below the seats and bags they have booked (Stage H3: the API refuses it too).
 */
export function CapacityFields({
  form,
  set,
  error,
  tried,
  booked = { seats: 0, large: 0, small: 0 },
}: RidesProps & { tried: boolean; booked?: { seats: number; large: number; small: number } }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const rides = form.rides;
  const floorWords = {
    passengers: t('provider.rides.seatsBooked', { count: booked.seats }),
    largeBags: t('provider.rides.largeBooked', { count: booked.large }),
    smallBags: t('provider.rides.smallBooked', { count: booked.small }),
  };
  const floor = { passengers: booked.seats, largeBags: booked.large, smallBags: booked.small };
  const problem = (key: 'passengers' | 'largeBags' | 'smallBags', field: string) => {
    const code = fieldProblem(error, `transport.${field}`);
    if (code === 'seats_booked' || code === 'bags_booked') return floorWords[key];
    if (code || (tried && rides[key] === null)) return t('provider.rides.numberNeeded');
    // At the floor the minus stops: say why (design board 5).
    return floor[key] > 0 && rides[key] === floor[key] ? floorWords[key] : null;
  };
  const large = rides.largeBags ?? 0;
  const small = rides.smallBags ?? 0;
  const allowance = bagAllowance(rides);
  const icon = (Icon: typeof Users) => <Icon color={colors.highlight} size={22} strokeWidth={2} />;
  return (
    <>
      <CountField
        icon={icon(Users)}
        label={t('provider.rides.passengers')}
        value={rides.passengers}
        min={Math.max(1, booked.seats)}
        max={MAX_CAR_PASSENGERS}
        onChange={(passengers) => setRides(form, set, { passengers })}
        error={problem('passengers', 'passengers')}
      />
      <FormHeading>{t('provider.rides.luggage')}</FormHeading>
      <CountField
        icon={icon(Luggage)}
        label={t('provider.rides.large')}
        value={rides.largeBags}
        min={booked.large}
        max={MAX_CAR_BAGS}
        onChange={(largeBags) => setRides(form, set, { largeBags })}
        error={problem('largeBags', 'large_bags')}
      />
      <CountField
        icon={icon(Backpack)}
        label={t('provider.rides.small')}
        value={rides.smallBags}
        min={booked.small}
        max={MAX_CAR_BAGS}
        onChange={(smallBags) => setRides(form, set, { smallBags })}
        error={problem('smallBags', 'small_bags')}
      />
      <AppText variant="strong" tone="text" style={styles.small}>
        {t('provider.rides.bagsTotal', { count: large + small, large, small })}
      </AppText>
      {rides.sharedRides && rides.passengers !== null && (
        <Card style={[styles.block, styles.top]}>
          <AppText variant="eyebrow" tone="highlight">
            {t('provider.rides.sharedTitle')}
          </AppText>
          <AppText tone="body">{t('provider.rides.sharedSeats')}</AppText>
          <AppText variant="strong" tone="text">
            {allowance.large + allowance.small === 0
              ? t('provider.rides.noBags')
              : t('provider.rides.allowance', allowance)}
          </AppText>
          <AppText variant="small" tone="muted">
            {t('provider.rides.allowanceNote', { count: rides.passengers })}
          </AppText>
        </Card>
      )}
    </>
  );
}

/** Step 6, Languages (design board 6): at least one. */
export function RideLanguagesFields({ form, set, error, lists, addOption, tried }: ListsProps & { tried: boolean }) {
  const { t } = useTranslation();
  const missing = form.languages.length === 0 && (tried || fieldProblem(error, 'languages') !== null);
  return (
    <ChipGroup
      label={t('provider.form.languages')}
      hint={t('provider.form.languagesHint')}
      list="language"
      lists={lists}
      values={form.languages}
      onChange={(v) => set('languages', v)}
      addOption={addOption}
      addLabel={t('provider.form.addOwn.language')}
      error={missing ? t('provider.rides.languagesNeeded') : fieldText(t, error, 'languages')}
    />
  );
}

/**
 * Step 7, Description (design board 7): the driver's own words. Petra City's contact boxes show here only when the
 * phone from the application is missing or refused (Q89: it is never shown to visitors).
 */
export function RideAboutFields({ form, set, error }: RidesProps) {
  const { t } = useTranslation();
  const contact =
    form.phone.trim() === '' || ['phone', 'whatsapp', 'website'].some((f) => fieldProblem(error, f) !== null);
  return (
    <>
      <TextField
        label={t('provider.rides.aboutLabel')}
        hint={t('provider.rides.aboutCount', { count: form.description.trim().length })}
        value={form.description}
        onChangeText={(v) => set('description', v)}
        multiline
        maxLength={4000}
        error={fieldText(t, error, 'description')}
      />
      <AppText variant="small" tone="muted">
        {t('provider.rides.aboutNote')}
      </AppText>
      {contact && (
        <>
          <FormHeading>{t('provider.rides.contactTitle')}</FormHeading>
          <ContactFields form={form} set={set} error={error} />
        </>
      )}
    </>
  );
}

/**
 * Step 8, Working hours (design board 8): each day on or off, from and to in 30-minute steps; the shared departures
 * when shared rides are offered (Stage H3, `departures`); then cancellation.
 */
export function WorkHoursFields({
  form,
  set,
  error,
  tried,
  departures = null,
}: RidesProps & { tried: boolean; departures?: ReactNode }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const week = form.week;
  const none = WORK_DAYS.every((day) => !week[day].open);
  const setDay = (day: WeekDay, open: boolean) => set('week', withDayOn(week, day, open));
  const move = (day: WeekDay, end: 'from' | 'to', by: 1 | -1) => set('week', withDayTime(week, day, end, by));
  return (
    <>
      <View style={styles.list}>
        {WORK_DAYS.map((day) => {
          const d = week[day];
          const name = t(`days.${day}`);
          return (
            <View key={day} style={[styles.dayCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Pressable
                onPress={() => setDay(day, !d.open)}
                accessibilityRole="switch"
                accessibilityLabel={name}
                accessibilityState={{ checked: d.open }}
                style={({ pressed }) => [styles.dayHead, pressed && styles.pressed]}
              >
                <View style={styles.grow}>
                  <AppText variant="strong" tone="text">
                    {name}
                  </AppText>
                  <AppText variant="small" tone={d.open ? 'highlight' : 'muted'}>
                    {d.open
                      ? t('provider.rides.hoursRange', { from: d.from, to: d.to })
                      : t('provider.rides.notWorking')}
                  </AppText>
                </View>
                <Switch
                  value={d.open}
                  onValueChange={(open) => setDay(day, open)}
                  accessible={false}
                  importantForAccessibility="no-hide-descendants"
                  trackColor={{ false: colors.border, true: colors.highlightFill }}
                  thumbColor={d.open ? colors.onHighlightFill : colors.text}
                  ios_backgroundColor={colors.border}
                />
              </Pressable>
              {d.open && (
                <View style={styles.dayTimes}>
                  {(['from', 'to'] as const).map((end) => {
                    const what = t(end === 'from' ? 'provider.rides.startsAt' : 'provider.rides.endsAt');
                    return (
                      <View key={end} style={styles.timeBox}>
                        <AppText variant="small" tone="muted">
                          {what}
                        </AppText>
                        <View style={styles.row}>
                          <StepButton
                            icon="minus"
                            label={t('provider.rides.earlier', { what, day: name })}
                            disabled={false}
                            onPress={() => move(day, end, -1)}
                          />
                          <AppText variant="strong" tone="text" style={styles.timeValue}>
                            {d[end]}
                          </AppText>
                          <StepButton
                            icon="plus"
                            label={t('provider.rides.later', { what, day: name })}
                            disabled={false}
                            onPress={() => move(day, end, 1)}
                          />
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          );
        })}
      </View>
      <Problem text={(tried && none) || fieldProblem(error, 'hours') ? t('provider.rides.daysNeeded') : null} />
      {departures}
      <View style={styles.top}>
        <CancellationFields form={form} set={set} error={error} hint={t('provider.rides.cancellationHint')} />
      </View>
    </>
  );
}

/** Step 9, Check and send (design board 9): each line says what is there or what is missing; orange ones stop it. */
export function RidesCheckList({ checks, onGo }: { checks: readonly RidesCheck[]; onGo: (check: RidesCheck) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.checks, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {checks.map((c, i) => {
        const bad = !c.ok && c.blocking;
        // Not there yet but not a stop (shared departures, design board 9): the same mark, the sending goes on.
        const warn = !c.ok;
        const text = t(`provider.rides.check.${c.key}`, c.values);
        return (
          <Pressable
            key={c.key + i}
            onPress={() => onGo(c)}
            accessibilityRole="button"
            accessibilityLabel={text}
            style={({ pressed }) => [
              styles.checkRow,
              i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
              pressed && { backgroundColor: colors.bg },
            ]}
          >
            {warn ? (
              <CircleAlert color={colors.attention} size={20} strokeWidth={2} />
            ) : (
              <CircleCheck color={colors.highlight} size={20} strokeWidth={2} />
            )}
            <AppText tone={bad ? 'text' : 'body'} style={styles.grow}>
              {text}
            </AppText>
            <ChevronRight color={colors.textMuted} size={18} strokeWidth={2} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  empty: { alignItems: 'center', paddingVertical: space['6'] },
  centred: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space['2'] },
  block: { gap: space['2'], marginBottom: space['4'] },
  top: { marginTop: space['4'] },
  small: { marginTop: space['2'] },
  center: { alignItems: 'center' },
  list: { gap: space['3'], marginBottom: space['3'] },
  form: { gap: space['3'] },
  field: { gap: space['2'], marginBottom: space['2'] },
  note: {
    flexDirection: 'row',
    gap: space['3'],
    alignItems: 'flex-start',
    padding: space['4'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  routeCard: { gap: space['2'], padding: space['4'], borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  editing: { borderWidth: 2 },
  time: { flexDirection: 'row', alignItems: 'center', gap: space['1'] },
  iconButton: { minWidth: touchTargetMin, minHeight: touchTargetMin, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  badge: {
    width: space['6'],
    height: space['6'],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingVertical: space['3'],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  setButton: {
    minHeight: touchTargetMin,
    minWidth: touchTargetMin + space['4'],
    paddingHorizontal: space['3'],
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepButton: {
    width: touchTargetMin,
    height: touchTargetMin,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // As wide as its longest words ("11 h 30 min"), so the + button never moves (H1 try-out, 2026-12-24).
  stepValue: { width: space['24'] + space['10'], textAlign: 'center' },
  countRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space['3'] },
  countIcon: { paddingTop: space['1'] },
  dayCard: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  dayHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    minHeight: touchTargetMin + space['3'],
    paddingHorizontal: space['4'],
    paddingVertical: space['2'],
  },
  // Starts and Ends side by side when they fit, else one under the other: their buttons never overlap and keep
  // their full 44 pt (H1 try-out, 2026-12-24, a 360 dp phone).
  dayTimes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space['4'],
    rowGap: space['3'],
    paddingHorizontal: space['4'],
    paddingBottom: space['3'],
  },
  timeBox: { flexGrow: 1, minWidth: touchTargetMin * 2 + space['2'] * 3 + space['12'], gap: space['1'] },
  timeValue: { minWidth: space['12'] + space['2'], textAlign: 'center' },
  checks: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    minHeight: touchTargetMin + space['3'],
    paddingHorizontal: space['4'],
    paddingVertical: space['3'],
  },
});
