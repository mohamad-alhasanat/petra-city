// Services (task 2.1; refined in 2.4), reached from Home: toilets, water, first aid and the rest.
import { Stack, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { AMENITY_TYPES } from '@petra-city/shared';
import { useQuery } from '../src/content/ContentProvider';
import { listRecords } from '../src/content/db';
import { en } from '../src/content/text';
import { AppText, Card, Screen, layout } from '../src/ui';

export default function Services() {
  const { t } = useTranslation();
  const router = useRouter();
  const services = useQuery((db) => listRecords(db, 'amenities'), []) ?? [];
  return (
    <Screen>
      <Stack.Screen options={{ title: t('home.links.services.title') }} />
      {services.length === 0 && <AppText tone="muted">{t('services.empty')}</AppText>}
      {AMENITY_TYPES.map((type) => {
        const items = services.filter((s) => s.type === type);
        if (items.length === 0) return null;
        return (
          <View key={type} style={[layout.section, layout.gap]}>
            <AppText variant="title" tone="text">
              {t(`amenities.${type}`)}
            </AppText>
            {items.map((s) => (
              <Card
                key={s.id}
                label={en(s.name)}
                onPress={() => router.push({ pathname: '/service/[id]', params: { id: s.id } })}
              >
                <AppText variant="strong" tone="text">
                  {en(s.name)}
                </AppText>
                {en(s.notes) !== '' && <AppText tone="muted">{en(s.notes)}</AppText>}
              </Card>
            ))}
          </View>
        );
      })}
    </Screen>
  );
}
