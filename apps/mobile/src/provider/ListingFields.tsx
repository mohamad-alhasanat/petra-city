// The boxes of the provider's listing form in groups (B1, 2026-11-09), shared by Add a listing (one group per step)
// and Change a listing (all groups on one screen). They follow the provider's category (LISTING_RULES): a restaurant
// gives its price range in words, others one price in JOD with its unit; a restaurant or a place to stay needs its pin;
// an experience chooses its kind. The lists (kinds, units, what is included, languages) are Mohamad's (Q88). A bookable
// listing (C1: Things To Do and Tour Guides) also has its booking rules, with its pin as the meeting point, and up to 3
// versions, its children's ages and its cancellation rule (Stage F5): each version is written on its own screen. A
// transport listing's trip and vehicles have boxes of their own (TripFields.tsx, Stage F7); its pin stays optional.
import { useRouter } from 'expo-router';
import { ChevronRight, MapPin, Minus, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import {
  CANCELLATIONS,
  COMMISSION_PERCENT,
  LISTING_RULES,
  activityBooking,
  MAX_KINDS,
  MAX_VERSIONS,
  MAX_BOOK_UNTIL_HOURS,
  MEETING_POINT_MAX,
  formatJod,
  parseJod,
  priceCountOf,
  providerShareFils,
  radius,
  space,
  touchTargetMin,
} from '@petra-city/shared';
import type { OptionList, OptionLists, OptionView, ProviderCategory } from '@petra-city/shared';
import type { TFunction } from 'i18next';
import { fieldProblem } from '../account/api';
import { fieldText } from '../account/errors';
import { fontFamily, useTheme } from '../theme';
import { AppText, Card, typeScale } from '../ui';
import { Segmented } from '../ui/choices';
import { TextLink } from '../ui/detail';
import { ChoiceList, MultiChoiceList, Problem, TextField } from '../ui/form';
import { WeekEditor } from '../ui/week';
import { AddOwnOption, WaitingNote } from './AddOwnOption';
import { durationOf, newVersion, priceTyped, versionsAt, wholeNumber, withTime } from './draft';
import type { ListingDraft, SetDraft, VersionDraft, YesNo } from './draft';
import { VERSION_BOXES, versionField } from './versions';
import type { VersionBox } from './versions';

export interface FieldsProps {
  readonly form: ListingDraft;
  readonly set: SetDraft;
  readonly category: ProviderCategory;
  readonly lists: OptionLists;
  /** The API's refusal, if any: each box shows its own problem. */
  readonly error: unknown;
  /** Adds the provider's own option to a list (Part 4, Q143 A); without it, the lists take no new options. */
  readonly addOption?: (list: OptionList, words: string) => Promise<OptionView>;
}

/** A choice list's options as chips or rows, with the provider's own waiting for review (Part 4). */
export const choices = (lists: OptionLists, list: OptionList) =>
  (lists[list] ?? []).map((o) => ({ value: o.value, label: o.label, waiting: o.waiting }));

/** The chosen options of a list that are the provider's own, waiting for Petra City's review (Part 4). */
export const waitingLabels = (lists: OptionLists, list: OptionList, chosen: readonly (string | null)[]) =>
  (lists[list] ?? []).filter((o) => o.waiting && chosen.includes(o.value)).map((o) => o.label);

/** The name of each box, for "Check above" and the checklist before sending. */
export function fieldLabels(t: TFunction, category: ProviderCategory): Record<string, string> {
  const rule = LISTING_RULES[category];
  const pin = activityBooking(rule)
    ? t('provider.form.meetingPin')
    : rule.locationRequired
      ? t('provider.form.pin')
      : t('provider.form.pinOptional');
  return {
    name: t('provider.form.name'),
    kind: category === 'experience' ? t('provider.form.kind') : t('provider.form.type'),
    photos: t('provider.photos.title'),
    description: t('provider.form.description'),
    included: t('provider.form.included'),
    not_included: t('provider.form.notIncluded'),
    languages: t('provider.form.languages'),
    wheelchair: t('provider.form.wheelchair'),
    stroller: t('provider.form.stroller'),
    duration_min: t('provider.form.duration'),
    lng: pin,
    lat: pin,
    price_info: t('provider.form.priceRange'),
    price_fils: t('provider.form.price'),
    price_unit: t('provider.form.unit'),
    hours: t('provider.form.hours'),
    phone: t('apply.phone'),
    whatsapp: t('apply.whatsapp'),
    website: t('provider.form.website'),
    booking_timing: t('provider.form.booking.timing'),
    start_times: t('provider.form.booking.startTimes'),
    book_until_hours: t('provider.form.booking.until'),
    max_guests: t('provider.form.booking.guests'),
    places: t('provider.form.booking.places'),
    instant_confirm: t('provider.form.booking.confirming'),
    meeting_point: t('provider.form.booking.meetingWords'),
    tour: t('provider.tour.title'),
    experience: t('provider.experience.title'),
    version_name: t('provider.versions.name'),
    child_price_fils: t('provider.versions.childPrice'),
    group_size: t('provider.versions.groupSize'),
    versions: t('provider.versions.title'),
    child_age_from: t('provider.versions.ages'),
    child_age_to: t('provider.versions.ages'),
    cancellation: t('provider.versions.cancellation'),
    // A transport listing's trip and pickup times (Stage F7).
    ...(rule.questions === 'transport'
      ? { booking_timing: t('provider.trip.pickupTiming'), start_times: t('provider.trip.pickupTimes') }
      : {}),
    transport: t('provider.trip.title'),
    'transport.service': t('provider.trip.service'),
    'transport.from': t('provider.trip.from'),
    'transport.to': t('provider.trip.to'),
    'transport.both_ways': t('provider.trip.bothWays'),
    'transport.area': t('provider.trip.area'),
    'transport.drive_min': t('provider.trip.drive'),
    'transport.min_hours': t('provider.trip.minHours'),
    'transport.day_hours': t('provider.trip.dayHours'),
    'transport.vehicles': t('provider.trip.vehicles'),
    // The provider's phone for visitors, needed before a bookable listing is sent (C4, Q263).
    visitor_phone: t('visitorPhone.title'),
    // A place to stay's answers and room types (Stage F8).
    stay: t('provider.stay.title'),
    'stay.check_in_from': t('provider.stay.checkInFrom'),
    'stay.check_in_until': t('provider.stay.checkInUntil'),
    'stay.check_out_until': t('provider.stay.checkOutUntil'),
    'stay.facilities': t('provider.stay.facilities'),
    'stay.children': t('provider.stay.children'),
    'stay.children_from_age': t('provider.stay.childrenFromAge'),
    'stay.pets': t('provider.stay.pets'),
    'stay.smoking': t('provider.stay.smoking'),
    'stay.parties': t('provider.stay.parties'),
    'stay.quiet_from': t('provider.stay.quiet'),
    'stay.quiet_until': t('provider.stay.quiet'),
    'stay.rooms': t('provider.stay.rooms'),
    // A restaurant's answers and menu (Stage F10).
    restaurant: t('provider.restaurant.title'),
    'restaurant.meals': t('provider.restaurant.meals'),
    'restaurant.price_level': t('provider.restaurant.priceLevel'),
    'restaurant.features': t('provider.restaurant.features'),
    'restaurant.dietary': t('provider.restaurant.dietary'),
    'restaurant.alcohol': t('provider.restaurant.alcohol'),
    'restaurant.reservations': t('provider.restaurant.reservations'),
    'restaurant.menu_tax': t('provider.menu.tax'),
    'restaurant.menu': t('provider.menu.title'),
  };
}

/**
 * A field's name for the checklist before sending: a tour's or a Things To Do listing's stop by its number (Stages F3,
 * F4), else its box's name.
 */
export function fieldName(t: TFunction, labels: Readonly<Record<string, string>>, field: string): string {
  const stop = /^(?:tour|experience)\.stops\.(\d+)/.exec(field);
  if (stop) return t('provider.tour.stopTitle', { n: Number(stop[1]) + 1 });
  // A second or third version (Stage F5): "Version 2".
  const version = /^versions\.(\d+)/.exec(field);
  if (version) return t('provider.versions.number', { n: Number(version[1]) + 2 });
  // A transport listing's vehicle (Stage F7): "Vehicle 2".
  const vehicle = /^transport\.vehicles\.(\d+)/.exec(field);
  if (vehicle) return t('provider.trip.vehicleNumber', { n: Number(vehicle[1]) + 1 });
  // A place to stay's room type (Stage F8): "Room type 2".
  const room = /^stay\.rooms\.(\d+)/.exec(field);
  if (room) return t('provider.stay.roomNumber', { n: Number(room[1]) + 1 });
  // A restaurant's menu section (Stage F10): "Menu, section 2".
  const section = /^restaurant\.menu\.(\d+)/.exec(field);
  if (section) return t('provider.menu.sectionLabel', { n: Number(section[1]) + 1 });
  return labels[field] ?? labels[field.split('.')[0] ?? ''] ?? field;
}

/** The fields that have a box of their own (anything else is named above the button). */
export const BOXED_FIELDS = [
  'name',
  'kind',
  'photos',
  'description',
  'included',
  'not_included',
  'languages',
  'wheelchair',
  'stroller',
  'duration_min',
  'lng',
  'lat',
  'price_info',
  'price_fils',
  'price_unit',
  'phone',
  'whatsapp',
  'website',
  'booking_timing',
  'start_times',
  'book_until_hours',
  'max_guests',
  'places',
  'instant_confirm',
  'meeting_point',
  // A tour's or a Things To Do listing's answers (Stages F3, F4): each in its own box of their step.
  'tour.',
  'experience.',
  // Versions, children's ages and cancellation (Stage F5): a version's problems show on its card.
  'version_name',
  'child_price_fils',
  'group_size',
  'versions.',
  'child_age_from',
  'child_age_to',
  'cancellation',
  // A transport listing's trip and vehicles (Stage F7): each in its own box, a vehicle's on its card.
  'transport.',
  // A place to stay's answers and room types (Stage F8): each in its own box, a room type's on its card.
  'stay.',
];

/** Step 1: the name, and the kind or type when the category has a list. */
export function BasicsFields({ form, set, category, lists, error, addOption }: FieldsProps) {
  const { t } = useTranslation();
  const rule = LISTING_RULES[category];
  const kindList = rule.kindList;
  const kinds = kindList ? choices(lists, kindList) : [];
  // A restaurant, a place to stay or a transport: up to 3 types, as chips (Part 5, Q144 B).
  const several = rule.manyKinds && kindList !== null;
  return (
    <>
      <TextField
        label={t('provider.form.name')}
        hint={t('provider.form.nameHint')}
        value={form.name}
        onChangeText={(v) => set('name', v)}
        maxLength={200}
        error={fieldText(t, error, 'name')}
      />
      {several && kindList && (kinds.length > 0 || addOption) && (
        <>
          <MultiChoiceList
            label={t('provider.form.types')}
            hint={t('provider.form.typesHint', { count: MAX_KINDS })}
            options={kinds}
            values={form.kinds}
            onChange={(v) => set('kinds', v)}
            max={MAX_KINDS}
            maxText={t('provider.form.typesMax', { count: MAX_KINDS })}
            ordered
            error={fieldText(t, error, 'kinds') ?? fieldText(t, error, 'kind')}
            footer={
              addOption &&
              form.kinds.length < MAX_KINDS && (
                <AddOwnOption
                  shape="chip"
                  fieldLabel={t('provider.form.addOwn.type')}
                  onAdd={async (words) => {
                    const option = await addOption(kindList, words);
                    if (!form.kinds.includes(option.value)) set('kinds', [...form.kinds, option.value]);
                  }}
                />
              )
            }
          />
          <WaitingNote labels={waitingLabels(lists, kindList, form.kinds)} />
        </>
      )}
      {!several && kindList && (kinds.length > 0 || addOption) && (
        <>
          <ChoiceList
            label={category === 'experience' ? t('provider.form.kind') : t('provider.form.type')}
            options={kinds}
            value={form.kind}
            onChange={(v) => set('kind', v)}
            error={fieldText(t, error, 'kind')}
            footer={
              addOption && (
                <AddOwnOption
                  shape="row"
                  fieldLabel={
                    category === 'experience' ? t('provider.form.addOwn.kind') : t('provider.form.addOwn.type')
                  }
                  onAdd={async (words) => set('kind', (await addOption(kindList, words)).value)}
                />
              )
            }
          />
          <WaitingNote labels={waitingLabels(lists, kindList, [form.kind])} />
        </>
      )}
    </>
  );
}

/** The description, with how long it is so far (Q94: 120 characters for Good, 300 for Excellent). */
export function DescriptionField({ form, set, error }: Pick<FieldsProps, 'form' | 'set' | 'error'>) {
  const { t } = useTranslation();
  return (
    <TextField
      label={t('provider.form.description')}
      hint={`${t('provider.form.descriptionHint')} ${t('provider.form.characters', { count: form.description.trim().length })}`}
      value={form.description}
      onChangeText={(v) => set('description', v)}
      multiline
      maxLength={4000}
      error={fieldText(t, error, 'description')}
    />
  );
}

/** What is included and not, the languages, who can join, and how long (Q96). */
export function DetailsFields({ form, set, category, lists, error, addOption }: FieldsProps) {
  const { t } = useTranslation();
  const items = choices(lists, 'included_item');
  /** "Add your own" at the end of a list of several (Part 4): the new option is chosen at once. */
  const addOwn = (list: OptionList, label: string, chosen: readonly string[], choose: (values: string[]) => void) =>
    addOption && (
      <AddOwnOption
        shape="chip"
        fieldLabel={label}
        onAdd={async (words) => {
          const option = await addOption(list, words);
          if (!chosen.includes(option.value)) choose([...chosen, option.value]);
        }}
      />
    );
  const yesNo: { key: YesNo; label: string }[] = [
    { key: 'yes', label: t('provider.form.yes') },
    { key: 'no', label: t('provider.form.no') },
    { key: 'unsaid', label: t('provider.form.unsaid') },
  ];
  const minutes = durationOf(form);
  // A place to stay doesn't ask what is included (Q229): its facilities, room features and breakfast say it; nor does a
  // restaurant (Stage F10): its features and menu say it. What was saved stays, sent back unchanged.
  const asksIncluded = category !== 'accommodation' && category !== 'restaurant';
  return (
    <>
      {asksIncluded && (
        <>
          <MultiChoiceList
            label={t('provider.form.included')}
            hint={t('provider.form.includedHint')}
            options={items}
            values={form.included}
            onChange={(v) => set('included', v)}
            empty={t('provider.form.listEmpty')}
            error={fieldText(t, error, 'included')}
            footer={addOwn('included_item', t('provider.form.addOwn.item'), form.included, (v) => set('included', v))}
          />
          <WaitingNote labels={waitingLabels(lists, 'included_item', form.included)} />
          <MultiChoiceList
            label={t('provider.form.notIncluded')}
            hint={t('provider.form.notIncludedHint')}
            options={items.filter((o) => !form.included.includes(o.value))}
            values={form.notIncluded}
            onChange={(v) => set('notIncluded', v)}
            empty={items.length === 0 ? t('provider.form.listEmpty') : t('provider.form.allIncluded')}
            error={fieldText(t, error, 'not_included')}
            footer={addOwn('included_item', t('provider.form.addOwn.item'), form.notIncluded, (v) =>
              set('notIncluded', v),
            )}
          />
          <WaitingNote labels={waitingLabels(lists, 'included_item', form.notIncluded)} />
        </>
      )}
      <MultiChoiceList
        label={t('provider.form.languages')}
        hint={t('provider.form.languagesHint')}
        options={choices(lists, 'language')}
        values={form.languages}
        onChange={(v) => set('languages', v)}
        empty={t('provider.form.listEmpty')}
        error={fieldText(t, error, 'languages')}
        footer={addOwn('language', t('provider.form.addOwn.language'), form.languages, (v) => set('languages', v))}
      />
      <WaitingNote labels={waitingLabels(lists, 'language', form.languages)} />
      <AppText variant="strong" tone="text">
        {t(category === 'accommodation' ? 'provider.form.accessStay' : 'provider.form.whoCanJoin')}
      </AppText>
      {(['wheelchair', 'stroller'] as const).map((key) => (
        <View key={key} style={styles.yesNo}>
          <AppText tone="body">{t(`provider.form.${key}`)}</AppText>
          <Segmented
            label={t(`provider.form.${key}`)}
            items={yesNo}
            selected={form[key]}
            onSelect={(v) => set(key, v)}
          />
          <Problem text={fieldText(t, error, key)} />
        </View>
      ))}
      {/* A bookable listing's length is each version's (Stage F5), asked in Price and booking. */}
      {LISTING_RULES[category].duration && !LISTING_RULES[category].bookable && (
        <TextField
          label={t('provider.form.duration')}
          hint={t('provider.form.durationHint')}
          value={form.duration}
          onChangeText={(v) => set('duration', v)}
          keyboardType="number-pad"
          maxLength={5}
          error={
            form.duration.trim() !== '' && minutes === null
              ? t('accountErrors.fields.number_invalid')
              : fieldProblem(error, 'duration_min') === 'number_required'
                ? t('provider.versions.lengthNeeded')
                : fieldText(t, error, 'duration_min')
          }
        />
      )}
    </>
  );
}

/** The pin on the map (needed for a restaurant or a place to stay). */
export function LocationCard({ form, set, category, error }: Omit<FieldsProps, 'lists'>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const rule = LISTING_RULES[category];
  const meeting = activityBooking(rule);
  const required = rule.locationRequired || meeting;
  return (
    <Card style={styles.block}>
      <View style={styles.row}>
        <MapPin color={colors.highlight} size={22} strokeWidth={2} />
        <AppText variant="strong" tone="text" style={styles.grow}>
          {meeting ? t('provider.form.meetingPin') : required ? t('provider.form.pin') : t('provider.form.pinOptional')}
        </AppText>
      </View>
      <AppText tone="muted" style={styles.small}>
        {form.pin ? t('provider.form.pinSet') : t('provider.form.pinNone')}
      </AppText>
      <View style={styles.pinActions}>
        <TextLink
          label={form.pin ? t('provider.form.pinChange') : t('provider.form.pinChoose')}
          onPress={() =>
            router.push({
              pathname: '/provider/pin',
              params: form.pin ? { lng: String(form.pin[0]), lat: String(form.pin[1]) } : {},
            })
          }
        />
        {form.pin && !required && <TextLink label={t('provider.form.pinRemove')} onPress={() => set('pin', null)} />}
      </View>
      <Problem text={fieldText(t, error, 'lng') ?? fieldText(t, error, 'lat')} />
    </Card>
  );
}

/**
 * The price: one price in JOD with its unit and what the provider is paid when a visitor books (the listed price less
 * Petra City's commission, Provider Agreement §4), or a restaurant's price range in words (Q83).
 */
export function PriceFields({ form, set, category, lists, error }: FieldsProps) {
  const { t } = useTranslation();
  if (LISTING_RULES[category].priceInWords) {
    return (
      <TextField
        label={t('provider.form.priceRange')}
        hint={t('provider.form.priceRangeHint')}
        value={form.priceInfo}
        onChangeText={(v) => set('priceInfo', v)}
        maxLength={200}
        error={fieldText(t, error, 'price_info')}
      />
    );
  }
  const fils = parseJod(form.price);
  return (
    <>
      <TextField
        label={t('provider.form.price')}
        hint={t('provider.form.priceHint')}
        value={form.price}
        onChangeText={(v) => set('price', v)}
        keyboardType="decimal-pad"
        error={!priceTyped(form) ? t('accountErrors.fields.number_invalid') : fieldText(t, error, 'price_fils')}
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
      <ChoiceList
        label={t('provider.form.unit')}
        options={choices(lists, 'price_unit')}
        value={form.unit}
        onChange={(v) => set('unit', v)}
        error={fieldText(t, error, 'price_unit')}
      />
    </>
  );
}

/** The opening hours: a simple week and a note (Q85). */
export function HoursFields({ form, set, problem }: Pick<FieldsProps, 'form' | 'set'> & { problem: string | null }) {
  return (
    <WeekEditor
      on={form.hoursOn}
      onToggle={(v) => set('hoursOn', v)}
      week={form.week}
      onChange={(v) => set('week', v)}
      note={form.hoursNote}
      onNote={(v) => set('hoursNote', v)}
      problem={problem}
    />
  );
}

/** A whole number with a minus and a plus button (44 pt each); it can also be typed. */
export function NumberStepper({
  label,
  hint,
  value,
  onChange,
  min,
  max,
  suffix,
  error,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  min: number;
  max: number;
  suffix?: string;
  error?: string | null;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const n = wholeNumber(value);
  const step = (by: number) => onChange(String(n === null ? min : Math.min(max, Math.max(min, n + by))));
  const button = (by: number) => {
    const disabled = n !== null && (by < 0 ? n <= min : n >= max);
    const Icon = by < 0 ? Minus : Plus;
    return (
      <Pressable
        onPress={() => step(by)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={t(by < 0 ? 'provider.form.booking.fewer' : 'provider.form.booking.more', { label })}
        accessibilityState={{ disabled }}
        style={({ pressed }) => [
          styles.stepButton,
          { borderColor: colors.border, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
        ]}
      >
        <Icon color={colors.text} size={18} strokeWidth={2} />
      </Pressable>
    );
  };
  return (
    <View style={styles.field}>
      <AppText variant="strong" tone="text">
        {label}
      </AppText>
      {hint ? (
        <AppText variant="small" tone="muted">
          {hint}
        </AppText>
      ) : null}
      <View style={styles.row}>
        {button(-1)}
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChange}
          keyboardType="number-pad"
          maxLength={3}
          style={[
            typeScale.title,
            styles.number,
            {
              color: colors.text,
              borderColor: error ? colors.attention : colors.border,
              fontFamily: fontFamily.display,
            },
          ]}
        />
        {button(1)}
        {suffix ? (
          <AppText tone="body" style={styles.suffix}>
            {suffix}
          </AppText>
        ) : null}
      </View>
      <Problem text={error} />
    </View>
  );
}

/**
 * The start times: each one removable, and a box to add another (typed like 18:30). A version's (Stage F5), or a
 * transport listing's pickup times (Stage F7, its own words).
 */
export function StartTimes({
  times: startTimes,
  onChange,
  error,
  label,
  hint,
  addLabel,
}: {
  times: readonly string[];
  onChange: (times: string[]) => void;
  error?: string | null;
  label?: string;
  hint?: string;
  addLabel?: string;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [typed, setTyped] = useState('');
  const [wrong, setWrong] = useState(false);
  const add = () => {
    const times = withTime(startTimes, typed);
    setWrong(times === null);
    if (times) {
      onChange(times);
      setTyped('');
    }
  };
  return (
    <View style={styles.field}>
      <AppText variant="strong" tone="text">
        {label ?? t('provider.form.booking.startTimes')}
      </AppText>
      <AppText variant="small" tone="muted">
        {hint ?? t('provider.form.booking.startTimesHint')}
      </AppText>
      {startTimes.length > 0 && (
        <View style={styles.chips}>
          {startTimes.map((time) => (
            <Pressable
              key={time}
              onPress={() => onChange(startTimes.filter((x) => x !== time))}
              accessibilityRole="button"
              accessibilityLabel={t('provider.form.booking.removeTime', { time })}
              style={({ pressed }) => [
                styles.chip,
                { borderColor: colors.highlight, backgroundColor: colors.surface },
                pressed && styles.pressed,
              ]}
            >
              <AppText variant="strong" tone="text">
                {time}
              </AppText>
              <X color={colors.textMuted} size={16} strokeWidth={2} />
            </Pressable>
          ))}
        </View>
      )}
      <View style={styles.addRow}>
        <View style={styles.grow}>
          <TextField
            label={addLabel ?? t('provider.form.booking.addTime')}
            hint={t('provider.form.booking.timeHint')}
            value={typed}
            onChangeText={(v) => {
              setTyped(v);
              setWrong(false);
            }}
            onSubmitEditing={add}
            placeholder="18:30"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            error={wrong ? t('accountErrors.fields.time_invalid') : null}
          />
        </View>
        <Pressable
          onPress={add}
          disabled={typed.trim() === ''}
          accessibilityRole="button"
          accessibilityLabel={addLabel ?? t('provider.form.booking.addTime')}
          style={({ pressed }) => [
            styles.addButton,
            { borderColor: colors.highlight, opacity: typed.trim() === '' ? 0.5 : pressed ? 0.7 : 1 },
          ]}
        >
          <AppText variant="strong" tone="highlight">
            {t('provider.form.booking.add')}
          </AppText>
        </Pressable>
      </View>
      <Problem text={error} />
    </View>
  );
}

/**
 * How visitors book a bookable listing (C1, Q108; the canvas's "Add a listing · 4 Price and booking"): when they can
 * come, how late they can book, who confirms (Q106), and where to meet (the pin and a line of words). Each version has
 * its own start times, places and most per booking (Stage F5).
 */
export function BookingFields({ form, set, category, error }: Omit<FieldsProps, 'lists'>) {
  const { t } = useTranslation();
  const timings = (['start_times', 'opening_hours'] as const).map((value) => ({
    value,
    label: t(`provider.form.booking.timings.${value}`),
  }));
  const confirm = form.instantConfirm ? 'instant' : 'provider';
  return (
    <>
      <ChoiceList
        label={t('provider.form.booking.timing')}
        options={timings}
        value={form.timing}
        onChange={(v) => set('timing', v)}
        error={fieldText(t, error, 'booking_timing')}
      />
      {form.timing === 'start_times' && (
        <AppText variant="small" tone="muted" style={styles.confirmHint}>
          {t('provider.versions.timesInVersions')}
        </AppText>
      )}
      {form.timing === 'opening_hours' && (
        <View style={styles.field}>
          <AppText tone="muted">{t('provider.form.booking.hoursHint')}</AppText>
          <Problem text={fieldText(t, error, 'hours')} />
        </View>
      )}
      <NumberStepper
        label={t('provider.form.booking.until')}
        value={form.bookUntil}
        onChange={(v) => set('bookUntil', v)}
        min={0}
        max={MAX_BOOK_UNTIL_HOURS}
        suffix={t('provider.form.booking.untilSuffix')}
        error={
          form.bookUntil.trim() !== '' && wholeNumber(form.bookUntil) === null
            ? t('accountErrors.fields.number_invalid')
            : fieldText(t, error, 'book_until_hours')
        }
      />
      <ChoiceList
        label={t('provider.form.booking.confirming')}
        options={(['provider', 'instant'] as const).map((value) => ({
          value,
          label: t(`provider.form.booking.confirm.${value}`),
        }))}
        value={confirm}
        onChange={(v) => set('instantConfirm', v === 'instant')}
        error={fieldText(t, error, 'instant_confirm')}
      />
      <AppText variant="small" tone="muted" style={styles.confirmHint}>
        {t(`provider.form.booking.confirmHint.${confirm}`)}
      </AppText>
      <LocationCard form={form} set={set} category={category} error={error} />
      <TextField
        label={t('provider.form.booking.meetingWords')}
        hint={t('provider.form.booking.meetingHint')}
        value={form.meetingPoint}
        onChangeText={(v) => set('meetingPoint', v)}
        maxLength={MEETING_POINT_MAX}
        error={fieldText(t, error, 'meeting_point')}
      />
    </>
  );
}

/** "3 h", "1 h 30 min", "45 min". */
function lengthWords(t: TFunction, text: string): string | null {
  const minutes = wholeNumber(text);
  if (minutes === null || minutes <= 0) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return t('pages.minutes', { m });
  return m === 0 ? t('pages.hours', { h }) : t('pages.hoursMinutes', { h, m });
}

/** A version's card lines (canvas screen 1): its name and length; its price; its times and places. */
function versionLines(t: TFunction, lists: OptionLists, v: VersionDraft, index: number, anyTime: boolean) {
  const unit = v.unit ? (lists.price_unit?.find((o) => o.value === v.unit)?.label ?? v.unit) : null;
  const count = priceCountOf(v.unit);
  const length = lengthWords(t, v.duration);
  const name = v.name.trim() || t('provider.versions.number', { n: index + 1 });
  const fils = parseJod(v.price);
  const price =
    fils === null
      ? t('provider.versions.noPrice')
      : [
          unit
            ? t('provider.versions.priceIn', { price: formatJod(fils), unit: unit.toLowerCase() })
            : t('provider.versions.priceOnly', { price: formatJod(fils) }),
          count === 'person' && parseJod(v.childPrice) !== null
            ? t('provider.versions.childLine', { price: formatJod(parseJod(v.childPrice) ?? 0) })
            : null,
          count === 'group' && wholeNumber(v.groupSize) !== null
            ? t('provider.versions.groupLine', { count: wholeNumber(v.groupSize) ?? 0 })
            : null,
        ]
          .filter(Boolean)
          .join(' · ');
  const places = wholeNumber(v.places);
  const most = wholeNumber(v.maxGuests);
  const when = anyTime ? t('provider.versions.anyTime') : v.startTimes.join(', ') || t('provider.versions.noTimes');
  const room =
    places === null
      ? null
      : count === 'group'
        ? t('provider.versions.groupsAt', { count: places })
        : most === null
          ? t('provider.versions.placesAt', { count: places })
          : t('provider.versions.placesMost', { count: places, most });
  return { title: length ? `${name} · ${length}` : name, price, times: [when, room].filter(Boolean).join(' · ') };
}

/**
 * A bookable listing's versions (Stage F5, Q163, Q194; canvas screen 1): a card for each, opening its own screen, and
 * "Add a version" up to 3. A listing with one version looks as it does today: visitors see no versions.
 */
export function VersionsFields({ form, category, lists, error }: Omit<FieldsProps, 'set'>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  if (!activityBooking(LISTING_RULES[category])) return null;
  const all = versionsAt(form);
  const anyTime = form.timing === 'opening_hours';
  // Per night cannot be booked yet (Q195): not offered for a version, unless it already has it.
  const unitsFor = (v: VersionDraft) =>
    (lists.price_unit ?? [])
      .filter((o) => priceCountOf(o.value) !== 'night' || o.value === v.unit)
      .map((o) => ({ value: o.value, label: o.label }));
  /** Each box's problem from the last send, for its screen. */
  const problemsOf = (index: number) =>
    Object.fromEntries(
      (Object.keys(VERSION_BOXES) as VersionBox[]).flatMap((box) => {
        // Q292 (Stage G1): how long it takes is needed, so trip plans never overlap the next stop.
        const text =
          box === 'duration' && fieldProblem(error, versionField(index, box)) === 'number_required'
            ? t('provider.versions.lengthNeeded')
            : fieldText(t, error, versionField(index, box));
        return text ? [[box, text]] : [];
      }),
    );
  const open = (index: number, version: VersionDraft, fresh = false) =>
    router.push({
      pathname: '/provider/version',
      params: {
        index: String(index),
        fresh: fresh ? '1' : '0',
        several: all.length + (fresh ? 1 : 0) > 1 ? '1' : '0',
        timing: form.timing ?? '',
        version: JSON.stringify(version),
        units: JSON.stringify(unitsFor(version)),
        problems: JSON.stringify(problemsOf(index)),
      },
    });
  return (
    <View style={styles.field}>
      <AppText variant="small" tone="muted">
        {t('provider.versions.hint', { max: MAX_VERSIONS })}
      </AppText>
      {all.map((v, i) => {
        const lines = versionLines(t, lists, v, i, anyTime);
        const problem = Object.keys(problemsOf(i)).length > 0;
        return (
          <Pressable
            key={v.id || 'first'}
            onPress={() => open(i, v)}
            accessibilityRole="button"
            accessibilityLabel={`${t('provider.versions.number', { n: i + 1 })}: ${lines.title}. ${lines.price}`}
            accessibilityHint={t('provider.versions.openHint')}
            style={({ pressed }) => [
              styles.version,
              { borderColor: problem ? colors.attention : colors.border, backgroundColor: colors.surface },
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.versionNumber, { borderColor: colors.highlight }]}>
              <AppText variant="strong" tone="highlight">
                {String(i + 1)}
              </AppText>
            </View>
            <View style={styles.grow}>
              <AppText variant="strong" tone="text">
                {lines.title}
              </AppText>
              <AppText variant="small" tone="body">
                {lines.price}
              </AppText>
              {lines.times ? (
                <AppText variant="small" tone="muted">
                  {lines.times}
                </AppText>
              ) : null}
              {problem && <Problem text={t('provider.versions.toFix')} />}
            </View>
            <ChevronRight color={colors.textMuted} size={20} strokeWidth={2} />
          </Pressable>
        );
      })}
      {all.length < MAX_VERSIONS ? (
        <TextLink label={t('provider.versions.add')} onPress={() => open(all.length, newVersion(form), true)} />
      ) : (
        <AppText variant="small" tone="muted">
          {t('provider.versions.full', { max: MAX_VERSIONS })}
        </AppText>
      )}
      <Problem text={fieldText(t, error, 'versions')} />
    </View>
  );
}

/** The children's ages a child price is for (Stage F5, Q157): set once for the listing. */
export function ChildAgesFields({ form, set, error }: Pick<FieldsProps, 'form' | 'set' | 'error'>) {
  const { t } = useTranslation();
  const from = wholeNumber(form.childAgeFrom);
  const to = wholeNumber(form.childAgeTo);
  const number = (text: string, field: string) =>
    text.trim() !== '' && wholeNumber(text) === null
      ? t('accountErrors.fields.number_invalid')
      : fieldText(t, error, field);
  return (
    <View style={styles.field}>
      <AppText variant="small" tone="muted">
        {t('provider.versions.agesHint')}
      </AppText>
      <View style={styles.ages}>
        <View style={styles.grow}>
          <TextField
            label={t('provider.versions.ageFrom')}
            value={form.childAgeFrom}
            onChangeText={(v) => set('childAgeFrom', v)}
            keyboardType="number-pad"
            maxLength={2}
            error={number(form.childAgeFrom, 'child_age_from')}
          />
        </View>
        <View style={styles.grow}>
          <TextField
            label={t('provider.versions.ageTo')}
            value={form.childAgeTo}
            onChangeText={(v) => set('childAgeTo', v)}
            keyboardType="number-pad"
            maxLength={2}
            error={number(form.childAgeTo, 'child_age_to')}
          />
        </View>
      </View>
      {from !== null && to !== null && from <= to && (
        <AppText variant="small" tone="body">
          {t('provider.versions.agesLine', { from, adult: to + 1 })}
        </AppText>
      )}
    </View>
  );
}

/**
 * Free cancellation until 24 hours before, or non-refundable (Stage F5, Q156): for every version of the listing, or
 * every vehicle of a trip (Stage F7, its own words).
 */
export function CancellationFields({
  form,
  set,
  error,
  hint,
}: Pick<FieldsProps, 'form' | 'set' | 'error'> & { hint?: string }) {
  const { t } = useTranslation();
  return (
    <>
      <ChoiceList
        label={t('provider.versions.cancellation')}
        hint={hint ?? t('provider.versions.cancellationHint')}
        options={CANCELLATIONS.map((value) => ({ value, label: t(`provider.versions.rule.${value}`) }))}
        value={(CANCELLATIONS as readonly string[]).includes(form.cancellation) ? form.cancellation : 'free_24h'}
        onChange={(v) => set('cancellation', v)}
        error={fieldText(t, error, 'cancellation')}
      />
      <AppText variant="small" tone="muted" style={styles.confirmHint}>
        {t(`provider.versions.ruleHint.${form.cancellation}`)}
      </AppText>
    </>
  );
}

/** How Petra City reaches the provider: never shown to visitors (Q89). */
export function ContactFields({ form, set, error }: Pick<FieldsProps, 'form' | 'set' | 'error'>) {
  const { t } = useTranslation();
  return (
    <>
      <TextField
        label={t('apply.phone')}
        hint={t('provider.form.phoneHint')}
        value={form.phone}
        onChangeText={(v) => set('phone', v)}
        keyboardType="phone-pad"
        autoComplete="tel"
        error={fieldText(t, error, 'phone')}
      />
      <TextField
        label={t('apply.whatsapp')}
        hint={t('provider.form.whatsappHint')}
        value={form.whatsapp}
        onChangeText={(v) => set('whatsapp', v)}
        keyboardType="phone-pad"
        error={fieldText(t, error, 'whatsapp')}
      />
      <TextField
        label={t('provider.form.website')}
        value={form.website}
        onChangeText={(v) => set('website', v)}
        placeholder="https://"
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        error={fieldText(t, error, 'website')}
      />
    </>
  );
}

/** A group's heading inside a long form. */
export function FormHeading({ children }: { children: string }) {
  return (
    <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
      {children}
    </AppText>
  );
}

const styles = StyleSheet.create({
  block: { marginBottom: space['5'], gap: space['1'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  grow: { flex: 1 },
  small: { marginTop: space['1'] },
  yesNo: { gap: space['2'], marginTop: space['3'], marginBottom: space['2'] },
  heading: { marginTop: space['4'], marginBottom: space['3'] },
  pinActions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space['5'] },
  field: { gap: space['2'], marginBottom: space['5'] },
  stepButton: {
    width: touchTargetMin,
    height: touchTargetMin,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  number: {
    minWidth: touchTargetMin + space['4'],
    minHeight: touchTargetMin,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    textAlign: 'center',
    paddingHorizontal: space['2'],
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2'] },
  chip: {
    minHeight: touchTargetMin,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    borderWidth: 1,
  },
  addRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space['3'] },
  addButton: {
    minHeight: touchTargetMin,
    minWidth: touchTargetMin + space['5'],
    marginBottom: space['5'],
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmHint: { marginTop: -space['3'], marginBottom: space['5'] },
  version: {
    minHeight: touchTargetMin,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    padding: space['4'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  versionNumber: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ages: { flexDirection: 'row', gap: space['3'] },
  suffix: { flexShrink: 1 },
  pressed: { opacity: 0.85 },
});
