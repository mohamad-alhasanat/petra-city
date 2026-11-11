// A listing's reviews, all of them (D1, Mohamad 2026-11-11; the canvas's TR1 "Show all"): its numbers from the third
// review (Q124) and its reviews newest first, from the content on the phone (the newest 50 travel in the content).
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { LISTING_TYPES, ratingShown, space } from '@petra-city/shared';
import type { ListingType } from '@petra-city/shared';
import { useQuery } from '../src/content/ContentProvider';
import { getRecord } from '../src/content/db';
import { useHost } from '../src/content/hosts';
import { en } from '../src/content/text';
import { RatingSummary, ReviewItem } from '../src/reviews/parts';
import { useListingReviews } from '../src/reviews/store';
import { useTheme } from '../src/theme';
import { AppText, Card, Screen } from '../src/ui';

export default function ListingReviewsPage() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ type: string; id: string }>();
  const type: ListingType = (LISTING_TYPES as readonly string[]).includes(params.type)
    ? (params.type as ListingType)
    : 'activities';
  const record = useQuery((db) => getRecord(db, type, params.id), [type, params.id]);
  const reviews = useListingReviews(type, params.id);
  const host = useHost(record?.provider_id);
  const hostName = host?.name ?? (typeof record?.provider === 'string' ? record.provider : null);
  if (record === undefined || reviews === undefined) return null;
  const list = reviews?.reviews ?? [];
  return (
    <Screen>
      <Stack.Screen options={{ title: t('reviews.title') }} />
      {record && (
        <AppText variant="display" tone="text" style={styles.name}>
          {en(record.title ?? record.name)}
        </AppText>
      )}
      <Card style={styles.card}>
        {reviews && ratingShown(reviews.count) && <RatingSummary summary={reviews} />}
        {list.length === 0 ? (
          <AppText tone="muted">{t('reviews.none')}</AppText>
        ) : (
          list.map((review, i) => (
            <View
              key={review.id}
              style={
                i > 0 || (reviews && ratingShown(reviews.count))
                  ? [styles.divided, { borderTopColor: colors.border }]
                  : undefined
              }
            >
              <ReviewItem review={review} hostName={hostName} />
            </View>
          ))
        )}
      </Card>
      {reviews && reviews.count > list.length && (
        <AppText variant="small" tone="muted" style={styles.note}>
          {t('reviews.newestShown', { count: list.length })}
        </AppText>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  name: { marginBottom: space['4'] },
  card: { gap: space['4'] },
  divided: { paddingTop: space['4'], borderTopWidth: StyleSheet.hairlineWidth },
  note: { marginTop: space['3'], textAlign: 'center' },
});
