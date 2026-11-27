// A place to stay as visitors see it (Stage F8; Mohamad, 2026-11-24/25; canvas boards 4–6, approved 2026-11-25): its
// official rating, kept apart from the guests' rating (Q164) and shown only once Petra City set it (Q166); its distance
// in a straight line from the pin Petra City chose (Q228); check-in and check-out in place of opening hours (Q227); its
// Rooms, each opening a sheet with its photos and everything about it; what it offers; and its house rules. Booked in
// the app from Stage F9: each room's prices for chosen dates and fewest nights (Q233, Q235), and its cancellation rule
// (Q156).
import { useMemo, useState } from 'react';
import type { TFunction } from 'i18next';
import { Check, LogIn, LogOut, MapPin } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  FREE_CANCELLATION_HOURS,
  formatJod,
  radius,
  readyRooms,
  space,
  starsOf,
  stayCancellationOf,
  stayFreeUntil,
  stayOf,
  stayTakesBookings,
  touchTargetMin,
} from '@petra-city/shared';
import { momentWords } from '../bookings/parts';
import { useStaySearch } from '../bookings/staySearch';
import type { Room, StayAnswers } from '@petra-city/shared';
import { useQuery } from '../content/ContentProvider';
import { listRecords } from '../content/db';
import { optionLabel, useOptionLabels } from '../content/options';
import type { OptionLabels } from '../content/options';
import { distanceLine, stayDistance, stayOriginOf } from '../content/stays';
import { en } from '../content/text';
import { useTheme } from '../theme';
import { AppText, Card, MediaImage } from './index';
import type { FactChip } from './listing-page';
import { SectionTitle } from './listing-page';
import { Sheet } from './Sheet';

type Values = Readonly<Record<string, unknown>>;

/** A place to stay's check-in and check-out chips (canvas board 5), in place of "Open now". */
export function stayChips(stay: StayAnswers | null, t: TFunction): FactChip[] {
  if (!stay) return [];
  return [
    stay.check_in_from
      ? {
          icon: LogIn,
          label: stay.check_in_until
            ? t('pages.stay.checkInRange', { from: stay.check_in_from, until: stay.check_in_until })
            : t('pages.stay.checkInFrom', { from: stay.check_in_from }),
        }
      : null,
    stay.check_out_until ? { icon: LogOut, label: t('pages.stay.checkOut', { until: stay.check_out_until }) } : null,
  ].filter((c): c is FactChip => c !== null);
}

/** "Official rating ★★★★", Petra City's own class in its words, or "not rated"; nothing when none is set (Q166). */
export function OfficialRatingLine({ record }: { record: Values }) {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  const value = typeof record.official_rating === 'string' ? record.official_rating : null;
  if (!value) return null;
  const stars = starsOf(value);
  const words = optionLabel(labels, 'official_rating', value, value.replaceAll('_', ' '));
  return (
    <View
      style={styles.line}
      accessible
      accessibilityLabel={
        stars !== null ? t('pages.stay.officialA11y', { count: stars }) : `${t('pages.stay.officialRating')}: ${words}`
      }
    >
      <AppText tone="body">{t('pages.stay.officialRating')}</AppText>
      {stars !== null ? (
        <AppText tone="highlight" style={styles.stars}>
          {'★'.repeat(stars)}
        </AppText>
      ) : (
        <AppText variant="strong" tone="text">
          {words}
        </AppText>
      )}
    </View>
  );
}

/** Its straight-line distance from the pin Petra City chose (Q228), when both have one. */
export function DistanceLine({ record }: { record: Values }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const settings = useQuery((db) => listRecords(db, 'settings'), []);
  const origin = useMemo(() => stayOriginOf(settings ?? []), [settings]);
  const metres = stayDistance(record, origin);
  if (metres === null || !origin) return null;
  return (
    <View style={styles.line}>
      <MapPin color={colors.highlight} size={18} strokeWidth={2} />
      <AppText tone="body" style={styles.grow}>
        {distanceLine(metres, origin, t, true)}
      </AppText>
    </View>
  );
}

