// A restaurant's own boxes in Provider Mode (Stage F10; Mohamad, 2026-11-27, Q238–Q245; canvas boards 4–6, approved
// 2026-11-27). The restaurant (step 4): the meals it serves, its price level and its price range in words, its seating
// and features (Petra City's list only), its dietary options ("Add your own", Q143), alcohol and reservations; every
// answer optional, and tapping a chosen answer again takes it back. Menu and hours (step 5): its sections, each opening
// its own screen with its dishes, and the menu's tax line once a dish has a price. The API checks every answer.
import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  ALCOHOL_CHOICES,
  MAX_MENU_DISHES,
  MAX_MENU_SECTIONS,
  MENU_TAX_CHOICES,
  PRICE_LEVELS,
  RESERVATION_CHOICES,
  radius,
  space,
  touchTargetMin,
} from '@petra-city/shared';
import type { FieldProblem, OptionList, OptionLists } from '@petra-city/shared';
import { AccountApiError } from '../account/api';
import { fieldText } from '../account/errors';
import { useTheme } from '../theme';
import { AppText } from '../ui';
import { TextLink } from '../ui/detail';
import { ChoiceList, MultiChoiceList, Problem, TextField } from '../ui/form';
import { AddOwnOption, WaitingNote } from './AddOwnOption';
import { dishesOf, menuHasPrices, newSection } from './draft';
import type { RestaurantDraft, SectionDraft } from './draft';
import type { FieldsProps } from './ListingFields';
import { dishField, sectionField, sectionLine } from './menu';
import type { MenuChoice } from './menu';

/** Petra City's own options of a list (its features and meals have no others; a dish takes these only). */
const ownChoices = (lists: OptionLists, list: OptionList): MenuChoice[] =>
  (lists[list] ?? []).filter((o) => !o.waiting).map((o) => ({ value: o.value, label: o.label }));

/** The restaurant step (canvas board 4). */
export function RestaurantFields({ form, set, lists, error, addOption }: FieldsProps) {
  const { t } = useTranslation();
  const restaurant = form.restaurant;
  const setRestaurant = (patch: Partial<RestaurantDraft>) => set('restaurant', { ...restaurant, ...patch });
  const problem = (key: string) => fieldText(t, error, `restaurant.${key}`);
  const dietaryLabel = t('provider.restaurant.dietary');
  /** One answer of a few; tapping the chosen one again takes it back (every answer is optional). */
  const oneOf = <K extends 'priceLevel' | 'alcohol' | 'reservations'>(
    key: K,
    values: readonly NonNullable<RestaurantDraft[K]>[],
    field: string,
    hint: string,
  ) => (
    <ChoiceList
      label={t(`provider.restaurant.${key}`)}
      hint={hint}
      options={values.map((value) => ({ value, label: t(`provider.restaurant.${key}Values.${value}`) }))}
      value={restaurant[key]}
      onChange={(value) =>
        setRestaurant({ [key]: value === restaurant[key] ? null : value } as Partial<RestaurantDraft>)
      }
      error={problem(field)}
    />
  );

  return (
    <>
      <MultiChoiceList
        label={t('provider.restaurant.meals')}
        hint={t('provider.restaurant.mealsHint')}
        options={ownChoices(lists, 'meal')}
        values={restaurant.meals}
        onChange={(meals) => setRestaurant({ meals })}
        empty={t('provider.form.listEmpty')}
        error={problem('meals')}
      />
      {oneOf('priceLevel', PRICE_LEVELS, 'price_level', t('provider.restaurant.priceLevelHint'))}
      <TextField
        label={t('provider.form.priceRange')}
        hint={t('provider.restaurant.priceRangeHint')}
        value={form.priceInfo}
        onChangeText={(v) => set('priceInfo', v)}
        maxLength={200}
        error={fieldText(t, error, 'price_info')}
      />
      <MultiChoiceList
        label={t('provider.restaurant.features')}
        hint={t('provider.restaurant.featuresHint')}
        options={ownChoices(lists, 'restaurant_feature')}
        values={restaurant.features}
        onChange={(features) => setRestaurant({ features })}
        empty={t('provider.form.listEmpty')}
        error={problem('features')}
      />
      <MultiChoiceList
        label={dietaryLabel}
        hint={t('provider.restaurant.dietaryHint')}
        options={(lists.dietary ?? []).map((o) => ({ value: o.value, label: o.label, waiting: o.waiting }))}
        values={restaurant.dietary}
        onChange={(dietary) => setRestaurant({ dietary })}
        empty={t('provider.form.listEmpty')}
        error={problem('dietary')}
        footer={
          addOption && (
            <AddOwnOption
              shape="chip"
              fieldLabel={dietaryLabel}
              onAdd={async (words) => {
                const option = await addOption('dietary', words);
                if (!restaurant.dietary.includes(option.value)) {
                  setRestaurant({ dietary: [...restaurant.dietary, option.value] });
                }
              }}
            />
          )
        }
      />
      <WaitingNote
        labels={(lists.dietary ?? [])
          .filter((o) => o.waiting && restaurant.dietary.includes(o.value))
          .map((o) => o.label)}
      />
      {oneOf('alcohol', ALCOHOL_CHOICES, 'alcohol', t('provider.restaurant.optionalHint'))}
      {oneOf('reservations', RESERVATION_CHOICES, 'reservations', t('provider.restaurant.reservationsHint'))}
    </>
  );
}

