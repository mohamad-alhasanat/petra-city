// Book a place to stay (Stage F9; Mohamad, 2026-11-26, Q230–Q237; canvas boards 3 and 4, approved the same day). First
// the rooms for the dates and party chosen in the search bar (Change opens Dates and guests): the rooms suggested for
// the group already chosen, each room type with its price for the stay (each night at its own price, Q233), how many
// are left, extra beds where it has them, the ones too short for the stay (Q235) or none left; and whether the group
// fits. Then the check: the stay, the rooms, when they expect to arrive (optional), the price all-in (Q234), who
// confirms, the cancellation rule as a date (Q156) and "Pay". Paying keeps the rooms for 15 minutes and goes on in the
// payment screen (pay/[id]). Needs a connection and a signed-in account.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import type { TFunction } from 'i18next';
import {
  FREE_CANCELLATION_HOURS,
  MAX_STAY_ROOMS,
  checkOutOf,
  formatJod,
  readyRooms,
  radius,
  space,
  stayCancellationOf,
  stayFitProblem,
  stayNights,
  stayOf,
  stayQuote,
  stayStartsAt,
  stayTakesBookings,
  touchTargetMin,
} from '@petra-city/shared';
import type { BookingView, Room, RoomPick, StayAnswers, StayOffer, StayRoomOffer } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { AccountApiError, fieldProblem } from '../../src/account/api';
import { fieldText, formText } from '../../src/account/errors';
import { CancellationLines, ContactPhoneField, Line, StepButton } from '../../src/bookings/bookParts';
import { jod, lineAmount, lineWords, momentWords, stayDatesWords, stayGuestsWords } from '../../src/bookings/parts';
import { useStaySearch, useStayAvailability } from '../../src/bookings/staySearch';
import type { StaySearch } from '../../src/bookings/staySearch';
import { saveBooking, useAccountId } from '../../src/bookings/store';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord } from '../../src/content/db';
import { useOptionLabels } from '../../src/content/options';
import { en } from '../../src/content/text';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../../src/ui';
import { TextLink } from '../../src/ui/detail';
import { Problem } from '../../src/ui/form';
import { bedsWords, fitsWords } from '../../src/ui/stay';
import { StepHeader } from '../../src/ui/steps';

/** Refusals that mean the rooms or dates changed meanwhile: back to the rooms, read again. */
const BACK_TO_ROOMS = new Set([
  'rooms_taken',
  'day_unavailable',
  'too_late',
  'nights_too_few',
  'version_unavailable',
  'beds_too_few',
  'adults_too_many',
  'extra_beds_too_many',
  'children_not_welcome',
]);

/** How many of each room type, and their extra beds. */
type Picks = Readonly<Record<string, { readonly count: number; readonly beds: number }>>;

