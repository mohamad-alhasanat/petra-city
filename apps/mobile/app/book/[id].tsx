// Book a listing (C2.1, Mohamad 2026-11-10; Part 6, 2026-11-17; Stage F5, 2026-11-19, canvas screens 5 and 6): a day
// from the provider's calendar (sold-out and not-operating days cannot be chosen, nor days past a year, Q114; one
// calendar for every version, Q200), who's coming (adults, children and infants when a version has a child price, Q197;
// otherwise how many people), then a card for each version with its price for that party, its start times and the places
// left (Q112, Q113, Q199); then the check: the version, when, who's coming, the price lines and total, the listing's
// cancellation rule as a date (Q156), who confirms (Q106), the meeting point and the Terms of Use, and "Pay". Paying
// keeps the places for 15 minutes (Q152 A) and goes on in the payment screen (pay/[id]). A listing with one version
// shows its times without a version name, as before. Booking stays off for real visitors until the real payment company
// (Q109), except the accounts Mohamad names (Q153 A). Needs a connection and a signed-in account.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import type { TFunction } from 'i18next';
import {
  BOOKING_DAYS_AHEAD,
  MAX_GUESTS,
  addDays,
  asksAges,
  availabilityId,
  bookingRulesOf,
  cancellationOf,
  childAgesOf,
  freeUntilOf,
  partyProblem,
  peopleOf,
  petraDate,
  priceCountOf,
  quoteOf,
  radius,
  space,
  startsAtOf,
  touchTargetMin,
  versionReady,
  versionsOf,
} from '@petra-city/shared';
import type {
  AvailabilityStatus,
  BookingTime,
  BookingTimesView,
  BookingView,
  Party,
  Quote,
  Version,
} from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { AccountApiError } from '../../src/account/api';
import { fieldText, formText } from '../../src/account/errors';
import { jod, lineAmount, lineWords, momentWords, partyWords, shortDay } from '../../src/bookings/parts';
import { saveBooking, useAccountId } from '../../src/bookings/store';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord } from '../../src/content/db';
import { useHost } from '../../src/content/hosts';
import { en } from '../../src/content/text';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../../src/ui';
import { addMonths, monthName, monthOf } from '../../src/ui/calendar';
import { DayLegend, MonthGrid } from '../../src/ui/days';
import { TextLink } from '../../src/ui/detail';
import { Problem } from '../../src/ui/form';
import { durationWords } from '../../src/ui/pages';
import { StepHeader } from '../../src/ui/steps';

/** Refusals that mean the day, time, version or places changed: back to step 1, with the times read again. */
const BACK_TO_CHOOSING = new Set([
  'day_unavailable',
  'time_unavailable',
  'too_late',
  'places_left',
  'version_unavailable',
  'too_many_guests',
  'group_too_big',
  'group_size_missing',
]);

/** A version's start times that day, from the API (an API made before F5 gives the first version's only). */
const timesOfVersion = (times: BookingTimesView | null, v: Version): readonly BookingTime[] =>
  times?.versions?.find((x) => x.id === v.id)?.times ?? (v.id === null ? (times?.times ?? []) : []);

/** Why a version does not fit who's coming, in words; null when it does. */
function partyProblemWords(t: TFunction, v: Version, problem: string | null): string | null {
  if (!problem) return null;
  if (problem === 'too_many_guests' && v.max_guests !== null) return t('bookings.versionMost', { count: v.max_guests });
  if (problem === 'group_too_big' && v.group_size !== null)
    return t('bookings.versionGroupMax', { count: v.group_size });
  if (problem === 'adult_needed') return t('accountErrors.fields.adult_needed');
  return t('bookings.versionNotNow');
}

/** What the price is made of, in a few words: "2 adults × 25 JOD · 1 child × 15 JOD · 1 infant free". */
function quoteWords(t: TFunction, v: Version, quote: Quote): string {
  if (priceCountOf(v.price_unit) === 'group') {
    return t('bookings.versionGroup', { count: quote.people, size: v.group_size ?? quote.people });
  }
  return quote.lines
    .map((l) => (l.kind === 'infant' ? t('bookings.line.infantFree', { count: l.count }) : lineWords(t, l)))
    .join(' · ');
}

