// The five provider pages (Stage F1; Mohamad, 2026-11-18, Q175–Q177; canvas screens 1–8): the cover, Things To Do's
// events row (Q176), the filter bar that stays at the top while the page scrolls, "9 experiences · Petra City order ⓘ",
// the photo cards (card A) with up to 3 Recommended picks first, and every state. All from the content on the phone.
// Accommodation has its search bar (Stage F9, Q169, canvas board 1): with dates, only the places to stay that can take
// the party, each with its stay's total, asked of the API (online only).
import { Stack, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { availabilityId, space } from '@petra-city/shared';
import type { Position, RankedCategory } from '@petra-city/shared';
import { formText } from '../account/errors';
import { useBookingsOpen } from '../bookings/store';
import { setStaySearch, useStayAvailability, useStayParty, useStaySearch } from '../bookings/staySearch';
import { useContent, useQuery } from '../content/ContentProvider';
import { ContentStatus } from '../content/ContentStatus';
import { listRecords } from '../content/db';
import { offersOn } from '../content/offers';
import { FIRST_CHOICE, filterListings, fitChoice, pageListings, pageOptions, sortListings } from '../content/pages';
import type { PageFilters, SortKey } from '../content/pages';
import { usePageChoice } from '../content/usePageChoice';
import { nextEventDay } from '../content/when';
import { stayOriginOf } from '../content/stays';
import { locateOnce } from '../map/DistrictMap';
import { useTheme } from '../theme';
import { categoryCover } from './categories';
import { VisualImage, useHasVisual } from './Cover';
import { EventsRow, FilterBar, ListSkeleton, NoMatch, PageCard, PageEmpty, ResultLine } from './pages';
import { FilterSheet, SortSheet } from './PageSheets';
import { AppText, Button, Notice } from './index';
import { HiddenStays, StaySearchBar, hiddenWords } from './staySearch';

export function RankedPage({ category }: { category: RankedCategory }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { version } = useContent();
  const places = useQuery((db) => listRecords(db, 'places'), []);
  const activities = useQuery((db) => listRecords(db, 'activities'), []);
  const amenities = useQuery((db) => listRecords(db, 'amenities'), []);
  const events = useQuery((db) => listRecords(db, 'events'), []);
  const offers = useQuery((db) => listRecords(db, 'offers'), []);
  const ranking = useQuery((db) => listRecords(db, 'ranking'), []);
  const reviews = useQuery((db) => listRecords(db, 'reviews'), []);
  // The pin a place to stay's distance is measured from (Stage F8, Q228).
  const settings = useQuery((db) => listRecords(db, 'settings'), []);
  const origin = useMemo(
    () => (category === 'accommodation' ? stayOriginOf(settings ?? []) : null),
    [category, settings],
  );
  const [choice, setChoice] = usePageChoice(category);
  const [sheet, setSheet] = useState<'filters' | 'sort' | null>(null);
  const [here, setHere] = useState<Position | null>(null);
  const [locationOff, setLocationOff] = useState(false);
  const now = new Date();

  const loaded = [places, activities, amenities, events, offers, ranking, reviews].every((v) => v !== undefined);
  const listings = useMemo(() => {
    if (!loaded) return [];
    const today = offersOn(offers ?? [], places ?? [], activities ?? [], new Date());
    return pageListings(
      category,
      { places, activities, amenities },
      ranking ?? [],
      reviews ?? [],
      new Set(today.map((o) => availabilityId(o.kind, o.provider.id))),
    );
  }, [loaded, category, places, activities, amenities, offers, ranking, reviews]);
  const options = useMemo(() => pageOptions(category, listings), [category, listings]);
  const fitted = fitChoice(category, choice ?? FIRST_CHOICE, options);
  const sorted = sortListings(category, filterListings(listings, fitted.filters, now), fitted.sort, now, here);

  // Accommodation's search bar (Stage F9): with dates, the places that can take the party, from the API.
  const stays = category === 'accommodation';
  const bookingsOpen = useBookingsOpen();
  const search = useStaySearch();
  const party = useStayParty();
  const dated = stays && bookingsOpen === true && search !== null ? search : null;
  const found = useStayAvailability(dated);
  const stayOffers = useMemo(() => new Map((found.data?.stays ?? []).map((s) => [s.listing_id, s])), [found.data]);
  const shown = dated && found.data ? sorted.filter((s) => stayOffers.get(s.listing.record.id)?.fits === true) : sorted;
  const left = dated && found.data ? sorted.filter((s) => stayOffers.get(s.listing.record.id)?.fits !== true) : [];
  const notBookedCount = left.filter((s) => {
    const o = stayOffers.get(s.listing.record.id);
    return !o || o.reason === 'not_bookable';
  }).length;
  const hidden = dated && found.data ? hiddenWords(t, left.length - notBookedCount, notBookedCount) : null;
  const openDates = () => router.push('/stay-dates');
  const clearDates = () => setStaySearch(null);

  async function locate(): Promise<boolean> {
    const fix = await locateOnce();
    if (fix === 'denied' || fix === 'unknown') {
      setLocationOff(fix === 'denied');
      return false;
    }
    setHere(fix.position);
    setLocationOff(false);
    return true;
  }
  // "Nearest" kept from an earlier visit: where the visitor is now (the Petra City order meanwhile). Asked once per
  // visit of the page, so a refused location is not asked again.
  const asked = useRef(false);
  useEffect(() => {
    if (fitted.sort !== 'nearest' || here || asked.current) return;
    asked.current = true;
    void locateOnce().then((fix) => {
      if (fix === 'denied' || fix === 'unknown') setLocationOff(fix === 'denied');
      else setHere(fix.position);
    });
  }, [fitted.sort, here]);

  const setFilters = (filters: PageFilters) => setChoice({ ...fitted, filters });
  const chooseSort = async (sort: SortKey) => {
    if (sort === 'nearest' && !here && !(await locate())) return;
    setChoice({ ...fitted, sort });
    setSheet(null);
  };
  const howWeOrder = () => {
    setSheet(null);
    router.push('/how-we-order');
  };
  const withBar = loaded && listings.length > 0;
  const hasCover = useHasVisual(categoryCover(category));
  const hasEvents = category === 'things_to_do' && (events ?? []).some((e) => nextEventDay(e, now) !== null);

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <Stack.Screen options={{ title: t(`categories.names.${category}`) }} />
      <ScrollView
        stickyHeaderIndices={withBar ? [1] : undefined}
        contentContainerStyle={{ paddingBottom: space['10'] + insets.bottom }}
      >
        <View>
          <VisualImage slot={categoryCover(category)} style={styles.cover} />
          <View style={styles.status}>
            <ContentStatus />
          </View>
          {category === 'things_to_do' && events && <EventsRow events={events} at={now} />}
          {stays && withBar && (
            <StaySearchBar search={dated} party={party} open={bookingsOpen} onOpen={openDates} onClear={clearDates} />
          )}
          {withBar && (hasCover || hasEvents) && <View style={styles.beforeBar} />}
        </View>
        {withBar ? (
          <FilterBar
            category={category}
            options={options}
            choice={fitted}
            onFilters={() => setSheet('filters')}
            onSort={() => setSheet('sort')}
            onChange={setFilters}
          />
        ) : (
          <View />
        )}
        <View>
          {!loaded ? (
            <ListSkeleton />
          ) : listings.length === 0 ? (
            version !== null && <PageEmpty category={category} />
          ) : dated && found.data === undefined ? (
            // The stays that can take the party on the dates, asked of the API.
            <View style={styles.searching} accessibilityLiveRegion="polite">
              <ActivityIndicator color={colors.highlight} />
              <AppText variant="small" tone="muted">
                {t('stays.search.searching')}
              </AppText>
              <ListSkeleton />
            </View>
          ) : dated && found.error !== null ? (
            <View style={styles.searchError}>
              <Notice kind="attention">
                <AppText tone="onAttention">{formText(t, found.error)}</AppText>
              </Notice>
              <Button kind="secondary" label={t('provider.retry')} onPress={() => void found.reload()} />
              <Button kind="outline" label={t('stays.search.clearDates')} onPress={clearDates} />
            </View>
          ) : (
            <>
              <ResultLine
                category={category}
                count={shown.length}
                sort={fitted.sort}
                onInfo={howWeOrder}
                dated={dated !== null}
              />
              {shown.length === 0 ? (
                dated ? (
                  <HiddenStays words={hidden ?? t('stays.search.none')} onClear={clearDates} empty />
                ) : (
                  <NoMatch category={category} filters={fitted.filters} onChange={setFilters} />
                )
              ) : (
                <View style={styles.cards}>
                  {shown.map((s) => (
                    <PageCard
                      key={s.listing.key}
                      category={category}
                      listing={s.listing}
                      pinned={s.pinned}
                      origin={origin}
                      offer={dated ? (stayOffers.get(s.listing.record.id) ?? null) : null}
                      nights={dated?.nights ?? null}
                    />
                  ))}
                </View>
              )}
              {dated && shown.length > 0 && <HiddenStays words={hidden} onClear={clearDates} />}
            </>
          )}
        </View>
      </ScrollView>
      <FilterSheet
        visible={sheet === 'filters'}
        category={category}
        listings={listings}
        options={options}
        filters={fitted.filters}
        at={now}
        onApply={(filters) => {
          setFilters(filters);
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
      <SortSheet
        visible={sheet === 'sort'}
        category={category}
        sort={fitted.sort}
        locationOff={locationOff}
        onSelect={(sort) => void chooseSort(sort)}
        onInfo={howWeOrder}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  cover: { width: '100%', aspectRatio: 21 / 9 },
  status: { paddingHorizontal: space['5'] },
  beforeBar: { height: space['6'] },
  cards: { paddingHorizontal: space['5'], paddingTop: space['1'], gap: space['4'] },
  searching: { paddingTop: space['4'], gap: space['3'], alignItems: 'stretch' },
  searchError: { paddingHorizontal: space['5'], paddingTop: space['4'], gap: space['3'] },
});
