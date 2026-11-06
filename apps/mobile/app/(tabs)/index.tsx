// Explore, the app's first screen (Mohamad, 2026-11-06): the search field (Q70), any safety alert, "Recommended for You"
// (one card per category, chosen in the dashboard: Q67), the Offers banner (how many are on today, Q75), then one card
// per category. Each card
// opens its category's page (app/category/[key].tsx). Home's photo of the moment and today's events were left out
// (Q72: today's events are in Things To Do).
import { useRouter } from 'expo-router';
import { BadgePercent, ChevronRight } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { radius, space } from '@petra-city/shared';
import { CATEGORIES, inCategory, pickRecommended } from '../../src/content/categories';
import type { Category } from '../../src/content/categories';
import { useQuery } from '../../src/content/ContentProvider';
import { ContentStatus } from '../../src/content/ContentStatus';
import { listRecords } from '../../src/content/db';
import { offersOn } from '../../src/content/offers';
import type { ContentKind, ContentRecord } from '../../src/content/db';
import { en, isActive } from '../../src/content/text';
import { describeWhen } from '../../src/content/when';
import { useTheme } from '../../src/theme';
import { AppText, Card, Notice, Screen, layout } from '../../src/ui';
import { ALERT_ART, Art } from '../../src/ui/Art';
import { CATEGORY_ICON, CategoryCard, PictureView, pictureOf } from '../../src/ui/categories';
import { OpenLine, RECORD_PATH } from '../../src/ui/lists';
import { SearchField } from '../../src/ui/search';

/** One card of "Recommended for You": its picture (or the category's icon), the category, the name, one fact. */
function RecommendedCard({
  kind,
  record,
  category,
  places,
  width,
}: {
  kind: ContentKind;
  record: ContentRecord;
  category: Category;
  places: ReadonlyMap<string, ContentRecord>;
  width: number;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const picture = pictureOf(kind, record, places);
  const Icon = CATEGORY_ICON[category];
  const name = en(record.name) || en(record.title);
  const path = RECORD_PATH[kind as keyof typeof RECORD_PATH];
  return (
    <Card
      label={name}
      onPress={() => router.push({ pathname: path, params: { id: record.id } })}
      style={[styles.flush, { width }]}
    >
      {picture ? (
        <PictureView picture={picture} style={styles.picture} />
      ) : (
        <View style={[styles.picture, styles.iconBox, { backgroundColor: colors.bg }]}>
          <Icon color={colors.highlight} size={40} strokeWidth={2} />
        </View>
      )}
      <View style={styles.cardBody}>
        <AppText variant="eyebrow" tone="highlight">
          {t(`categories.names.${category}`)}
        </AppText>
        <AppText variant="title" tone="text" numberOfLines={2}>
          {name}
        </AppText>
        {(kind === 'places' || kind === 'amenities') && <OpenLine hours={record.hours} />}
        {kind === 'events' && (
          <AppText variant="small" tone="muted" numberOfLines={1}>
            {describeWhen(record, t)[0] ?? ''}
          </AppText>
        )}
        {kind === 'activities' && typeof record.provider === 'string' && (
          <AppText variant="small" tone="muted" numberOfLines={1}>
            {record.provider}
          </AppText>
        )}
      </View>
    </Card>
  );
}

/** The Offers banner: a wide card with the Offers icon, a line of text and a chevron. */
function OffersBanner({ text, onPress }: { text: string; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const title = t('explore.offers.title');
  return (
    <Card onPress={onPress} label={title}>
      <View style={layout.row}>
        <View style={[styles.bannerIcon, { backgroundColor: colors.highlightFill }]}>
          <BadgePercent color={colors.onHighlightFill} size={22} strokeWidth={2} />
        </View>
        <View style={styles.bannerText}>
          <AppText variant="title" tone="text">
            {title}
          </AppText>
          <AppText tone="muted">{text}</AppText>
        </View>
        <ChevronRight color={colors.textMuted} size={22} strokeWidth={2} />
      </View>
    </Card>
  );
}

export default function Explore() {
  const { t } = useTranslation();
  const router = useRouter();
  const { width: screen } = useWindowDimensions();
  const alerts = useQuery((db) => listRecords(db, 'alerts'), []) ?? [];
  const places = useQuery((db) => listRecords(db, 'places'), []) ?? [];
  const activities = useQuery((db) => listRecords(db, 'activities'), []) ?? [];
  const events = useQuery((db) => listRecords(db, 'events'), []) ?? [];
  const services = useQuery((db) => listRecords(db, 'amenities'), []) ?? [];
  const offers = useQuery((db) => listRecords(db, 'offers'), []) ?? [];
  const now = new Date();
  const offersToday = offersOn(offers, places, activities, now).length;
  const content = { places, activities, events, amenities: services };
  const active = alerts.filter((a) => isActive(a, now));
  const recommended = pickRecommended(content, now);
  const placesById = new Map(places.map((p) => [p.id, p]));
  const cardWidth = Math.round(screen * 0.72);
  const openCategory = (key: Category) => router.push({ pathname: '/category/[key]', params: { key } });
  return (
    <Screen eyebrow={t('explore.eyebrow')} title={t('tabs.explore')}>
      <SearchField onPress={() => router.push('/search')} />
      <ContentStatus />
      {active.length > 0 && (
        <View style={layout.section}>
          {active.map((alert) => (
            <Notice key={alert.id} kind="attention">
              <Art slot={ALERT_ART[String(alert.type)]} />
              <AppText variant="strong" tone="onAttention">
                {en(alert.title)}
              </AppText>
              <AppText tone="onAttention">{en(alert.message)}</AppText>
            </Notice>
          ))}
        </View>
      )}
      {recommended.length > 0 && (
        <View style={[layout.section, layout.gap]}>
          <AppText variant="title" tone="text">
            {t('explore.recommended')}
          </AppText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.row}
            style={styles.bleed}
          >
            {recommended.map((item) => (
              <RecommendedCard
                key={`${item.kind}:${item.record.id}`}
                kind={item.kind}
                record={item.record}
                category={item.category}
                places={placesById}
                width={cardWidth}
              />
            ))}
          </ScrollView>
        </View>
      )}
      <View style={layout.section}>
        <OffersBanner
          text={offersToday > 0 ? t('explore.offers.count', { count: offersToday }) : t('offers.empty')}
          onPress={() => openCategory('offers')}
        />
      </View>
      <View style={[layout.section, layout.gap]}>
        {CATEGORIES.map((category) => (
          <CategoryCard
            key={category}
            category={category}
            count={category === 'offers' ? offersToday : inCategory(category, content).length}
            onPress={() => openCategory(category)}
          />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // The row runs to the screen's edges, with the page's padding inside it.
  bleed: { marginHorizontal: -space['5'] },
  row: { gap: space['3'], paddingHorizontal: space['5'] },
  flush: { padding: 0, overflow: 'hidden' },
  picture: { width: '100%', aspectRatio: 4 / 3 },
  iconBox: { alignItems: 'center', justifyContent: 'center' },
  cardBody: { padding: space['4'], gap: space['1'] },
  bannerIcon: {
    width: space['10'],
    height: space['10'],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerText: { flex: 1, gap: space['1'] },
});
