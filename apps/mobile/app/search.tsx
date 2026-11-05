// Search (task 2.6): offline, over the content on the phone: places, trails, events, experiences and services.
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, View } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import { useQuery } from '../src/content/ContentProvider';
import { searchRecords } from '../src/content/db';
import { useTheme } from '../src/theme';
import { AppText, Card, Screen, layout, typeScale } from '../src/ui';
import { RECORD_PATH } from '../src/ui/lists';

const KINDS = ['places', 'trails', 'events', 'activities', 'amenities'] as const;

export default function SearchScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const hits = useQuery((db) => searchRecords(db, query), [query]) ?? [];
  return (
    <Screen>
      <Stack.Screen options={{ title: t('search.title') }} />
      <TextInput
        value={query}
        onChangeText={setQuery}
        autoFocus
        placeholder={t('search.placeholder')}
        placeholderTextColor={colors.textMuted}
        returnKeyType="search"
        accessibilityLabel={t('search.placeholder')}
        style={[
          styles.input,
          typeScale.body,
          { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      />
      {query.trim() !== '' && hits.length === 0 && (
        <AppText tone="muted" style={layout.section}>
          {t('search.none', { query: query.trim() })}
        </AppText>
      )}
      {KINDS.map((kind) => {
        const items = hits.filter((h) => h.kind === kind);
        if (items.length === 0) return null;
        return (
          <View key={kind} style={[layout.section, layout.gap]}>
            <AppText variant="eyebrow" tone="highlight">
              {t(`search.kinds.${kind}`)}
            </AppText>
            {items.map((hit) => (
              <Card
                key={hit.id}
                label={hit.title}
                onPress={() => router.push({ pathname: RECORD_PATH[kind], params: { id: hit.id } })}
              >
                <AppText variant="strong" tone="text">
                  {hit.title}
                </AppText>
              </Card>
            ))}
          </View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: touchTargetMin + space['1'],
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
