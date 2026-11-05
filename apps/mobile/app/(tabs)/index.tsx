// Home (task 2.5): the photo of the moment (morning, sunset or night, in Petra time), any safety alert, today's events,
// and the way into the sections. "Plan your day" is left out of the first release (Mohamad, 2026-11-05).
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { PETRA_TIME_ZONE, happensOn, radius, space } from '@petra-city/shared';
import { useQuery } from '../../src/content/ContentProvider';
import { ContentStatus } from '../../src/content/ContentStatus';
import { listRecords } from '../../src/content/db';
import { en, isActive } from '../../src/content/text';
import { describeWhen } from '../../src/content/when';
import { APPROVED_IMAGES } from '../../src/images.generated';
import { useTheme } from '../../src/theme';
import { AppText, Card, Notice, Screen, layout } from '../../src/ui';
import { SearchField } from '../../src/ui/search';

/** The home image for the hour in Petra; an approved one only (a slot not approved yet falls back to one that is). */
function momentImage(now: Date) {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: PETRA_TIME_ZONE, hour: '2-digit', hour12: false }).format(now),
  );
  const slot = hour >= 5 && hour < 15 ? 'home-morning' : hour >= 15 && hour < 19 ? 'home-sunset' : 'home-night';
  return APPROVED_IMAGES[slot] ?? APPROVED_IMAGES['home-sunset'] ?? APPROVED_IMAGES['home-morning'] ?? null;
}

export default function Home() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const alerts = useQuery((db) => listRecords(db, 'alerts'), []) ?? [];
  const events = useQuery((db) => listRecords(db, 'events'), []) ?? [];
  const now = new Date();
  const active = alerts.filter((a) => isActive(a, now));
  const today = events.filter((e) => happensOn(e, now));
  const image = momentImage(now);
  const links = [
    { key: 'explore', href: '/explore' },
    { key: 'trails', href: '/trails' },
    { key: 'experiences', href: '/experiences' },
    { key: 'services', href: '/services' },
  ] as const;
  return (
    <Screen eyebrow={t('home.eyebrow')} title={t('home.title')}>
      {image && (
        <View style={styles.hero}>
          <Image source={image.source} style={styles.heroImage} contentFit="cover" accessibilityIgnoresInvertColors />
          {image.artisticLabel && (
            <View style={[styles.label, { backgroundColor: colors.bg }]}>
              <AppText variant="small" tone="text">
                {t('record.artistic')}
              </AppText>
            </View>
          )}
        </View>
      )}
      <ContentStatus />
      {active.map((alert) => (
        <Notice key={alert.id} kind="attention">
          <AppText variant="strong" tone="onAttention">
            {en(alert.title)}
          </AppText>
          <AppText tone="onAttention">{en(alert.message)}</AppText>
        </Notice>
      ))}
      <SearchField onPress={() => router.push('/search')} />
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
      <View style={[layout.section, layout.gap]}>
        {links.map((link) => (
          <Card key={link.key} onPress={() => router.push(link.href)} label={t(`home.links.${link.key}.title`)}>
            <AppText variant="title" tone="text">
              {t(`home.links.${link.key}.title`)}
            </AppText>
            <AppText tone="muted">{t(`home.links.${link.key}.text`)}</AppText>
          </Card>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { marginBottom: space['4'], borderRadius: radius.xl, overflow: 'hidden' },
  heroImage: { width: '100%', aspectRatio: 4 / 5 },
  label: {
    position: 'absolute',
    top: space['3'],
    start: space['3'],
    paddingHorizontal: space['3'],
    paddingVertical: space['1'],
    borderRadius: radius.full,
  },
});