/** "Sleeps 4 · up to 2 adults", "Whole place · 2 bedrooms · sleeps 5". */
export function fitsWords(r: Room, t: TFunction): string {
  return [
    r.whole_place ? t('pages.stay.wholePlace', { count: r.bedrooms ?? 0 }) : null,
    r.sleeps !== null ? t('pages.stay.sleeps', { count: r.sleeps }) : null,
    r.max_adults !== null ? t('pages.stay.upToAdults', { count: r.max_adults }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** "1 double bed, 2 single beds" in Petra City's words for its bed types. */
export function bedsWords(r: Room, labels: OptionLabels, t: TFunction): string {
  return (r.beds ?? [])
    .map((b) => t('pages.stay.bed', { count: b.count, bed: optionLabel(labels, 'bed_type', b.type, b.type) }))
    .join(', ');
}

/** Its Rooms (canvas board 5): each with who fits, beds, breakfast and its price per night; each opens its sheet. */
export function RoomsSection({ record }: { record: Values }) {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  const [open, setOpen] = useState<Room | null>(null);
  const rooms = readyRooms(stayOf(record));
  if (rooms.length === 0) return null;
  const gallery = (record.gallery as string[] | undefined) ?? [];
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.stay.rooms')}</SectionTitle>
      <AppText variant="small" tone="muted">
        {t('pages.stay.roomsHint')}
      </AppText>
      {rooms.map((r) => {
        const name = en(r.name);
        const beds = bedsWords(r, labels, t);
        const photo = (r.photos ?? []).find((id) => gallery.includes(id));
        return (
          <Card
            key={r.id}
            onPress={() => setOpen(r)}
            label={`${name}. ${fitsWords(r, t)}. ${t('pages.stay.perNightAmount', { amount: formatJod(r.price_fils ?? 0) })}`}
            style={styles.room}
          >
            {photo && <MediaImage id={photo} alt="" style={styles.roomPhoto} />}
            <View style={styles.roomBody}>
              <AppText variant="strong" tone="text">
                {name}
              </AppText>
              <AppText tone="body">{fitsWords(r, t)}</AppText>
              {beds !== '' && (
                <AppText variant="small" tone="muted">
                  {beds}
                </AppText>
              )}
              {r.breakfast && (
                <AppText variant="small" tone="body">
                  {t(`pages.stay.breakfast.${r.breakfast}`)}
                </AppText>
              )}
              {/* Booked in the app (Stage F9): prices for chosen dates (Q233) and the fewest nights (Q235). */}
              {(r.seasons ?? []).map((s) => (
                <AppText key={`${s.from}-${s.to}`} variant="small" tone="muted">
                  {t('stays.season', {
                    from: dayMonthOf(s.from),
                    to: dayMonthOf(s.to),
                    amount: formatJod(s.price_fils),
                  })}
                </AppText>
              ))}
              {r.min_nights !== null && r.min_nights > 1 && (
                <AppText variant="small" tone="text">
                  {t('stays.minNights', { count: r.min_nights })}
                </AppText>
              )}
              <View style={styles.roomFoot}>
                <AppText variant="strong" tone="highlight" style={styles.grow}>
                  {t('pages.stay.perNightAmount', { amount: formatJod(r.price_fils ?? 0) })}
                </AppText>
                <AppText variant="small" tone="highlight">
                  {t('pages.stay.seeRoom')}
                </AppText>
              </View>
            </View>
          </Card>
        );
      })}
      <RoomSheet room={open} gallery={gallery} onClose={() => setOpen(null)} />
    </View>
  );
}

/** "20 Dec" for a day (YYYY-MM-DD). */
const dayMonthOf = (day: string): string =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/**
 * A place to stay's cancellation rule (Stage F9, Q156): free until 1, 3, 7 or 14 days before check-in, or non-refundable;
 * shown as a date once guests choose theirs. Only for a stay booked in the app.
 */
export function StayCancellation({ record }: { record: Values }) {
  const { t } = useTranslation();
  const search = useStaySearch();
  const stay = stayOf(record);
  if (!stay || !stayTakesBookings(stay)) return null;
  const rule = stayCancellationOf(record);
  const hours = FREE_CANCELLATION_HOURS[rule];
  // With the search's dates: the date itself (canvas board 3).
  const until = search && hours !== null ? stayFreeUntil(rule, search.check_in, stay) : null;
  const hint =
    hours === null
      ? t('pages.nonRefundableHint')
      : until
        ? until.getTime() > Date.now()
          ? t('stays.freeUntilYours', { date: momentWords(until.toISOString()) })
          : t('stays.freeEndedYours')
        : t('stays.freeRuleHint');
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.cancellation')}</SectionTitle>
      <Card>
        <AppText variant="strong" tone="text">
          {hours === null ? t('pages.nonRefundable') : t('stays.freeRule', { count: hours / 24 })}
        </AppText>
        <AppText variant="small" tone={until ? 'text' : 'muted'}>
          {hint}
        </AppText>
      </Card>
    </View>
  );
}

/** A room type opened (canvas board 6): its photos, who fits, babies, beds, extra beds, size, breakfast, what is in it. */
function RoomSheet({ room, gallery, onClose }: { room: Room | null; gallery: readonly string[]; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const labels = useOptionLabels();
  const photos = (room?.photos ?? []).filter((id) => gallery.includes(id));
  const facts: [string, string][] = room
    ? (
        [
          [
            t('pages.stay.whoFits'),
            // Children fill the other places only when it sleeps more than its adults (Q221).
            room.sleeps !== null && room.max_adults !== null && room.max_adults < room.sleeps
              ? `${fitsWords(room, t)}. ${t('pages.stay.childrenFill')}`
              : fitsWords(room, t),
          ],
          room.cribs ? [t('pages.stay.babies'), t('pages.stay.cribs')] : null,
          bedsWords(room, labels, t) ? [t('pages.stay.beds'), bedsWords(room, labels, t)] : null,
          room.extra_beds && room.extra_bed_fils !== null
            ? [
                t('pages.stay.extraBed'),
                t('pages.stay.extraBedWords', { count: room.extra_beds, amount: formatJod(room.extra_bed_fils) }),
              ]
            : null,
          room.size_m2 !== null ? [t('pages.stay.size'), t('pages.stay.sizeWords', { size: room.size_m2 })] : null,
          room.breakfast ? [t('pages.stay.breakfastTitle'), t(`pages.stay.breakfast.${room.breakfast}`)] : null,
        ] as ([string, string] | null)[]
      ).filter((f): f is [string, string] => f !== null)
    : [];
  return (
    <Sheet visible={room !== null} title={room ? en(room.name) : ''} onClose={onClose}>
      {room && (
        <View style={styles.sheet}>
          {photos.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sheetPhotos}>
              {photos.map((id) => (
                <MediaImage key={id} id={id} alt="" style={styles.sheetPhoto} />
              ))}
            </ScrollView>
          )}
          <View style={[styles.price, { borderColor: colors.highlight }]}>
            <AppText variant="title" tone="text">
              {t('pages.amount', { amount: formatJod(room.price_fils ?? 0) })}
            </AppText>
            <AppText tone="body">
              {t(room.whole_place ? 'pages.stay.perNightPlace' : 'pages.stay.perNightRoom')}
            </AppText>
          </View>
          <Card style={styles.facts}>
            {facts.map(([label, value], i) => (
              <View
                key={label}
                style={[
                  styles.fact,
                  i > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
                ]}
              >
                <AppText variant="small" tone="muted">
                  {label}
                </AppText>
                <AppText tone="text">{value}</AppText>
              </View>
            ))}
          </Card>
          {(room.features ?? []).length > 0 && (
            <View style={styles.section}>
              <AppText variant="strong" tone="text">
                {t('pages.stay.inTheRoom')}
              </AppText>
              <TickList items={(room.features ?? []).map((f) => optionLabel(labels, 'room_feature', f, f))} />
            </View>
          )}
        </View>
      )}
    </Sheet>
  );
}

