// A tour's own questions in Provider Mode (Stage F3; Mohamad, 2026-11-19, Q182–Q184; canvas screens 1 and 2): asked in
// Add a listing's step The tour and in Change a listing, then food (Stage F4, Q193). A Things To Do listing asks them
// too, after its own (Stage F4, Q188 B: `answers` "experience"). Every answer is optional: visitors see only what is
// answered. Each stop is written on its own screen with its spot pasted from Google Maps or chosen on the map (Q183);
// the end has its own pin and words when it is somewhere else (Q184); a trail it follows is one of Petra City's
// published trails.
import { useRouter } from 'expo-router';
import { ChevronDown, ChevronRight, ChevronUp, Flag, Route } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { FITNESS_LEVELS, MAX_TOUR_STOPS, TOUR_WORDS_MAX, radius, space, touchTargetMin } from '@petra-city/shared';
import type { OptionList, OptionLists, TourInput } from '@petra-city/shared';
import { fieldText } from '../account/errors';
import { useQuery } from '../content/ContentProvider';
import { getRecord } from '../content/db';
import { en, formatDistance } from '../content/text';
import { useTheme } from '../theme';
import { AppText, Button, Card } from '../ui';
import { Segmented } from '../ui/choices';
import { TextLink } from '../ui/detail';
import { ChoiceList, MultiChoiceList, Problem, TextField } from '../ui/form';
import { AddOwnOption, WaitingNote } from './AddOwnOption';
import { FoodFields } from './FoodFields';
import type { FieldsProps } from './ListingFields';
import { movedStop } from './tour';

type Said = 'yes' | 'no' | 'unsaid';
const said = (value: boolean | null): Said => (value === null ? 'unsaid' : value ? 'yes' : 'no');
const fromSaid = (value: Said): boolean | null => (value === 'unsaid' ? null : value === 'yes');

const choices = (lists: OptionLists, list: OptionList) =>
  (lists[list] ?? []).map((o) => ({ value: o.value, label: o.label, waiting: o.waiting }));
const waitingLabels = (lists: OptionLists, list: OptionList, chosen: readonly string[]) =>
  (lists[list] ?? []).filter((o) => o.waiting && chosen.includes(o.value)).map((o) => o.label);

