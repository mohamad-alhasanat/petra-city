// Provider Mode → Today (Q91, Q92; Mohamad 2026-11-08): the first screen of Provider Mode. A greeting, the business and
// how many of its listings are live, then what needs the provider (a listing or an offer Petra City sent back, with the
// reason; a listing not sent yet, B1; an offer ending within 7 days; bookings waiting for the provider's answer, C2.2)
// and what waits for Petra City's review. "This month" (bookings, earnings) comes with C4. Then the latest "Updates from Petra City" (B4, Q100), the new ones marked;
// one opens the whole message. The inbox is read again each time Today opens (no push, Q98).
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ArrowLeftRight,
  BadgePercent,
  CalendarPlus,
  CircleAlert,
  Clock,
  IdCard,
  MessageSquare,
  PencilLine,
  TicketCheck,
  Users,
} from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { PETRA_TIME_ZONE, canMakeOffers, isBookableCategory, radius, space, touchTargetMin } from '@petra-city/shared';
import type { AccountNotificationView, ProviderListing, ProviderListings } from '@petra-city/shared';
import { useAccount } from '../../../src/account/AccountProvider';
import { NotificationRow } from '../../../src/account/notifications';
import { toConfirm } from '../../../src/bookings/providerRules';
import { useProviderBookings } from '../../../src/bookings/providerStore';
import { useNotifications } from '../../../src/account/useNotifications';
import { BusinessCard, LoadError, Loading, listingHref, listingName, stateText } from '../../../src/provider/cards';
import { departureState, departureWhen } from '../../../src/provider/DeparturesFields';
import { DocumentsCard } from '../../../src/provider/DocumentsCard';
import { summaryOf } from '../../../src/provider/documents';
import { useProviderListings } from '../../../src/provider/useProviderListings';
import { useProviderProfile } from '../../../src/provider/useProviderProfile';
import { useProviderReviews } from '../../../src/reviews/providerStore';
import { useTheme } from '../../../src/theme';
import { AppText, Button, Card, Screen, layout } from '../../../src/ui';
import { dayPart } from '../../../src/ui/moment';
import { Row, RowGroup } from '../../../src/ui/rows';

/** How many days ahead an offer's last day counts as "ends soon". */
const ENDS_SOON_DAYS = 7;

/** How many shared departures Today shows (Stage H3); each listing's are at Hours and departures. */
const TODAY_DEPARTURES = 3;
/** How many of Petra City's latest updates Today shows; Notifications has them all. */
const TODAY_UPDATES = 3;

/** Today in Petra as year-month-day. */
const petraDate = (now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: PETRA_TIME_ZONE }).format(now);

/** Whole days from Petra's today to a year-month-day. */
const daysUntil = (day: string, now: Date) => Math.round((Date.parse(day) - Date.parse(petraDate(now))) / 86_400_000);

/** "Friday 13 November", for a year-month-day. */
const longDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });

/** What needs the provider, and what waits for Petra City. */
function sortOut(data: ProviderListings, now: Date) {
  const sentBack = data.listings.filter((l) => l.state === 'sent_back');
  const drafts = data.listings.filter((l) => l.state === 'draft');
  const offersBack = data.offers.filter((o) => o.state === 'sent_back');
  const ending = data.offers.filter((o) => {
    if (!o.live) return false;
    const days = daysUntil(o.offer.ends_on, now);
    return days >= 0 && days <= ENDS_SOON_DAYS;
  });
  const waiting = [
    ...data.listings.filter((l) => l.state === 'waiting' || l.state === 'change_waiting'),
    ...data.offers.filter((o) => o.state === 'waiting' || o.state === 'change_waiting'),
  ];
  return { sentBack, drafts, offersBack, ending, waiting };
}