export default function Book() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { authed } = useAccount();
  const accountId = useAccountId();
  const record = useQuery((db) => getRecord(db, 'activities', id), [id]);
  const calendar = useQuery((db) => getRecord(db, 'availability', availabilityId('activities', id)), [id]);
  const host = useHost(record?.provider_id);

  const today = petraDate(new Date());
  const last = addDays(today, BOOKING_DAYS_AHEAD);
  const [step, setStep] = useState(1);
  const [month, setMonth] = useState(monthOf(today));
  const [day, setDay] = useState<string | null>(null);
  const [times, setTimes] = useState<BookingTimesView | null>(null);
  const [timesError, setTimesError] = useState<unknown>(null);
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  /** The version (its index) and start time chosen. */
  const [pick, setPick] = useState<{ index: number; time: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const loadTimes = useCallback(
    async (chosen: string) => {
      setTimes(null);
      setTimesError(null);
      try {
        // Signed in: booking may be open for this account only (Q153 A).
        setTimes(await authed<BookingTimesView>(`/bookings/times?listing=${id}&day=${chosen}`));
      } catch (e) {
        setTimesError(e);
      }
    },
    [id, authed],
  );
  useEffect(() => {
    if (day) void loadTimes(day);
  }, [day, loadTimes]);

  if (record === undefined) return null;
  const rules = record ? bookingRulesOf(record) : null;
  if (!record || !rules) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('bookings.book') }} />
        <AppText>{t('record.missing')}</AppText>
      </Screen>
    );
  }
  if (!accountId) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('bookings.book') }} />
        <Card>
          <AppText variant="title" tone="text">
            {t('bookings.signInTitle')}
          </AppText>
          <AppText tone="muted" style={styles.gapTop}>
            {t('bookings.signInText')}
          </AppText>
          <View style={styles.gapTop}>
            <Button label={t('account.guest.signIn')} onPress={() => router.push('/sign-in')} />
          </View>
        </Card>
      </Screen>
    );
  }

  const name = en(record.title);
  const marks = (calendar?.days ?? {}) as Readonly<Record<string, AvailabilityStatus>>;
  // Only versions that can be booked (a group price waits for its group size, Q195).
  const versions = versionsOf(record).filter(versionReady);
  const several = versions.length > 1;
  const ages = childAgesOf(record);
  const agesAsked = asksAges(versions, ages);
  const cancellation = cancellationOf(record);
  const party: Party = { adults, children: agesAsked ? children : 0, infants: agesAsked ? infants : 0 };
  const people = peopleOf(party);
  // The steppers go up to the most any version takes in one booking (its most, or its group size).
  const most = Math.min(MAX_GUESTS, Math.max(1, ...versions.map((v) => v.max_guests ?? v.group_size ?? 0)));
  const hostName = host?.name ?? (typeof record.provider === 'string' ? record.provider : null);
  const meeting = en(rules.meeting_point);

  // The choice, while it still fits: who's coming, its places left and its time.
  const version = pick ? (versions[pick.index] ?? null) : null;
  const quote = version ? quoteOf(version, party, agesAsked) : null;
  const slot = version && pick ? timesOfVersion(times, version).find((x) => x.time === pick.time) : undefined;
  const ready =
    day !== null &&
    version !== null &&
    quote !== null &&
    partyProblem(version, party, agesAsked) === null &&
    slot !== undefined &&
    slot.closed === null &&
    quote.places <= slot.left;
  const time = ready ? (pick?.time ?? null) : null;

  function pickDay(next: string) {
    setDay(next);
    setPick(null);
    setError(null);
  }

  async function pay() {
    if (!day || !time || !version) return;
    setBusy(true);
    setError(null);
    try {
      // The booking waits for its payment, its places kept for 15 minutes; the payment screen opens the page.
      const booking = await authed<BookingView>('/account/bookings', {
        method: 'POST',
        body: { listing_id: id, version_id: version.id, day, start_time: time, ...party },
      });
      if (accountId) saveBooking(accountId, booking);
      router.replace({ pathname: '/pay/[id]', params: { id: booking.id, start: '1' } });
    } catch (e) {
      setError(e);
      if (e instanceof AccountApiError && e.fields.some((f) => BACK_TO_CHOOSING.has(f.message))) {
        setStep(1);
        void loadTimes(day);
      }
    } finally {
      setBusy(false);
    }
  }

  const versionTitle = (v: Version, i: number) => {
    const title = v.name ?? t('pages.versions.number', { n: i + 1 });
    return v.duration_min ? `${title} · ${durationWords(v.duration_min, t)}` : title;
  };
  const summary =
    ready && version && day && time
      ? several
        ? t('bookings.summary', { version: version.name ?? '', when: `${shortDay(day)}, ${time}` })
        : `${shortDay(day)}, ${time}`
      : null;

  const footer =
    step === 1 ? (
      <View style={styles.footer}>
        {ready && quote && summary && (
          <View style={styles.summary}>
            <AppText variant="title" tone="highlight">
              {jod(quote.total_fils)}
            </AppText>
            <AppText variant="small" tone="muted" style={styles.shrink}>
              {summary}
            </AppText>
          </View>
        )}
        <Button label={t('apply.continue')} onPress={() => setStep(2)} disabled={!ready} />
      </View>
    ) : (
      <View style={styles.footer}>
        <Problem text={formText(t, error, ['day', 'start_time', 'guests', 'adults', 'version_id'])} />
        <View style={styles.buttons}>
          <View style={styles.back}>
            <Button kind="outline" label={t('apply.back')} onPress={() => setStep(1)} disabled={busy} />
          </View>
          <View style={styles.next}>
            <Button
              label={busy ? t('common.wait') : t('bookings.pay', { amount: quote ? jod(quote.total_fils) : '' })}
              onPress={() => void pay()}
              disabled={busy || !ready || quote === null}
            />
          </View>
        </View>
      </View>
    );

  // Who's coming: one stepper per kind of guest.
  const counter = (
    key: 'adults' | 'children' | 'infants' | 'people',
    value: number,
    set: (n: number) => void,
    min: number,
    sub?: string,
  ) => (
    <View style={styles.counter} key={key}>
      <View style={styles.shrink}>
        <AppText variant="strong" tone="text">
          {t(`bookings.who.${key}`)}
        </AppText>
        {sub && (
          <AppText variant="small" tone="muted">
            {sub}
          </AppText>
        )}
      </View>
      <View style={styles.stepper}>
        <StepButton
          label={t('bookings.who.fewer', { who: t(`bookings.who.${key}`) })}
          disabled={value <= min}
          onPress={() => set(value - 1)}
          minus
        />
        <AppText variant="title" tone="text" style={styles.count}>
          {String(value)}
        </AppText>
        <StepButton
          label={t('bookings.who.more', { who: t(`bookings.who.${key}`) })}
          disabled={people >= most}
          onPress={() => set(value + 1)}
        />
      </View>
    </View>
  );

  return (
    <Screen key={step} footer={footer}>
      <Stack.Screen options={{ title: name }} />
      <StepHeader step={step} total={2} name={t(step === 1 ? 'bookings.step1' : 'bookings.step2')} />

      {step === 1 && (
        <>
          <AppText variant="display" tone="text" style={styles.title}>
            {t('bookings.chooseDay')}
          </AppText>
          <View style={styles.monthRow}>
            <MonthButton
              label={t('bookings.previousMonth')}
              disabled={month <= monthOf(today)}
              onPress={() => setMonth(addMonths(month, -1))}
              back
            />
            <AppText variant="title" tone="text">
              {monthName(month)}
            </AppText>
            <MonthButton
              label={t('bookings.nextMonth')}
              disabled={month >= monthOf(last)}
              onPress={() => setMonth(addMonths(month, 1))}
            />
          </View>
          <MonthGrid
            month={month}
            today={today}
            first={today}
            last={last}
            marks={marks}
            selected={day ?? ''}
            onSelect={pickDay}
            blockMarked
          />
          <View style={styles.gapTop}>
            <DayLegend only={['sold_out', 'not_operating']} />
            <AppText variant="small" tone="muted">
              {t('bookings.markedHint')}
            </AppText>
          </View>
          <Problem text={fieldText(t, error, 'day')} />

          {/* Who's coming (Q197): adults, children and infants when a version has a child price. */}
          <View style={layout.section}>
            <AppText variant="strong" tone="text">
              {t('bookings.who.title')}
            </AppText>
            {agesAsked && ages ? (
              <>
                {counter('adults', adults, setAdults, 1, t('bookings.who.adultsAges', { from: ages.to + 1 }))}
                {counter(
                  'children',
                  children,
                  setChildren,
                  0,
                  t('bookings.who.childrenAges', { from: ages.from, to: ages.to }),
                )}
                {counter('infants', infants, setInfants, 0, t('bookings.who.infantsAges', { from: ages.from }))}
                <AppText variant="small" tone="muted" style={styles.gapTop}>
                  {t('bookings.who.total', { count: people })}
                </AppText>
              </>
            ) : (
              counter('people', adults, setAdults, 1, t('bookings.who.upTo', { count: most }))
            )}
            <Problem text={fieldText(t, error, 'adults') ?? fieldText(t, error, 'guests')} />
          </View>

          {day && (
            <View style={layout.section}>
              <AppText variant="strong" tone="text">
                {several ? t('bookings.chooseVersion') : t('bookings.time', { day: shortDay(day) })}
              </AppText>
              {timesError !== null && (
                <View style={styles.gapTop}>
                  <Notice kind="attention">
                    <AppText tone="onAttention">{formText(t, timesError)}</AppText>
                  </Notice>
                  <View style={styles.gapTop}>
                    <Button kind="secondary" label={t('provider.retry')} onPress={() => void loadTimes(day)} />
                  </View>
                </View>
              )}
              {!times && timesError === null && <ActivityIndicator color={colors.highlight} style={styles.gapTop} />}
              {times && (times.day_closed || versions.every((v) => timesOfVersion(times, v).length === 0)) && (
                <AppText tone="muted" style={styles.gapTop}>
                  {t('bookings.noTimes')}
                </AppText>
              )}
              {times &&
                !times.day_closed &&
                versions.map((v, i) => {
                  const slots = timesOfVersion(times, v);
                  if (slots.length === 0) return null;
                  const problem = partyProblem(v, party, agesAsked);
                  const vQuote = quoteOf(v, party, agesAsked);
                  const off = problem !== null || vQuote === null;
                  const chosenHere = pick?.index === i;
                  // Times with fewer places left than this party needs are greyed; the card says why (canvas screen 5).
                  const needs = vQuote?.places ?? 0;
                  const someShort = !off && slots.some((x) => x.closed === null && needs > x.left);
                  const group = priceCountOf(v.price_unit) === 'group';
                  return (
                    <Card
                      key={v.id ?? 'first'}
                      style={[
                        styles.version,
                        { borderColor: chosenHere && ready ? colors.highlight : colors.border },
                        off && styles.closed,
                      ]}
                    >
                      <View style={styles.versionHead}>
                        <View style={styles.shrink}>
                          {several && (
                            <AppText variant="strong" tone="text">
                              {versionTitle(v, i)}
                            </AppText>
                          )}
                          <AppText variant="small" tone="muted">
                            {off ? partyProblemWords(t, v, problem) : vQuote ? quoteWords(t, v, vQuote) : ''}
                          </AppText>
                          {someShort && (
                            <AppText variant="small" tone="muted">
                              {t('bookings.fewerThan', { count: needs })}
                            </AppText>
                          )}
                        </View>
                        {!off && vQuote && (
                          <AppText variant="title" tone="highlight">
                            {jod(vQuote.total_fils)}
                          </AppText>
                        )}
                      </View>
                      <View style={styles.pills}>
                        {slots.map((x) => {
                          const on = chosenHere && pick?.time === x.time;
                          const short = !off && vQuote !== null && x.closed === null && vQuote.places > x.left;
                          const closed = off || x.closed !== null || short;
                          // On the chip, short words (canvas: "09:00 · 8 left"); in full for screen readers.
                          const state =
                            x.closed !== null
                              ? t(`bookings.closed.${x.closed}`)
                              : t('bookings.leftShort', { count: x.left });
                          const spoken =
                            x.closed !== null
                              ? state
                              : t(group ? 'bookings.groupsLeft' : 'bookings.left', { count: x.left });
                          return (
                            <Pressable
                              key={x.time}
                              onPress={() => setPick({ index: i, time: x.time })}
                              disabled={closed}
                              accessibilityRole="radio"
                              accessibilityState={{ checked: on, disabled: closed }}
                              accessibilityLabel={[several ? versionTitle(v, i) : null, x.time, spoken]
                                .filter(Boolean)
                                .join(', ')}
                              style={({ pressed }) => [
                                styles.pill,
                                on
                                  ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
                                  : { borderColor: colors.border, backgroundColor: colors.surface },
                                closed && !off && styles.closed,
                                pressed && styles.pressed,
                              ]}
                            >
                              <AppText
                                variant="strong"
                                style={[styles.pillText, { color: on ? colors.onHighlightFill : colors.text }]}
                              >
                                {x.time}
                              </AppText>
                              <AppText
                                variant="small"
                                style={[styles.pillText, { color: on ? colors.onHighlightFill : colors.textMuted }]}
                              >
                                {state}
                              </AppText>
                            </Pressable>
                          );
                        })}
                      </View>
                    </Card>
                  );
                })}
              <Problem text={fieldText(t, error, 'start_time') ?? fieldText(t, error, 'version_id')} />
            </View>
          )}
        </>
      )}

      {step === 2 && day && time && version && quote && (
        <>
          <AppText variant="display" tone="text" style={styles.title}>
            {t('bookings.checkTitle')}
          </AppText>
          <Card style={styles.details}>
            {several && <Line label={t('bookings.version')} value={versionTitle(version, pick?.index ?? 0)} first />}
            <Line label={t('bookings.when')} value={`${shortDay(day)} · ${time}`} first={!several} />
            <Line
              label={t('bookings.who.title')}
              value={partyWords(t, { guests: people, ...party, lines: quote.lines }) ?? String(people)}
            />
            {meeting !== '' && <Line label={t('bookings.meetingPoint')} value={meeting} />}
            {hostName && <Line label={t('bookings.hostedBy')} value={hostName} />}
          </Card>

          {/* The price as it will be booked: each line, then the total. */}
          <Card style={[styles.gapTop, styles.details]}>
            {quote.lines.map((l, i) => (
              <Line
                key={l.kind}
                label={lineWords(t, l, l.kind === 'group' ? people : undefined)}
                value={lineAmount(t, l)}
                first={i === 0}
              />
            ))}
            <Line label={t('bookings.totalLabel')} value={jod(quote.total_fils)} strong />
          </Card>

          <Card style={styles.gapTop}>
            <AppText variant="strong" tone="text">
              {rules.instant_confirm ? t('bookings.instant') : t('bookings.providerConfirms')}
            </AppText>
            {!rules.instant_confirm && (
              <AppText variant="small" tone="muted">
                {t('bookings.providerConfirmsHint')}
              </AppText>
            )}
            <CancellationLines cancellation={cancellation} startsAt={startsAtOf(day, time)} total={quote.total_fils} />
          </Card>
          <View style={styles.terms}>
            <AppText variant="small" tone="muted">
              {t('bookings.terms')}
            </AppText>
            <TextLink
              label={t('bookings.readTerms')}
              onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'terms' } })}
            />
          </View>
        </>
      )}
    </Screen>
  );
}