/**
 * Menu (canvas board 5): its sections, up to 12, each opening its own screen with its dishes (150 in all), then the
 * menu's tax line once a dish has a price.
 */
export function MenuFields({
  form,
  set,
  lists,
  error,
  problems = [],
}: Omit<FieldsProps, 'category' | 'addOption'> & {
  /** What the listing still needs before it is sent, so the section it is about is marked here too. */
  readonly problems?: readonly FieldProblem[];
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const restaurant = form.restaurant;
  const menu = restaurant.menu;
  const total = dishesOf(menu);
  /** A problem's words: from the last send, else from what sending still needs. */
  const words = (field: string): string | undefined => {
    const sent = fieldText(t, error, field);
    if (sent) return sent;
    const needed = problems.find((p) => p.field === field);
    return needed
      ? t(`accountErrors.fields.${needed.message}`, { defaultValue: t('accountErrors.fields.value_invalid') })
      : undefined;
  };
  /** A section's problems for its screen: its name, its dishes, each dish's boxes. */
  const problemsOf = (index: number, section: SectionDraft) => {
    const dish: Record<string, Record<string, string>> = {};
    section.dishes.forEach((_, j) => {
      const boxes = Object.fromEntries(
        (['name', 'description', 'price_fils', 'dietary'] as const).flatMap((box) => {
          const text = words(dishField(index, j, box));
          return text ? [[box, text]] : [];
        }),
      );
      if (Object.keys(boxes).length > 0) dish[String(j)] = boxes;
    });
    return { name: words(sectionField(index, 'name')), dishes: words(sectionField(index, 'dishes')), dish };
  };
  const hasProblem = (index: number) =>
    (error instanceof AccountApiError && error.fields.some((f) => f.field.startsWith(`restaurant.menu.${index}.`))) ||
    problems.some((p) => p.field.startsWith(`restaurant.menu.${index}.`));
  const open = (index: number, section: SectionDraft, fresh = false) =>
    router.push({
      pathname: '/provider/menu-section',
      params: {
        index: String(index),
        fresh: fresh ? '1' : '0',
        section: JSON.stringify(section),
        problems: JSON.stringify(problemsOf(index, section)),
        dietary: JSON.stringify(ownChoices(lists, 'dietary')),
        room: String(MAX_MENU_DISHES - (total - section.dishes.length)),
      },
    });

  return (
    <View style={styles.field}>
      <AppText variant="small" tone="muted">
        {t('provider.menu.hint', { sections: MAX_MENU_SECTIONS, dishes: MAX_MENU_DISHES })}
      </AppText>
      {menu.map((s, i) => {
        const problem = hasProblem(i);
        const name = s.name.trim() || t('provider.menu.sectionNumber', { n: i + 1 });
        return (
          <Pressable
            key={i}
            onPress={() => open(i, s)}
            accessibilityRole="button"
            accessibilityLabel={`${name}, ${sectionLine(t, s)}${problem ? `. ${t('provider.versions.toFix')}` : ''}`}
            accessibilityHint={t('provider.menu.openHint')}
            style={({ pressed }) => [
              styles.section,
              { borderColor: problem ? colors.attention : colors.border, backgroundColor: colors.surface },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.grow}>
              <AppText variant="strong" tone="text">
                {name}
              </AppText>
              <AppText variant="small" tone="muted">
                {sectionLine(t, s)}
              </AppText>
              {problem && <Problem text={t('provider.versions.toFix')} />}
            </View>
            <ChevronRight color={colors.textMuted} size={20} strokeWidth={2} />
          </Pressable>
        );
      })}
      {menu.length < MAX_MENU_SECTIONS && total < MAX_MENU_DISHES ? (
        <TextLink label={t('provider.menu.addSection')} onPress={() => open(menu.length, newSection(), true)} />
      ) : (
        <AppText variant="small" tone="muted">
          {t('provider.menu.full')}
        </AppText>
      )}
      <Problem text={words('restaurant.menu') ?? null} />
      {menuHasPrices(menu) && (
        <ChoiceList
          label={t('provider.menu.tax')}
          hint={t('provider.menu.taxHint')}
          options={MENU_TAX_CHOICES.map((value) => ({ value, label: t(`provider.menu.taxValues.${value}`) }))}
          value={restaurant.menuTax}
          onChange={(value) =>
            set('restaurant', { ...restaurant, menuTax: value === restaurant.menuTax ? null : value })
          }
          error={fieldText(t, error, 'restaurant.menu_tax')}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space['2'], marginBottom: space['5'] },
  grow: { flex: 1 },
  section: {
    minHeight: touchTargetMin,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    padding: space['4'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.85 },
});
