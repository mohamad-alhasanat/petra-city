// A tour's answers on its page (Stage F3; Mohamad, 2026-11-19, Q182–Q184; canvas screen 4): chips at the top (private
// or shared, hotel pickup, the Petra entry ticket), The tour after the overview (a map of the numbered stops, the stops
// in order from the meeting point to the end, Go to where it ends, the trail it follows, the pickup and how visitors get
// around) and lines in Know before you go. Only what the guide answered is shown (Q182). Offline, from the published
// copy on the phone.
import { useRouter } from 'expo-router';
import {
  Backpack,
  Ban,
  Car,
  ChevronRight,
  Flag,
  Gauge,
  Moon,
  Mountain,
  PersonStanding,
  Route,
  Ticket,
  Users,
} from 'lucide-react-native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { TOUR_GUIDE_KIND, radius, space, touchTargetMin, tourOf } from '@petra-city/shared';
import type { Position, TourAnswers } from '@petra-city/shared';
import { useQuery } from '../content/ContentProvider';
import { getRecord } from '../content/db';
import { optionLabel, useOptionLabels } from '../content/options';
import type { OptionLabels } from '../content/options';
import { en, formatDistance } from '../content/text';
import { TourMap } from '../map/DistrictMap';
import { useTheme } from '../theme';
import type { FactLine } from './booking';
import { AppText, Button } from './index';
import type { FactChip } from './listing-page';
import { SectionTitle } from './listing-page';

type Values = Readonly<Record<string, unknown>>;

/** A tour guide's answers to the tour's questions, or null for any other listing (or one without answers). */
export const tourOfRecord = (record: Values): TourAnswers | null =>
  record.kind === TOUR_GUIDE_KIND ? tourOf(record) : null;

const words = (labels: OptionLabels, list: string, values: readonly string[] | null): string[] =>
  (values ?? []).map((v) => optionLabel(labels, list, v, v.replaceAll('_', ' ')));

/** The tour's facts at a glance, after how long it takes. */
export function tourChips(tour: TourAnswers | null, t: TFunction): FactChip[] {
  if (!tour) return [];
  return [
    tour.private !== null
      ? { icon: Users, label: tour.private ? t('pages.tour.private') : t('pages.tour.shared') }
      : null,
    tour.pickup === true ? { icon: Car, label: t('pages.tour.pickup') } : null,
    tour.entry_ticket === true ? { icon: Ticket, label: t('pages.tour.ticket') } : null,
  ].filter((c): c is FactChip => c !== null);
}

/** The tour's lines in Know before you go, before how booking works. */
export function tourKnow(tour: TourAnswers | null, labels: OptionLabels, t: TFunction): FactLine[] {
  if (!tour) return [];
  const bring = words(labels, 'bring_item', tour.bring);
  const notSuitable = words(labels, 'not_suitable', tour.not_suitable);
  return [
    tour.fitness
      ? {
          icon: Gauge,
          title: t('pages.tour.fitness', {
            level: optionLabel(labels, 'fitness', tour.fitness, t(`pages.tour.level.${tour.fitness}`)),
          }),
        }
      : null,
    tour.uneven === true ? { icon: Mountain, title: t('pages.tour.uneven') } : null,
    tour.uneven === false ? { icon: Mountain, title: t('pages.tour.even') } : null,
    tour.after_dark === true ? { icon: Moon, title: t('pages.tour.afterDark') } : null,
    tour.entry_ticket === false ? { icon: Ticket, title: t('pages.tour.noTicket') } : null,
    bring.length > 0 ? { icon: Backpack, title: t('pages.tour.bring', { list: bring.join(', ') }) } : null,
    notSuitable.length > 0 ? { icon: Ban, title: t('pages.tour.notSuitable', { list: notSuitable.join(', ') }) } : null,
  ].filter((l): l is FactLine => l !== null);
}