/** The listing's cancellation rule for this booking (Q156): a date and what comes back. */
function CancellationLines({
  cancellation,
  startsAt,
  total,
}: {
  cancellation: 'free_24h' | 'non_refundable';
  startsAt: Date;
  total: number;
}) {
  const { t } = useTranslation();
  const until = freeUntilOf(cancellation, startsAt);
  const [title, hint] =
    cancellation === 'non_refundable'
      ? [t('bookings.nonRefundable'), t('bookings.nonRefundableBack', { amount: jod(total) })]
      : until && until.getTime() > Date.now()
        ? [
            t('bookings.refundUntil', { date: momentWords(until.toISOString()) }),
            t('bookings.freeCancelBack', { amount: jod(total) }),
          ]
        : [t('bookings.noFreeCancellation'), t('bookings.noFreeCancellationHint')];
  return (
    <>
      <AppText variant="strong" tone="text" style={styles.gapTop}>
        {title}
      </AppText>
      <AppText variant="small" tone="muted">
        {hint}
      </AppText>
    </>
  );
}

function Line({
  label,
  value,
  first = false,
  strong = false,
}: {
  label: string;
  value: string;
  first?: boolean;
  strong?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.line, !first && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
      <AppText tone={strong ? 'text' : 'muted'} variant={strong ? 'strong' : undefined} style={styles.shrink}>
        {label}
      </AppText>
      <AppText tone={strong ? 'highlight' : 'text'} variant={strong ? 'title' : undefined} style={styles.lineValue}>
        {value}
      </AppText>
    </View>
  );
}

