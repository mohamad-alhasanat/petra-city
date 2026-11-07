// Parts of the record pages (task 2.3), in the layout Mohamad approved from the dashboard preview (Q58).
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import {
  WEEK_DAYS,
  formatJod,
  periodCovers,
  petraDay,
  radius,
  space,
  todayHours,
  touchTargetMin,
} from '@petra-city/shared';
import type { HoursInput } from '@petra-city/shared';
import { reportEmail } from '../config';
import { useContent, useQuery } from '../content/ContentProvider';
import { mediaFile } from '../content/db';
import { downloadMediaFile } from '../content/sync';
import { en } from '../content/text';
import { optionLabel, useOptionLabels } from '../content/options';
import { useTheme } from '../theme';
import { AppText, Button, Card, MediaImage } from './index';

type Values = Readonly<Record<string, unknown>>;

/** The media details of these ids (alt text, label, duration), from the content's media list. */
function useMediaDetails(ids: readonly string[]) {
  return (
    useQuery(
      async (db) => {
        if (ids.length === 0) return [];
        const rows = await db.getAllAsync<{ data: string }>(
          `SELECT r.data FROM records r WHERE r.kind = 'media' AND r.id IN (${ids.map(() => '?').join(',')})`,
          ...ids,
        );
        const byId = new Map(
          rows.map((r) => [(JSON.parse(r.data) as { id: string }).id, JSON.parse(r.data) as Values]),
        );
        return ids.map((id) => byId.get(id)).filter((m): m is Values => m !== undefined);
      },
      [ids.join()],
    ) ?? []
  );
}

/** Large photos, swiped sideways. No "Artistic image" label is shown (Mohamad, 2026-11-05, Q38). */
export function Gallery({ ids, height = 300 }: { ids: readonly string[]; height?: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const media = useMediaDetails(ids);
  const [index, setIndex] = useState(0);
  if (ids.length === 0) {
    return (
      <View style={[styles.empty, { height: height * 0.7, backgroundColor: colors.surface }]}>
        <AppText tone="muted">{t('record.noPhoto')}</AppText>
      </View>
    );
  }
  return (
    <View>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
      >
        {ids.map((id) => {
          const m = media.find((x) => x.id === id);
          return (
            <View key={id}>
              <MediaImage id={id} alt={en(m?.alt)} style={{ width, height }} />
            </View>
          );
        })}
      </ScrollView>
      {ids.length > 1 && (
        <View style={[styles.pill, styles.counter, { backgroundColor: colors.bg }]}>
          <AppText variant="small" tone="text">
            {index + 1} / {ids.length}
          </AppText>
        </View>
      )}
    </View>
  );
}

/** An audio guide: an optional download; then it plays offline. */
export function AudioGuide({ ids }: { ids: readonly string[] }) {
  const { t } = useTranslation();
  const media = useMediaDetails(ids);
  if (ids.length === 0) return null;
  return (
    <Card style={styles.card}>
      <AppText variant="title" tone="highlight">
        {t('record.audio')}
      </AppText>
      {ids.map((id) => (
        <AudioItem key={id} id={id} title={en(media.find((m) => m.id === id)?.alt)} />
      ))}
    </Card>
  );
}

function AudioItem({ id, title }: { id: string; title: string }) {
  const { t } = useTranslation();
  const { db, refresh } = useContent();
  const uri = useQuery((database) => mediaFile(database, id), [id]);
  const size = useQuery(
    (database) => database.getFirstAsync<{ bytes: number }>('SELECT bytes FROM media WHERE id = ?', id),
    [id],
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const player = useAudioPlayer(uri ? { uri } : undefined);
  const status = useAudioPlayerStatus(player);
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  async function download() {
    if (!db) return;
    setBusy(true);
    setFailed(false);
    try {
      await downloadMediaFile(db, id);
      refresh();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.audio}>
      {title !== '' && (
        <AppText variant="strong" tone="text">
          {title}
        </AppText>
      )}
      {uri ? (
        <View style={styles.row}>
          <Button
            kind="secondary"
            label={status.playing ? t('record.pause') : t('record.play')}
            onPress={() => (status.playing ? player.pause() : player.play())}
          />
          <AppText tone="muted">
            {mmss(status.currentTime)} / {mmss(status.duration)}
          </AppText>
        </View>
      ) : (
        <>
          <Button
            kind="secondary"
            disabled={busy}
            label={
              busy
                ? t('record.downloading')
                : t('record.downloadAudio', { size: size ? (size.bytes / 1024 / 1024).toFixed(1) : '…' })
            }
            onPress={() => void download()}
          />
          {failed && <AppText tone="muted">{t('record.downloadFailed')}</AppText>}
        </>
      )}
    </View>
  );
}

/** "Open today, 06:00–18:00" (Petra time), or nothing when no hours were entered. */
export function TodayLine({ hours }: { hours: HoursInput | null | undefined }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const today = todayHours(hours, new Date());
  if (today.state === 'none') return null;
  if (today.state === 'closed') {
    return (
      <View style={[styles.pill, styles.closed, { backgroundColor: colors.attention }]}>
        <AppText variant="strong" tone="onAttention">
          {t('record.closedToday')}
        </AppText>
      </View>
    );
  }
  return (
    <AppText variant="strong" tone="text" style={styles.gap}>
      {today.state === 'open'
        ? t('record.openToday', { open: today.open, close: today.close })
        : t('record.unknownToday')}
    </AppText>
  );
}

/** The week's hours for the season that covers today, and the exceptions. */
export function HoursTable({ hours }: { hours: HoursInput | null | undefined }) {
  const { t } = useTranslation();
  const period = hours?.periods.find((p) => periodCovers(p, petraDay(new Date()).monthDay));
  if (!hours || !period) return null;
  return (
    <View style={styles.gap}>
      <AppText variant="eyebrow" tone="muted">
        {t('record.hours')}
        {en(period.label) ? ` · ${en(period.label)}` : ''}
      </AppText>
      {WEEK_DAYS.map((day) => {
        const v = period.days[day];
        return (
          <View key={day} style={styles.hoursRow}>
            <AppText tone="muted">{t(`days.${day}`)}</AppText>
            <AppText tone="text">
              {v === null ? t('record.notKnown') : v === 'closed' ? t('record.closed') : `${v.open}–${v.close}`}
            </AppText>
          </View>
        );
      })}
      {en(hours.note) !== '' && <AppText style={styles.gap}>{en(hours.note)}</AppText>}
    </View>
  );
}

/** A link inside the app's text style (sand, underlined), at least 44 pt tall. */
export function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={styles.link}>
      <AppText variant="strong" tone="highlight" style={styles.underline}>
        {label}
      </AppText>
    </Pressable>
  );
}

