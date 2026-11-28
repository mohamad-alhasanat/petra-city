// A restaurant's full menu (Stage F10; Mohamad, 2026-11-27, Q238, Q239, Q243; canvas board 3, approved 2026-11-27):
// buttons that jump to each section, chips that show only the dishes for the dietary needs chosen (sections with none
// drop out), the tax line once a dish has a price, then every section and dish. It comes from the content pack, so it
// opens without signal. Restaurants are never ordered or paid in the app.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { UtensilsCrossed } from 'lucide-react-native';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dishesFor, readyMenu, restaurantOf, radius, space, touchTargetMin } from '@petra-city/shared';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord } from '../../src/content/db';
import { orderedValues, optionLabel, useOptionLabels } from '../../src/content/options';
import { en } from '../../src/content/text';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Screen } from '../../src/ui';
import { SectionTitle } from '../../src/ui/listing-page';
import { DishRow, TaxLine } from '../../src/ui/restaurant';

/** A chip that jumps to a section, or shows only the dishes for one dietary need. */
function Chip({
  label,
  on = false,
  role,
  onPress,
}: {
  label: string;
  on?: boolean;
  role: 'button' | 'checkbox';
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={role === 'checkbox' ? { checked: on } : undefined}
      style={({ pressed }) => [
        styles.chip,
        on
          ? { backgroundColor: colors.highlightFill }
          : { backgroundColor: colors.bg, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth },
        pressed && styles.pressed,
      ]}
    >
      <AppText variant="strong" style={{ color: on ? colors.onHighlightFill : colors.text }}>
        {label}
      </AppText>
    </Pressable>
  );
}

export default function FullMenu() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const labels = useOptionLabels();
  const { id } = useLocalSearchParams<{ id: string }>();
  const place = useQuery((db) => getRecord(db, 'places', id), [id]);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Where each section starts in the list, to jump there.
  const offsets = useRef<Record<string, number>>({});
  const [needs, setNeeds] = useState<string[]>([]);

  if (place === undefined) return null;
  const restaurant = place ? restaurantOf(place) : null;
  const menu = readyMenu(restaurant);
  if (!place || !restaurant || menu.length === 0) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('pages.restaurant.menu') }} />
        <AppText>{t('pages.restaurant.noMenu')}</AppText>
      </Screen>
    );
  }
  const shown = dishesFor(menu, needs);
  // Only the dietary needs some dish is tagged with, in the list's order.
  const tagged = [...new Set(menu.flatMap((s) => s.dishes.flatMap((d) => d.dietary ?? [])))];
  const tags = orderedValues(labels, 'dietary', tagged, []).filter((v) => tagged.includes(v));
  const tagWords = (v: string) => optionLabel(labels, 'dietary', v, v.replaceAll('_', ' '));
  const jump = (key: string) => {
    const y = offsets.current[key];
    if (y === undefined) return;
    void AccessibilityInfo.isReduceMotionEnabled().then((still) =>
      scroll.current?.scrollTo({ y: Math.max(0, y - space['2']), animated: !still }),
    );
  };

  return (
    <SafeAreaView edges={['bottom']} style={[styles.screen, { backgroundColor: colors.bg }]}>
      <Stack.Screen options={{ title: t('pages.restaurant.menu') }} />
      <View style={[styles.bar, { borderBottomColor: colors.border, backgroundColor: colors.bg }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {shown.map((s, i) => (
            <Chip
              key={`${i}-${en(s.name)}`}
              role="button"
              label={en(s.name)}
              onPress={() => jump(`${i}-${en(s.name)}`)}
            />
          ))}
        </ScrollView>
        {tags.length > 0 && (
          <View style={styles.only}>
            <AppText variant="small" tone="muted" style={styles.inset}>
              {t('pages.restaurant.showOnly')}
            </AppText>
            <View style={[styles.chips, styles.wrap]}>
              {tags.map((v) => (
                <Chip
                  key={v}
                  role="checkbox"
                  label={tagWords(v)}
                  on={needs.includes(v)}
                  onPress={() => setNeeds((list) => (list.includes(v) ? list.filter((n) => n !== v) : [...list, v]))}
                />
              ))}
            </View>
          </View>
        )}
      </View>
      <ScrollView ref={scroll} contentContainerStyle={styles.body}>
        <AppText variant="eyebrow" tone="highlight">
          {en(place.name)}
        </AppText>
        <TaxLine restaurant={restaurant} sections={menu} />
        {shown.length === 0 ? (
          <Card style={styles.empty}>
            <UtensilsCrossed color={colors.highlight} size={28} strokeWidth={2} />
            <AppText tone="text">
              {t('pages.restaurant.noneFor', {
                list:
                  needs.length > 1
                    ? t('pages.restaurant.andList', {
                        list: needs.slice(0, -1).map(tagWords).join(', '),
                        last: tagWords(needs[needs.length - 1] as string),
                      })
                    : needs.map(tagWords).join(''),
              })}
            </AppText>
            <Button kind="outline" label={t('pages.restaurant.showAll')} onPress={() => setNeeds([])} />
          </Card>
        ) : (
          shown.map((s, i) => (
            <View
              key={`${i}-${en(s.name)}`}
              onLayout={(e) => {
                offsets.current[`${i}-${en(s.name)}`] = e.nativeEvent.layout.y;
              }}
              style={styles.section}
            >
              <SectionTitle>{en(s.name)}</SectionTitle>
              <Card style={styles.card}>
                {s.dishes.map((d, j) => (
                  <DishRow key={j} dish={d} labels={labels} first={j === 0} />
                ))}
              </Card>
            </View>
          ))
        )}
        <AppText variant="small" tone="muted" style={styles.note}>
          {t('pages.restaurant.menuNote')}
        </AppText>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: { paddingVertical: space['3'], gap: space['2'], borderBottomWidth: StyleSheet.hairlineWidth },
  chips: { flexDirection: 'row', gap: space['2'], paddingHorizontal: space['4'] },
  wrap: { flexWrap: 'wrap' },
  only: { gap: space['1'] },
  inset: { paddingHorizontal: space['4'] },
  chip: {
    minHeight: touchTargetMin,
    minWidth: touchTargetMin,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
  },
  pressed: { opacity: 0.85 },
  body: { padding: space['4'], gap: space['3'], paddingBottom: space['8'] },
  section: { gap: space['2'] },
  card: { paddingVertical: space['1'] },
  empty: { gap: space['3'] },
  note: { marginTop: space['4'] },
});
