// Provider Mode → one section of a restaurant's menu (Stage F10; Mohamad, 2026-11-27, Q238, Q239, Q243; canvas board 6,
// approved 2026-11-27): its name (Starters, Mains…) and its dishes in the order visitors read them, each written in a
// sheet: its name, a short description, its price as on the menu (optional) and its dietary tags (optional, Petra
// City's own options). Saved into Menu and hours, which sends it with the listing; the API checks it, and sending needs
// the section named and with a dish, each dish named, and no phone number, link or email in the words (Q89).
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowDown, ArrowUp } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  DISH_DESCRIPTION_MAX,
  DISH_NAME_MAX,
  MENU_SECTION_NAME_MAX,
  parseJod,
  radius,
  space,
  touchTargetMin,
} from '@petra-city/shared';
import type { DishDraft, SectionDraft } from '../../src/provider/draft';
import { FormHeading } from '../../src/provider/ListingFields';
import { dishLine, dishPriceWords, movedItem, newDishDraft, saveSection } from '../../src/provider/menu';
import type { MenuChoice } from '../../src/provider/menu';
import { RemoveAsk } from '../../src/provider/RemoveAsk';
import { useTheme } from '../../src/theme';
import { AppText, Button, Screen } from '../../src/ui';
import { TextLink } from '../../src/ui/detail';
import { MultiChoiceList, Problem, TextField } from '../../src/ui/form';
import { Sheet } from '../../src/ui/Sheet';