/**
 * A listing's price (M2): one price in JOD with its unit, or a restaurant's price range in words (`priceInWords`). A
 * provider's phone, WhatsApp and website are never shown: visitors book in the app (Q89). Nothing when there is no price.
 */
export function PriceCard({ record, priceInWords = false }: { record: Values; priceInWords?: boolean }) {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  const fils = typeof record.price_fils === 'number' ? record.price_fils : null;
  const unit = typeof record.price_unit === 'string' && record.price_unit !== '' ? record.price_unit : null;
  const range = priceInWords ? en(record.price_info) : '';
  if ((fils === null || !unit) && range === '') return null;
  return (
    <Card style={styles.card}>
      {fils !== null && unit && (
        <AppText variant="title" tone="text">
          {t('record.priceAmount', {
            amount: formatJod(fils),
            unit: optionLabel(labels, 'price_unit', unit, t(`record.priceUnits.${unit}`, { defaultValue: unit })),
          })}
        </AppText>
      )}
      {range !== '' && (
        <AppText variant="strong" tone="text">
          {t('record.priceRange', { range })}
        </AppText>
      )}
    </Card>
  );
}

/** "Report an error": an email to Petra City with the record's name (Q33, address Q59). */
export function ReportLink({ name }: { name: string }) {
  const { t } = useTranslation();
  if (!reportEmail) return null;
  const subject = encodeURIComponent(t('record.reportSubject', { name }));
  const body = encodeURIComponent(t('record.reportBody', { name }));
  return (
    <TextLink
      label={t('record.report')}
      onPress={() => void Linking.openURL(`mailto:${reportEmail}?subject=${subject}&body=${body}`)}
    />
  );
}

/** The one primary action, at the bottom within thumb reach (BRAND.md): the route there, offline (task 3.2). */
export function GoBar({ kind, id }: { kind: 'places' | 'amenities' | 'trails'; id: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  return <Button label={t('record.go')} onPress={() => router.push({ pathname: '/go', params: { kind, id } })} />;
}

export const detailStyles = StyleSheet.create({
  body: { padding: space['5'], paddingBottom: space['8'] },
  gap: { marginTop: space['3'] },
});

const styles = StyleSheet.create({
  empty: { alignItems: 'center', justifyContent: 'center' },
  pill: { position: 'absolute', paddingHorizontal: space['3'], paddingVertical: space['1'], borderRadius: radius.full },
  counter: { bottom: space['3'], end: space['3'] },
  closed: { position: 'relative', alignSelf: 'flex-start', marginTop: space['3'] },
  card: { marginTop: space['4'], gap: space['2'] },
  audio: { gap: space['2'], marginTop: space['2'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  gap: { marginTop: space['3'] },
  hoursRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: space['1'] },
  link: { minHeight: touchTargetMin, justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
});
