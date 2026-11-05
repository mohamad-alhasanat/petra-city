// Services (task 2.4): toilets, water, first aid and the rest, by kind, with today's hours.
import { Stack, useRouter } from 'expo-router';
import { Banknote, Bus, Cross, Droplets, Info, Pill, Siren, Toilet } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { AMENITY_TYPES } from '@petra-city/shared';
import { useQuery } from '../src/content/ContentProvider';
import { listRecords } from '../src/content/db';
import { en } from '../src/content/text';
import { useTheme } from '../src/theme';
import { AppText, Card, Screen, layout } from '../src/ui';
import { Cover } from '../src/ui/Cover';
import { EmptyState } from '../src/ui/Art';
import { OpenLine } from '../src/ui/lists';

const ICONS = {
  toilet: Toilet,
  water: Droplets,
  first_aid: Cross,
  atm: Banknote,
  pharmacy: Pill,
  transport: Bus,
  visitor_center: Info,
  sos: Siren,
} as const;

export default function Services() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const services = useQuery((db) => listRecords(db, 'amenities'), []) ?? [];
  return (
    <Screen>
      <Stack.Screen options={{ title: t('home.links.services.title') }} />
      <Cover slot="cover-services" />
      {services.length === 0 && <EmptyState text={t('services.empty')} />}
      {AMENITY_TYPES.map((type) => {
        const items = services.filter((s) => s.type === type);
        if (items.length === 0) return null;
        const Icon = ICONS[type];
        return (
          <View key={type} style={[layout.section, layout.gap]}>
            <View style={layout.row}>
              <Icon color={colors.highlight} size={22} strokeWidth={2} />
              <AppText variant="title" tone="text">
                {t(`amenities.${type}`)}
              </AppText>
            </View>
            {items.map((s) => (
              <Card
                key={s.id}
                label={en(s.name)}
                onPress={() => router.push({ pathname: '/service/[id]', params: { id: s.id } })}
              >
                <AppText variant="strong" tone="text">
                  {en(s.name)}
                </AppText>
                <OpenLine hours={s.hours} />
              </Card>
            ))}
          </View>
        );
      })}
    </Screen>
  );
}
