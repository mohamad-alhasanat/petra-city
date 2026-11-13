// Report a review (D2, Mohamad 2026-11-11; Q127; the canvas's P11B): the review in short, when Petra City removes a
// review (the Terms of Use §5), the reason in the provider's own words (up to 500 characters, no phone numbers, links
// or emails: Q89), what happens next, and one button. The review stays in the app until Petra City decides (D3).
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { REVIEW_REASON_MAX, space } from '@petra-city/shared';
import { AccountApiError, fieldProblem } from '../../src/account/api';
import { fieldText, formText } from '../../src/account/errors';
import { LoadError, Loading } from '../../src/provider/cards';
import { ReviewQuote, mayReport } from '../../src/reviews/providerParts';
import { useProviderReview, useProviderReviewActions } from '../../src/reviews/providerStore';
import { AppText, Button, Notice, Screen, layout } from '../../src/ui';
import { Problem, TextField } from '../../src/ui/form';

export default function ReviewReport() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: review, loaded, error: loadError, reload } = useProviderReview(id);
  const { report } = useProviderReviewActions();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // Reported and waiting, or kept by Petra City and not changed since (Q130): not sent again.
  const already = review ? !mayReport(review) : false;
  const kept = already && review?.report_kept_at != null;

  async function send() {
    if (!review) return;
    setBusy(true);
    setError(null);
    try {
      await report(review.id, reason);
      router.back();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const reasonError =
    fieldProblem(error, 'reason') === 'contact_in_text'
      ? t('providerReviews.noContactReason')
      : fieldText(t, error, 'reason');
  const problem = kept
    ? t('providerReviews.alreadyKept')
    : already || (error instanceof AccountApiError && error.code === 'not_allowed_now')
      ? t('providerReviews.alreadyReported')
      : formText(t, error, ['reason']);

  return (
    <Screen
      footer={
        review && (
          <Button
            label={busy ? t('common.wait') : t('providerReviews.send')}
            disabled={busy || already || reason.trim().length === 0}
            onPress={() => void send()}
          />
        )
      }
    >
      <Stack.Screen options={{ title: t('providerReviews.reportTitle') }} />
      {!review && !loaded && loadError === null && <Loading />}
      {!review && loadError !== null && <LoadError error={loadError} onRetry={() => void reload()} />}
      {!review && loaded && loadError === null && <Problem text={t('accountErrors.not_found')} />}
      {review && (
        <View style={layout.gap}>
          <ReviewQuote review={review} />
          <AppText tone="body">{t('providerReviews.reportRules')}</AppText>
          <View>
            <TextField
              label={t('providerReviews.reportLabel')}
              hint={t('providerReviews.noContactHint')}
              value={reason}
              onChangeText={setReason}
              multiline
              maxLength={REVIEW_REASON_MAX}
              error={reasonError}
              autoFocus={!already}
            />
            <View style={styles.count}>
              <AppText variant="small" tone="muted">
                {t('reviews.chars', { count: reason.length, max: REVIEW_REASON_MAX })}
              </AppText>
            </View>
          </View>
          <Notice>
            <AppText>{t('providerReviews.reportInfo')}</AppText>
          </Notice>
          <Problem text={problem} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  count: { alignItems: 'flex-end', marginTop: space['1'] },
});
