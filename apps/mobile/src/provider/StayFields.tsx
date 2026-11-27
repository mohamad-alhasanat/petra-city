// A place to stay's own boxes in Provider Mode (Stage F8; Mohamad, 2026-11-24/25, Q220–Q227; canvas boards 1 and 2,
// approved 2026-11-25). The stay: check-in and check-out, in place of opening hours (Q227), what the place offers
// (Q224), its house rules, and its official rating, which only Petra City sets (Q165). Rooms and prices: its room
// types, up to 10 (Q220), each opening its own screen. The words are the provider's; the API checks every answer.
import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  CHILDREN_RULES,
  MAX_CHILD_FROM_AGE,
  MAX_ROOM_TYPES,
  PARTIES_RULES,
  PETS_RULES,
  SMOKING_RULES,
  STAY_BOOK_UNTIL_HOURS,
  STAY_CANCELLATIONS,
  formatJod,
  radius,
  space,
  starsOf,
  touchTargetMin,
} from '@petra-city/shared';
import type { FieldProblem, ListingPhoto, OptionList, OptionLists } from '@petra-city/shared';
import type { TFunction } from 'i18next';
import { AccountApiError } from '../account/api';
import { fieldText } from '../account/errors';
import { useTheme } from '../theme';
import { AppText, Card } from '../ui';
import { TextLink } from '../ui/detail';
import { ChoiceList, MultiChoiceList, Problem, SwitchField, TextField } from '../ui/form';
import { newRoom, timeOk, wholeNumber } from './draft';
import type { ListingDraft, RoomDraft, SetDraft, StayDraft } from './draft';
import { FormHeading, NumberStepper } from './ListingFields';
import { ROOM_FIELDS, roomField, roomNumbers } from './rooms';
import type { RoomBox, RoomChoice, RoomPhoto } from './rooms';

const choices = (lists: OptionLists, list: OptionList): RoomChoice[] =>
  (lists[list] ?? []).filter((o) => !o.waiting).map((o) => ({ value: o.value, label: o.label }));

type TimeKey = 'checkInFrom' | 'checkInUntil' | 'checkOutUntil' | 'quietFrom' | 'quietUntil';
const TIME_FIELDS: Readonly<Record<TimeKey, string>> = {
  checkInFrom: 'check_in_from',
  checkInUntil: 'check_in_until',
  checkOutUntil: 'check_out_until',
  quietFrom: 'quiet_from',
  quietUntil: 'quiet_until',
};
/** Each time box's example, as the opening hours' boxes show 09:00 and 17:00 (F8 try-out: not 14:00 in every one). */
const TIME_EXAMPLES: Readonly<Record<TimeKey, string>> = {
  checkInFrom: '14:00',
  checkInUntil: '22:00',
  checkOutUntil: '11:00',
  quietFrom: '22:00',
  quietUntil: '07:00',
};

