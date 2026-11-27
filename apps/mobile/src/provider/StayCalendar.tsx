// Provider Mode → Calendar for a place to stay (Stage F9; Mohamad, 2026-11-26, Q230; canvas board 8): each room type's
// rooms left to book through Petra City night by night (its rooms, less Petra City's bookings, less what the place
// keeps back), a night opened to keep back rooms sold elsewhere, to walk-in guests or under repair, for that night or
// every night up to a date; and the whole place closed on a night, as before (B2). It applies at once, without review.
// Needs a connection.
import { CircleCheck } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import {
  AVAILABILITY_DAYS_AHEAD,
  addDays,
  petraDate,
  radius,
  roomsLeftOn,
  space,
  touchTargetMin,
} from '@petra-city/shared';
import type { ListingAvailabilityView, RoomNight, RoomNightsView } from '@petra-city/shared';
import { useAccount } from '../account/AccountProvider';
import { fieldText, formText } from '../account/errors';
import { MonthButton, StepButton } from '../bookings/bookParts';
import { en } from '../content/text';
import { fontFamily, useTheme } from '../theme';
import { AppText, Button, Card, Notice } from '../ui';
import {
  WEEK_FROM_SUNDAY,
  addMonths,
  dayNumber,
  longDay,
  monthName,
  monthOf,
  monthWeeks,
  shortWeekday,
} from '../ui/calendar';
import { MonthGrid } from '../ui/days';
import { TextLink } from '../ui/detail';
import { ChoiceList, Problem } from '../ui/form';
import { Chips } from '../ui/lists';
import { Sheet } from '../ui/Sheet';

const lastOfMonth = (month: string): string => {
  const next = addMonths(month, 1);
  return addDays(`${next}-01`, -1);
};

