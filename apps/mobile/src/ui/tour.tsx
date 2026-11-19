// A tour's answers on its page (Stage F3; Mohamad, 2026-11-19, Q182–Q184; canvas screen 4): chips at the top (private
// or shared, hotel pickup, the Petra entry ticket), The tour after the overview (a map of the numbered stops, the stops
// in order from the meeting point to the end, Go to where it ends, the trail it follows, the pickup and how visitors get
// around) and lines in Know before you go. A Things To Do listing (Stage F4, Q185–Q191; canvas screen 4) shows the same
// under The experience, after who leads it and where it takes place (with Go when it is somewhere else), and a Hands-on
// chip; both show Food (the sample menu and dietary options). Only what the provider answered is shown (Q182). Offline,
// from the published copy on the phone.
import { useRouter } from 'expo-router';
import {
  Backpack,
  Ban,
  Car,
  ChevronRight,
  Eye,
  Flag,
  Gauge,
  Hand,
  Leaf,
  MapPin,
  Moon,
  Mountain,
  PersonStanding,
  Route,
  Ticket,
  UserRound,
  Users,
  Utensils,
} from 'lucide-react-native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { TOUR_GUIDE_KIND, activityAnswersOf, leaderWords, radius, space, touchTargetMin } from '@petra-city/shared';
import type { ExperienceAnswers, Position } from '@petra-city/shared';
import { useQuery } from '../content/ContentProvider';
import { getRecord } from '../content/db';
import { optionLabel, useOptionLabels } from '../content/options';
import type { OptionLabels } from '../content/options';
import { en, formatDistance } from '../content/text';
import { PinMap, TourMap } from '../map/DistrictMap';
import { useTheme } from '../theme';
import type { FactLine } from './booking';
import { AppText, Button, Card } from './index';
import type { FactChip } from './listing-page';
import { SectionTitle } from './listing-page';

type Values = Readonly<Record<string, unknown>>;

/**
 * An activity's answers, or null without any: a tour guide's tour's (Stage F3, with nothing said of a Things To Do
 * listing's own questions) or a Things To Do listing's (Stage F4).
 */
export const answersOfRecord = (record: Values): ExperienceAnswers | null => activityAnswersOf(record);

/** Whether the listing is a Things To Do listing, with The experience rather than The tour. */
export const isExperience = (record: Values): boolean => record.kind !== TOUR_GUIDE_KIND;

const words = (labels: OptionLabels, list: string, values: readonly string[] | null): string[] =>
  (values ?? []).map((v) => optionLabel(labels, list, v, v.replaceAll('_', ' ')));

/** The answers' facts at a glance, after how long it takes. */
export function tourChips(tour: ExperienceAnswers | null, t: TFunction): FactChip[] {
  if (!tour) return [];
  return [
    tour.private !== null
      ? { icon: Users, label: tour.private ? t('pages.tour.private') : t('pages.tour.shared') }
      : null,
    // How visitors take part (Q190): "Hands-on" when they do it themselves, at least in part.
    tour.participation === 'hands_on' || tour.participation === 'both'
      ? { icon: Hand, label: t('pages.experience.handsOn') }
      : null,
    tour.participation === 'watch' ? { icon: Eye, label: t('pages.experience.demonstration') } : null,
    tour.pickup === true ? { icon: Car, label: t('pages.tour.pickup') } : null,
    tour.entry_ticket === true ? { icon: Ticket, label: t('pages.tour.ticket') } : null,
  ].filter((c): c is FactChip => c !== null);
}