/** The stay step (canvas board 1): check-in and check-out, what the place offers, house rules, the official rating. */
export function StayFields({
  form,
  set,
  lists,
  error,
  officialRating,
}: {
  readonly form: ListingDraft;
  readonly set: SetDraft;
  readonly lists: OptionLists;
  readonly error: unknown;
  /** Set only by Petra City (Q165): shown, never sent. */
  readonly officialRating: string | null;
}) {
  const { t } = useTranslation();
  const stay = form.stay;
  const setStay = (patch: Partial<StayDraft>) => set('stay', { ...stay, ...patch });
  const rating = ratingParts(t, lists, officialRating);
  const problem = (key: string) => fieldText(t, error, `stay.${key}`);
  const timeBox = (key: TimeKey) => (
    <View style={styles.grow}>
      <TextField
        label={t(`provider.stay.${key}`)}
        value={stay[key]}
        onChangeText={(v) => setStay({ [key]: v } as Partial<StayDraft>)}
        keyboardType="numbers-and-punctuation"
        placeholder={TIME_EXAMPLES[key]}
        maxLength={5}
        error={timeOk(stay[key]) ? problem(TIME_FIELDS[key]) : t('accountErrors.fields.time_invalid')}
      />
    </View>
  );
  const rule = <K extends 'children' | 'pets' | 'smoking' | 'parties'>(
    key: K,
    values: readonly NonNullable<StayDraft[K]>[],
  ) => (
    <ChoiceList
      label={t(`provider.stay.${key}`)}
      options={values.map((value) => ({ value, label: t(`provider.stay.${key}Values.${value}`) }))}
      value={stay[key]}
      onChange={(value) => setStay({ [key]: value } as Partial<StayDraft>)}
      error={problem(key)}
    />
  );
  return (
    <>
      <FormHeading>{t('provider.stay.times')}</FormHeading>
      <View style={styles.row}>
        {timeBox('checkInFrom')}
        {timeBox('checkInUntil')}
      </View>
      {timeBox('checkOutUntil')}
      <AppText variant="small" tone="muted" style={styles.note}>
        {t('provider.stay.timesNote')}
      </AppText>

      <FormHeading>{t('provider.stay.offers')}</FormHeading>
      <MultiChoiceList
        label={t('provider.stay.facilities')}
        hint={t('provider.stay.facilitiesHint')}
        options={choices(lists, 'facility')}
        values={stay.facilities}
        onChange={(facilities) => setStay({ facilities })}
        empty={t('provider.form.listEmpty')}
        error={problem('facilities')}
      />

      <FormHeading>{t('provider.stay.rules')}</FormHeading>
      {rule('children', CHILDREN_RULES)}
      {stay.children === 'from_age' && (
        <NumberStepper
          label={t('provider.stay.childrenFromAge')}
          value={stay.childrenFromAge}
          onChange={(childrenFromAge) => setStay({ childrenFromAge })}
          min={1}
          max={MAX_CHILD_FROM_AGE}
          error={
            stay.childrenFromAge.trim() !== '' && wholeNumber(stay.childrenFromAge) === null
              ? t('accountErrors.fields.number_invalid')
              : problem('children_from_age')
          }
        />
      )}
      {rule('pets', PETS_RULES)}
      {rule('smoking', SMOKING_RULES)}
      {rule('parties', PARTIES_RULES)}
      <AppText variant="strong" tone="text">
        {t('provider.stay.quiet')}
      </AppText>
      <View style={styles.row}>
        {timeBox('quietFrom')}
        {timeBox('quietUntil')}
      </View>

      <Card style={styles.rating}>
        <AppText variant="strong" tone="text">
          {t('provider.stay.rating')}
        </AppText>
        <AppText tone="text">
          {rating.stars ? <AppText tone="highlight">{`${rating.stars} `}</AppText> : null}
          {rating.label}
        </AppText>
        <AppText variant="small" tone="muted">
          {t('provider.stay.ratingHint')}
        </AppText>
      </Card>
    </>
  );
}

/** An official rating's stars (gold on screen) and words: "★★★★" and "4 stars", a class's own words, or "Not set yet". */
export function ratingParts(
  t: TFunction,
  lists: OptionLists | null,
  value: string | null,
): { stars: string | null; label: string } {
  if (!value) return { stars: null, label: t('provider.stay.ratingNone') };
  const stars = starsOf(value);
  const label = lists?.official_rating?.find((o) => o.value === value)?.label ?? value;
  return { stars: stars !== null ? '★'.repeat(stars) : null, label };
}

