// The boxes of the provider's listing form in groups (B1, 2026-11-09), shared by Add a listing (one group per step)
// and Change a listing (all groups on one screen). They follow the provider's category (LISTING_RULES): a restaurant
// gives its price range in words, others one price in JOD with its unit; a restaurant or a place to stay needs its pin;
// an experience chooses its kind. The lists (kinds, units, what is included, languages) are Mohamad's (Q88). A bookable
// listing (C1: Things To Do and Tour Guides) also has its booking rules, with its pin as the meeting point.
import { useRouter } from 'expo-router';
import { MapPin, Minus, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import {
  COMMISSION_PERCENT,
  LISTING_RULES,
  MAX_KINDS,
  MAX_BOOK_UNTIL_HOURS,
  MAX_GUESTS,
  MAX_PLACES,
  MEETING_POINT_MAX,
  formatJod,
  parseJod,
  providerShareFils,
  radius,
  space,
  touchTargetMin,
} from '@petra-city/shared';
import type { OptionList, OptionLists, OptionView, ProviderCategory } from '@petra-city/shared';
import type { TFunction } from 'i18next';
import { fieldText } from '../account/errors';
import { fontFamily, useTheme } from '../theme';
import { AppText, Card, typeScale } from '../ui';
import { Segmented } from '../ui/choices';
import { TextLink } from '../ui/detail';
import { ChoiceList, MultiChoiceList, Problem, TextField } from '../ui/form';
import { WeekEditor } from '../ui/week';
import { AddOwnOption, WaitingNote } from './AddOwnOption';
import { durationOf, priceTyped, wholeNumber, withTime } from './draft';
import type { ListingDraft, SetDraft, YesNo } from './draft';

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

const choices = (lists: OptionLists, list: OptionList) =>
  (lists[list] ?? []).map((o) => ({ value: o.value, label: o.label, waiting: o.waiting }));

/** The chosen options of a list that are the provider's own, waiting for Petra City's review (Part 4). */
const waitingLabels = (lists: OptionLists, list: OptionList, chosen: readonly (string | null)[]) =>
  (lists[list] ?? []).filter((o) => o.waiting && chosen.includes(o.value)).map((o) => o.label);

/** The name of each box, for "Check above" and the checklist before sending. */
export function fieldLabels(t: TFunction, category: ProviderCategory): Record<string, string> {
  const rule = LISTING_RULES[category];
  const pin = rule.bookable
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
  };
}

/**
 * A field's name for the checklist before sending: a tour's or a Things To Do listing's stop by its number (Stages F3,
 * F4), else its box's name.
 */
export function fieldName(t: TFunction, labels: Readonly<Record<string, string>>, field: string): string {
  const stop = /^(?:tour|experience)\.stops\.(\d+)/.exec(field);
  if (stop) return t('provider.tour.stopTitle', { n: Number(stop[1]) + 1 });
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
  return (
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
        footer={addOwn('included_item', t('provider.form.addOwn.item'), form.notIncluded, (v) => set('notIncluded', v))}
      />
      <WaitingNote labels={waitingLabels(lists, 'included_item', form.notIncluded)} />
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
        {t('provider.form.whoCanJoin')}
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
      {LISTING_RULES[category].duration && (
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
  const required = rule.locationRequired || rule.bookable;
  return (
    <Card style={styles.block}>
      <View style={styles.row}>
        <MapPin color={colors.highlight} size={22} strokeWidth={2} />
        <AppText variant="strong" tone="text" style={styles.grow}>
          {rule.bookable
            ? t('provider.form.meetingPin')
            : required
              ? t('provider.form.pin')
              : t('provider.form.pinOptional')}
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
function NumberStepper({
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
        {suffix ? <AppText tone="body">{suffix}</AppText> : null}
      </View>
      <Problem text={error} />
    </View>
  );
}

/** The start times: each one removable, and a box to add another (typed like 18:30). */
function StartTimes({ form, set, error }: Pick<FieldsProps, 'form' | 'set' | 'error'>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [typed, setTyped] = useState('');
  const [wrong, setWrong] = useState(false);
  const add = () => {
    const times = withTime(form.startTimes, typed);
    setWrong(times === null);
    if (times) {
      set('startTimes', times);
      setTyped('');
    }
  };
  return (
    <View style={styles.field}>
      <AppText variant="strong" tone="text">
        {t('provider.form.booking.startTimes')}
      </AppText>
      <AppText variant="small" tone="muted">
        {t('provider.form.booking.startTimesHint')}
      </AppText>
      {form.startTimes.length > 0 && (
        <View style={styles.chips}>
          {form.startTimes.map((time) => (
            <Pressable
              key={time}
              onPress={() =>
                set(
                  'startTimes',
                  form.startTimes.filter((x) => x !== time),
                )
              }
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
            label={t('provider.form.booking.addTime')}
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
          accessibilityLabel={t('provider.form.booking.addTime')}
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
      <Problem text={fieldText(t, error, 'start_times')} />
    </View>
  );
}

/**
 * How visitors book a bookable listing (C1, Q108; the canvas's "Add a listing · 4 Price and booking"): when they can
 * come, how late they can book, the most guests, who confirms (Q106), and where to meet (the pin and a line of words).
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
      {form.timing === 'start_times' && <StartTimes form={form} set={set} error={error} />}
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
      <NumberStepper
        label={t('provider.form.booking.guests')}
        value={form.maxGuests}
        onChange={(v) => set('maxGuests', v)}
        min={1}
        max={MAX_GUESTS}
        error={
          form.maxGuests.trim() !== '' && wholeNumber(form.maxGuests) === null
            ? t('accountErrors.fields.number_invalid')
            : fieldText(t, error, 'max_guests')
        }
      />
      <NumberStepper
        label={t('provider.form.booking.places')}
        hint={
          form.timing === 'opening_hours'
            ? t('provider.form.booking.placesDayHint')
            : t('provider.form.booking.placesHint')
        }
        value={form.places}
        onChange={(v) => set('places', v)}
        min={1}
        max={MAX_PLACES}
        error={
          form.places.trim() !== '' && wholeNumber(form.places) === null
            ? t('accountErrors.fields.number_invalid')
            : fieldText(t, error, 'places')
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
  pressed: { opacity: 0.85 },
});