export function StayCalendar({ listingId, live }: { listingId: string; live: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { authed } = useAccount();
  const today = petraDate(new Date());
  const last = addDays(today, AVAILABILITY_DAYS_AHEAD);
  const [month, setMonth] = useState(() => monthOf(today));
  const [view, setView] = useState<RoomNightsView | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [day, setDay] = useState(today);
  // The rooms kept back as typed (null: as saved), for this night only or up to a later night.
  const [kept, setKept] = useState<number | null>(null);
  const [span, setSpan] = useState<'night' | 'until'>('night');
  const [until, setUntil] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [pickMonth, setPickMonth] = useState(() => monthOf(today));
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [saved, setSaved] = useState<string | null>(null);
  // Closing the whole place on a night asks once more (nothing can be booked then).
  const [closing, setClosing] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setView(
        await authed<RoomNightsView>(
          `/account/listings/places/${listingId}/room-nights?from=${month}-01&to=${lastOfMonth(month)}`,
        ),
      );
    } catch (e) {
      setLoadError(e);
    }
  }, [authed, listingId, month]);
  useEffect(() => {
    setView(null);
    void load();
  }, [load]);

  const rooms = view?.rooms ?? [];
  const room = rooms.find((r) => r.id === roomId) ?? rooms[0] ?? null;
  const nightOf = (night: string): RoomNight | undefined => room?.nights.find((n) => n.night === night);
  const closed = new Set(view?.closed ?? []);
  const night = nightOf(day);
  const keptNow = kept ?? night?.kept_back ?? 0;
  const booked = night?.booked ?? 0;
  const leftHere = room ? Math.max(0, room.count - booked - keptNow) : 0;

  /** A new count of rooms kept back: what was saved before no longer shows as saved. */
  function changeKept(n: number) {
    setKept(n);
    setSaved(null);
  }

  function pick(next: string) {
    setClosing(false);
    setDay(next);
    setKept(null);
    setSpan('night');
    setUntil(null);
    setSaved(null);
    setSaveError(null);
  }

  async function save() {
    if (!room) return;
    setBusy(true);
    setSaveError(null);
    setSaved(null);
    try {
      await authed<RoomNightsView>(`/account/listings/places/${listingId}/room-nights`, {
        method: 'POST',
        body: { room_id: room.id, from: day, to: span === 'until' && until ? until : day, kept_back: keptNow },
      });
      setSaved(
        span === 'until' && until
          ? t('stayCalendar.savedUntil', { count: keptNow, from: longDay(day), to: longDay(until) })
          : t('stayCalendar.saved', { count: keptNow, day: longDay(day) }),
      );
      setKept(null);
      await load();
    } catch (e) {
      setSaveError(e);
    } finally {
      setBusy(false);
    }
  }

  /** The whole place closed, or open again, on the night (B2): nothing is booked then. */
  async function closePlace(close: boolean) {
    setClosing(false);
    setBusy(true);
    setSaveError(null);
    setSaved(null);
    try {
      await authed<ListingAvailabilityView>(`/account/listings/places/${listingId}/availability`, {
        method: 'POST',
        body: { day, status: close ? 'sold_out' : 'available' },
      });
      setSaved(t(close ? 'stayCalendar.closedSaved' : 'stayCalendar.openSaved', { day: longDay(day) }));
      await load();
    } catch (e) {
      setSaveError(e);
    } finally {
      setBusy(false);
    }
  }

  if (loadError !== null) {
    return (
      <View style={styles.part}>
        <Problem text={formText(t, loadError)} />
        <TextLink label={t('provider.retry')} onPress={() => void load()} />
      </View>
    );
  }
  if (!view) return <ActivityIndicator color={colors.highlight} style={styles.part} />;
  if (!live) {
    return (
      <Card style={styles.part}>
        <AppText tone="muted">{t('stayCalendar.notLive')}</AppText>
      </Card>
    );
  }
  if (rooms.length === 0) {
    return (
      <Card style={styles.part}>
        <AppText tone="muted">{t('stayCalendar.noRooms')}</AppText>
      </Card>
    );
  }
  const roomName = (r: { name: { en?: string } | null }, i: number) =>
    en(r.name) || t('provider.stay.roomNumber', { n: i + 1 });
  const changed = kept !== null && kept !== (night?.kept_back ?? 0);

  return (
    <View>
      {/* One room type at a time: "Double room · 5". */}
      <Chips
        items={rooms.map((r, i) => ({
          key: r.id,
          label: t('stayCalendar.roomTab', { name: roomName(r, i), count: r.count }),
        }))}
        selected={room?.id ?? ''}
        onSelect={(key) => {
          setRoomId(key);
          setKept(null);
          setSaved(null);
        }}
      />

      <View style={styles.monthBar}>
        <MonthButton
          label={t('calendar.previous')}
          disabled={month <= monthOf(today)}
          onPress={() => setMonth(addMonths(month, -1))}
          back
        />
        <AppText variant="title" tone="text">
          {monthName(month)}
        </AppText>
        <MonthButton
          label={t('calendar.next')}
          disabled={month >= monthOf(last)}
          onPress={() => setMonth(addMonths(month, 1))}
        />
      </View>

      {/* Each night with its rooms left to book here, "0" when none, "—" when the place is closed. */}
      <View style={styles.grid}>
        <View style={styles.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {WEEK_FROM_SUNDAY.map((d) => (
            <AppText key={d} variant="small" tone="muted" style={styles.weekday}>
              {shortWeekday(d)}
            </AppText>
          ))}
        </View>
        {monthWeeks(month).map((week, i) => (
          <View key={i} style={styles.row}>
            {week.map((d, j) => {
              if (!d) return <View key={`empty-${j}`} style={styles.cell} />;
              const isClosed = closed.has(d);
              const left = room ? roomsLeftOn(room.count, nightOf(d)) : 0;
              const off = d < today || d > last;
              const on = d === day;
              const words = isClosed
                ? t('stayCalendar.cellClosed', { day: longDay(d) })
                : t('stayCalendar.cellLeft', { day: longDay(d), count: left });
              return (
                <Pressable
                  key={d}
                  onPress={() => pick(d)}
                  disabled={off}
                  accessibilityRole="button"
                  accessibilityLabel={words}
                  accessibilityState={{ selected: on, disabled: off }}
                  style={({ pressed }) => [
                    styles.cell,
                    styles.dayCell,
                    {
                      borderColor: on ? colors.highlight : colors.border,
                      borderWidth: on ? 2 : StyleSheet.hairlineWidth,
                      backgroundColor: on ? colors.surface : 'transparent',
                      opacity: off ? 0.35 : pressed ? 0.85 : 1,
                    },
                    isClosed && styles.dashed,
                  ]}
                >
                  <AppText variant="small" tone={off ? 'muted' : 'text'}>
                    {dayNumber(d)}
                  </AppText>
                  <AppText
                    variant="small"
                    style={[
                      styles.left,
                      { color: isClosed ? colors.textMuted : left === 0 ? colors.attention : colors.highlight },
                    ]}
                  >
                    {isClosed ? '—' : String(left)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        <AppText variant="small" tone="muted">
          {t('stayCalendar.legend')}
        </AppText>
      </View>

      {room && (
        <Card style={styles.dayCard}>
          <AppText variant="title" tone="text">
            {t('stayCalendar.dayTitle', { day: longDay(day), room: roomName(room, rooms.indexOf(room)) })}
          </AppText>
          {closed.has(day) ? (
            <AppText tone="muted">{t('stayCalendar.closedNight')}</AppText>
          ) : (
            <>
              <View style={styles.factRow}>
                <AppText tone="muted" style={styles.grow}>
                  {t('stayCalendar.ofType')}
                </AppText>
                <AppText variant="strong" tone="text">
                  {String(room.count)}
                </AppText>
              </View>
              <View style={styles.factRow}>
                <AppText tone="muted" style={styles.grow}>
                  {t('stayCalendar.booked')}
                </AppText>
                <AppText variant="strong" tone="text">
                  {String(booked)}
                </AppText>
              </View>
              <View style={styles.factRow}>
                <View style={styles.grow}>
                  <AppText tone="text">{t('stayCalendar.keptBack')}</AppText>
                  <AppText variant="small" tone="muted">
                    {t('stayCalendar.keptBackHint')}
                  </AppText>
                </View>
                <View style={styles.stepper}>
                  <StepButton
                    label={t('bookings.who.fewer', { who: t('stayCalendar.keptBack') })}
                    disabled={keptNow <= 0}
                    onPress={() => changeKept(keptNow - 1)}
                    minus
                  />
                  <AppText variant="title" tone="text" style={styles.count}>
                    {String(keptNow)}
                  </AppText>
                  <StepButton
                    label={t('bookings.who.more', { who: t('stayCalendar.keptBack') })}
                    disabled={keptNow >= room.count}
                    onPress={() => changeKept(keptNow + 1)}
                  />
                </View>
              </View>
              <View accessibilityLiveRegion="polite">
                <AppText variant="strong" tone="highlight">
                  {t('stayCalendar.leftHere', { count: leftHere })}
                </AppText>
              </View>
              <ChoiceList
                label={t('stayCalendar.for')}
                options={[
                  { value: 'night', label: t('stayCalendar.thisNight') },
                  {
                    value: 'until',
                    label: until ? t('stayCalendar.untilDay', { day: longDay(until) }) : t('stayCalendar.untilPick'),
                  },
                ]}
                value={span}
                onChange={(v) => {
                  setSpan(v as 'night' | 'until');
                  if (v === 'until') {
                    setPickMonth(monthOf(day));
                    setPicking(true);
                  }
                }}
              />
              <Problem text={saveError ? (fieldText(t, saveError, 'kept_back') ?? formText(t, saveError)) : null} />
              {saved && (
                <View style={styles.savedRow} accessibilityLiveRegion="polite">
                  <CircleCheck color={colors.highlight} size={18} strokeWidth={2} />
                  <AppText variant="small" tone="text" style={styles.grow}>
                    {saved}
                  </AppText>
                </View>
              )}
              <Button
                label={busy ? t('common.wait') : t('calendar.save')}
                onPress={() => void save()}
                disabled={busy || (!changed && span === 'night') || (span === 'until' && !until)}
              />
              <AppText variant="small" tone="muted">
                {t('stayCalendar.hint')}
              </AppText>
            </>
          )}
          {closed.has(day) ? (
            <TextLink label={t('stayCalendar.open', { day: longDay(day) })} onPress={() => void closePlace(false)} />
          ) : closing ? (
            <View style={styles.ask}>
              <Notice kind="attention">
                <AppText tone="onAttention">{t('stayCalendar.closeAsk', { day: longDay(day) })}</AppText>
              </Notice>
              <Button kind="secondary" label={t('stayCalendar.closeYes')} onPress={() => void closePlace(true)} />
              <Button kind="outline" label={t('stayCalendar.closeNo')} onPress={() => setClosing(false)} />
            </View>
          ) : (
            <TextLink label={t('stayCalendar.close', { day: longDay(day) })} onPress={() => setClosing(true)} />
          )}
        </Card>
      )}

      {/* Every night up to a later night: the last night picked on a month. */}
      <Sheet visible={picking} title={t('stayCalendar.untilTitle')} onClose={() => setPicking(false)}>
        <View style={styles.monthBar}>
          <MonthButton
            label={t('calendar.previous')}
            disabled={pickMonth <= monthOf(day)}
            onPress={() => setPickMonth(addMonths(pickMonth, -1))}
            back
          />
          <AppText variant="title" tone="text">
            {monthName(pickMonth)}
          </AppText>
          <MonthButton
            label={t('calendar.next')}
            disabled={pickMonth >= monthOf(last)}
            onPress={() => setPickMonth(addMonths(pickMonth, 1))}
          />
        </View>
        <MonthGrid
          month={pickMonth}
          today={today}
          first={addDays(day, 1)}
          last={last}
          marks={{}}
          selected={until ?? ''}
          onSelect={(d) => {
            setUntil(d);
            setPicking(false);
          }}
          range={{ from: day, to: until }}
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  part: { marginTop: space['4'] },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: space['3'] },
  grid: { gap: space['1'] },
  row: { flexDirection: 'row', gap: space['1'] },
  weekday: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, minHeight: touchTargetMin + space['3'], borderRadius: radius.lg },
  dayCell: { alignItems: 'center', justifyContent: 'center', gap: 2 },
  dashed: { borderStyle: 'dashed' },
  left: { fontFamily: fontFamily.uiSemiBold },
  legend: { marginTop: space['3'] },
  dayCard: { marginTop: space['5'], gap: space['3'] },
  factRow: { flexDirection: 'row', alignItems: 'center', gap: space['3'], minHeight: touchTargetMin },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  count: { minWidth: space['8'], textAlign: 'center' },
  grow: { flex: 1 },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  ask: { gap: space['3'] },
});