function TickList({ items }: { items: readonly string[] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.ticks}>
      {items.map((item) => (
        <View key={item} style={styles.tick}>
          <Check color={colors.highlight} size={18} strokeWidth={2} />
          <AppText tone="text" style={styles.grow}>
            {item}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** What this place offers (canvas board 5): its facilities in Petra City's words. */
export function OffersSection({ stay }: { stay: StayAnswers | null }) {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  const facilities = stay?.facilities ?? [];
  if (facilities.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.stay.offers')}</SectionTitle>
      <TickList items={facilities.map((f) => optionLabel(labels, 'facility', f, f))} />
    </View>
  );
}

/** Its house rules (canvas board 5): check-in and check-out, then each rule answered. */
export function HouseRules({ stay }: { stay: StayAnswers | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (!stay) return null;
  const rows = (
    [
      stay.check_in_from
        ? [
            t('pages.stay.rule.checkIn'),
            stay.check_in_until
              ? `${stay.check_in_from}–${stay.check_in_until}`
              : t('pages.stay.fromTime', { time: stay.check_in_from }),
          ]
        : null,
      stay.check_out_until
        ? [t('pages.stay.rule.checkOut'), t('pages.stay.untilTime', { time: stay.check_out_until })]
        : null,
      stay.children
        ? [
            t('pages.stay.rule.children'),
            t(`pages.stay.children.${stay.children}`, { age: stay.children_from_age ?? '' }),
          ]
        : null,
      stay.pets ? [t('pages.stay.rule.pets'), t(`pages.stay.pets.${stay.pets}`)] : null,
      stay.smoking ? [t('pages.stay.rule.smoking'), t(`pages.stay.smoking.${stay.smoking}`)] : null,
      stay.parties ? [t('pages.stay.rule.parties'), t(`pages.stay.parties.${stay.parties}`)] : null,
      stay.quiet_from && stay.quiet_until
        ? [t('pages.stay.rule.quiet'), `${stay.quiet_from}–${stay.quiet_until}`]
        : null,
    ] as ([string, string] | null)[]
  ).filter((r): r is [string, string] => r !== null);
  if (rows.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle>{t('pages.stay.houseRules')}</SectionTitle>
      <Card style={styles.facts}>
        {rows.map(([label, value], i) => (
          <View
            key={label}
            style={[
              styles.ruleRow,
              i > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
            ]}
          >
            <AppText tone="muted" style={styles.grow}>
              {label}
            </AppText>
            <AppText tone="text" style={styles.ruleValue}>
              {value}
            </AppText>
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space['2'], flexWrap: 'wrap' },
  stars: { letterSpacing: 1 },
  section: { gap: space['3'], marginTop: space['5'] },
  room: { padding: 0, overflow: 'hidden' },
  roomPhoto: { width: '100%', height: 140 },
  roomBody: { padding: space['4'], gap: space['1'] },
  roomFoot: { flexDirection: 'row', alignItems: 'center', marginTop: space['2'], minHeight: touchTargetMin - 12 },
  sheet: { gap: space['4'] },
  sheetPhotos: { gap: space['3'] },
  sheetPhoto: { width: 260, height: 180, borderRadius: radius.lg },
  price: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space['2'],
    padding: space['4'],
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  facts: { paddingVertical: 0 },
  fact: { paddingVertical: space['3'], gap: space['1'] },
  ruleRow: { flexDirection: 'row', gap: space['3'], paddingVertical: space['3'] },
  ruleValue: { flexShrink: 0, maxWidth: '60%' },
  ticks: { gap: space['2'] },
  tick: { flexDirection: 'row', alignItems: 'center', gap: space['2'], minHeight: 28 },
});
