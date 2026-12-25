// Provider Mode → Calendar (B2, Mohamad 2026-11-09; Q93; the canvas's Calendar screen, P3): the days a listing is sold
// out or not operating. Pick a listing and a day, then its state; "Same for all my listings" sets the day on every
// listing. It applies at once, without review: visitors see it on the listing at their next content update, and when
// bookings come (M3) those days cannot be booked. Not for restaurants (the tab is hidden for them). Needs a connection.
// A place to stay's calendar (Stage F9, canvas board 8) counts each room type's rooms left night by night (StayCalendar).
import { useRouter } from 'expo-router';
import { CalendarDays, ChevronLeft, ChevronRight, CircleCheck } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, Switch, View } from 'react-native';
import {
  AVAILABILITY_DAYS_AHEAD,
  addDays,
  hasCalendar,
  petraDate,
  radius,
  space,
  touchTargetMin,
} from '@petra-city/shared';
import type { AvailabilityStatus, DayState, ListingAvailabilityView, ListingType } from '@petra-city/shared';
import { useAccount } from '../../../src/account/AccountProvider';
import { fieldText, formText } from '../../../src/account/errors';
import { LoadError, Loading, listingHref, listingName } from '../../../src/provider/cards';
import { departureState, departureWhen } from '../../../src/provider/DeparturesFields';
import { StayCalendar } from '../../../src/provider/StayCalendar';
import { useProviderListings } from '../../../src/provider/useProviderListings';
import { useTheme } from '../../../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../../../src/ui';
import { addMonths, longDay, monthName, monthOf } from '../../../src/ui/calendar';
import { Choices } from '../../../src/ui/choices';
import { DayLegend, MonthGrid } from '../../../src/ui/days';
import { TextLink } from '../../../src/ui/detail';
import { Problem } from '../../../src/ui/form';
import { Chips } from '../../../src/ui/lists';

type Marks = Record<string, AvailabilityStatus>;

const marksOf = (view: ListingAvailabilityView): Marks => Object.fromEntries(view.days.map((d) => [d.day, d.status]));