/** One line of the stops: its mark (the meeting point's dot, a stop's number, the end's flag), name and minutes. */
function StopLine({
  mark,
  title,
  minutes,
}: {
  mark: 'meeting' | 'end' | number;
  title: string;
  minutes?: number | null;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const look =
    mark === 'meeting'
      ? { backgroundColor: colors.primary, borderColor: colors.highlightFill, borderWidth: 2 }
      : mark === 'end'
        ? { backgroundColor: colors.surface, borderColor: colors.highlight, borderWidth: 1 }
        : { backgroundColor: colors.highlightFill };
  return (
    <View
      style={styles.stop}
      accessible
      accessibilityLabel={typeof mark === 'number' ? t('pages.tour.stopA11y', { n: mark, name: title }) : undefined}
    >
      <View style={[styles.mark, look]}>
        {typeof mark === 'number' && (
          <AppText variant="eyebrow" style={{ color: colors.onHighlightFill, letterSpacing: 0 }}>
            {mark}
          </AppText>
        )}
        {mark === 'end' && <Flag color={colors.highlight} size={12} strokeWidth={2} />}
      </View>
      <AppText variant="strong" tone="text" style={styles.grow}>
        {title}
      </AppText>
      {typeof minutes === 'number' && (
        <AppText variant="small" tone="muted">
          {t('pages.tour.minutes', { count: minutes })}
        </AppText>
      )}
    </View>
  );
}

/** The tour's own part of its page: nothing when the guide has not answered any of it. */
export function TourSection({ record, id, tour }: { record: Values; id: string; tour: TourAnswers }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const labels = useOptionLabels();
  const trail = useQuery(
    (db) => (tour.trail_id ? getRecord(db, 'trails', tour.trail_id) : Promise.resolve(null)),
    [tour.trail_id],
  );
  const location = record.location;
  const meeting = Array.isArray(location) && location.length === 2 ? (location as unknown as Position) : null;
  const hasMeeting = meeting !== null || en(record.meeting_point) !== '';
  const stops = tour.stops ?? [];
  const end = tour.end === 'elsewhere' ? tour.end_location : null;
  const transport = words(labels, 'tour_transport', tour.transport);
  const lines: FactLine[] = [
    tour.pickup === true && tour.pickup_info && en(tour.pickup_info) !== ''
      ? { icon: Car, title: t('pages.tour.pickupAt', { words: en(tour.pickup_info) }) }
      : null,
    tour.pickup === false ? { icon: Car, title: t('pages.tour.noPickup') } : null,
    transport.length > 0
      ? { icon: PersonStanding, title: t('pages.tour.gettingAround', { list: transport.join(', ') }) }
      : null,
  ].filter((l): l is FactLine => l !== null);
  const listed = stops.length > 0 || tour.end !== null;
  const showTrail = tour.trail_id !== null && trail;
  if (!listed && !showTrail && lines.length === 0) return null;
  const trailFacts = trail
    ? [
        typeof trail.length_m === 'number' ? formatDistance(trail.length_m) : null,
        typeof trail.ascent_m === 'number' ? t('pages.tour.climb', { m: Math.round(trail.ascent_m) }) : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  const endWords = en(tour.end_info);
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.tour.title')}</SectionTitle>
      {(stops.length > 0 || end) && (
        <TourMap
          meeting={meeting}
          stops={stops.map((s) => s.location)}
          end={end}
          label={t('pages.tour.mapA11y', { count: stops.length })}
        />
      )}
      {listed && (
        <View style={styles.list}>
          {hasMeeting && <StopLine mark="meeting" title={t('pages.meetingPoint')} />}
          {stops.map((stop, i) => (
            <StopLine key={i} mark={i + 1} title={en(stop.name)} minutes={stop.minutes} />
          ))}
          {tour.end && (
            <StopLine
              mark="end"
              title={
                tour.end === 'meeting_point'
                  ? t('pages.tour.endsMeeting')
                  : endWords
                    ? t('pages.tour.endsAt', { words: endWords })
                    : t('pages.tour.endsElsewhere')
              }
            />
          )}
        </View>
      )}
      {end && (
        <Button
          kind="outline"
          label={t('pages.tour.goEnd')}
          onPress={() => router.push({ pathname: '/go', params: { kind: 'tour_end', id } })}
        />
      )}
      {showTrail && (
        <Pressable
          onPress={() => router.push({ pathname: '/trail/[id]', params: { id: trail.id } })}
          accessibilityRole="link"
          style={({ pressed }) => [
            styles.trail,
            { backgroundColor: colors.surface, borderColor: colors.border },
            pressed && styles.pressed,
          ]}
        >
          <Route color={colors.highlight} size={22} strokeWidth={2} />
          <View style={styles.grow}>
            <AppText variant="small" tone="muted">
              {t('pages.tour.followsTrail')}
            </AppText>
            <AppText variant="strong" tone="text">
              {en(trail.name)}
            </AppText>
            {trailFacts !== '' && (
              <AppText variant="small" tone="muted">
                {trailFacts}
              </AppText>
            )}
          </View>
          <ChevronRight color={colors.textMuted} size={20} strokeWidth={2} />
        </Pressable>
      )}
      {lines.map(({ icon: Icon, title }) => (
        <View key={title} style={styles.line}>
          <Icon color={colors.highlight} size={18} strokeWidth={2} />
          <AppText tone="text" style={styles.grow}>
            {title}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space['6'], gap: space['3'] },
  list: { gap: space['3'], marginTop: space['1'] },
  stop: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  mark: { width: 24, height: 24, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  trail: {
    minHeight: touchTargetMin + space['4'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingHorizontal: space['4'],
    paddingVertical: space['3'],
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.xl,
  },
  pressed: { opacity: 0.85 },
});
