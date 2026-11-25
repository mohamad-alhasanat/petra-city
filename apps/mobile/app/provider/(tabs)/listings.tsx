// Provider Mode → Listings (M2.3; its own tab from 2026-11-08, Q91): the provider's listings with where each stands
// (not sent yet, waiting for review, live, a change waiting, sent back with the reason) and its quality (Q94),
// filtered by state. A listing not sent yet continues in Add a listing (B1).
// Offers are behind "Listings | Offers" here, except for a restaurant, which has an Offers tab. Adding or changing
// anything sends it for review; the app keeps the approved version meanwhile (Q86). Needs a connection.
import { useRouter } from 'expo-router';
import { Store } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { canMakeOffers, space } from '@petra-city/shared';
import type { ProviderListing } from '@petra-city/shared';
import { useAccount } from '../../../src/account/AccountProvider';
import { ListingCard, LoadError, Loading, OffersList, listingHref } from '../../../src/provider/cards';
import { useProviderListings } from '../../../src/provider/useProviderListings';
import { useTheme } from '../../../src/theme';
import { AppText, Button, Card, Screen, layout } from '../../../src/ui';
import { Segmented } from '../../../src/ui/choices';
import { Chips } from '../../../src/ui/lists';

const FILTERS = ['all', 'live', 'review', 'change', 'draft'] as const;
type Filter = (typeof FILTERS)[number];

const SHOWN: Record<Filter, (item: ProviderListing) => boolean> = {
  all: () => true,
  // A listing out of the app for its licence documents (Stage F6) is not live.
  live: (item) => item.live && !item.paused,
  review: (item) => item.state === 'waiting' || item.state === 'change_waiting',
  change: (item) => item.state === 'sent_back',
  draft: (item) => item.state === 'draft',
};

export default function Listings() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { state } = useAccount();
  const { data, error, loading, reload } = useProviderListings();
  const [view, setView] = useState<'listings' | 'offers'>('listings');
  const [filter, setFilter] = useState<Filter>('all');
  const provider = state.status === 'signed_in' ? state.view.provider : null;
  if (!provider) return null;

  const offersHere = canMakeOffers(provider.category) && provider.category !== 'restaurant';
  const showOffers = offersHere && view === 'offers';
  const anyListing = (data?.listings.length ?? 0) > 0;
  const openListing = (item?: ProviderListing) => router.push(listingHref(item));
  const openOffer = (id?: string) => router.push({ pathname: '/provider/offer', params: id ? { id } : {} });
  const shown = (data?.listings ?? []).filter(SHOWN[filter]);

  return (
    <Screen
      eyebrow={t('account.mode.provider')}
      title={t('providerTabs.listings')}
      footer={
        showOffers ? (
          <Button label={t('provider.addOffer')} onPress={() => openOffer()} disabled={!anyListing} />
        ) : (
          <Button label={t('provider.add')} onPress={() => openListing()} disabled={loading && !data} />
        )
      }
    >
      {offersHere && (
        <View style={layout.gapBelow}>
          <Segmented
            label={t('providerTabs.listings')}
            items={[
              { key: 'listings', label: t('provider.view.listings') },
              { key: 'offers', label: t('provider.view.offers') },
            ]}
            selected={view}
            onSelect={setView}
          />
        </View>
      )}

      {loading && !data && <Loading />}
      {error !== null && <LoadError error={error} onRetry={() => void reload()} />}

      {data && showOffers && (
        <>
          {!anyListing && (
            <AppText tone="muted" style={layout.gapBelow}>
              {t('provider.offerNeedsListing')}
            </AppText>
          )}
          <OffersList offers={data.offers} onOpen={openOffer} />
        </>
      )}

      {data && !showOffers && (
        <>
          <AppText tone="muted" style={layout.gapBelow}>
            {t('provider.intro')}
          </AppText>
          {data.listings.length === 0 ? (
            <Card>
              <View style={styles.empty}>
                <Store color={colors.highlight} size={32} strokeWidth={2} />
                <AppText variant="title" tone="text">
                  {t('provider.empty.title')}
                </AppText>
                <AppText tone="muted" style={styles.centerText}>
                  {t(provider.category === 'accommodation' ? 'provider.empty.textStay' : 'provider.empty.text')}
                </AppText>
              </View>
            </Card>
          ) : (
            <>
              <View style={layout.gapBelow}>
                <Chips
                  items={FILTERS.map((key) => ({
                    key,
                    label: t(`provider.filter.${key}`, { count: data.listings.filter(SHOWN[key]).length }),
                  }))}
                  selected={filter}
                  onSelect={(key) => setFilter(key as Filter)}
                />
              </View>
              {shown.length === 0 ? (
                <AppText tone="muted">{t('provider.filter.none')}</AppText>
              ) : (
                <View style={layout.gap}>
                  {shown.map((item) => (
                    <ListingCard
                      key={item.id}
                      item={item}
                      category={provider.category}
                      onPress={() => openListing(item)}
                      onRank={() => router.push({ pathname: '/provider/place-in-list', params: { id: item.id } })}
                    />
                  ))}
                </View>
              )}
            </>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: space['2'], paddingVertical: space['4'] },
  centerText: { textAlign: 'center' },
});