export default function Today() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { state, setMode } = useAccount();
  const { data, error, loading, reload } = useProviderListings();
  const profile = useProviderProfile();
  const inbox = useNotifications();
  // The provider's bookings (C2.2): read again each time Today opens, which also sends check-ins made without signal.
  const bookings = useProviderBookings();
  const reviews = useProviderReviews();
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(
    useCallback(() => {
      setNow(new Date());
    }, []),
  );
  const view = state.status === 'signed_in' ? state.view : null;
  const provider = view?.provider;
  if (!view || !provider) return null;

  const firstName = view.account.name.trim().split(/\s+/)[0] ?? '';
  const today = now.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: PETRA_TIME_ZONE,
  });
  // In the app now; a listing out of the app for its licence documents (Stage F6) is not.
  const live = data?.listings.filter((l) => l.live && !l.paused).length ?? 0;
  const published = data?.listings.filter((l) => l.live).length ?? 0;
  const documents = summaryOf(provider);
  const documentsDue = documents.due_at !== null && documents.checked === 0;
  const offersAllowed = canMakeOffers(provider.category);
  const openListing = (item?: ProviderListing) => router.push(listingHref(item));
  const openOffer = (id?: string) => router.push({ pathname: '/provider/offer', params: id ? { id } : {} });
  const sorted = data ? sortOut(data, now) : null;
  const updates = inbox.data?.items.filter((n) => n.kind === 'update').slice(0, TODAY_UPDATES) ?? [];
  // It opens at once; marking it read goes on meanwhile.
  const openUpdate = (n: AccountNotificationView) => {
    if (!n.read) inbox.markRead([n.id]).catch(() => undefined);
    if (n.target_id) router.push({ pathname: '/update/[id]', params: { id: n.target_id } });
  };
  // The business profile (B3): sent back with a reason, or not started yet (it shows on every listing).
  const profileRow = profile && (profile.state === 'sent_back' || profile.state === 'none') ? profile : null;
  // Bookings waiting for an answer, within 24 hours (Q107): one row, opening Bookings.
  const answer = isBookableCategory(provider.category) && bookings.data ? toConfirm(bookings.data, now).length : 0;
  // Reviews waiting for a reply (Q128): one row, opening Reviews on Not replied.
  const toReply = reviews.data?.not_replied ?? 0;
  // A Driver's shared departures (Stage H3): the next ones, and a live listing offering seats with none coming.
  const drivers = (data?.listings ?? []).filter((l) => l.departures !== undefined);
  const nextDepartures = drivers
    .flatMap((l) => (l.departures ?? []).map((d) => ({ listing: l, d })))
    .sort((a, b) => Date.parse(a.d.starts_at) - Date.parse(b.d.starts_at))
    .slice(0, TODAY_DEPARTURES);
  const noDepartures = drivers.filter(
    (l) => l.live && l.listing.transport?.shared_rides === true && (l.departures ?? []).length === 0,
  );
  const openDepartures = (item: ProviderListing) =>
    router.push({ pathname: '/provider/add', params: { id: item.id, open: 'workhours' } });
  const attention = sorted
    ? sorted.sentBack.length +
      sorted.drafts.length +
      sorted.offersBack.length +
      sorted.ending.length +
      (profileRow ? 1 : 0) +
      (answer > 0 ? 1 : 0) +
      (documentsDue ? 1 : 0) +
      (toReply > 0 ? 1 : 0) +
      noDepartures.length
    : 0;

  return (
    <Screen>
      <View style={styles.top}>
        <AppText variant="eyebrow" tone="highlight">
          {t('account.mode.provider')}
        </AppText>
        <Pressable
          onPress={() => setMode('tourist')}
          accessibilityRole="button"
          accessibilityLabel={t('account.mode.switchToTourist')}
          style={({ pressed }) => [styles.pill, { borderColor: colors.border }, pressed && styles.pressed]}
        >
          <ArrowLeftRight color={colors.highlight} size={18} strokeWidth={2} />
          <AppText variant="strong" tone="body">
            {t('account.mode.tourist')}
          </AppText>
        </Pressable>
      </View>
      <AppText variant="small" tone="muted" style={styles.date}>
        {today}
      </AppText>
      {/* The greeting on its line and the name on the next. On one line, "Good evening, Lina" just fits as Android
          measures the display font, but is drawn a little wider: it wrapped inside a one-line box and lost the name. */}
      <View
        style={styles.greeting}
        accessible
        accessibilityRole="header"
        accessibilityLabel={t(`provider.today.greeting.${dayPart(now)}`, { name: firstName })}
      >
        <AppText variant="display" tone="text">
          {t(`provider.today.hello.${dayPart(now)}`)}
        </AppText>
        {firstName !== '' && (
          <AppText variant="display" tone="text" numberOfLines={1} fit>
            {firstName}
          </AppText>
        )}
      </View>

      <BusinessCard
        provider={provider}
        note={
          data
            ? live > 0
              ? t('provider.today.live', { count: live })
              : published > 0
                ? t('documents.outOfApp')
                : t('provider.today.noneLive')
            : null
        }
        noteLook={live > 0 ? 'gold' : 'line'}
      />

      {/* Licence documents (Stage F6): the 30 days of a business with listings live when F6 started. */}
      <DocumentsCard provider={provider} live={published} />

      {/* The phone for visitors (C4, Q263): needed before the provider's listings take bookings. */}
      {!provider.visitor_phone && isBookableCategory(provider.category) && (
        <Card style={styles.section}>
          <AppText variant="strong" tone="text">
            {t('visitorPhone.task')}
          </AppText>
          <AppText variant="small" tone="muted">
            {t('visitorPhone.taskHint')}
          </AppText>
          <View style={layout.section}>
            <Button
              kind="secondary"
              label={t('visitorPhone.title')}
              onPress={() => router.push('/provider/visitor-phone')}
            />
          </View>
        </Card>
      )}

      {loading && !data && <Loading />}
      {error !== null && (
        <View style={layout.section}>
          <LoadError error={error} onRetry={() => void reload()} />
        </View>
      )}

      {data && sorted && data.listings.length === 0 && (
        <Card style={styles.section}>
          <AppText variant="title" tone="text">
            {t('provider.empty.title')}
          </AppText>
          <AppText tone="muted" style={styles.lede}>
            {t(provider.category === 'accommodation' ? 'provider.empty.textStay' : 'provider.empty.text')}
          </AppText>
          <View style={styles.lede}>
            <Button label={t('provider.add')} onPress={() => openListing()} />
          </View>
        </Card>
      )}

      {data && sorted && data.listings.length > 0 && (
        <>
          <RowGroup title={t('provider.today.attention')} style={styles.section}>
            {attention === 0 && <Row title={t('provider.today.nothing')} />}
            {answer > 0 && (
              <Row
                icon={TicketCheck}
                title={t('provider.today.toConfirm', { count: answer })}
                hint={t('provider.today.toConfirmHint')}
                onPress={() => router.navigate('/provider/bookings')}
              />
            )}
            {toReply > 0 && (
              <Row
                icon={MessageSquare}
                title={t('provider.today.toReply', { count: toReply })}
                hint={t('provider.today.toReplyHint')}
                onPress={() => router.push({ pathname: '/provider/reviews', params: { filter: 'not_replied' } })}
              />
            )}
            {profileRow && (
              <Row
                icon={profileRow.state === 'sent_back' ? CircleAlert : IdCard}
                title={profileRow.state === 'sent_back' ? t('profile.todayBack') : t('profile.todayNone')}
                hint={
                  profileRow.state === 'sent_back' && profileRow.review_note
                    ? t('provider.reason', { note: profileRow.review_note })
                    : t('profile.todayNoneHint')
                }
                onPress={() => router.push('/provider/profile')}
              />
            )}
            {sorted.sentBack.map((item) => (
              <Row
                key={item.id}
                icon={CircleAlert}
                title={t('provider.today.needsChange', { name: listingName(t, item.listing) })}
                hint={item.review_note ? t('provider.reason', { note: item.review_note }) : null}
                onPress={() => openListing(item)}
              />
            ))}
            {sorted.drafts.map((item) => (
              <Row
                key={item.id}
                icon={PencilLine}
                title={t('provider.today.notSent', { name: listingName(t, item.listing) })}
                hint={item.live ? t('provider.today.notSentLive') : t('provider.today.continue')}
                onPress={() => openListing(item)}
              />
            ))}
            {sorted.offersBack.map((item) => (
              <Row
                key={item.id}
                icon={CircleAlert}
                title={t('provider.today.needsChange', { name: item.offer.title })}
                hint={item.review_note ? t('provider.reason', { note: item.review_note }) : null}
                onPress={() => openOffer(item.id)}
              />
            ))}
            {sorted.ending.map((item) => (
              <Row
                key={item.id}
                icon={BadgePercent}
                title={t('provider.today.offerEnds', { title: item.offer.title, date: longDay(item.offer.ends_on) })}
                hint={item.listing_name}
                onPress={() => openOffer(item.id)}
              />
            ))}
            {noDepartures.map((item) => (
              <Row
                key={item.id}
                icon={CalendarPlus}
                title={t('provider.today.noDepartures', { name: listingName(t, item.listing) })}
                hint={t('provider.today.noDeparturesHint')}
                onPress={() => openDepartures(item)}
              />
            ))}
          </RowGroup>

          {nextDepartures.length > 0 && (
            <RowGroup title={t('provider.today.departures')} style={styles.section}>
              {nextDepartures.map(({ listing: item, d }) => {
                const r = item.listing.transport?.routes.find((x) => x.id === d.route_id);
                const route = r ? t('pages.trip.way', { from: r.from ?? '', to: r.to ?? '' }) : null;
                return (
                  <Row
                    key={d.id}
                    icon={Users}
                    title={[departureWhen(t, d, r?.minutes ?? null), route].filter(Boolean).join(' · ')}
                    hint={`${t('provider.departures.booked', {
                      booked: d.booked,
                      seats: d.seats,
                      large: d.large_left,
                      small: d.small_left,
                    })} · ${departureState(t, d)}`}
                    onPress={() => openDepartures(item)}
                  />
                );
              })}
            </RowGroup>
          )}

          {sorted.waiting.length > 0 && (
            <RowGroup title={t('provider.today.waiting')} style={styles.section}>
              {sorted.waiting.map((item) =>
                'listing' in item ? (
                  <Row
                    key={item.id}
                    icon={Clock}
                    title={listingName(t, item.listing)}
                    hint={stateText(t, item.state, item.live)}
                    onPress={() => openListing(item)}
                  />
                ) : (
                  <Row
                    key={item.id}
                    icon={Clock}
                    title={item.offer.title}
                    hint={t(`provider.state.${item.state}`)}
                    onPress={() => openOffer(item.id)}
                  />
                ),
              )}
            </RowGroup>
          )}
        </>
      )}

      {updates.length > 0 && (
        <RowGroup title={t('provider.today.updates')} style={styles.section}>
          {updates.map((n) => (
            <NotificationRow key={n.id} item={n} now={now} onPress={() => openUpdate(n)} />
          ))}
        </RowGroup>
      )}

      {data && data.listings.length > 0 && (
        <View style={[styles.actions, styles.section]}>
          <Button kind="outline" label={t('provider.add')} onPress={() => openListing()} />
          {offersAllowed && <Button kind="outline" label={t('provider.addOffer')} onPress={() => openOffer()} />}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space['3'] },
  pill: {
    minHeight: touchTargetMin,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.85 },
  date: { marginTop: space['3'] },
  greeting: { marginTop: space['1'], marginBottom: space['5'] },
  section: { marginTop: space['8'] },
  lede: { marginTop: space['3'] },
  actions: { gap: space['3'] },
});
