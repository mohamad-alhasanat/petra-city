// The boxes of the provider's listing form in groups (B1, 2026-11-09), shared by Add a listing (one group per step)
// and Change a listing (all groups on one screen). They follow the provider's category (LISTING_RULES): a restaurant
// gives its price range in words, others one price in JOD with its unit; a restaurant or a place to stay needs its pin;
// an experience chooses its kind. The lists (kinds, units, what is included, languages) are Mohamad's (Q88).
import { useRouter } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { COMMISSION_PERCENT, LISTING_RULES, formatJod, parseJod, providerShareFils, space } from '@petra-city/shared';
import type { OptionList, OptionLists, ProviderCategory } from '@petra-city/shared';
import type { TFunction } from 'i18next';
import { fieldText } from '../account/errors';
import { useTheme } from '../theme';
import { AppText, Card } from '../ui';
import { Segmented } from '../ui/choices';
import { TextLink } from '../ui/detail';
import { ChoiceList, MultiChoiceList, Problem, TextField } from '../ui/form';
import { WeekEditor } from '../ui/week';
import { durationOf, priceTyped } from './draft';
import type { ListingDraft, SetDraft, YesNo } from './draft';

export interface FieldsProps {
  readonly form: ListingDraft;
  readonly set: SetDraft;
  readonly category: ProviderCategory;
  readonly lists: OptionLists;
  /** The API's refusal, if any: each box shows its own problem. */
  readonly error: unknown;
}

const choices = (lists: OptionLists, list: OptionList) =>
  (lists[list] ?? []).map((o) => ({ value: o.value, label: o.label }));

/** The name of each box, for "Check above" and the checklist before sending. */
export function fieldLabels(t: TFunction, category: ProviderCategory): Record<string, string> {
  const pin = LISTING_RULES[category].locationRequired ? t('provider.form.pin') : t('provider.form.pinOptional');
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
  };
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
];

/** Step 1: the name, and the kind or type when the category has a list. */
export function BasicsFields({ form, set, category, lists, error }: FieldsProps) {
  const { t } = useTranslation();
  const rule = LISTING_RULES[category];
  const kinds = rule.kindList ? choices(lists, rule.kindList) : [];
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
      {kinds.length > 0 && (
        <ChoiceList
          label={category === 'experience' ? t('provider.form.kind') : t('provider.form.type')}
          options={kinds}
          value={form.kind}
          onChange={(v) => set('kind', v)}
          error={fieldText(t, error, 'kind')}
        />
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
export function DetailsFields({ form, set, category, lists, error }: FieldsProps) {
  const { t } = useTranslation();
  const items = choices(lists, 'included_item');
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
      />
      <MultiChoiceList
        label={t('provider.form.notIncluded')}
        hint={t('provider.form.notIncludedHint')}
        options={items.filter((o) => !form.included.includes(o.value))}
        values={form.notIncluded}
        onChange={(v) => set('notIncluded', v)}
        empty={items.length === 0 ? t('provider.form.listEmpty') : t('provider.form.allIncluded')}
        error={fieldText(t, error, 'not_included')}
      />
      <MultiChoiceList
        label={t('provider.form.languages')}
        hint={t('provider.form.languagesHint')}
        options={choices(lists, 'language')}
        values={form.languages}
        onChange={(v) => set('languages', v)}
        empty={t('provider.form.listEmpty')}
        error={fieldText(t, error, 'languages')}
      />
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
  const required = LISTING_RULES[category].locationRequired;
  return (
    <Card style={styles.block}>
      <View style={styles.row}>
        <MapPin color={colors.highlight} size={22} strokeWidth={2} />
        <AppText variant="strong" tone="text" style={styles.grow}>
          {required ? t('provider.form.pin') : t('provider.form.pinOptional')}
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
});
