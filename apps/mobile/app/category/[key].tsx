// One Explore category (Mohamad, 2026-11-06): its cover, then everything in it in the app's card layout, or the empty
// picture. Offers: the ones on today, with their providers (Q75). Tour Guides: the tours (Q82, Q149), which are
// experiences, not places.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { CATEGORIES, inCategory } from '../../src/content/categories';
import type { Category } from '../../src/content/categories';
import { useQuery } from '../../src/content/ContentProvider';
import { ContentStatus } from '../../src/content/ContentStatus';
import { listRecords } from '../../src/content/db';
import { offersOn } from '../../src/content/offers';
import { AppText, Screen } from '../../src/ui';
import { EmptyState } from '../../src/ui/Art';
import { categoryCover } from '../../src/ui/categories';
import { Cover } from '../../src/ui/Cover';
import { OfferList } from '../../src/ui/offers';
import { PlaceList, ServiceList, ThingsToDoList, TourList } from '../../src/ui/sections';

const isCategory = (value: unknown): value is Category => CATEGORIES.includes(value as Category);

export default function CategoryPage() {
  const { t } = useTranslation();
  const { key } = useLocalSearchParams<{ key: string }>();
  const places = useQuery((db) => listRecords(db, 'places'), []) ?? [];
  const activities = useQuery((db) => listRecords(db, 'activities'), []) ?? [];
  const events = useQuery((db) => listRecords(db, 'events'), []) ?? [];
  const services = useQuery((db) => listRecords(db, 'amenities'), []) ?? [];
  const offers = useQuery((db) => listRecords(db, 'offers'), []) ?? [];
  if (!isCategory(key)) {
    return (
      <Screen>
        <AppText tone="muted">{t('record.missing')}</AppText>
      </Screen>
    );
  }
  const items = inCategory(key, { places, activities, events, amenities: services });
  const offersToday = key === 'offers' ? offersOn(offers, places, activities, new Date()) : [];
  const ofKind = (kind: string) => items.filter((i) => i.kind === kind).map((i) => i.record);
  return (
    <Screen>
      <Stack.Screen options={{ title: t(`categories.names.${key}`) }} />
      <Cover slot={categoryCover(key)} />
      <ContentStatus />
      {key === 'offers' ? (
        offersToday.length === 0 ? (
          <EmptyState text={t('offers.empty')} />
        ) : (
          <OfferList items={offersToday} places={places} />
        )
      ) : (
        items.length === 0 && <EmptyState text={t('explore.empty')} />
      )}
      {key === 'offers' ? null : key === 'things_to_do' ? (
        <ThingsToDoList activities={ofKind('activities')} events={ofKind('events')} />
      ) : key === 'tour_guides' ? (
        <TourList tours={ofKind('activities')} />
      ) : key === 'services' || key === 'transportation' ? (
        <ServiceList services={ofKind('amenities')} centres={ofKind('places')} />
      ) : (
        <PlaceList places={ofKind('places')} />
      )}
    </Screen>
  );
}
