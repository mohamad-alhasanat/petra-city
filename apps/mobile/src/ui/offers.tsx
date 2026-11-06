// Offers on screen (Q66, Q75): the Offers page's cards (the provider's own picture, the deal, the provider, the last
// day), and the offer box on a restaurant's, place to stay's or experience's page.
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@petra-city/shared';
import type { ContentRecord } from '../content/db';
import type { OfferWithProvider } from '../content/offers';
import { en } from '../content/text';
import { PictureView, pictureOf } from './categories';
import { AppText, Card, layout } from './index';
import { RECORD_PATH } from './lists';

/** "30 November 2026": an offer's last day, a calendar date (no time zone shift). */
const dayLabel = (day: unknown) =>
  typeof day === 'string'
    ? new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '';

/** One offer on the Offers page; it opens the provider's page. */
function OfferCard({ item, places }: { item: OfferWithProvider; places: ReadonlyMap<string, ContentRecord> }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { offer, kind, provider } = item;
  const picture = pictureOf(kind, provider, places);
  const providerName = en(provider.name) || en(provider.title);
  return (
    <Card
      label={`${en(offer.title)}, ${providerName}`}
      onPress={() => router.push({ pathname: RECORD_PATH[kind], params: { id: provider.id } })}
      style={styles.flush}
    >
      {picture && <PictureView picture={picture} style={styles.picture} />}
      <View style={styles.body}>
        <AppText variant="eyebrow" tone="highlight">
          {providerName}
        </AppText>
        <AppText variant="title" tone="text">
          {en(offer.title)}
        </AppText>
        <AppText variant="small" tone="muted">
          {t('offers.until', { date: dayLabel(offer.ends_on) })}
        </AppText>
      </View>
    </Card>
  );
}

export function OfferList({
  items,
  places,
}: {
  items: readonly OfferWithProvider[];
  places: readonly ContentRecord[];
}) {
  const placesById = new Map(places.map((p) => [p.id, p]));
  return (
    <View style={layout.gap}>
      {items.map((item) => (
        <OfferCard key={item.offer.id} item={item} places={placesById} />
      ))}
    </View>
  );
}

/** The offers on today on a provider's page: the deal, its details and its last day. */
export function ProviderOffers({ offers }: { offers: readonly ContentRecord[] }) {
  const { t } = useTranslation();
  if (offers.length === 0) return null;
  return (
    <View style={[styles.boxes, layout.gap]}>
      {offers.map((offer) => (
        <Card key={offer.id}>
          <AppText variant="eyebrow" tone="highlight">
            {t('offers.title')}
          </AppText>
          <AppText variant="title" tone="text">
            {en(offer.title)}
          </AppText>
          {en(offer.details) !== '' && <AppText style={styles.details}>{en(offer.details)}</AppText>}
          <AppText variant="small" tone="muted" style={styles.details}>
            {t('offers.until', { date: dayLabel(offer.ends_on) })}
          </AppText>
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flush: { padding: 0, overflow: 'hidden' },
  picture: { width: '100%', aspectRatio: 21 / 9 },
  body: { padding: space['4'], gap: space['1'] },
  boxes: { marginTop: space['4'] },
  details: { marginTop: space['2'] },
});
