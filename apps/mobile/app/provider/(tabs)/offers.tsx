// Provider Mode → Offers (Q91, 2026-11-08): a restaurant's own tab for its offers (Q66, Q75), since it has no bookings.
// Other providers find their offers in Listings. An offer is on one of the provider's own listings.
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useProviderListings } from '../../../src/provider/useProviderListings';
import { LoadError, Loading, OffersList } from '../../../src/provider/cards';
import { AppText, Button, Screen, layout } from '../../../src/ui';

export default function Offers() {
  const { t } = useTranslation();
  const router = useRouter();
  const { data, error, loading, reload } = useProviderListings();
  const anyListing = (data?.listings.length ?? 0) > 0;
  const openOffer = (id?: string) => router.push({ pathname: '/provider/offer', params: id ? { id } : {} });
  return (
    <Screen
      eyebrow={t('account.mode.provider')}
      title={t('providerTabs.offers')}
      footer={<Button label={t('provider.addOffer')} onPress={() => openOffer()} disabled={!anyListing} />}
    >
      {loading && !data && <Loading />}
      {error !== null && <LoadError error={error} onRetry={() => void reload()} />}
      {data && !anyListing && (
        <AppText tone="muted" style={layout.gapBelow}>
          {t('provider.offerNeedsListing')}
        </AppText>
      )}
      {data && <OffersList offers={data.offers} onOpen={openOffer} />}
    </Screen>
  );
}