function MonthButton({
  label,
  disabled,
  onPress,
  back = false,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
  back?: boolean;
}) {
  const { colors } = useTheme();
  const Icon = back ? ChevronLeft : ChevronRight;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.round, { opacity: disabled ? 0.35 : pressed ? 0.7 : 1 }]}
    >
      <Icon color={colors.text} size={22} strokeWidth={2} />
    </Pressable>
  );
}

function StepButton({
  label,
  disabled,
  onPress,
  minus = false,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
  minus?: boolean;
}) {
  const { colors } = useTheme();
  const Icon = minus ? Minus : Plus;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.round,
        styles.bordered,
        { borderColor: colors.border, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      <Icon color={colors.text} size={18} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: space['4'], marginBottom: space['4'] },
  gapTop: { marginTop: space['3'] },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space['2'] },
  round: {
    width: touchTargetMin,
    height: touchTargetMin,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bordered: { borderWidth: StyleSheet.hairlineWidth },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2'], marginTop: space['3'] },
  // One width for every time chip: a wrapping row of chips sized by their text cut the last word on Android.
  pill: {
    width: touchTargetMin * 2 + space['6'],
    minHeight: touchTargetMin + space['2'],
    paddingHorizontal: space['2'],
    paddingVertical: space['2'],
    borderRadius: radius.xl,
    borderWidth: 1,
    alignItems: 'stretch',
    justifyContent: 'center',
  },
  pillText: { textAlign: 'center' },
  closed: { opacity: 0.5 },
  pressed: { opacity: 0.85 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  count: { minWidth: space['8'], textAlign: 'center' },
  shrink: { flexShrink: 1 },
  counter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space['3'],
    marginTop: space['3'],
  },
  version: { marginTop: space['3'], borderWidth: 1 },
  versionHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space['3'] },
  summary: { flexDirection: 'row', alignItems: 'baseline', gap: space['3'] },
  details: { paddingVertical: 0 },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space['3'],
    minHeight: touchTargetMin + space['1'],
    paddingVertical: space['2'],
  },
  lineValue: { flexShrink: 1, textAlign: 'right' },
  terms: { marginTop: space['4'], gap: space['1'] },
  footer: { gap: space['2'] },
  buttons: { flexDirection: 'row', gap: space['3'] },
  back: { flex: 1 },
  next: { flex: 2 },
});
