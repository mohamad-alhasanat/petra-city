// Provider Mode → My listings (M2.3; Mohamad, 2026-11-07): the provider's listings and offers, each with where it
// stands (waiting for review, live, a change waiting, not approved with the reason, taken off the app). Adding or
// changing one sends it for review; the app keeps the approved version meanwhile (Q86). Needs a connection.
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { BadgePercent, Store } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { canMakeOffers, formatJod, space } from '@petra-city/shared';
import type { ListingState, ProviderListing, ProviderListings, ProviderOfferView } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { formText } from '../../src/account/errors';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../../src/ui';

/** Where a listing stands, in the quiet sand (live), or the ember of attention (not approved). */
function StateLine({ state }: { state: ListingState }) {
  const { t } = useTranslation();
  return (
    <AppText variant="eyebrow" tone={state === 'sent_back' ? 'text' : state === 'live' ? 'highlight' : 'muted'}>
      {t(`provider.state.${state}`)}
    </AppText>
  );
}

function ListingCard({ item, onPress }: { item: ProviderListing; onPress: () => void }) {
  const { t } = useTranslation();
  const { listing } = item;
  const price =
    listing.price_fils !== null && listing.price_unit
      ? t('record.priceAmount', {
          amount: formatJod(listing.price_fils),
          unit: t(`record.priceUnits.${listing.price_unit}`),
        })
      : listing.price_info;
  return (
    <Card onPress={item.state === 'removed' ? undefined : onPress} label={listing.name}>
      <StateLine state={item.state} />
      <AppText variant="title" tone="text">
        {listing.name}
      </AppText>
      {price ? <AppText tone="muted">{price}</AppText> : null}
      {item.state === 'sent_back' && item.review_note && (
        <AppText style={styles.reason}>{t('provider.reason', { note: item.review_note })}</AppText>
      )}
    </Card>
  );
}

function OfferCard({ item, onPress }: { item: ProviderOfferView; onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Card onPress={item.state === 'removed' ? undefined : onPress} label={item.offer.title}>
      <StateLine state={item.state} />
      <AppText variant="title" tone="text">
        {item.offer.title}
      </AppText>
      <AppText tone="muted">
        {t('provider.offerLine', { listing: item.listing_name, until: item.offer.ends_on })}
      </AppText>
      {item.state === 'sent_back' && item.review_note && (
        <AppText style={styles.reason}>{t('provider.reason', { note: item.review_note })}</AppText>
      )}
    </Card>
  );
}

export default function MyListings() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { authed, state } = useAccount();
  const [data, setData] = useState<ProviderListings | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await authed<ProviderListings>('/account/listings'));
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [authed]);
  // Mohamad's decisions arrive while the screen is away: loaded again each time it opens.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const category = state.status === 'signed_in' ? state.view.provider?.category : undefined;
  const offersAllowed = category ? canMakeOffers(category) : false;
  const openListing = (id?: string) => router.push({ pathname: '/provider/listing', params: id ? { id } : {} });
  const openOffer = (id?: string) => router.push({ pathname: '/provider/offer', params: id ? { id } : {} });
  const liveListings = data?.listings.filter((l) => l.state !== 'removed') ?? [];

  return (
    <Screen
      eyebrow={t('account.mode.provider')}
      title={t('provider.title')}
      footer={<Button label={t('provider.add')} onPress={() => openListing()} disabled={loading && !data} />}
    >
      <Stack.Screen options={{ title: '' }} />
      <AppText tone="muted" style={layout.gapBelow}>
        {t('provider.intro')}
      </AppText>

      {loading && !data && (
        <View style={styles.center}>
          <ActivityIndicator color={colors.highlight} />
          <AppText tone="muted">{t('provider.loading')}</AppText>
        </View>
      )}

      {error !== null && (
        <Notice kind="attention">
          <AppText tone="onAttention">{formText(t, error)}</AppText>
          <View style={layout.section}>
            <Button kind="secondary" label={t('provider.retry')} onPress={() => void load()} />
          </View>
        </Notice>
      )}

      {data && data.listings.length === 0 && (
        <Card>
          <View style={styles.empty}>
            <Store color={colors.highlight} size={32} strokeWidth={2} />
            <AppText variant="title" tone="text">
              {t('provider.empty.title')}
            </AppText>
            <AppText tone="muted" style={styles.centerText}>
              {t('provider.empty.text')}
            </AppText>
          </View>
        </Card>
      )}

      {data && data.listings.length > 0 && (
        <View style={layout.gap}>
          {data.listings.map((item) => (
            <ListingCard key={item.id} item={item} onPress={() => openListing(item.id)} />
          ))}
        </View>
      )}

      {data && offersAllowed && liveListings.length > 0 && (
        <View style={[layout.section, layout.gap]}>
          <AppText variant="eyebrow" tone="highlight">
            {t('provider.offers')}
          </AppText>
          {data.offers.length === 0 && (
            <Card>
              <View style={styles.empty}>
                <BadgePercent color={colors.highlight} size={28} strokeWidth={2} />
                <AppText tone="muted" style={styles.centerText}>
                  {t('provider.noOffers')}
                </AppText>
              </View>
            </Card>
          )}
          {data.offers.map((item) => (
            <OfferCard key={item.id} item={item} onPress={() => openOffer(item.id)} />
          ))}
          <Button kind="secondary" label={t('provider.addOffer')} onPress={() => openOffer()} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: space['3'], paddingVertical: space['8'] },
  empty: { alignItems: 'center', gap: space['2'], paddingVertical: space['4'] },
  centerText: { textAlign: 'center' },
  reason: { marginTop: space['2'] },
});