/** A route parameter's JSON, or the fallback when it is missing or unreadable. */
function parsed<T>(text: string | undefined, fallback: T): T {
  try {
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** The problems from the last send: the section's name and dishes, and each dish's boxes by its place. */
interface SectionProblems {
  readonly name?: string;
  readonly dishes?: string;
  readonly dish?: Readonly<Record<string, Partial<Record<'name' | 'description' | 'price_fils' | 'dietary', string>>>>;
}

export default function MenuSectionScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    index: string;
    fresh?: string;
    section?: string;
    problems?: string;
    dietary?: string;
    room?: string;
  }>();
  const index = Number(params.index ?? 0);
  const fresh = params.fresh === '1';
  const start = parsed<SectionDraft | null>(params.section, null);
  const choices = parsed<MenuChoice[]>(params.dietary, []);
  /** How many dishes this section may hold: the menu's limit less the other sections' dishes. */
  const room = Number(params.room ?? 0);
  const [sent, setSent] = useState(parsed<SectionProblems>(params.problems, {}));
  const [name, setName] = useState(start?.name ?? '');
  const [dishes, setDishes] = useState<readonly DishDraft[]>(start?.dishes ?? []);
  // The dish being written in the sheet: its place (the end for a new one), or null while none is open.
  const [editing, setEditing] = useState<number | null>(null);
  const [dish, setDish] = useState<DishDraft>(newDishDraft());
  const [checked, setChecked] = useState(false);

  const tagWords = (value: string) => choices.find((c) => c.value === value)?.label ?? value.replaceAll('_', ' ');
  const priceWrong = dish.price.trim() !== '' && parseJod(dish.price) === null;
  const dishProblem = (i: number) => sent.dish?.[String(i)] ?? {};
  const full = dishes.length >= room;

  function open(i: number) {
    setEditing(i);
    setDish(dishes[i] ?? newDishDraft());
    setChecked(false);
  }

  function keepDish() {
    setChecked(true);
    if (editing === null || priceWrong) return;
    const kept: DishDraft = {
      name: dish.name.trim(),
      description: dish.description.trim(),
      price: dish.price.trim(),
      dietary: [...dish.dietary],
    };
    setDishes((list) => (editing >= list.length ? [...list, kept] : list.map((d, n) => (n === editing ? kept : d))));
    // The boxes of this dish were changed: its problems from the last send go.
    setSent((s) => ({ ...s, dishes: undefined, dish: { ...s.dish, [String(editing)]: {} } }));
    setEditing(null);
  }

  /** Moving a dish puts the last send's problems out of place: they go (sending names them again). */
  function move(from: number, to: number) {
    setDishes((list) => movedItem(list, from, to));
    setSent((s) => ({ ...s, dish: {} }));
  }

  function save() {
    saveSection(index, { name: name.trim(), dishes: [...dishes] });
    router.back();
  }

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          <Button label={t('provider.menu.keepSection')} onPress={save} />
          {!fresh && (
            <RemoveAsk
              label={t('provider.menu.removeSection')}
              question={t('provider.menu.removeSectionAsk', { count: dishes.length })}
              onRemove={() => {
                saveSection(index, null);
                router.back();
              }}
            />
          )}
        </View>
      }
    >
      <Stack.Screen options={{ title: t('provider.menu.sectionNumber', { n: index + 1 }) }} />
      <TextField
        label={t('provider.menu.sectionName')}
        hint={t('provider.menu.sectionNameHint', { max: MENU_SECTION_NAME_MAX })}
        value={name}
        onChangeText={(v) => {
          setName(v);
          setSent((s) => ({ ...s, name: undefined }));
        }}
        maxLength={MENU_SECTION_NAME_MAX}
        error={sent.name ?? null}
      />

      <FormHeading>{t('provider.menu.dishes')}</FormHeading>
      <AppText variant="small" tone="muted" style={styles.hint}>
        {t('provider.menu.dishesHint')}
      </AppText>
      {dishes.map((d, i) => {
        const problem = Object.values(dishProblem(i)).some(Boolean);
        const line = dishLine(d, tagWords);
        const dishName = d.name || t('provider.menu.dishNumber', { n: i + 1 });
        return (
          <View
            key={i}
            style={[
              styles.dish,
              { borderColor: problem ? colors.attention : colors.border, backgroundColor: colors.surface },
            ]}
          >
            <Pressable
              onPress={() => open(i)}
              accessibilityRole="button"
              accessibilityLabel={`${dishName}, ${dishPriceWords(t, d.price)}${line ? `, ${line}` : ''}${problem ? `. ${t('provider.versions.toFix')}` : ''}`}
              accessibilityHint={t('provider.menu.openDishHint')}
              style={({ pressed }) => [styles.dishText, pressed && styles.pressed]}
            >
              <AppText variant="strong" tone="text">
                {dishName}
              </AppText>
              <AppText variant="small" tone={d.price.trim() === '' ? 'muted' : 'highlight'}>
                {dishPriceWords(t, d.price)}
              </AppText>
              {line ? (
                <AppText variant="small" tone="muted" numberOfLines={2}>
                  {line}
                </AppText>
              ) : null}
              {problem && <Problem text={t('provider.versions.toFix')} />}
            </Pressable>
            <View style={styles.order}>
              <Pressable
                onPress={() => move(i, i - 1)}
                disabled={i === 0}
                accessibilityRole="button"
                accessibilityLabel={t('provider.menu.dishUp', { name: dishName })}
                accessibilityState={{ disabled: i === 0 }}
                style={({ pressed }) => [styles.arrow, pressed && styles.pressed, i === 0 && styles.off]}
              >
                <ArrowUp color={colors.highlight} size={20} strokeWidth={2} />
              </Pressable>
              <Pressable
                onPress={() => move(i, i + 1)}
                disabled={i === dishes.length - 1}
                accessibilityRole="button"
                accessibilityLabel={t('provider.menu.dishDown', { name: dishName })}
                accessibilityState={{ disabled: i === dishes.length - 1 }}
                style={({ pressed }) => [
                  styles.arrow,
                  pressed && styles.pressed,
                  i === dishes.length - 1 && styles.off,
                ]}
              >
                <ArrowDown color={colors.highlight} size={20} strokeWidth={2} />
              </Pressable>
            </View>
          </View>
        );
      })}
      {full ? (
        <AppText variant="small" tone="muted">
          {t('provider.menu.dishesFull')}
        </AppText>
      ) : (
        <TextLink label={t('provider.menu.addDish')} onPress={() => open(dishes.length)} />
      )}
      <Problem text={sent.dishes ?? null} />

      <Sheet
        visible={editing !== null}
        title={editing !== null && editing < dishes.length ? t('provider.menu.dish') : t('provider.menu.newDish')}
        subtitle={name.trim() || undefined}
        onClose={() => setEditing(null)}
        footer={
          <View style={styles.sheetFooter}>
            <View style={styles.buttons}>
              <View style={styles.grow}>
                <Button kind="outline" label={t('common.cancel')} onPress={() => setEditing(null)} />
              </View>
              <View style={styles.grow}>
                <Button label={t('provider.menu.keepDish')} onPress={keepDish} />
              </View>
            </View>
            {editing !== null && editing < dishes.length && (
              <RemoveAsk
                label={t('provider.menu.removeDish')}
                question={t('provider.menu.removeDishAsk')}
                onRemove={() => {
                  const at = editing;
                  setDishes((list) => list.filter((_, n) => n !== at));
                  setSent((s) => ({ ...s, dish: {} }));
                  setEditing(null);
                }}
              />
            )}
          </View>
        }
      >
        <TextField
          label={t('provider.menu.dishName')}
          hint={t('provider.menu.dishNameHint', { max: DISH_NAME_MAX })}
          value={dish.name}
          onChangeText={(v) => setDish((d) => ({ ...d, name: v }))}
          maxLength={DISH_NAME_MAX}
          error={editing !== null ? (dishProblem(editing).name ?? null) : null}
        />
        <TextField
          label={t('provider.menu.dishDescription')}
          hint={t('provider.menu.dishDescriptionHint', { max: DISH_DESCRIPTION_MAX })}
          value={dish.description}
          onChangeText={(v) => setDish((d) => ({ ...d, description: v }))}
          maxLength={DISH_DESCRIPTION_MAX}
          multiline
          error={editing !== null ? (dishProblem(editing).description ?? null) : null}
        />
        <TextField
          label={t('provider.menu.dishPrice')}
          hint={t('provider.menu.dishPriceHint')}
          value={dish.price}
          onChangeText={(v) => setDish((d) => ({ ...d, price: v }))}
          keyboardType="decimal-pad"
          error={
            checked && priceWrong
              ? t('accountErrors.fields.number_invalid')
              : editing !== null
                ? (dishProblem(editing).price_fils ?? null)
                : null
          }
        />
        <MultiChoiceList
          label={t('provider.menu.dishDietary')}
          hint={t('provider.menu.dishDietaryHint')}
          options={choices}
          values={dish.dietary}
          onChange={(dietary) => setDish((d) => ({ ...d, dietary }))}
          empty={t('provider.form.listEmpty')}
          error={editing !== null ? (dishProblem(editing).dietary ?? null) : null}
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: space['3'] },
  hint: { marginTop: -space['2'], marginBottom: space['3'] },
  dish: {
    flexDirection: 'row',
    alignItems: 'stretch',
    marginBottom: space['3'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dishText: { flex: 1, minHeight: touchTargetMin, gap: space['1'], padding: space['4'], paddingEnd: space['1'] },
  order: { justifyContent: 'center', paddingEnd: space['1'] },
  arrow: { width: touchTargetMin, height: touchTargetMin, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.35 },
  pressed: { opacity: 0.85 },
  sheetFooter: { flex: 1, gap: space['2'] },
  buttons: { flexDirection: 'row', gap: space['3'] },
  grow: { flex: 1 },
});
