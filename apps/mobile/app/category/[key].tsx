// One Explore category (Mohamad, 2026-11-06): its cover, then everything in it in the app's card layout, or the empty
// picture. Offers have no data yet (Q66): the page says so.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { CATEGORIES, inCategory } from '../../src/content/categories';
import type { Category } from '../../src/content/categories';
import { useQuery } from '../../src/content/ContentProvider';
import { ContentStatus } from '../../src/content/ContentStatus';
import { listRecords } from '../../src/content/db';
import { AppText, Screen } from '../../src/ui';
import { EmptyState } from '../../src/ui/Art';
import { CATEGORY_COVER } from '../../src/ui/categories';
import { Cover } from '../../src/ui/Cover';
import { PlaceList, ServiceList, ThingsToDoList } from '../../src/ui/sections';

const isCategory = (value: unknown): value is Category => CATEGORIES.includes(value as Category);

export default function CategoryPage() {
  const { t } = useTranslation();
  const { key } = useLocalSearchParams<{ key: string }>();
  const places = useQuery((db) => listRecords(db, 'places'), []) ?? [];
  const activities = useQuery((db) => listRecords(db, 'activities'), []) ?? [];
  const events = useQuery((db) => listRecords(db, 'events'), []) ?? [];
  const services = useQuery((db) => listRecords(db, 'amenities'), []) ?? [];
  if (!isCategory(key)) {
    return (
      <Screen>
        <AppText tone="muted">{t('record.missing')}</AppText>
      </Screen>
    );
  }
  const items = inCategory(key, { places, activities, events, amenities: services });
  const ofKind = (kind: string) => items.filter((i) => i.kind === kind).map((i) => i.record);
  const slot = CATEGORY_COVER[key];
  return (
    <Screen>
      <Stack.Screen options={{ title: t(`categories.names.${key}`) }} />
      {slot && <Cover slot={slot} />}
      <ContentStatus />
      {items.length === 0 && <EmptyState text={key === 'offers' ? t('offers.empty') : t('explore.empty')} />}
      {key === 'things_to_do' ? (
        <ThingsToDoList activities={ofKind('activities')} events={ofKind('events')} />
      ) : key === 'services' || key === 'transportation' ? (
        <ServiceList services={ofKind('amenities')} centres={ofKind('places')} />
      ) : (
        <PlaceList places={ofKind('places')} />
      )}
    </Screen>
  );
}
