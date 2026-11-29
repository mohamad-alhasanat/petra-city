// A restaurant's page parts (Stage F10; Mohamad, 2026-11-27, Q238–Q245; canvas boards 2 and 3, approved 2026-11-27):
// its chips (price level, meals, its first dietary option and feature), the menu's first dishes with "See the full menu"
// (a menu of 6 dishes or fewer in full), and At the restaurant: meals, dietary options, seating and features, alcohol
// and reservations, each once answered. Everything comes from the content pack, so it shows without signal.
import { useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import {
  Armchair,
  CalendarCheck,
  ChevronRight,
  Leaf,
  Receipt,
  Utensils,
  Wallet,
  WineOff,
  Wine,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatJod, menuPreview, menuPriced, radius, space, touchTargetMin } from '@petra-city/shared';
import type { Dish, MenuSection, RestaurantAnswers } from '@petra-city/shared';
import { optionLabel, orderedValues, useOptionLabels } from '../content/options';
import type { OptionLabels } from '../content/options';
import { en } from '../content/text';
import { useTheme } from '../theme';
import { AppText, Card } from './index';
import type { FactChip } from './listing-page';
import { SectionTitle } from './listing-page';

/** A list's values in Mohamad's words (Q88), or made readable, in the list's order. */
const wordsOf = (labels: OptionLabels, list: string, values: readonly string[] | null | undefined): string[] =>
  orderedValues(labels, list, values ?? [], [])
    .filter((v) => (values ?? []).includes(v))
    .map((v) => optionLabel(labels, list, v, v.replaceAll('_', ' ')));

/** Its chips under its name (canvas board 2): the price level, the meals, its first dietary option and feature. */
export function restaurantChips(restaurant: RestaurantAnswers | null, labels: OptionLabels, t: TFunction): FactChip[] {
  if (!restaurant) return [];
  const meals = wordsOf(labels, 'meal', restaurant.meals);
  const dietary = wordsOf(labels, 'dietary', restaurant.dietary);
  const features = wordsOf(labels, 'restaurant_feature', restaurant.features);
  return [
    restaurant.price_level ? { icon: Wallet, label: t(`pages.restaurant.levels.${restaurant.price_level}`) } : null,
    meals.length > 0 ? { icon: Utensils, label: meals.join(' · ') } : null,
    dietary[0] ? { icon: Leaf, label: dietary[0] } : null,
    features[0] ? { icon: Armchair, label: features[0] } : null,
  ].filter((c): c is FactChip => c !== null);
}

/** The menu's tax line (Q239), once a dish has a price: "Prices in JOD, tax and service included". */
export function TaxLine({ restaurant, sections }: { restaurant: RestaurantAnswers; sections: readonly MenuSection[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (!menuPriced(sections)) return null;
  return (
    <View style={styles.taxLine}>
      <Receipt color={colors.highlight} size={18} strokeWidth={2} />
      <AppText variant="small" tone="body" style={styles.grow}>
        {restaurant.menu_tax ? t(`pages.restaurant.tax.${restaurant.menu_tax}`) : t('pages.restaurant.tax.unsaid')}
      </AppText>
    </View>
  );
}

/** One dish: its name and price (as on the menu), its description, its dietary tags in words. */
export function DishRow({ dish, labels, first }: { dish: Dish; labels: OptionLabels; first: boolean }) {
  const { colors } = useTheme();
  const tags = wordsOf(labels, 'dietary', dish.dietary);
  return (
    <View
      style={[styles.dish, !first && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}
      accessible
      accessibilityLabel={[
        en(dish.name),
        dish.price_fils !== null ? `${formatJod(dish.price_fils)} JOD` : null,
        en(dish.description),
        tags.join(', '),
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <View style={styles.dishHead}>
        <AppText variant="strong" tone="text" style={styles.grow}>
          {en(dish.name)}
        </AppText>
        {dish.price_fils !== null && (
          <AppText tone="text" style={styles.price}>
            {formatJod(dish.price_fils)}
          </AppText>
        )}
      </View>
      {en(dish.description) !== '' && (
        <AppText variant="small" tone="muted">
          {en(dish.description)}
        </AppText>
      )}
      {tags.length > 0 && (
        <AppText variant="small" tone="highlight">
          {tags.join(' · ')}
        </AppText>
      )}
    </View>
  );
}

/** Sections of dishes in one card, each section's name above its dishes. */
export function MenuCard({ sections, labels }: { sections: readonly MenuSection[]; labels: OptionLabels }) {
  return (
    <Card style={styles.menu}>
      {sections.map((s, i) => (
        <View key={`${i}-${en(s.name)}`}>
          <AppText variant="eyebrow" tone="muted" style={styles.sectionName}>
            {en(s.name)}
          </AppText>
          {s.dishes.map((d, j) => (
            <DishRow key={j} dish={d} labels={labels} first={j === 0} />
          ))}
        </View>
      ))}
    </Card>
  );
}

/** The menu on the restaurant's page (canvas board 2): its first dishes and "See the full menu". */
export function MenuSectionPart({ id, restaurant }: { id: string; restaurant: RestaurantAnswers | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const labels = useOptionLabels();
  const router = useRouter();
  const preview = menuPreview(restaurant);
  if (!restaurant || preview.sections.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.restaurant.menu')}</SectionTitle>
      <TaxLine restaurant={restaurant} sections={preview.sections} />
      <MenuCard sections={preview.sections} labels={labels} />
      {preview.more && (
        <Pressable
          onPress={() => router.push({ pathname: '/menu/[id]', params: { id } })}
          accessibilityRole="button"
          accessibilityLabel={t('pages.restaurant.fullMenu', { count: preview.total })}
          style={({ pressed }) => [styles.fullMenu, { borderColor: colors.highlight }, pressed && styles.pressed]}
        >
          <AppText variant="strong" tone="highlight">
            {t('pages.restaurant.fullMenu', { count: preview.total })}
          </AppText>
          <ChevronRight color={colors.highlight} size={18} strokeWidth={2} />
        </Pressable>
      )}
    </View>
  );
}

/** At the restaurant (canvas board 2): what it serves and what visitors find there, each line once answered. */
export function RestaurantFacts({ restaurant }: { restaurant: RestaurantAnswers | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const labels = useOptionLabels();
  if (!restaurant) return null;
  const rows = (
    [
      restaurant.meals?.length
        ? {
            icon: Utensils,
            label: t('pages.restaurant.mealsLabel'),
            value: wordsOf(labels, 'meal', restaurant.meals).join(', '),
          }
        : null,
      restaurant.dietary?.length
        ? {
            icon: Leaf,
            label: t('pages.restaurant.dietaryLabel'),
            value: wordsOf(labels, 'dietary', restaurant.dietary).join(', '),
          }
        : null,
      restaurant.features?.length
        ? {
            icon: Armchair,
            label: t('pages.restaurant.featuresLabel'),
            value: wordsOf(labels, 'restaurant_feature', restaurant.features).join(', '),
          }
        : null,
      restaurant.alcohol
        ? {
            icon: restaurant.alcohol === 'none' ? WineOff : Wine,
            label: t('pages.restaurant.alcoholLabel'),
            value: t(`pages.restaurant.alcohol.${restaurant.alcohol}`),
          }
        : null,
      restaurant.reservations
        ? {
            icon: CalendarCheck,
            label: t('pages.restaurant.reservationsLabel'),
            value: t(`pages.restaurant.reservations.${restaurant.reservations}`),
            note: restaurant.reservations === 'walk_ins' ? null : t('pages.restaurant.reserveThere'),
          }
        : null,
    ] as ({ icon: typeof Utensils; label: string; value: string; note?: string | null } | null)[]
  ).filter((r): r is { icon: typeof Utensils; label: string; value: string; note?: string | null } => r !== null);
  if (rows.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.restaurant.title')}</SectionTitle>
      <Card style={styles.facts}>
        {rows.map(({ icon: Icon, label, value, note }, i) => (
          <View
            key={label}
            accessible
            accessibilityLabel={[`${label}: ${value}`, note].filter(Boolean).join('. ')}
            style={[styles.fact, i > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}
          >
            <Icon color={colors.highlight} size={20} strokeWidth={2} />
            <View style={styles.grow}>
              <AppText variant="small" tone="muted">
                {label}
              </AppText>
              <AppText tone="text">{value}</AppText>
              {note ? (
                <AppText variant="small" tone="muted">
                  {note}
                </AppText>
              ) : null}
            </View>
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  section: { gap: space['3'], marginTop: space['5'] },
  taxLine: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  menu: { gap: space['2'] },
  sectionName: { marginTop: space['2'], marginBottom: space['1'] },
  dish: { gap: space['1'], paddingVertical: space['3'] },
  dishHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space['3'] },
  price: { fontVariant: ['tabular-nums'] },
  fullMenu: {
    minHeight: touchTargetMin + 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['2'],
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: space['4'],
  },
  pressed: { opacity: 0.85 },
  facts: { gap: 0, paddingVertical: space['1'] },
  fact: { flexDirection: 'row', alignItems: 'flex-start', gap: space['3'], paddingVertical: space['3'] },
});