/** The answers' lines in Know before you go, before how booking works. */
export function tourKnow(tour: ExperienceAnswers | null, labels: OptionLabels, t: TFunction): FactLine[] {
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

/** Lines with an icon each, in the section's own words. */
function Lines({ lines }: { lines: readonly FactLine[] }) {
  const { colors } = useTheme();
  return (
    <>
      {lines.map(({ icon: Icon, title }) => (
        <View key={title} style={styles.line}>
          <Icon color={colors.highlight} size={18} strokeWidth={2} />
          <AppText tone="text" style={styles.grow}>
            {title}
          </AppText>
        </View>
      ))}
    </>
  );
}

/**
 * The tour's own part of its page, or a Things To Do listing's The experience (`own`): nothing when the provider has
 * not answered any of it.
 */
export function TourSection({
  record,
  id,
  tour,
  own = false,
}: {
  record: Values;
  id: string;
  tour: ExperienceAnswers;
  own?: boolean;
}) {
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
  // A Things To Do listing without stops says where it ends in one line (canvas screen 4).
  const listed = stops.length > 0 || (tour.end !== null && !own);
  const endWords = en(tour.end_info);
  const endLine =
    tour.end === 'meeting_point'
      ? t('pages.tour.endsMeeting')
      : endWords
        ? t('pages.tour.endsAt', { words: endWords })
        : t('pages.tour.endsElsewhere');
  const lines: FactLine[] = [
    tour.pickup === true && tour.pickup_info && en(tour.pickup_info) !== ''
      ? { icon: Car, title: t('pages.tour.pickupAt', { words: en(tour.pickup_info) }) }
      : null,
    tour.pickup === false ? { icon: Car, title: t('pages.tour.noPickup') } : null,
    tour.end !== null && !listed ? { icon: Flag, title: endLine } : null,
    transport.length > 0
      ? { icon: PersonStanding, title: t('pages.tour.gettingAround', { list: transport.join(', ') }) }
      : null,
  ].filter((l): l is FactLine => l !== null);

  // A Things To Do listing's own answers (Q189, Q191): who leads it, and where it takes place.
  const venueSpot = own && tour.venue === 'elsewhere' ? tour.venue_location : null;
  const venueWords = en(tour.venue_info);
  const ownLines: FactLine[] = own
    ? [
        tour.led_by
          ? {
              icon: UserRound,
              title: t('pages.experience.ledBy', {
                who: leaderWords(optionLabel(labels, 'led_by', tour.led_by, tour.led_by.replaceAll('_', ' '))),
              }),
            }
          : null,
        tour.venue === 'meeting_point' ? { icon: MapPin, title: t('pages.experience.atMeeting') } : null,
        tour.venue === 'elsewhere' && !venueSpot
          ? { icon: MapPin, title: venueWords || t('pages.experience.venueElsewhere') }
          : null,
      ].filter((l): l is FactLine => l !== null)
    : [];

  const showTrail = tour.trail_id !== null && trail;
  if (!listed && !showTrail && lines.length === 0 && ownLines.length === 0 && !venueSpot) return null;
  const trailFacts = trail
    ? [
        typeof trail.length_m === 'number' ? formatDistance(trail.length_m) : null,
        typeof trail.ascent_m === 'number' ? t('pages.tour.climb', { m: Math.round(trail.ascent_m) }) : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  return (
    <View style={styles.section}>
      <SectionTitle>{own ? t('pages.experience.title') : t('pages.tour.title')}</SectionTitle>
      <Lines lines={ownLines} />
      {venueSpot && (
        <View style={styles.venue}>
          <AppText variant="strong" tone="text">
            {t('pages.experience.venue')}
          </AppText>
          <PinMap position={venueSpot} />
          {venueWords !== '' && <AppText tone="text">{venueWords}</AppText>}
          <Button
            kind="outline"
            label={t('pages.experience.goVenue')}
            onPress={() => router.push({ pathname: '/go', params: { kind: 'venue', id } })}
          />
        </View>
      )}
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
          {tour.end && <StopLine mark="end" title={endLine} />}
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
      <Lines lines={lines} />
    </View>
  );
}

/**
 * Food (Stage F4, Q185–Q187, Q193; canvas screen 4): the sample menu in the provider's words and the dietary options,
 * or "No food served"; nothing when the provider did not say.
 */
export function FoodSection({ answers }: { answers: ExperienceAnswers }) {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  if (answers.food === null) return null;
  const menu = answers.food ? en(answers.menu) : '';
  const dietary = answers.food ? words(labels, 'dietary', answers.dietary) : [];
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.food.title')}</SectionTitle>
      {!answers.food && <Lines lines={[{ icon: Utensils, title: t('pages.food.none') }]} />}
      {answers.food && menu === '' && dietary.length === 0 && (
        <Lines lines={[{ icon: Utensils, title: t('pages.food.served') }]} />
      )}
      {menu !== '' && (
        <Card style={styles.menu}>
          <AppText variant="strong" tone="text">
            {t('pages.food.menu')}
          </AppText>
          <AppText tone="text">{menu}</AppText>
        </Card>
      )}
      {dietary.length > 0 && (
        <Lines lines={[{ icon: Leaf, title: t('pages.food.dietary', { list: dietary.join(', ') }) }]} />
      )}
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
  venue: { gap: space['3'] },
  menu: { gap: space['2'] },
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
