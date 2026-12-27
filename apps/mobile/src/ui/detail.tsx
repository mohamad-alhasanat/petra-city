// Parts of the record pages (task 2.3), in the layout Mohamad approved from the dashboard preview (Q58).
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useRouter } from 'expo-router';
import { Check, Languages, Users, X } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import {
  WEEK_DAYS,
  availabilityId,
  formatJod,
  periodCovers,
  petraDate,
  petraDay,
  radius,
  space,
  todayHours,
  touchTargetMin,
} from '@petra-city/shared';
import type { AvailabilityStatus, HoursInput, ListingType } from '@petra-city/shared';
import { reportEmail } from '../config';
import { useContent, useQuery } from '../content/ContentProvider';
import { getRecord, mediaFile } from '../content/db';
import { downloadMediaFile } from '../content/sync';
import { en } from '../content/text';
import { optionLabel, unitLabel, useOptionLabels } from '../content/options';
import { daysFrom } from './calendar';
import { DayCell, DayLegend, WeekNames } from './days';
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
        {ids.map((id, i) => {
          const m = media.find((x) => x.id === id);
          // A photo's description is optional (Q345): without one, a screen reader says which photo it is.
          const alt = en(m?.alt) || t('record.photoOf', { n: i + 1, total: ids.length });
          return (
            <View key={id}>
              <MediaImage id={id} alt={alt} style={{ width, height }} />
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
export function HoursTable({
  hours,
  bare = false,
}: {
  hours: HoursInput | null | undefined;
  /** Under its own section title (a driver's working hours): only a period's name, no "Opening hours". */
  bare?: boolean;
}) {
  const { t } = useTranslation();
  const period = hours?.periods.find((p) => periodCovers(p, petraDay(new Date()).monthDay));
  if (!hours || !period) return null;
  const periodName = en(period.label);
  return (
    <View style={bare ? undefined : styles.gap}>
      {!bare ? (
        <AppText variant="eyebrow" tone="muted">
          {t('record.hours')}
          {periodName ? ` · ${periodName}` : ''}
        </AppText>
      ) : periodName ? (
        <AppText variant="eyebrow" tone="muted">
          {periodName}
        </AppText>
      ) : null}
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
            unit: unitLabel(t, labels, unit),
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

/** "Bedouin dinner" for a value a list does not hold (any more): the value made readable. */
const readable = (value: string) => value.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());

/** One group of a listing's details: a small title, then one line per item with its icon. */
function FactGroup({ title, icon: Icon, lines }: { title: string; icon: LucideIcon; lines: readonly string[] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.factGroup}>
      <AppText variant="eyebrow" tone="muted">
        {title}
      </AppText>
      {lines.map((line) => (
        <View key={line} style={styles.factLine}>
          <View style={styles.factIcon}>
            <Icon color={colors.highlight} size={18} strokeWidth={2} />
          </View>
          <AppText style={styles.factText}>{line}</AppText>
        </View>
      ))}
    </View>
  );
}

/**
 * A listing's details (B1, Q96, 2026-11-09): what is included and not, the languages it is offered in, and who can
 * join, in the choice lists' words. Nothing when the listing says none of it.
 */
export function ListingFacts({ record }: { record: Values }) {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  const words = (list: string, values: unknown): string[] =>
    Array.isArray(values) ? values.map((v) => optionLabel(labels, list, v, readable(String(v)))) : [];
  const included = words('included_item', record.included);
  const notIncluded = words('included_item', record.not_included);
  const languages = words('language', record.languages);
  const join = (['wheelchair', 'stroller'] as const)
    .filter((key) => typeof record[key] === 'boolean')
    .map((key) => t(`record.facts.${key}.${record[key] ? 'yes' : 'no'}`));
  if (included.length + notIncluded.length + languages.length + join.length === 0) return null;
  return (
    <Card style={styles.facts}>
      {included.length > 0 && <FactGroup title={t('record.facts.included')} icon={Check} lines={included} />}
      {notIncluded.length > 0 && <FactGroup title={t('record.facts.notIncluded')} icon={X} lines={notIncluded} />}
      {languages.length > 0 && (
        <FactGroup title={t('record.facts.languages')} icon={Languages} lines={[languages.join(', ')]} />
      )}
      {join.length > 0 && <FactGroup title={t('record.facts.whoCanJoin')} icon={Users} lines={join} />}
    </Card>
  );
}

/** How many days ahead a listing's page shows its calendar: two weeks. */
const NEXT_DAYS = 14;

/**
 * A listing's next two weeks (B2, Mohamad 2026-11-09): the days its provider marked sold out or not operating, from
 * today in Petra, offline from the content. Nothing when none of these days is marked, so a calendar never used does
 * not look like a promise that every day is open.
 */
export function NextDays({ type, id }: { type: ListingType; id: string }) {
  const { t } = useTranslation();
  const record = useQuery((db) => getRecord(db, 'availability', availabilityId(type, id)), [type, id]);
  const marks = (record?.days ?? {}) as Readonly<Record<string, AvailabilityStatus>>;
  const today = petraDate(new Date());
  const days = daysFrom(today, NEXT_DAYS);
  const used = new Set(days.map((day) => marks[day]).filter((s): s is AvailabilityStatus => s !== undefined));
  if (used.size === 0) return null;
  return (
    <Card style={styles.nextDays}>
      <AppText variant="eyebrow" tone="muted">
        {t('record.nextDays')}
      </AppText>
      <View style={styles.dayGrid}>
        <WeekNames days={days.slice(0, 7)} />
        {[days.slice(0, 7), days.slice(7)].map((week) => (
          <View key={week[0]} style={styles.dayRow}>
            {week.map((day) => (
              <DayCell key={day} day={day} status={marks[day]} today={day === today} />
            ))}
          </View>
        ))}
      </View>
      <DayLegend only={(['sold_out', 'not_operating'] as const).filter((s) => used.has(s))} />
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
  facts: { marginTop: space['4'], gap: space['5'] },
  factGroup: { gap: space['2'] },
  nextDays: { marginTop: space['4'], gap: space['3'] },
  dayGrid: { gap: space['1'] },
  dayRow: { flexDirection: 'row', gap: space['1'] },
  factIcon: { paddingTop: space['1'] / 2 },
  factLine: { flexDirection: 'row', alignItems: 'flex-start', gap: space['3'] },
  factText: { flex: 1 },
  underline: { textDecorationLine: 'underline' },
});
