// Writing or changing a review (D1, Mohamad 2026-11-11; the canvas's TR2): the listing in a card (with the checked-in
// booking it came from, "Booked through Petra City"), 1 to 5 stars, words if the visitor likes (up to 1,000
// characters), what may be written and that it shows with their first name only (Q125), and one button. It shows at
// once on the listing's page (Q123). Needs a signed-in account and signal.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { LISTING_TYPES, REVIEW_TEXT_MAX, firstName, space } from '@petra-city/shared';
import type { ListingType } from '@petra-city/shared';
import { useAccount } from '../src/account/AccountProvider';
import { fieldProblem } from '../src/account/api';
import { checkAbove, fieldText, formText } from '../src/account/errors';
import { shortDay } from '../src/bookings/parts';
import { savedBookings, useAccountId } from '../src/bookings/store';
import { useQuery } from '../src/content/ContentProvider';
import { getRecord } from '../src/content/db';
import { en } from '../src/content/text';
import { StarPicker } from '../src/reviews/parts';
import { useMyReviews, useReviewActions } from '../src/reviews/store';
import { AppText, Button, Card, Screen } from '../src/ui';
import { Problem, TextField } from '../src/ui/form';

export default function WriteReview() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ type: string; listing: string; booking?: string; review?: string }>();
  const type: ListingType = (LISTING_TYPES as readonly string[]).includes(params.type)
    ? (params.type as ListingType)
    : 'activities';
  const listingId = params.listing;
  const bookingId = params.booking || null;
  const reviewId = params.review || null;
  const { state } = useAccount();
  const accountId = useAccountId();
  const { data } = useMyReviews();
  const { write, change } = useReviewActions();
  const record = useQuery((db) => getRecord(db, type, listingId), [type, listingId]);
  const existing = reviewId ? (data?.reviews.find((r) => r.id === reviewId) ?? null) : null;
  const waiting = bookingId ? (data?.waiting.find((w) => w.booking_id === bookingId) ?? null) : null;
  const booking = bookingId && accountId ? (savedBookings(accountId)?.find((b) => b.id === bookingId) ?? null) : null;

  const [stars, setStars] = useState(existing?.stars ?? 0);
  const [text, setText] = useState(existing?.text ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // A review read from the API after the screen opened fills the form once, unless the visitor already began.
  const filled = useRef(existing !== null);
  useEffect(() => {
    if (filled.current || !existing) return;
    filled.current = true;
    setStars((s) => (s === 0 ? existing.stars : s));
    setText((x) => (x === '' ? (existing.text ?? '') : x));
  }, [existing]);

  if (state.status !== 'signed_in') {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('reviews.writeTitle') }} />
        <Card style={styles.card}>
          <AppText variant="title" tone="text">
            {t('reviews.signInTitle')}
          </AppText>
          <AppText tone="muted">{t('reviews.signInText')}</AppText>
          <View style={styles.action}>
            <Button label={t('signIn.title')} onPress={() => router.replace('/sign-in')} />
          </View>
        </Card>
      </Screen>
    );
  }

  const name =
    (record ? en(record.title ?? record.name) : '') ||
    existing?.listing_name ||
    waiting?.listing_name ||
    booking?.listing_name ||
    '';
  const day = waiting?.day ?? booking?.day ?? null;
  const time = waiting?.start_time ?? booking?.start_time ?? null;
  const fromBooking = bookingId !== null || (existing?.booking_id ?? null) !== null;

  async function send() {
    setBusy(true);
    setError(null);
    try {
      if (reviewId) await change(reviewId, { stars, text: text.trim() === '' ? null : text });
      else {
        await write({
          listing_type: type,
          listing_id: listingId,
          booking_id: bookingId,
          stars,
          text: text.trim() === '' ? null : text,
        });
      }
      router.back();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          {/* A refusal shows next to the button, where the visitor tapped (Mohamad, 2026-11-07). */}
          <Problem
            text={
              formText(t, error, ['stars', 'text']) ??
              checkAbove(t, error, { stars: t('reviews.yourRating'), text: t('reviews.wordsLabel') })
            }
          />
          <Button
            label={busy ? t('common.wait') : reviewId ? t('reviews.save') : t('reviews.send')}
            disabled={busy || stars === 0}
            onPress={() => void send()}
          />
          <AppText variant="small" tone="muted" style={styles.center}>
            {t('reviews.showsAtOnce')}
          </AppText>
        </View>
      }
    >
      <Stack.Screen options={{ title: t('reviews.writeTitle') }} />
      <Card style={styles.card}>
        <AppText variant="title" tone="text">
          {name}
        </AppText>
        {day && time && <AppText tone="muted">{t('reviews.checkedInLine', { day: shortDay(day), time })}</AppText>}
        {fromBooking && (
          <AppText variant="small" tone="highlight">
            {t('reviews.booked')}
          </AppText>
        )}
      </Card>

      <AppText variant="strong" tone="text" style={styles.label}>
        {t('reviews.yourRating')}
      </AppText>
      <StarPicker value={stars} onChange={setStars} />
      <AppText tone={stars ? 'text' : 'muted'} style={styles.center}>
        {stars ? t('reviews.ofFive', { count: stars }) : t('reviews.chooseStars')}
      </AppText>
      <Problem text={fieldText(t, error, 'stars')} />

      <View style={styles.words}>
        <TextField
          label={t('reviews.wordsLabel')}
          value={text}
          onChangeText={setText}
          multiline
          maxLength={REVIEW_TEXT_MAX}
          error={
            // A review's own words for it (the shared ones speak of booking in the app).
            fieldProblem(error, 'text') === 'contact_in_text' ? t('reviews.noContact') : fieldText(t, error, 'text')
          }
        />
        <AppText variant="small" tone="muted" style={styles.count}>
          {t('reviews.chars', { count: text.length, max: REVIEW_TEXT_MAX.toLocaleString('en-GB') })}
        </AppText>
      </View>

      <Card style={styles.card}>
        <AppText variant="strong" tone="text">
          {t('reviews.beforeTitle')}
        </AppText>
        <AppText>{t('reviews.beforeText')}</AppText>
        <AppText tone="muted">{t('reviews.shownAs', { name: firstName(state.view.account.name) })}</AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: space['2'] },
  action: { marginTop: space['3'] },
  label: { marginTop: space['6'], marginBottom: space['2'] },
  center: { textAlign: 'center' },
  words: { marginTop: space['6'] },
  count: { alignSelf: 'flex-end', marginTop: space['1'], marginBottom: space['5'] },
  footer: { gap: space['2'] },
});
