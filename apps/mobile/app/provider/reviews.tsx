// Provider Mode → Reviews (D2, Mohamad 2026-11-11; Q126–Q128; the canvas's P11): the numbers of all the provider's
// listings (the average and the stars in bars), All · Not replied · 1 to 3 stars, and each review with Reply publicly
// (or Change my reply) and Report (or "Reported"). Opened from Account, from Today on Not replied when reviews wait for
// a reply (Q128), and from the "New review" notification.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Star } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { filterProviderReviews, ratingShown, space } from '@petra-city/shared';
import type { ProviderReviewFilter } from '@petra-city/shared';
import { formText } from '../../src/account/errors';
import { LoadError, Loading } from '../../src/provider/cards';
import { RatingSummary } from '../../src/reviews/parts';
import { ProviderReviewCard } from '../../src/reviews/providerParts';
import { useProviderReviews } from '../../src/reviews/providerStore';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Screen, layout } from '../../src/ui';
import { Segmented } from '../../src/ui/choices';
import { Problem } from '../../src/ui/form';

export default function ProviderReviews() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ filter?: string }>();
  const [filter, setFilter] = useState<ProviderReviewFilter>(params.filter === 'not_replied' ? 'not_replied' : 'all');
  const { data, error, reload } = useProviderReviews();
  const shown = data ? filterProviderReviews(data.reviews, filter) : [];

  return (
    <Screen>
      <Stack.Screen options={{ title: t('providerReviews.title') }} />
      {!data && error === null && <Loading />}
      {!data && error !== null && <LoadError error={error} onRetry={() => void reload()} />}

      {data && data.count === 0 && (
        <View style={styles.empty}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.surface }]}>
            <Star size={28} strokeWidth={2} color={colors.highlight} />
          </View>
          <AppText variant="title" tone="text" style={styles.center}>
            {t('providerReviews.emptyTitle')}
          </AppText>
          <AppText tone="muted" style={styles.center}>
            {t('providerReviews.emptyText')}
          </AppText>
          <Button
            kind="secondary"
            label={t('providerReviews.toListings')}
            onPress={() => router.navigate('/provider/listings')}
          />
        </View>
      )}

      {data && data.count > 0 && (
        <View style={layout.gap}>
          {error !== null && <Problem text={formText(t, error)} />}
          <Card>
            <RatingSummary summary={data} />
          </Card>
          {!ratingShown(data.count) && (
            <AppText variant="small" tone="muted">
              {t('providerReviews.fromThird')}
            </AppText>
          )}
          <Segmented
            label={t('providerReviews.filters')}
            items={[
              { key: 'all' as const, label: t('providerReviews.filter.all') },
              {
                key: 'not_replied' as const,
                label: t('providerReviews.filter.notReplied', { count: data.not_replied }),
              },
              { key: 'low' as const, label: t('providerReviews.filter.low') },
            ]}
            selected={filter}
            onSelect={setFilter}
          />
          {shown.length === 0 ? (
            <AppText tone="muted" style={styles.noneHere}>
              {filter === 'low' ? t('providerReviews.noneLow') : t('providerReviews.noneWaiting')}
            </AppText>
          ) : (
            shown.map((review) => (
              <ProviderReviewCard
                key={review.id}
                review={review}
                onReply={() => router.push({ pathname: '/provider/reply', params: { id: review.id } })}
                onReport={() => router.push({ pathname: '/provider/report', params: { id: review.id } })}
              />
            ))
          )}
          <AppText variant="small" tone="muted" style={styles.rule}>
            {t('providerReviews.rule')}
          </AppText>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: space['3'], marginTop: space['8'], paddingHorizontal: space['4'] },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  noneHere: { marginTop: space['4'], textAlign: 'center' },
  rule: { marginTop: space['2'] },
});
