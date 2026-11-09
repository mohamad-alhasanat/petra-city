// A provider's page (B3, Mohamad 2026-11-09; Q95), opened from the "Hosted by" card on their listings: their cover
// photo, logo, name, the languages they speak and their about, then their listings in the app. Offline, from the
// content pack. No contact details (Q89): visitors book in the app.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { radius, space } from '@petra-city/shared';
import { useHost, useHostListings } from '../../src/content/hosts';
import { optionLabel, useOptionLabels } from '../../src/content/options';
import { en } from '../../src/content/text';
import { PROVIDER_APP_CATEGORY } from '../../src/provider/cards';
import { useTheme } from '../../src/theme';
import { AppText, Card, MediaImage, Screen, layout } from '../../src/ui';
import { detailStyles } from '../../src/ui/detail';
import { hostStyles, languagesLine } from '../../src/ui/host';
import { PlaceCard } from '../../src/ui/lists';
import { Monogram } from '../../src/ui/rows';

const LOGO = space['16'] + space['2'];

export default function HostPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const labels = useOptionLabels();
  const host = useHost(id);
  const listings = useHostListings(id);
  if (host === undefined || listings === undefined) return null;
  if (!host) {
    return (
      <Screen>
        <Stack.Screen options={{ title: '' }} />
        <AppText>{t('record.missing')}</AppText>
      </Screen>
    );
  }
  const languages = languagesLine(t, labels, host.languages);
  const count = listings.places.length + listings.activities.length + listings.amenities.length;
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: '' }} />
      {host.cover ? (
        <MediaImage id={host.cover} alt={t('host.cover', { name: host.name })} style={styles.cover} />
      ) : (
        <View style={[styles.cover, styles.noCover, { backgroundColor: colors.surface }]} />
      )}
      <View style={detailStyles.body}>
        <View style={[styles.logoRing, { backgroundColor: colors.bg }]}>
          {host.logo ? (
            <MediaImage id={host.logo} alt={t('host.logo', { name: host.name })} style={styles.logo} />
          ) : (
            <Monogram name={host.name} size={LOGO} square />
          )}
        </View>
        <AppText variant="eyebrow" tone="highlight" style={detailStyles.gap}>
          {t(`categories.names.${PROVIDER_APP_CATEGORY[host.category]}`)}
        </AppText>
        <AppText variant="display" tone="text">
          {host.name}
        </AppText>
        {languages !== '' && (
          <AppText variant="strong" tone="text" style={detailStyles.gap}>
            {t('host.speaks', { languages })}
          </AppText>
        )}
        {en(host.about)
          .split(/\n{2,}/)
          .filter((p) => p.trim())
          .map((p, i) => (
            <AppText key={i} style={detailStyles.gap}>
              {p}
            </AppText>
          ))}

        <AppText variant="title" tone="text" style={styles.listingsTitle}>
          {t('host.listings', { count })}
        </AppText>
        {count === 0 && <AppText tone="muted">{t('host.noListings')}</AppText>}
        <View style={layout.gap}>
          {listings.places.map((place) => (
            <PlaceCard key={place.id} place={place} />
          ))}
          {listings.activities.map((a) => (
            <Card
              key={a.id}
              label={en(a.title)}
              onPress={() => router.push({ pathname: '/experience/[id]', params: { id: a.id } })}
            >
              <AppText variant="eyebrow" tone="highlight">
                {optionLabel(
                  labels,
                  'activity_kind',
                  a.kind,
                  t(`experiences.kinds.${String(a.kind)}`, { defaultValue: '' }),
                )}
              </AppText>
              <AppText variant="strong" tone="text">
                {en(a.title)}
              </AppText>
            </Card>
          ))}
          {listings.amenities.map((s) => (
            <Card
              key={s.id}
              label={en(s.name)}
              onPress={() => router.push({ pathname: '/service/[id]', params: { id: s.id } })}
            >
              <AppText variant="eyebrow" tone="highlight">
                {optionLabel(labels, 'amenity_type', s.type, t(`amenities.${String(s.type)}`))}
              </AppText>
              <AppText variant="strong" tone="text">
                {en(s.name)}
              </AppText>
            </Card>
          ))}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cover: { width: '100%', height: space['24'] * 2 + space['6'] },
  noCover: { height: space['20'] },
  logoRing: {
    alignSelf: 'flex-start',
    marginTop: -(LOGO / 2 + space['5']),
    padding: space['1'],
    borderRadius: radius.xl,
  },
  logo: { ...hostStyles.logo, width: LOGO, height: LOGO },
  listingsTitle: { marginTop: space['8'], marginBottom: space['3'] },
});