export default function Calendar() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { authed, state } = useAccount();
  const { data, error, loading, reload } = useProviderListings();
  const provider = state.status === 'signed_in' ? state.view.provider : null;

  const today = petraDate(new Date());
  const last = addDays(today, AVAILABILITY_DAYS_AHEAD);
  const [listingId, setListingId] = useState<string | null>(null);
  const [month, setMonth] = useState(() => monthOf(today));
  const [selected, setSelected] = useState(today);
  const [marks, setMarks] = useState<Marks | null>(null);
  const [daysError, setDaysError] = useState<unknown>(null);
  // Null: the chosen day's state as it is now.
  const [choice, setChoice] = useState<DayState | null>(null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const listings = data?.listings ?? [];
  // A live listing first: its calendar is the one visitors book against.
  const listing = listings.find((l) => l.id === listingId) ?? listings.find((l) => l.live) ?? listings[0] ?? null;
  const type = listing?.type;
  const id = listing?.id;

  const loadDays = useCallback(
    async (listingType: ListingType, listingIdToLoad: string) => {
      setMarks(null);
      setDaysError(null);
      try {
        setMarks(
          marksOf(
            await authed<ListingAvailabilityView>(`/account/listings/${listingType}/${listingIdToLoad}/availability`),
          ),
        );
      } catch (e) {
        setDaysError(e);
      }
    },
    [authed],
  );
  useEffect(() => {
    if (type && id) void loadDays(type, id);
  }, [type, id, loadDays]);

  if (!provider) return null;
  if (!hasCalendar(provider.category)) {
    return (
      <Screen eyebrow={t('account.mode.provider')} title={t('providerTabs.calendar')}>
        <Notice>
          <AppText>{t('calendar.noCalendar')}</AppText>
        </Notice>
      </Screen>
    );
  }

  const current: DayState = marks?.[selected] ?? 'available';
  // A Driver listing's shared departures that day (Stage H3): a day marked takes no new seats on them (Q200).
  const dayDepartures = (listing?.departures ?? []).filter((d) => d.day === selected);
  const routeOf = (routeId: string) => listing?.listing.transport?.routes.find((r) => r.id === routeId);
  const shown = choice ?? current;
  const firstMonth = monthOf(today);
  const lastMonth = monthOf(last);

  function pick(day: string) {
    setSelected(day);
    setChoice(null);
    setSaved(null);
    setSaveError(null);
  }

  /** Another month: its first day that can be set is chosen. */
  function goToMonth(next: string) {
    setMonth(next);
    pick(next === firstMonth ? today : `${next}-01`);
  }

  async function save() {
    if (!type || !id) return;
    setBusy(true);
    setSaveError(null);
    setSaved(null);
    try {
      const view = await authed<ListingAvailabilityView>(`/account/listings/${type}/${id}/availability`, {
        method: 'POST',
        body: { day: selected, status: shown, all: all || undefined },
      });
      setMarks(marksOf(view));
      setSaved(t(all ? `calendar.savedAll.${shown}` : `calendar.saved.${shown}`, { day: longDay(selected) }));
      setChoice(null);
      setAll(false);
    } catch (e) {
      setSaveError(e);
    } finally {
      setBusy(false);
    }
  }

  // A place to stay: its rooms left each night, with its own Save (Stage F9).
  const stays = provider.category === 'accommodation';
  const ready = listing !== null && marks !== null && !stays;
  const footer = ready ? (
    <View style={styles.footer}>
      <Problem text={saveError ? (fieldText(t, saveError, 'day') ?? formText(t, saveError)) : null} />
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
        disabled={busy || (shown === current && !all)}
      />
    </View>
  ) : undefined;

  return (
    <Screen eyebrow={t('account.mode.provider')} title={t('providerTabs.calendar')} footer={footer}>
      {loading && !data && <Loading />}
      {error !== null && <LoadError error={error} onRetry={() => void reload()} />}

      {data && listings.length === 0 && (
        <Card>
          <View style={styles.empty}>
            <CalendarDays color={colors.highlight} size={32} strokeWidth={2} />
            <AppText variant="title" tone="text">
              {t('calendar.empty.title')}
            </AppText>
            <AppText tone="muted" style={styles.centerText}>
              {t('calendar.empty.text')}
            </AppText>
            <View style={styles.wide}>
              <Button label={t('provider.add')} onPress={() => router.push(listingHref())} />
            </View>
          </View>
        </Card>
      )}

      {listing && (
        <>
          {listings.length > 1 ? (
            <View style={layout.gapBelow}>
              <Chips
                items={listings.map((l) => ({ key: l.id, label: listingName(t, l.listing) }))}
                selected={listing.id}
                onSelect={(key) => {
                  setListingId(key);
                  setChoice(null);
                  setSaved(null);
                  setSaveError(null);
                }}
              />
            </View>
          ) : (
            <AppText variant="strong" tone="text" style={layout.gapBelow}>
              {listingName(t, listing.listing)}
            </AppText>
          )}

          {stays && <StayCalendar key={listing.id} listingId={listing.id} live={listing.live} />}
          {!stays && (
            <>
              <View style={styles.monthBar}>
                <MonthButton
                  label={t('calendar.previous')}
                  disabled={month <= firstMonth}
                  onPress={() => goToMonth(addMonths(month, -1))}
                  icon="previous"
                />
                <View style={styles.monthTitle}>
                  <AppText variant="title" tone="text">
                    {monthName(month)}
                  </AppText>
                  {marks === null && daysError === null && <ActivityIndicator color={colors.highlight} />}
                </View>
                <MonthButton
                  label={t('calendar.next')}
                  disabled={month >= lastMonth}
                  onPress={() => goToMonth(addMonths(month, 1))}
                  icon="next"
                />
              </View>

              {daysError !== null ? (
                <View style={styles.part}>
                  <Problem text={formText(t, daysError)} />
                  <TextLink label={t('provider.retry')} onPress={() => type && id && void loadDays(type, id)} />
                </View>
              ) : (
                <MonthGrid
                  month={month}
                  today={today}
                  first={today}
                  last={last}
                  marks={marks ?? {}}
                  selected={selected}
                  onSelect={pick}
                />
              )}
              <View style={styles.part}>
                <DayLegend />
              </View>

              <Card style={styles.dayCard}>
                <View>
                  <AppText variant="title" tone="text">
                    {longDay(selected)}
                  </AppText>
                  <AppText variant="small" tone="muted">
                    {all ? t('calendar.allListingsShort') : listingName(t, listing.listing)}
                  </AppText>
                </View>
                <Choices
                  label={t('calendar.thisDay')}
                  options={(['available', 'sold_out', 'not_operating'] as const).map((key) => ({
                    key,
                    title: t(`calendar.${key}`),
                    text: t(`calendar.explain.${key}`),
                  }))}
                  selected={shown}
                  onSelect={(key) => {
                    setChoice(key);
                    setSaved(null);
                  }}
                />
                {listings.length > 1 && (
                  <View style={styles.allRow}>
                    <AppText tone="text" style={styles.grow}>
                      {t('calendar.allListings')}
                    </AppText>
                    <Switch
                      value={all}
                      onValueChange={setAll}
                      accessibilityLabel={t('calendar.allListings')}
                      trackColor={{ false: colors.border, true: colors.highlightFill }}
                      thumbColor={all ? colors.onHighlightFill : colors.textMuted}
                    />
                  </View>
                )}
                {dayDepartures.length > 0 && listing && (
                  <View style={styles.departures}>
                    <AppText variant="strong" tone="text">
                      {t('calendar.departures', { count: dayDepartures.length })}
                    </AppText>
                    {dayDepartures.map((d) => {
                      const r = routeOf(d.route_id);
                      return (
                        <AppText key={d.id} variant="small" tone="body">
                          {[
                            departureWhen(t, d, r?.minutes ?? null),
                            r ? t('pages.trip.way', { from: r.from ?? '', to: r.to ?? '' }) : null,
                            departureState(t, d),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </AppText>
                      );
                    })}
                    <AppText variant="small" tone="muted">
                      {t('calendar.departuresNote')}
                    </AppText>
                    <TextLink
                      label={t('calendar.departuresOpen')}
                      onPress={() =>
                        router.push({ pathname: '/provider/add', params: { id: listing.id, open: 'workhours' } })
                      }
                    />
                  </View>
                )}
                <AppText variant="small" tone="muted">
                  {t('calendar.hint')}
                </AppText>
              </Card>
            </>
          )}
        </>
      )}
    </Screen>
  );
}

/** The previous or next month, 44 pt square. */
function MonthButton({
  label,
  disabled,
  onPress,
  icon,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
  icon: 'previous' | 'next';
}) {
  const { colors } = useTheme();
  const Icon = icon === 'previous' ? ChevronLeft : ChevronRight;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.monthButton,
        { borderColor: colors.border, opacity: disabled ? 0.35 : pressed ? 0.85 : 1 },
      ]}
    >
      <Icon color={colors.text} size={22} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  footer: { gap: space['2'] },
  empty: { alignItems: 'center', gap: space['2'], paddingVertical: space['4'] },
  centerText: { textAlign: 'center' },
  wide: { alignSelf: 'stretch', marginTop: space['2'] },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space['3'] },
  departures: { gap: space['1'] },
  monthTitle: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  monthButton: {
    width: touchTargetMin,
    height: touchTargetMin,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  part: { marginTop: space['4'] },
  dayCard: { marginTop: space['5'], gap: space['4'] },
  allRow: { flexDirection: 'row', alignItems: 'center', gap: space['3'], minHeight: touchTargetMin },
  grow: { flex: 1 },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
});
