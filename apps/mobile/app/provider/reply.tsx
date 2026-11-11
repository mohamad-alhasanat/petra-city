// Reply publicly to a review (D2, Mohamad 2026-11-11; Q126; the canvas's P11A): the review in short, the reply in the
// provider's words (up to 1,000 characters, no phone numbers, links or emails: Q89), who sees it, and one button.
// "Change my reply" opens it with the reply filled in, "Save reply", and "Remove my reply". The visitor hears of the
// first reply only. Back on Reviews once it is done.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { REVIEW_TEXT_MAX, space } from '@petra-city/shared';
import { fieldProblem } from '../../src/account/api';
import { fieldText, formText } from '../../src/account/errors';
import { LoadError, Loading } from '../../src/provider/cards';
import { QuietButton, ReviewQuote } from '../../src/reviews/providerParts';
import { useProviderReview, useProviderReviewActions } from '../../src/reviews/providerStore';
import { AppText, Button, Notice, Screen, layout } from '../../src/ui';
import { Problem, TextField } from '../../src/ui/form';

export default function ReviewReply() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: review, loaded, error: loadError, reload } = useProviderReview(id);
  const { reply, removeReply } = useProviderReviewActions();
  // Null until the provider types: the reply so far (when changing it) fills the box.
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const text = typed ?? review?.reply ?? '';
  const changing = review?.reply != null;

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      router.back();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const textError =
    fieldProblem(error, 'text') === 'contact_in_text'
      ? t('providerReviews.noContactReply')
      : fieldText(t, error, 'text');

  return (
    <Screen
      footer={
        review && (
          <Button
            label={busy ? t('common.wait') : changing ? t('providerReviews.save') : t('providerReviews.post')}
            disabled={busy || text.trim().length === 0}
            onPress={() => void run(() => reply(review.id, text))}
          />
        )
      }
    >
      <Stack.Screen options={{ title: t('providerReviews.replyTitle') }} />
      {!review && !loaded && loadError === null && <Loading />}
      {!review && loadError !== null && <LoadError error={loadError} onRetry={() => void reload()} />}
      {!review && loaded && loadError === null && <Problem text={t('accountErrors.not_found')} />}
      {review && (
        <View style={layout.gap}>
          <ReviewQuote review={review} />
          <View>
            <TextField
              label={t('providerReviews.replyLabel')}
              hint={t('providerReviews.noContactHint')}
              value={text}
              onChangeText={setTyped}
              multiline
              maxLength={REVIEW_TEXT_MAX}
              error={textError}
              autoFocus={!changing}
            />
            <View style={styles.count}>
              <AppText variant="small" tone="muted">
                {t('reviews.chars', { count: text.length, max: REVIEW_TEXT_MAX })}
              </AppText>
            </View>
          </View>
          <Notice>
            <AppText>
              {changing
                ? t('providerReviews.replyInfoChange', { name: review.name || t('reviews.aVisitor') })
                : t('providerReviews.replyInfo', { name: review.name || t('reviews.aVisitor') })}
            </AppText>
          </Notice>
          <Problem text={formText(t, error, ['text'])} />
          {changing && (
            <View style={styles.remove}>
              <QuietButton
                label={t('providerReviews.remove')}
                disabled={busy}
                onPress={() => void run(() => removeReply(review.id))}
              />
            </View>
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  count: { alignItems: 'flex-end', marginTop: space['1'] },
  remove: { alignItems: 'center' },
});