/** The half hours guests may arrive in (canvas board 4): from check-in until it closes, else until 23:30. */
function arrivalTimes(stay: StayAnswers): string[] {
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const from = stay.check_in_from ? minutes(stay.check_in_from) : 0;
  const until = stay.check_in_until ? minutes(stay.check_in_until) : 23 * 60 + 30;
  const times: string[] = [];
  for (let m = Math.ceil(from / 30) * 30; m <= until && m < 24 * 60; m += 30) {
    times.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  return times;
}

/** Why the place can't take the party on these dates, in words (canvas board 3). */
function unfitWords(t: TFunction, offer: StayOffer): string {
  return t(`stays.unfit.${offer.reason ?? 'full'}`);
}

export default function BookStay() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const labels = useOptionLabels();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { authed, refresh, state: accountState } = useAccount();
  const accountId = useAccountId();
  const record = useQuery((db) => getRecord(db, 'places', id), [id]);
  const search = useStaySearch();
  const found = useStayAvailability(search, id);
  const offer = found.data?.stays.find((s) => s.listing_id === id) ?? null;

  const [step, setStep] = useState(1);
  const [picks, setPicks] = useState<Picks>({});
  const [arrival, setArrival] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // The visitor's phone for the contact details (C4, Q266): the one kept in their account to start with.
  const [phone, setPhone] = useState(() =>
    accountState.status === 'signed_in' ? (accountState.view.account.phone ?? '') : '',
  );
  const phoneBody = phone.trim() ? { phone: phone.trim() } : {};

  // The rooms suggested for the group, chosen as the offer comes (canvas board 3: "Chosen below").
  const mixKey = offer?.mix ? JSON.stringify(offer.mix) : null;
  useEffect(() => {
    if (!mixKey) return;
    const mix = JSON.parse(mixKey) as { room_id: string; count: number; extra_beds: number }[];
    setPicks(Object.fromEntries(mix.map((m) => [m.room_id, { count: m.count, beds: m.extra_beds }])));
  }, [mixKey]);
  // Other dates or another party: an earlier refusal no longer applies.
  useEffect(() => {
    setError(null);
  }, [search]);

  const stay = record ? stayOf(record) : null;
  const rooms = useMemo(() => readyRooms(stay), [stay]);

  // A room chosen that is booked meanwhile (or too short for new dates) leaves the choice by itself: once none is left
  // it has no stepper to take it out. Its extra beds follow its rooms.
  useEffect(() => {
    if (!offer) return;
    setPicks((all) => {
      let changed = false;
      const next: Record<string, { count: number; beds: number }> = {};
      for (const [roomId, p] of Object.entries(all)) {
        const o = offer.rooms.find((r) => r.room_id === roomId);
        const count = Math.min(p.count, !o || o.too_short ? 0 : o.left);
        const beds = Math.min(p.beds, (rooms.find((r) => r.id === roomId)?.extra_beds ?? 0) * count);
        if (count !== p.count || beds !== p.beds) changed = true;
        if (count > 0) next[roomId] = { count, beds };
      }
      return changed ? next : all;
    });
  }, [offer, rooms]);

  if (record === undefined) return null;
  if (!record || !stay || !stayTakesBookings(stay)) {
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

  const name = en(record.name);
  const answers: StayAnswers = stay;
  const changeDates = () => router.push({ pathname: '/stay-dates', params: { listing: id } });
  const offerOf = (roomId: string): StayRoomOffer | undefined => offer?.rooms.find((r) => r.room_id === roomId);
  const chosen: RoomPick[] = rooms.flatMap((room) => {
    const p = picks[room.id];
    return p && p.count > 0 ? [{ room, count: p.count, extraBeds: p.beds }] : [];
  });
  const roomsChosen = chosen.reduce((sum, p) => sum + p.count, 0);
  const party = search ? { adults: search.adults, ages: [...search.ages] } : null;
  const fit = party && chosen.length > 0 ? stayFitProblem(chosen, party) : null;
  const nights = search ? stayNights(search.check_in, search.nights) : [];
  const quote = chosen.length > 0 && search ? stayQuote(chosen, nights) : null;
  // A room chosen that is no longer free on these dates (taken meanwhile, or too short now).
  const taken = chosen.some((p) => {
    const o = offerOf(p.room.id);
    return !o || o.too_short || p.count > o.left;
  });
  const ready = search !== null && offer !== null && chosen.length > 0 && fit === null && quote !== null && !taken;
  const cancellation = stayCancellationOf(record);
  const roomName = (room: Room) => en(room.name) || t('pages.stay.room');

  function setPick(room: Room, patch: Partial<{ count: number; beds: number }>) {
    setError(null);
    setPicks((all) => {
      const before = all[room.id] ?? { count: 0, beds: 0 };
      const next = { ...before, ...patch };
      // Extra beds only with rooms of the type: at most its extra beds per room (Q222).
      next.beds = Math.min(next.beds, (room.extra_beds ?? 0) * next.count);
      return { ...all, [room.id]: next };
    });
  }

  async function pay(s: StaySearch) {
    if (!ready || !quote) return;
    setBusy(true);
    setError(null);
    try {
      // The booking waits for its payment, its rooms kept for 15 minutes; the payment screen opens the page.
      const booking = await authed<BookingView>('/account/bookings', {
        method: 'POST',
        body: {
          listing_id: id,
          ...phoneBody,
          day: s.check_in,
          start_time: answers.check_in_from ?? '00:00',
          adults: s.adults,
          stay: {
            check_out: checkOutOf(s.check_in, s.nights),
            rooms: chosen.map((p) => ({ room_id: p.room.id, count: p.count, extra_beds: p.extraBeds })),
            children_ages: [...s.ages],
            arrival,
          },
        },
      });
      if (accountId) saveBooking(accountId, booking);
      // The API kept the phone in the account: read it again, so the next booking starts with it.
      if (phoneBody.phone) void refresh();
      router.replace({ pathname: '/pay/[id]', params: { id: booking.id, start: '1' } });
    } catch (e) {
      setError(e);
      if (e instanceof AccountApiError && e.fields.some((f) => BACK_TO_ROOMS.has(f.message))) {
        // Back to the rooms, read again: the rooms suggested from what is left are chosen (or none).
        setStep(1);
        setPicks({});
        void found.reload().then((view) => {
          const mix = view?.stays.find((s) => s.listing_id === id)?.mix ?? [];
          setPicks(Object.fromEntries(mix.map((m) => [m.room_id, { count: m.count, beds: m.extra_beds }])));
        });
      }
    } finally {
      setBusy(false);
    }
  }

  // The group fits, or what is missing (canvas board 3).
  const fitLine =
    !party || chosen.length === 0
      ? t('stays.fit.choose')
      : taken
        ? t('stays.fit.taken')
        : fit === null
          ? t('stays.fit.ok', {
              guests: stayGuestsWords(t, party.adults, party.ages),
              rooms: chosen.map((p) => t('stays.roomCount', { count: p.count, name: roomName(p.room) })).join(', '),
            })
          : t(`stays.fit.${fit}`);

  const footer =
    step === 1 ? (
      <View style={styles.footer}>
        {ready && quote && search && (
          <View style={styles.summary}>
            <AppText variant="title" tone="highlight">
              {jod(quote.total_fils)}
            </AppText>
            <AppText variant="small" tone="muted" style={styles.shrink}>
              {t('stays.footer', {
                rooms: t('stays.rooms', { count: roomsChosen }),
                nights: t('stays.nights', { count: search.nights }),
              })}
            </AppText>
          </View>
        )}
        <Button label={t('stays.reserve')} onPress={() => setStep(2)} disabled={!ready} />
      </View>
    ) : (
      <View style={styles.footer}>
        <Problem text={formText(t, error, ['day', 'stay.', 'adults'])} />
        <View style={styles.buttons}>
          <View style={styles.back}>
            <Button kind="outline" label={t('apply.back')} onPress={() => setStep(1)} disabled={busy} />
          </View>
          <View style={styles.next}>
            <Button
              label={busy ? t('common.wait') : t('bookings.pay', { amount: quote ? jod(quote.total_fils) : '' })}
              onPress={() => search && void pay(search)}
              disabled={busy || !ready}
            />
          </View>
        </View>
        <AppText variant="small" tone="muted" style={styles.center}>
          {t('stays.held')}
        </AppText>
      </View>
    );

  /** One stepper row: its words, then minus, the number and plus (44 pt). */
  const stepper = (label: string, sub: string | null, value: number, max: number, set: (n: number) => void) => (
    <View style={styles.counter}>
      <View style={styles.shrink}>
        <AppText variant="strong" tone="text">
          {label}
        </AppText>
        {sub && (
          <AppText variant="small" tone="muted">
            {sub}
          </AppText>
        )}
      </View>
      <View style={styles.stepper}>
        <StepButton
          label={t('bookings.who.fewer', { who: label })}
          disabled={value <= 0}
          onPress={() => set(value - 1)}
          minus
        />
        <AppText variant="title" tone="text" style={styles.count}>
          {String(value)}
        </AppText>
        <StepButton
          label={t('bookings.who.more', { who: label })}
          disabled={value >= max}
          onPress={() => set(value + 1)}
        />
      </View>
    </View>
  );

  const datesLine = search
    ? stayDatesWords(t, search.check_in, {
        check_out: checkOutOf(search.check_in, search.nights),
        nights: search.nights,
      })
    : null;
  const checkInWords = answers.check_in_until
    ? t('stays.checkInRange', { from: answers.check_in_from, until: answers.check_in_until })
    : t('stays.checkInFrom', { from: answers.check_in_from });
  const timesLine = `${checkInWords} · ${t('stays.checkOut', { until: answers.check_out_until })}`;

  return (
    <Screen key={step} footer={search ? footer : undefined}>
      <Stack.Screen options={{ title: name }} />
      <StepHeader step={step} total={2} name={t(step === 1 ? 'stays.step1' : 'bookings.step2')} />

      {/* The dates and party, from the search bar (canvas board 3), or none yet. */}
      {!search ? (
        <Card style={styles.gapTop}>
          <AppText variant="title" tone="text">
            {t('stays.noDatesTitle')}
          </AppText>
          <AppText tone="muted" style={styles.gapTop}>
            {t('stays.noDatesText')}
          </AppText>
          <View style={styles.gapTop}>
            <Button label={t('stays.chooseDates')} onPress={changeDates} />
          </View>
        </Card>
      ) : (
        step === 1 && (
          <>
            {/* Back from a refused Pay (rooms taken meanwhile): why, where the visitor lands. */}
            {error !== null && (
              <View style={styles.gapTop}>
                <Notice kind="attention">
                  <AppText tone="onAttention">
                    {[
                      // Rooms taken meanwhile: said once, the next sentence says what happens now.
                      fieldProblem(error, 'stay.rooms') === 'rooms_taken'
                        ? t('stays.justBooked')
                        : (fieldText(t, error, 'stay.rooms') ?? fieldText(t, error, 'day') ?? formText(t, error)),
                      offer?.fits === false ? t('stays.nothingFits') : t('stays.chooseAgain'),
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  </AppText>
                </Notice>
              </View>
            )}
            <Card style={[styles.gapTop, styles.searchCard]}>
              <View style={styles.shrink}>
                <AppText variant="strong" tone="text">
                  {datesLine}
                </AppText>
                <AppText variant="small" tone="muted">
                  {stayGuestsWords(t, search.adults, search.ages)}
                </AppText>
              </View>
              <TextLink label={t('stays.change')} onPress={changeDates} />
            </Card>

            <AppText variant="display" tone="text" style={styles.title}>
              {t('stays.chooseRoomsTitle')}
            </AppText>
            <AppText tone="muted">
              {t('stays.pricesFor', { nights: t('stays.nights', { count: search.nights }) })}
            </AppText>

            {found.data === undefined && <ActivityIndicator color={colors.highlight} style={styles.gapTop} />}
            {found.error !== null && (
              <View style={styles.gapTop}>
                <Notice kind="attention">
                  <AppText tone="onAttention">{formText(t, found.error)}</AppText>
                </Notice>
                <View style={styles.gapTop}>
                  <Button kind="secondary" label={t('provider.retry')} onPress={() => void found.reload()} />
                </View>
              </View>
            )}
            {offer && !offer.fits && !(offer.reason === 'full' && ready) && (
              <Card style={styles.gapTop}>
                <AppText variant="strong" tone="text">
                  {unfitWords(t, offer)}
                </AppText>
                <View style={styles.gapTop}>
                  <Button kind="secondary" label={t('stays.changeDates')} onPress={changeDates} />
                </View>
              </Card>
            )}

            {offer && offer.mix && offer.total_fils !== null && (
              <Card style={[styles.gapTop, { borderColor: colors.highlight, borderWidth: 1 }]}>
                <AppText variant="eyebrow" tone="highlight">
                  {t('stays.suggested')}
                </AppText>
                <AppText variant="strong" tone="text">
                  {t('stays.suggestedLine', {
                    rooms: offer.mix
                      .map((m) => {
                        const room = rooms.find((r) => r.id === m.room_id);
                        return t('stays.roomCount', { count: m.count, name: room ? roomName(room) : '' });
                      })
                      .join(', '),
                    amount: jod(offer.total_fils),
                  })}
                </AppText>
                <AppText variant="small" tone="muted">
                  {t('stays.suggestedHint', { guests: stayGuestsWords(t, search.adults, search.ages) })}
                </AppText>
              </Card>
            )}

            {offer &&
              offer.reason !== 'too_late' &&
              offer.reason !== 'closed' &&
              offer.reason !== 'ages' &&
              rooms.map((room) => {
                const o = offerOf(room.id);
                if (!o) return null;
                const pick = picks[room.id] ?? { count: 0, beds: 0 };
                const others = roomsChosen - pick.count;
                const maxCount = Math.min(o.left, MAX_STAY_ROOMS - others);
                const nightsWords =
                  o.nights.length === 1
                    ? t('stays.perNight', { amount: formatJod(o.nights[0]?.price_fils ?? 0) })
                    : o.nights
                        .map((g) =>
                          t('stays.nightsAt', {
                            nights: t('stays.nights', { count: g.nights }),
                            amount: formatJod(g.price_fils),
                          }),
                        )
                        .join(' · ');
                const facts = [fitsWords(room, t), bedsWords(room, labels, t)].filter(Boolean).join(' · ');
                const off = o.too_short || o.left === 0;
                return (
                  <Card
                    key={room.id}
                    style={[
                      styles.room,
                      { borderColor: pick.count > 0 ? colors.highlight : colors.border },
                      off && styles.dim,
                    ]}
                  >
                    <View style={styles.roomHead}>
                      <AppText variant="strong" tone="text" style={styles.shrink}>
                        {roomName(room)}
                      </AppText>
                      <AppText variant="title" tone={off ? 'muted' : 'highlight'}>
                        {o.too_short
                          ? t('stays.minNights', { count: room.min_nights ?? 1 })
                          : o.left === 0
                            ? t('stays.noneLeft')
                            : jod(o.stay_fils * Math.max(1, pick.count))}
                      </AppText>
                    </View>
                    {/* Several rooms of the type: the price shown is theirs, each one's beside it. */}
                    {!off && pick.count > 1 && (
                      <AppText variant="small" tone="muted">
                        {t('stays.eachRoom', { count: pick.count, amount: jod(o.stay_fils) })}
                      </AppText>
                    )}
                    {facts !== '' && (
                      <AppText variant="small" tone="muted">
                        {facts}
                      </AppText>
                    )}
                    {room.breakfast && (
                      <AppText variant="small" tone="body">
                        {t(`pages.stay.breakfast.${room.breakfast}`)}
                      </AppText>
                    )}
                    {o.too_short ? (
                      <AppText variant="small" tone="text" style={styles.gapTop}>
                        {t('stays.tooShort', { count: room.min_nights ?? 1 })}
                      </AppText>
                    ) : o.left === 0 ? (
                      <AppText variant="small" tone="text" style={styles.gapTop}>
                        {t('stays.noneLeftHint')}
                      </AppText>
                    ) : (
                      <>
                        {stepper(nightsWords, t('stays.leftOn', { count: o.left }), pick.count, maxCount, (n) =>
                          setPick(room, { count: n }),
                        )}
                        {(room.extra_beds ?? 0) > 0 &&
                          room.extra_bed_fils !== null &&
                          pick.count > 0 &&
                          stepper(
                            t('stays.extraBed'),
                            t('stays.extraBedHint', {
                              count: (room.extra_beds ?? 0) * pick.count,
                              amount: formatJod(room.extra_bed_fils),
                            }),
                            pick.beds,
                            (room.extra_beds ?? 0) * pick.count,
                            (n) => setPick(room, { beds: n }),
                          )}
                      </>
                    )}
                  </Card>
                );
              })}

            {offer && (offer.fits || offer.reason === 'full') && (
              <View style={styles.gapTop} accessibilityLiveRegion="polite">
                <AppText variant="strong" tone={fit === null && chosen.length > 0 && !taken ? 'highlight' : 'text'}>
                  {fitLine}
                </AppText>
                <AppText variant="small" tone="muted">
                  {t('stays.fit.hint', { max: MAX_STAY_ROOMS })}
                </AppText>
              </View>
            )}

            {/* Good to know (canvas board 3): the times, the children's rule, the cancellation as a date. */}
            <View style={layout.section}>
              <AppText variant="strong" tone="text">
                {t('stays.goodToKnow')}
              </AppText>
              <AppText tone="body" style={styles.gapTop}>
                {timesLine}
              </AppText>
              {answers.children && (
                <AppText tone="body">
                  {t(`pages.stay.children.${answers.children}`, { age: answers.children_from_age ?? '' })}
                </AppText>
              )}
              <AppText tone="body">
                {FREE_CANCELLATION_HOURS[cancellation] === null
                  ? t('pages.nonRefundable')
                  : offer?.free_until && Date.parse(offer.free_until) > Date.now()
                    ? t('stays.freeUntilLong', { date: momentWords(offer.free_until) })
                    : t('bookings.noFreeCancellation')}
              </AppText>
            </View>
          </>
        )
      )}

      {step === 2 && search && quote && (
        <>
          <AppText variant="display" tone="text" style={styles.title}>
            {t('bookings.checkTitle')}
          </AppText>
          <Card style={styles.details}>
            <Line label={t('stays.place')} value={name} first />
            <Line label={t('stays.dates')} value={datesLine ?? ''} />
            <Line label={t('stays.times')} value={timesLine} />
            <Line label={t('stays.guests')} value={stayGuestsWords(t, search.adults, search.ages)} />
          </Card>

          <View style={layout.section}>
            <AppText variant="strong" tone="text" style={styles.heading}>
              {t('stays.yourRooms')}
            </AppText>
            {chosen.map((p) => (
              <Card key={p.room.id} style={styles.pickCard}>
                <AppText variant="strong" tone="text">
                  {t('stays.roomCount', { count: p.count, name: roomName(p.room) })}
                </AppText>
                <AppText variant="small" tone="muted">
                  {[
                    fitsWords(p.room, t),
                    p.extraBeds > 0 ? t('stays.extraBeds', { count: p.extraBeds }) : t('stays.noExtraBed'),
                  ].join(' · ')}
                </AppText>
                {p.room.breakfast && (
                  <AppText variant="small" tone="body">
                    {t(`pages.stay.breakfast.${p.room.breakfast}`)}
                  </AppText>
                )}
              </Card>
            ))}
          </View>

          {/* When they expect to arrive (optional, Q89: a time, no words), within check-in in half hours. */}
          <View style={layout.section}>
            <AppText variant="strong" tone="text">
              {t('stays.arrival')}
            </AppText>
            <AppText variant="small" tone="muted">
              {t('stays.arrivalHint', {
                range: answers.check_in_until
                  ? `${answers.check_in_from}–${answers.check_in_until}`
                  : t('stays.fromTime', { time: answers.check_in_from }),
              })}
            </AppText>
            <View style={styles.pills} accessibilityRole="radiogroup">
              {[null, ...arrivalTimes(answers)].map((time) => {
                const on = arrival === time;
                return (
                  <Pressable
                    key={time ?? 'none'}
                    onPress={() => setArrival(time)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={time ?? t('stays.arrivalNone')}
                    style={({ pressed }) => [
                      styles.pill,
                      on
                        ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
                        : { borderColor: colors.border, backgroundColor: colors.surface },
                      pressed && styles.pressed,
                    ]}
                  >
                    <AppText variant="strong" style={{ color: on ? colors.onHighlightFill : colors.text }}>
                      {time ?? t('stays.arrivalNone')}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            <AppText variant="small" tone="muted" style={styles.gapTop}>
              {t('stays.onlyPlace')}
            </AppText>
          </View>

          {/* The price as it will be booked: each room type's nights at each price, then extra beds (Q233, Q234). */}
          <Card style={[styles.gapTop, styles.details]}>
            {quote.lines.map((l, i) => (
              <Line key={`${l.kind}-${i}`} label={lineWords(t, l)} value={lineAmount(t, l)} first={i === 0} />
            ))}
            <Line label={t('bookings.totalLabel')} value={jod(quote.total_fils)} strong />
          </Card>
          <AppText variant="small" tone="muted" style={styles.gapTop}>
            {t('stays.allIn')}
          </AppText>

          <Card style={styles.gapTop}>
            <AppText variant="strong" tone="text">
              {record.instant_confirm === true ? t('bookings.instant') : t('stays.placeConfirms')}
            </AppText>
            {record.instant_confirm !== true && (
              <AppText variant="small" tone="muted">
                {t('stays.placeConfirmsHint')}
              </AppText>
            )}
            <CancellationLines
              cancellation={cancellation}
              startsAt={stayStartsAt(search.check_in, answers)}
              total={quote.total_fils}
            />
            <AppText variant="small" tone="muted" style={styles.gapTop}>
              {t('stays.changeLater')}
            </AppText>
          </Card>
          <Card style={styles.gapTop}>
            <ContactPhoneField
              value={phone}
              onChange={setPhone}
              error={fieldText(t, error, 'phone')}
              cancellation={cancellation}
              startsAt={stayStartsAt(search.check_in, answers)}
            />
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

const styles = StyleSheet.create({
  title: { marginTop: space['4'], marginBottom: space['2'] },
  heading: { marginBottom: space['3'] },
  gapTop: { marginTop: space['3'] },
  searchCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space['3'] },
  room: { marginTop: space['3'], borderWidth: 1, gap: space['1'] },
  roomHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space['3'] },
  dim: { opacity: 0.6 },
  pickCard: { marginBottom: space['3'], gap: space['1'] },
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
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2'], marginTop: space['3'] },
  pill: {
    minWidth: touchTargetMin + space['6'],
    minHeight: touchTargetMin,
    paddingHorizontal: space['3'],
    borderRadius: radius.xl,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
  summary: { flexDirection: 'row', alignItems: 'baseline', gap: space['3'] },
  details: { paddingVertical: 0 },
  terms: { marginTop: space['4'], gap: space['1'] },
  footer: { gap: space['2'] },
  buttons: { flexDirection: 'row', gap: space['3'] },
  back: { flex: 1 },
  next: { flex: 2 },
  center: { textAlign: 'center' },
});
