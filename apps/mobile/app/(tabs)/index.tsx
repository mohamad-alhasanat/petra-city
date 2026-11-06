// Home (task 2.5; redesigned with Mohamad, 2026-11-06): the photo of the moment (morning, sunset or night, in Petra
// time), any safety alert, "Recommended for You" (one card per category, chosen in the dashboard: Q67), the Offers card
// (Q66), today's events, and Services. No search here: it is at the top of Explore (Q70).
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { BadgePercent, ChevronRight, LifeBuoy } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { PETRA_TIME_ZONE, happensOn, radius, space } from '@petra-city/shared';
import { pickRecommended } from '../../src/content/categories';
import type { Category } from '../../src/content/categories';
import { useQuery } from '../../src/content/ContentProvider';
import { ContentStatus } from '../../src/content/ContentStatus';
import { listRecords } from '../../src/content/db';
import type { ContentKind, ContentRecord } from '../../src/content/db';
import { en, isActive } from '../../src/content/text';
import { describeWhen } from '../../src/content/when';
import { APPROVED_IMAGES } from '../../src/images.generated';
import { useTheme } from '../../src/theme';
import { AppText, Card, Notice, Screen, layout } from '../../src/ui';
import { ALERT_ART, Art } from '../../src/ui/Art';
import { CATEGORY_ICON, PictureView, pictureOf } from '../../src/ui/categories';
import { OpenLine, RECORD_PATH } from '../../src/ui/lists';

/** The home image for the hour in Petra; an approved one only (a slot not approved yet falls back to one that is). */
function momentImage(now: Date) {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: PETRA_TIME_ZONE, hour: '2-digit', hour12: false }).format(now),
  );
  const slot = hour >= 5 && hour < 15 ? 'home-morning' : hour >= 15 && hour < 19 ? 'home-sunset' : 'home-night';
  return APPROVED_IMAGES[slot] ?? APPROVED_IMAGES['home-sunset'] ?? APPROVED_IMAGES['home-morning'] ?? null;
}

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

/** A wide link card with an icon, a title, a line of text and a chevron. */
function LinkCard({
  icon: Icon,
  title,
  text,
  onPress,
}: {
  icon: typeof BadgePercent;
  title: string;
  text: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Card onPress={onPress} label={title}>
      <View style={layout.row}>
        <View style={[styles.linkIcon, { backgroundColor: colors.highlightFill }]}>
          <Icon color={colors.onHighlightFill} size={22} strokeWidth={2} />
        </View>
        <View style={styles.linkText}>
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

export default function Home() {
  const { t } = useTranslation();
  const router = useRouter();
  const { width: screen } = useWindowDimensions();
  const alerts = useQuery((db) => listRecords(db, 'alerts'), []) ?? [];
  const events = useQuery((db) => listRecords(db, 'events'), []) ?? [];
  const places = useQuery((db) => listRecords(db, 'places'), []) ?? [];
  const activities = useQuery((db) => listRecords(db, 'activities'), []) ?? [];
  const services = useQuery((db) => listRecords(db, 'amenities'), []) ?? [];
  const now = new Date();
  const active = alerts.filter((a) => isActive(a, now));
  const today = events.filter((e) => happensOn(e, now));
  const image = momentImage(now);
  const recommended = pickRecommended({ places, activities, events, amenities: services }, now);
  const placesById = new Map(places.map((p) => [p.id, p]));
  const cardWidth = Math.round(screen * 0.72);
  return (
    <Screen eyebrow={t('home.eyebrow')} title={t('home.title')}>
      {image && (
        <View style={styles.hero}>
          <Image source={image.source} style={styles.heroImage} contentFit="cover" accessibilityIgnoresInvertColors />
        </View>
      )}
      <ContentStatus />
      {active.map((alert) => (
        <Notice key={alert.id} kind="attention">
          <Art slot={ALERT_ART[String(alert.type)]} />
          <AppText variant="strong" tone="onAttention">
            {en(alert.title)}
          </AppText>
          <AppText tone="onAttention">{en(alert.message)}</AppText>
        </Notice>
      ))}
      {recommended.length > 0 && (
        <View style={[layout.section, layout.gap]}>
          <AppText variant="title" tone="text">
            {t('home.recommended')}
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
        <LinkCard
          icon={BadgePercent}
          title={t('home.offers.title')}
          text={t('home.offers.text')}
          onPress={() => router.push({ pathname: '/category/[key]', params: { key: 'offers' } })}
        />
      </View>
      {today.length > 0 && (
        <View style={[layout.section, layout.gap]}>
          <AppText variant="title" tone="text">
            {t('home.today')}
          </AppText>
          {today.map((e) => (
            <Card
              key={e.id}
              label={en(e.title)}
              onPress={() => router.push({ pathname: '/event/[id]', params: { id: e.id } })}
            >
              <AppText variant="strong" tone="text">
                {en(e.title)}
              </AppText>
              {describeWhen(e, t).map((line) => (
                <AppText key={line} tone="muted" variant="small">
                  {line}
                </AppText>
              ))}
            </Card>
          ))}
        </View>
      )}
      <View style={layout.section}>
        <LinkCard
          icon={LifeBuoy}
          title={t('home.services.title')}
          text={t('home.services.text')}
          onPress={() => router.push({ pathname: '/category/[key]', params: { key: 'services' } })}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { marginBottom: space['4'], borderRadius: radius.xl, overflow: 'hidden' },
  heroImage: { width: '100%', aspectRatio: 4 / 5 },
  // The row runs to the screen's edges, with the page's padding inside it.
  bleed: { marginHorizontal: -space['5'] },
  row: { gap: space['3'], paddingHorizontal: space['5'] },
  flush: { padding: 0, overflow: 'hidden' },
  picture: { width: '100%', aspectRatio: 4 / 3 },
  iconBox: { alignItems: 'center', justifyContent: 'center' },
  cardBody: { padding: space['4'], gap: space['1'] },
  linkIcon: {
    width: space['10'],
    height: space['10'],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkText: { flex: 1, gap: space['1'] },
});