/** A room type's card lines (canvas board 2): who fits, and its price per night with how many rooms. */
function roomLines(t: TFunction, r: RoomDraft) {
  const n = roomNumbers(r);
  // At most 3 facts on the line (Mohamad, 2026-11-07): a whole place's bedrooms and how many it sleeps, or a room's
  // sleeps and adults; the rest is on its screen.
  const fits = [
    r.wholePlace ? t('provider.stay.wholePlaceLine', { count: n.bedrooms ?? 0 }) : null,
    n.sleeps === null
      ? null
      : n.maxAdults !== null && !r.wholePlace
        ? t('provider.stay.fits', { sleeps: n.sleeps, adults: n.maxAdults })
        : t('provider.stay.sleepsLine', { count: n.sleeps }),
  ]
    .filter(Boolean)
    .join(' · ');
  const price = [
    n.price === null ? t('provider.stay.noPrice') : t('provider.stay.perNight', { price: formatJod(n.price) }),
    n.count !== null ? t('provider.stay.roomsCount', { count: n.count }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  // Booking (Stage F9, canvas board 6): its prices for chosen dates and its fewest nights.
  const minNights = wholeNumber(r.minNights);
  const booking = [
    r.seasons.length > 0 ? t('provider.stay.seasonsCount', { count: r.seasons.length }) : null,
    minNights !== null && minNights > 1 ? t('provider.stay.minNightsLine', { count: minNights }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return { fits, price, booking };
}

/**
 * How guests book the stay (Stage F9, canvas board 6; Q230, Q156): confirmed at once (only if the calendar's rooms left
 * are always right) or by the place within 24 hours, the last booking for a night, and the cancellation rule.
 */
export function StayBookingFields({
  form,
  set,
  error,
}: {
  readonly form: ListingDraft;
  readonly set: SetDraft;
  readonly error: unknown;
}) {
  const { t } = useTranslation();
  const until = String(wholeNumber(form.bookUntil) ?? 0);
  const closes = form.stay.checkInUntil.trim();
  return (
    <View style={styles.field}>
      <SwitchField
        label={t('provider.stay.instant')}
        hint={t('provider.stay.instantHint')}
        value={form.instantConfirm}
        onChange={(v) => set('instantConfirm', v)}
        error={fieldText(t, error, 'instant_confirm')}
      />
      <ChoiceList
        label={t('provider.stay.until')}
        options={STAY_BOOK_UNTIL_HOURS.map((hours) => ({
          value: String(hours),
          label:
            hours === 0
              ? closes
                ? t('provider.stay.untilCloses', { time: closes })
                : t('provider.stay.untilClosesNoTime')
              : t(`provider.stay.untilValues.${hours}`),
        }))}
        value={until}
        onChange={(v) => set('bookUntil', v)}
        error={fieldText(t, error, 'book_until_hours')}
      />
      <ChoiceList
        label={t('provider.stay.cancellation')}
        options={STAY_CANCELLATIONS.map((value) => ({ value, label: t(`provider.stay.rule.${value}`) }))}
        value={form.cancellation}
        onChange={(v) => set('cancellation', v)}
        error={fieldText(t, error, 'cancellation')}
      />
      <AppText variant="small" tone="muted">
        {t('provider.stay.asDate')}
      </AppText>
      <Card style={styles.calendarNote}>
        <AppText variant="strong" tone="text">
          {t('provider.stay.roomsLeftTitle')}
        </AppText>
        <AppText variant="small" tone="muted">
          {t('provider.stay.roomsLeftText')}
        </AppText>
      </Card>
    </View>
  );
}

/** Rooms and prices (canvas board 2): the room types, up to 10, each opening its own screen. */
export function RoomsFields({
  form,
  lists,
  error,
  photos,
  problems = [],
}: {
  readonly form: ListingDraft;
  readonly lists: OptionLists;
  readonly error: unknown;
  /** The listing's photos, which a room type picks from (Q226). */
  readonly photos: readonly ListingPhoto[];
  /**
   * What the listing still needs before it is sent (listed on Check), so the room type it is about is marked here too
   * and its box says it (F8 try-out: a phone number in a room's name showed only on Check).
   */
  readonly problems?: readonly FieldProblem[];
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const rooms = form.stay.rooms;
  /** Each box's problem, from the last send or from what is still needed to send it, for its screen. */
  const problemsOf = (index: number) =>
    Object.fromEntries(
      (Object.keys(ROOM_FIELDS) as RoomBox[]).flatMap((box) => {
        const field = roomField(index, box);
        const needed = problems.find((p) => p.field === field);
        const text =
          fieldText(t, error, field) ??
          (needed
            ? t(`accountErrors.fields.${needed.message}`, { defaultValue: t('accountErrors.fields.value_invalid') })
            : undefined);
        // Prices for chosen dates (Stage F9): a problem with any of them marks the room type.
        const season =
          box === 'seasons' && !text && error instanceof AccountApiError
            ? error.fields.find((f) => f.field.startsWith(`${field}.`))
            : undefined;
        const seasonText = season
          ? t(`accountErrors.fields.${season.message}`, { defaultValue: t('accountErrors.fields.value_invalid') })
          : undefined;
        return text || seasonText ? [[box, text ?? seasonText]] : [];
      }),
    );
  const open = (index: number, room: RoomDraft, fresh = false) =>
    router.push({
      pathname: '/provider/room',
      params: {
        index: String(index),
        fresh: fresh ? '1' : '0',
        room: JSON.stringify(room),
        problems: JSON.stringify(problemsOf(index)),
        features: JSON.stringify(choices(lists, 'room_feature')),
        beds: JSON.stringify(choices(lists, 'bed_type')),
        photos: JSON.stringify(photos.map((p): RoomPhoto => ({ id: p.id, url: p.url }))),
      },
    });
  return (
    <View style={styles.field}>
      {rooms.length > 0 && (
        <AppText variant="small" tone="muted">
          {t('provider.stay.roomsHint')}
        </AppText>
      )}
      {rooms.map((r, i) => {
        const lines = roomLines(t, r);
        const problem = Object.keys(problemsOf(i)).length > 0;
        const name = r.name.trim() || t('provider.stay.roomNumber', { n: i + 1 });
        return (
          <Pressable
            key={r.id}
            onPress={() => open(i, r)}
            accessibilityRole="button"
            accessibilityLabel={`${t('provider.stay.roomNumber', { n: i + 1 })}: ${name}. ${lines.price}${problem ? `. ${t('provider.versions.toFix')}` : ''}`}
            accessibilityHint={t('provider.stay.openHint')}
            style={({ pressed }) => [
              styles.room,
              { borderColor: problem ? colors.attention : colors.border, backgroundColor: colors.surface },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.grow}>
              <AppText variant="strong" tone="text">
                {name}
              </AppText>
              {lines.fits ? (
                <AppText variant="small" tone="body">
                  {lines.fits}
                </AppText>
              ) : null}
              <AppText variant="small" tone="highlight">
                {lines.price}
              </AppText>
              {lines.booking ? (
                <AppText variant="small" tone="muted">
                  {lines.booking}
                </AppText>
              ) : null}
              {problem && <Problem text={t('provider.versions.toFix')} />}
            </View>
            <ChevronRight color={colors.textMuted} size={20} strokeWidth={2} />
          </Pressable>
        );
      })}
      {rooms.length < MAX_ROOM_TYPES ? (
        <>
          <TextLink label={t('provider.stay.addRoom')} onPress={() => open(rooms.length, newRoom(), true)} />
          <AppText variant="small" tone="muted">
            {t('provider.stay.morePossible', { count: MAX_ROOM_TYPES - rooms.length })}
          </AppText>
        </>
      ) : (
        <AppText variant="small" tone="muted">
          {t('provider.stay.full', { max: MAX_ROOM_TYPES })}
        </AppText>
      )}
      <Problem text={fieldText(t, error, 'stay.rooms')} />
      <AppText variant="small" tone="muted">
        {t('provider.stay.fromNote')}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space['3'] },
  grow: { flex: 1 },
  note: { marginTop: -space['2'], marginBottom: space['5'] },
  field: { gap: space['2'], marginBottom: space['5'] },
  rating: { gap: space['1'], marginTop: space['3'], marginBottom: space['5'] },
  room: {
    minHeight: touchTargetMin,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    padding: space['4'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.85 },
  calendarNote: { gap: space['1'] },
});