export function TourFields(props: Omit<FieldsProps, 'category'> & { answers?: 'tour' | 'experience' }) {
  const { form, set, lists, error, addOption, answers = 'tour' } = props;
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const own = answers === 'experience';
  const tour: TourInput = own ? form.experience : form.tour;
  const setTour = (patch: Partial<TourInput>) =>
    own ? set('experience', { ...form.experience, ...patch }) : set('tour', { ...form.tour, ...patch });
  const problem = (key: string) => fieldText(t, error, `${answers}.${key}`);
  const trail = useQuery(
    (db) => (tour.trail_id ? getRecord(db, 'trails', tour.trail_id) : Promise.resolve(null)),
    [tour.trail_id],
  );

  const yesNo = () => [
    { key: 'yes' as const, label: t('provider.form.yes') },
    { key: 'no' as const, label: t('provider.form.no') },
    { key: 'unsaid' as const, label: t('provider.form.unsaid') },
  ];
  const question = (
    key: 'private' | 'pickup' | 'entry_ticket' | 'uneven' | 'after_dark',
    label: string,
    hint: string | null,
    items = yesNo(),
  ) => (
    <View style={styles.question}>
      <AppText variant="strong" tone="text">
        {label}
      </AppText>
      <Segmented
        label={label}
        items={items}
        selected={said(tour[key])}
        onSelect={(value) => {
          const answer = fromSaid(value);
          // Pickup words go with a pickup only (Q184).
          setTour(key === 'pickup' && answer !== true ? { pickup: answer, pickup_info: null } : { [key]: answer });
        }}
      />
      {hint && (
        <AppText variant="small" tone="muted">
          {hint}
        </AppText>
      )}
      <Problem text={problem(key)} />
    </View>
  );

  /** Several values of one of the tour's lists, with "Add your own" (Part 4): the new option is chosen at once. */
  const several = (key: 'transport' | 'bring' | 'not_suitable', list: OptionList, label: string, hint?: string) => (
    <>
      <MultiChoiceList
        label={label}
        hint={hint}
        options={choices(lists, list)}
        values={tour[key]}
        onChange={(values) => setTour({ [key]: values })}
        empty={t('provider.form.listEmpty')}
        error={problem(key)}
        footer={
          addOption && (
            <AddOwnOption
              shape="chip"
              fieldLabel={label}
              onAdd={async (words) => {
                const option = await addOption(list, words);
                if (!tour[key].includes(option.value)) setTour({ [key]: [...tour[key], option.value] });
              }}
            />
          )
        }
      />
      <WaitingNote labels={waitingLabels(lists, list, tour[key])} />
    </>
  );

  const fitnessWords = (level: (typeof FITNESS_LEVELS)[number]) =>
    lists.fitness?.find((o) => o.value === level)?.label ?? t(`provider.tour.level.${level}`);
  const openStop = (index: number) => {
    const stop = tour.stops[index];
    router.push({
      pathname: '/provider/stop',
      params: stop
        ? {
            index: String(index),
            name: stop.name,
            lng: String(stop.location[0]),
            lat: String(stop.location[1]),
            minutes: stop.minutes === null ? '' : String(stop.minutes),
          }
        : { index: String(index), fresh: '1' },
    });
  };
  const trailFacts = trail
    ? [
        typeof trail.length_m === 'number' ? formatDistance(trail.length_m) : null,
        typeof trail.ascent_m === 'number' ? `↑ ${Math.round(trail.ascent_m)} m` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  return (
    <>
      {question('private', t('provider.tour.private'), t('provider.tour.privateHint'), [
        { key: 'yes', label: t('provider.tour.privateYes') },
        { key: 'no', label: t('provider.tour.privateNo') },
        { key: 'unsaid', label: t('provider.form.unsaid') },
      ])}
      {several('transport', 'tour_transport', t('provider.tour.transport'))}

      {question('pickup', t('provider.tour.pickup'), null)}
      {tour.pickup === true && (
        <TextField
          label={t('provider.tour.pickupInfo')}
          hint={t('provider.tour.wordsHint')}
          value={tour.pickup_info ?? ''}
          onChangeText={(v) => setTour({ pickup_info: v })}
          maxLength={TOUR_WORDS_MAX}
          error={problem('pickup_info')}
        />
      )}

      <ChoiceList
        label={own ? t('provider.experience.end') : t('provider.tour.end')}
        options={[
          { value: 'meeting_point', label: t('provider.tour.endMeeting') },
          { value: 'elsewhere', label: t('provider.tour.endElsewhere') },
          { value: 'unsaid', label: t('provider.form.unsaid') },
        ]}
        value={tour.end ?? 'unsaid'}
        onChange={(value) =>
          // The end's words and pin go with an end somewhere else only (Q184).
          setTour(
            value === 'elsewhere'
              ? { end: 'elsewhere' }
              : { end: value === 'unsaid' ? null : value, end_info: null, end_location: null },
          )
        }
        error={problem('end')}
      />
      {tour.end === 'elsewhere' && (
        <>
          <Card style={styles.block}>
            <View style={styles.row}>
              <Flag color={colors.highlight} size={22} strokeWidth={2} />
              <AppText variant="strong" tone="text" style={styles.grow}>
                {tour.end_location ? t('provider.tour.endPinSet') : t('provider.tour.endPinNone')}
              </AppText>
            </View>
            <TextLink
              label={tour.end_location ? t('provider.form.pinChange') : t('provider.form.pinChoose')}
              onPress={() =>
                router.push({
                  pathname: '/provider/pin',
                  params: tour.end_location
                    ? { for: 'tour_end', lng: String(tour.end_location[0]), lat: String(tour.end_location[1]) }
                    : { for: 'tour_end' },
                })
              }
            />
            <Problem text={problem('end_location')} />
          </Card>
          <TextField
            label={t('provider.tour.endInfo')}
            hint={t('provider.tour.endInfoHint')}
            value={tour.end_info ?? ''}
            onChangeText={(v) => setTour({ end_info: v })}
            maxLength={TOUR_WORDS_MAX}
            error={problem('end_info')}
          />
        </>
      )}

      {question('entry_ticket', t('provider.tour.ticket'), t('provider.tour.ticketHint'))}

      <View style={styles.question}>
        <AppText variant="strong" tone="text">
          {t('provider.tour.fitness')}
        </AppText>
        <Segmented
          label={t('provider.tour.fitness')}
          items={[
            ...FITNESS_LEVELS.map((level) => ({ key: level, label: fitnessWords(level) })),
            { key: 'unsaid' as const, label: t('provider.form.unsaid') },
          ]}
          selected={tour.fitness ?? 'unsaid'}
          onSelect={(value) => setTour({ fitness: value === 'unsaid' ? null : value })}
        />
        <AppText variant="small" tone="muted">
          {own ? t('provider.experience.fitnessHint') : t('provider.tour.fitnessHint')}
        </AppText>
        <Problem text={problem('fitness')} />
      </View>
      {question('uneven', t('provider.tour.uneven'), t('provider.tour.unevenHint'))}
      {question('after_dark', t('provider.tour.afterDark'), t('provider.tour.afterDarkHint'))}
      {several('bring', 'bring_item', t('provider.tour.bring'))}
      {several('not_suitable', 'not_suitable', t('provider.tour.notSuitable'))}

      <View style={styles.question}>
        <AppText variant="strong" tone="text">
          {t('provider.tour.stops')}
        </AppText>
        <AppText variant="small" tone="muted">
          {own ? t('provider.experience.stopsHint') : t('provider.tour.stopsHint')}
        </AppText>
      </View>
      {tour.stops.length > 0 && (
        <View style={[styles.stops, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          {tour.stops.map((stop, i) => {
            const n = i + 1;
            const stopProblem =
              problem(`stops.${i}.location`) ?? problem(`stops.${i}.name`) ?? problem(`stops.${i}.minutes`);
            return (
              <View
                key={i}
                style={i > 0 && [styles.divider, { borderTopColor: colors.border }]}
                accessibilityLabel={t('provider.tour.stopA11y', { n, name: stop.name })}
              >
                <View style={styles.stopRow}>
                  <Pressable
                    onPress={() => openStop(i)}
                    accessibilityRole="button"
                    accessibilityLabel={t('provider.tour.openStop', { n, name: stop.name })}
                    style={({ pressed }) => [styles.stopMain, pressed && styles.pressed]}
                  >
                    <View style={[styles.number, { backgroundColor: colors.highlightFill }]}>
                      <AppText variant="strong" style={{ color: colors.onHighlightFill }}>
                        {n}
                      </AppText>
                    </View>
                    <View style={styles.grow}>
                      <AppText variant="strong" tone="text" numberOfLines={2}>
                        {stop.name}
                      </AppText>
                      <AppText variant="small" tone="muted">
                        {stop.minutes !== null
                          ? t('provider.tour.stopLine', { count: stop.minutes })
                          : t('provider.tour.spotSet')}
                      </AppText>
                    </View>
                  </Pressable>
                  <Pressable
                    onPress={() => setTour({ stops: movedStop(tour.stops, i, -1) })}
                    disabled={i === 0}
                    accessibilityRole="button"
                    accessibilityLabel={t('provider.tour.up', { n })}
                    accessibilityState={{ disabled: i === 0 }}
                    style={({ pressed }) => [styles.iconButton, i === 0 && styles.dim, pressed && styles.pressed]}
                  >
                    <ChevronUp color={colors.highlight} size={20} strokeWidth={2} />
                  </Pressable>
                  <Pressable
                    onPress={() => setTour({ stops: movedStop(tour.stops, i, 1) })}
                    disabled={i === tour.stops.length - 1}
                    accessibilityRole="button"
                    accessibilityLabel={t('provider.tour.down', { n })}
                    accessibilityState={{ disabled: i === tour.stops.length - 1 }}
                    style={({ pressed }) => [
                      styles.iconButton,
                      i === tour.stops.length - 1 && styles.dim,
                      pressed && styles.pressed,
                    ]}
                  >
                    <ChevronDown color={colors.highlight} size={20} strokeWidth={2} />
                  </Pressable>
                </View>
                {stopProblem ? (
                  <View style={styles.stopProblem}>
                    <Problem text={stopProblem} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
      <Problem text={problem('stops')} />
      <View style={styles.add}>
        <Button
          kind="outline"
          label={
            tour.stops.length >= MAX_TOUR_STOPS
              ? own
                ? t('provider.experience.full', { max: MAX_TOUR_STOPS })
                : t('provider.tour.full', { max: MAX_TOUR_STOPS })
              : t('provider.tour.addStop')
          }
          disabled={tour.stops.length >= MAX_TOUR_STOPS}
          onPress={() => openStop(tour.stops.length)}
        />
      </View>

      <View style={styles.question}>
        <AppText variant="strong" tone="text">
          {t('provider.tour.trail')}
        </AppText>
        <Pressable
          onPress={() =>
            router.push({ pathname: '/provider/trail', params: tour.trail_id ? { id: tour.trail_id } : {} })
          }
          accessibilityRole="button"
          accessibilityHint={t('provider.tour.trailChoose')}
          style={({ pressed }) => [
            styles.trail,
            { borderColor: colors.border, backgroundColor: colors.surface },
            pressed && styles.pressed,
          ]}
        >
          <Route color={colors.highlight} size={22} strokeWidth={2} />
          <View style={styles.grow}>
            <AppText variant="strong" tone="text">
              {tour.trail_id ? (trail ? en(trail.name) : t('provider.tour.trailGone')) : t('provider.tour.trailNone')}
            </AppText>
            <AppText variant="small" tone="muted">
              {tour.trail_id && trailFacts ? trailFacts : t('provider.tour.trailChoose')}
            </AppText>
          </View>
          <ChevronRight color={colors.textMuted} size={20} strokeWidth={2} />
        </Pressable>
        <AppText variant="small" tone="muted">
          {t('provider.tour.trailHint')}
        </AppText>
        <Problem text={problem('trail_id')} />
      </View>

      {/* A tour's food questions come after its trail (Q193); a Things To Do listing asks them first. */}
      {!own && <FoodFields {...props} answers="tour" />}
    </>
  );
}

const styles = StyleSheet.create({
  question: { gap: space['2'], marginBottom: space['5'] },
  block: { marginBottom: space['5'], gap: space['1'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  grow: { flex: 1 },
  stops: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.xl, overflow: 'hidden' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  stopRow: { flexDirection: 'row', alignItems: 'center', paddingEnd: space['2'] },
  stopMain: {
    flex: 1,
    minHeight: touchTargetMin + space['4'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingVertical: space['3'],
    paddingStart: space['4'],
  },
  number: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButton: {
    width: touchTargetMin,
    height: touchTargetMin,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  stopProblem: { paddingHorizontal: space['4'], paddingBottom: space['3'] },
  add: { marginTop: space['3'], marginBottom: space['6'] },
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
  dim: { opacity: 0.35 },
  pressed: { opacity: 0.85 },
});
