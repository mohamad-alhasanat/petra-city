// My reviews (D1, Mohamad 2026-11-11; the canvas's TR3): the checked-in bookings waiting for a review, then the
// visitor's reviews, each with its listing, stars, month, words and the provider's reply (D2), to change or delete
// (permanent, Q90). Saved on the phone for the account, so the list shows without signal; changing needs signal.
import { Stack, useRouter } from 'expo-router';
import { Star } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import type { MyReviewView, ReviewWaitingView } from '@petra-city/shared';
import { formText } from '../src/account/errors';
import { shortDay } from '../src/bookings/parts';
import { useQuery } from '../src/content/ContentProvider';
import { getRecord } from '../src/content/db';
import { monthWords, Stars } from '../src/reviews/parts';
import { useMyReviews, useReviewActions } from '../src/reviews/store';
import { useTheme } from '../src/theme';
import { AppText, Button, Card, MediaImage, Notice, Screen, layout } from '../src/ui';
import { Problem } from '../src/ui/form';
import { RECORD_PATH } from '../src/ui/lists';

export default function MyReviews() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { data, offline, error, reload } = useMyReviews();
  const { remove } = useReviewActions();
  const [deleting, setDeleting] = useState<string | null>(null);
  // A delete that failed: its message shows in that review's card, where the visitor tapped.
  const [failed, setFailed] = useState<{ readonly id: string; readonly error: unknown } | null>(null);

  if (!data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('reviews.myTitle') }} />
        {error !== null ? (
          <>
            <Notice kind="attention">
              <AppText tone="onAttention">{formText(t, error)}</AppText>
            </Notice>
            <View style={layout.section}>
              <Button kind="secondary" label={t('provider.retry')} onPress={() => void reload()} />
            </View>
          </>
        ) : (
          <ActivityIndicator color={colors.highlight} style={styles.loading} />
        )}
      </Screen>
    );
  }

  const write = (w: ReviewWaitingView) =>
    router.push({
      pathname: '/write-review',
      params: { type: w.listing_type, listing: w.listing_id, booking: w.booking_id },
    });
  const change = (r: MyReviewView) =>
    router.push({ pathname: '/write-review', params: { type: r.listing_type, listing: r.listing_id, review: r.id } });

  function confirmDelete(r: MyReviewView) {
    Alert.alert(t('reviews.deleteTitle'), t('reviews.deleteText'), [
      { text: t('reviews.deleteNo'), style: 'cancel' },
      { text: t('reviews.deleteYes'), style: 'destructive', onPress: () => void destroy(r) },
    ]);
  }

  async function destroy(r: MyReviewView) {
    setDeleting(r.id);
    setFailed(null);
    try {
      await remove(r.id);
      await reload();
    } catch (e) {
      setFailed({ id: r.id, error: e });
    } finally {
      setDeleting(null);
    }
  }

  const empty = data.reviews.length === 0 && data.waiting.length === 0;
  return (
    <Screen>
      <Stack.Screen options={{ title: t('reviews.myTitle') }} />
      {offline && (
        <AppText variant="small" tone="muted" style={styles.note}>
          {t('reviews.savedOffline')}
        </AppText>
      )}
      {empty && (
        <Card>
          <View style={styles.empty}>
            <Star color={colors.highlight} size={32} strokeWidth={2} />
            <AppText variant="title" tone="text">
              {t('reviews.emptyTitle')}
            </AppText>
            <AppText tone="muted" style={styles.centerText}>
              {t('reviews.emptyText')}
            </AppText>
            <View style={styles.action}>
              <Button kind="outline" label={t('bookings.explore')} onPress={() => router.push('/')} />
            </View>
          </View>
        </Card>
      )}

      {data.waiting.length > 0 && (
        <View style={styles.group}>
          <AppText variant="eyebrow" tone="highlight">
            {t('reviews.waitingTitle')}
          </AppText>
          {data.waiting.map((w) => (
            <Card key={w.booking_id} style={styles.card}>
              <ListingHead type={w.listing_type} id={w.listing_id} name={w.listing_name} />
              <AppText tone="muted">{t('reviews.checkedInLine', { day: shortDay(w.day), time: w.start_time })}</AppText>
              <Button kind="outline" label={t('reviews.write')} onPress={() => write(w)} />
            </Card>
          ))}
        </View>
      )}

      {data.reviews.length > 0 && (
        <View style={styles.group}>
          <AppText variant="eyebrow" tone="highlight">
            {t('reviews.yoursTitle')}
          </AppText>
          {data.reviews.map((r) => (
            <Card key={r.id} style={styles.card}>
              <ListingHead type={r.listing_type} id={r.listing_id} name={r.listing_name} />
              <View
                style={styles.starsLine}
                accessible
                accessibilityLabel={`${t('reviews.stars', { count: r.stars })}, ${monthWords(r.created_at)}`}
              >
                <Stars value={r.stars} />
                <AppText variant="small" tone="muted">
                  {monthWords(r.created_at)}
                </AppText>
              </View>
              {r.text && <AppText>{r.text}</AppText>}
              {r.reply && (
                <View style={[styles.reply, { borderStartColor: colors.highlight }]}>
                  <AppText variant="small" tone="highlight">
                    {t('reviews.replyFromHost')}
                  </AppText>
                  <AppText variant="small">{r.reply}</AppText>
                </View>
              )}
              <View style={styles.actions}>
                <View style={styles.grow}>
                  <Button
                    kind="outline"
                    label={t('reviews.changeShort')}
                    onPress={() => change(r)}
                    disabled={deleting !== null}
                  />
                </View>
                <Pressable
                  onPress={() => confirmDelete(r)}
                  disabled={deleting !== null}
                  accessibilityRole="button"
                  accessibilityLabel={t('reviews.deleteA11y', { name: r.listing_name })}
                  style={({ pressed }) => [styles.quiet, (pressed || deleting === r.id) && styles.pressed]}
                >
                  <AppText variant="strong" tone="muted">
                    {deleting === r.id ? t('common.wait') : t('reviews.delete')}
                  </AppText>
                </Pressable>
              </View>
              {failed?.id === r.id && <Problem text={formText(t, failed.error)} />}
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

/** The listing's first photo and name; opens its page while it is in the guide on this phone. */
function ListingHead({ type, id, name }: { type: MyReviewView['listing_type']; id: string; name: string }) {
  const router = useRouter();
  const record = useQuery((db) => getRecord(db, type, id), [type, id]);
  const photo = (record?.gallery as string[] | undefined)?.[0] ?? null;
  const body = (
    <>
      <MediaImage id={photo} alt="" style={styles.photo} />
      <AppText variant="title" tone="text" style={styles.grow} numberOfLines={2}>
        {name}
      </AppText>
    </>
  );
  if (!record) return <View style={styles.head}>{body}</View>;
  return (
    <Pressable
      onPress={() => router.push({ pathname: RECORD_PATH[type], params: { id } })}
      accessibilityRole="link"
      accessibilityLabel={name}
      style={({ pressed }) => [styles.head, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space['8'] },
  note: { marginBottom: space['3'], textAlign: 'center' },
  empty: { alignItems: 'center', gap: space['2'], paddingVertical: space['4'] },
  centerText: { textAlign: 'center' },
  action: { alignSelf: 'stretch', marginTop: space['3'] },
  group: { gap: space['3'], marginBottom: space['6'] },
  card: { gap: space['3'] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space['3'], minHeight: touchTargetMin },
  photo: { width: 48, height: 48, borderRadius: radius.md },
  grow: { flex: 1 },
  starsLine: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  reply: { paddingStart: space['3'], borderStartWidth: 2, gap: space['1'] },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  quiet: {
    minHeight: touchTargetMin,
    minWidth: touchTargetMin,
    paddingHorizontal: space['4'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
});
