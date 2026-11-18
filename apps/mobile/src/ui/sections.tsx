// The lists inside the Explore categories without filters (Mohamad, 2026-11-06; Q175): places as photo cards
// (Archaeological Sites, Viewpoints), services by kind with their Lucide icon and today's hours. The five provider pages
// are RankedPage (Stage F1).
import { useRouter } from 'expo-router';
import { Banknote, Bus, Cross, Droplets, Info, Pill, Siren, Toilet } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { AMENITY_TYPES } from '@petra-city/shared';
import type { ContentRecord } from '../content/db';
import { optionLabel, useOptionLabels } from '../content/options';
import { en } from '../content/text';
import { useTheme } from '../theme';
import { RatingLine } from '../reviews/parts';
import { AppText, Card, layout } from './index';
import { OpenLine, PlaceCard } from './lists';

export function PlaceList({ places }: { places: readonly ContentRecord[] }) {
  return (
    <View style={layout.gap}>
      {places.map((place) => (
        <PlaceCard key={place.id} place={place} />
      ))}
    </View>
  );
}

const SERVICE_ICONS = {
  toilet: Toilet,
  water: Droplets,
  first_aid: Cross,
  atm: Banknote,
  pharmacy: Pill,
  transport: Bus,
  visitor_center: Info,
  sos: Siren,
} as const;

/**
 * Services by kind, with today's hours. `centres`: places marked visitor centre, listed with the visitor centres (Q69).
 */
export function ServiceList({
  services,
  centres = [],
}: {
  services: readonly ContentRecord[];
  centres?: readonly ContentRecord[];
}) {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View>
      {AMENITY_TYPES.map((type, index) => {
        const items = services.filter((s) => s.type === type);
        const places = type === 'visitor_center' ? centres : [];
        if (items.length + places.length === 0) return null;
        const Icon = SERVICE_ICONS[type];
        return (
          <View key={type} style={[index > 0 ? layout.section : null, layout.gap]}>
            <View style={layout.row}>
              <Icon color={colors.highlight} size={22} strokeWidth={2} />
              <AppText variant="title" tone="text">
                {optionLabel(labels, 'amenity_type', type, t(`amenities.${type}`))}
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
                <RatingLine type="amenities" id={s.id} short />
                <OpenLine hours={s.hours} />
              </Card>
            ))}
            {places.map((p) => (
              <Card
                key={p.id}
                label={en(p.name)}
                onPress={() => router.push({ pathname: '/place/[id]', params: { id: p.id } })}
              >
                <AppText variant="strong" tone="text">
                  {en(p.name)}
                </AppText>
                <OpenLine hours={p.hours} />
              </Card>
            ))}
          </View>
        );
      })}
    </View>
  );
}
