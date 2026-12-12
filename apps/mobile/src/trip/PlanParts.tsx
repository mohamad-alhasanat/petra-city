// The parts of a plan's page (Stage G1, the G canvas boards 5, 6 and 11): numbered stop cards in their day's colour, the
// walks between them, the stay's rows, the compact rows of every day, the day tabs and the budget card. Every figure
// comes from the plan (our data and rules, Q279).
import type { TFunction } from 'i18next';
import { BedDouble, Car, Ellipsis, Flag, Footprints } from 'lucide-react-native';
import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { categoryOf, isListingType, radius, space, touchTargetMin } from '@petra-city/shared';
import type { PlanDay, PlanItem, PlanLeg, PlanRecord, PlannerData } from '@petra-city/shared';
import { clockOf } from '@petra-city/shared';
import { formatDistance } from '../content/text';
import { RatingLine } from '../reviews/parts';
import { useTheme } from '../theme';
import { AppText, Button, MediaImage } from '../ui';
import { shortDate } from '../ui/calendar';
import { dayLabel, jod, legWords, lengthWords, timeRange, together } from './words';

/** A day's colour: gold, ember, then the deep red, again from gold after the third day (canvas). */
export interface DayColor {
  readonly fill: string;
  readonly on: string;
}

export function useDayColors(): (index: number) => DayColor {
  const { colors } = useTheme();
  return useMemo(() => {
    const list: DayColor[] = [
      { fill: colors.highlightFill, on: colors.onHighlightFill },
      { fill: colors.attention, on: colors.onAttention },
      { fill: colors.primary, on: colors.onPrimary },
    ];
    return (index: number) => list[index % list.length] as DayColor;
  }, [colors]);
}

/** Items with a number on the map and in the list: stops, meals, events and the visitor's own bookings. */
export const isNumbered = (item: Pick<PlanItem, 'kind'>): boolean =>
  item.kind === 'stop' || item.kind === 'meal' || item.kind === 'event' || item.kind === 'own';

/** Each numbered item's number in its day (1, 2, 3…). */
export function numbersOf(day: PlanDay): Map<string, number> {
  const numbers = new Map<string, number>();
  for (const item of day.items) if (isNumbered(item)) numbers.set(item.id, numbers.size + 1);
  return numbers;
}

/** The record an item is, from the planner's data. */
export function recordOf(data: PlannerData, item: Pick<PlanItem, 'ref'>): PlanRecord | null {
  if (!item.ref) return null;
  const { type, id } = item.ref;
  return data[type].find((r) => r.id === id) ?? null;
}

/** A number in its day's colour. */
export function DayNumber({ n, color }: { n: number; color: DayColor }) {
  return (
    <View style={[styles.number, { backgroundColor: color.fill }]}>
      <AppText variant="strong" style={{ color: color.on }}>
        {String(n)}
      </AppText>
    </View>
  );
}

/** The line down the left of a day, joining its stops. */
function Rail({ children, last = false }: { children?: ReactNode; last?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.rail}>
      {children}
      {!last && <View style={[styles.railLine, { backgroundColor: colors.border }]} />}
    </View>
  );
}

/** The walk to the next item: "about 15 min · 1.0 km · ↑ 10 m", and a dashed chip for paths not checked in the field. */
export function LegRow({ leg }: { leg: PlanLeg }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (leg.length_m <= 0) return null;
  return (
    <View style={styles.leg}>
      <Rail />
      <View style={styles.legChips}>
        <View style={[styles.legChip, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <Footprints color={colors.highlight} size={14} strokeWidth={2} />
          <AppText variant="small" tone="body">
            {legWords(leg, t)}
          </AppText>
        </View>
        {leg.unchecked_m >= 50 && (
          <View style={[styles.legChip, styles.dashed, { borderColor: colors.textMuted }]}>
            <AppText variant="small" tone="body">
              {t('plan.unchecked', { distance: formatDistance(leg.unchecked_m) })}
            </AppText>
          </View>
        )}
      </View>
    </View>
  );
}

/** The stay or the starting point, arriving and leaving: where a day starts and ends (not a numbered stop). */
export function BaseRow({ item, stayName }: { item: PlanItem; stayName: string | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const Icon = item.kind === 'arrive' || item.kind === 'leave' ? Flag : BedDouble;
  return (
    <View style={styles.leg}>
      <View style={styles.rail}>
        <Icon color={colors.highlight} size={20} strokeWidth={2} />
      </View>
      <View style={styles.baseText}>
        <AppText variant="strong" tone="text">
          {baseTitle(item, stayName, t)}
        </AppText>
        <AppText variant="small" tone="muted">
          {baseLine(item, t)}
        </AppText>
      </View>
    </View>
  );
}

const isBase = (item: Pick<PlanItem, 'kind'>): boolean =>
  item.kind === 'start' ||
  item.kind === 'back' ||
  item.kind === 'arrive' ||
  item.kind === 'leave' ||
  item.kind === 'check_out';
export { isBase };

function baseTitle(item: PlanItem, stayName: string | null, t: TFunction): string {
  switch (item.kind) {
    case 'arrive':
      return t('plan.item.arrive');
    case 'leave':
      return t('plan.item.leave');
    case 'check_out':
      return item.name || stayName || t('plan.item.stay');
    default:
      return stayName ?? t('plan.item.startPoint');
  }
}

function baseLine(item: PlanItem, t: TFunction): string {
  const at = clockOf(item.start);
  switch (item.kind) {
    case 'start':
      return t('plan.item.leaveBy', { time: at });
    case 'back':
      return t('plan.item.backAbout', { time: at });
    case 'check_out':
      return t('plan.item.checkOutBy', { time: at });
    case 'arrive':
      return item.place
        ? t('plan.item.arriveFrom', { time: at, place: item.place })
        : t('plan.item.arriveAbout', { time: at });
    case 'leave':
      return item.place
        ? t('plan.item.leaveFor', { time: at, place: item.place })
        : t('plan.item.leaveAbout', { time: at });
    default:
      return at;
  }
}

/** What an item is, for its card's first line under the name. */
function metaOf(item: PlanItem, record: PlanRecord | null, t: TFunction): string {
  if (item.kind === 'meal') return t(`plan.meal.${item.meal ?? 'lunch'}`);
  if (item.kind === 'own') return t('plan.item.yourBooking', { code: item.code ?? '' });
  if (item.kind === 'check_in') return t('plan.item.checkIn', { count: item.nights ?? 1 });
  if (item.kind === 'transfer_in' || item.kind === 'transfer_out') return t('plan.item.transfer');
  const category = item.ref && record ? categoryOf(item.ref.type, record) : null;
  return category ? t(`categories.names.${category}`) : item.ref ? t(`search.kinds.${item.ref.type}`) : '';
}

/** Its time and what it costs: "08:30–11:30 · 3 h · 60 JOD for your group". */
function factOf(item: PlanItem, t: TFunction): string {
  const parts: string[] = [];
  if (item.kind === 'transfer_in' || item.kind === 'transfer_out') {
    parts.push(t('plan.item.pickup', { time: clockOf(item.start) }));
    if (item.place)
      parts.push(t(item.kind === 'transfer_in' ? 'plan.item.from' : 'plan.item.to', { place: item.place }));
  } else if (item.kind === 'check_in') {
    parts.push(t('plan.item.checkInAt', { time: clockOf(item.start) }));
  } else {
    parts.push(timeRange(item));
    if (item.kind === 'stop' && item.end > item.start) {
      parts.push(
        item.ref?.type === 'places'
          ? t('plan.item.there', { time: lengthWords(item.end - item.start, t) })
          : lengthWords(item.end - item.start, t),
      );
    }
    if (item.walk_m > 0) parts.push(formatDistance(item.walk_m));
  }
  if (item.kind === 'meal') parts.push(together(t('plan.item.payThere')));
  else if (item.booked && item.price_fils !== null)
    parts.push(t('plan.item.forGroup', { price: jod(item.price_fils, t) }));
  return parts.join(' · ');
}

/**
 * A stop's card (canvas boards 6 and 11): its number (or the stay's or a transfer's icon), photo, name, what it is,
 * when and the price, why it is there, and what the online check found; ⋯ opens its menu.
 */
export function StopCard({
  item,
  n,
  color,
  record,
  interests,
  last,
  onMenu,
  onSwap,
  onRemove,
}: {
  item: PlanItem;
  n: number | null;
  color: DayColor;
  record: PlanRecord | null;
  interests: ReadonlyMap<string, string>;
  last: boolean;
  onMenu: (() => void) | null;
  onSwap: (() => void) | null;
  onRemove: (() => void) | null;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const check = item.check;
  const problem = check && check.state !== 'ok' ? check : null;
  const Icon = item.kind === 'check_in' ? BedDouble : Car;
  const reasons = [
    ...item.interests.map((value) => interests.get(value)).filter((label): label is string => Boolean(label)),
    ...(item.kind === 'meal' && item.meal ? [t(`plan.serves.${item.meal}`)] : []),
  ];
  const photo = (record?.gallery as string[] | undefined)?.[0];
  return (
    <View style={styles.stop}>
      <Rail last={last}>
        {n !== null ? <DayNumber n={n} color={color} /> : <Icon color={colors.highlight} size={22} strokeWidth={2} />}
      </Rail>
      <View style={[styles.stopCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[styles.stopTop, problem && styles.dim]}>
          {item.ref && <MediaImage id={photo} alt="" style={styles.photo} />}
          <View style={styles.stopText}>
            <AppText variant="strong" tone="text">
              {item.name || metaOf(item, record, t)}
            </AppText>
            <AppText variant="small" tone="muted">
              {metaOf(item, record, t)}
            </AppText>
            {item.ref && isListingType(item.ref.type) && <RatingLine type={item.ref.type} id={item.ref.id} short />}
            <AppText variant="small" tone="text">
              {factOf(item, t)}
            </AppText>
          </View>
          {onMenu && (
            <Pressable
              onPress={onMenu}
              accessibilityRole="button"
              accessibilityLabel={t('plan.menu.more', { name: item.name })}
              hitSlop={space['2']}
              style={({ pressed }) => [styles.more, pressed && styles.pressed]}
            >
              <Ellipsis color={colors.highlight} size={22} strokeWidth={2} />
            </Pressable>
          )}
        </View>
        {reasons.length > 0 && !problem && (
          <View style={styles.reasons}>
            {reasons.map((reason) => (
              <View key={reason} style={[styles.reason, { backgroundColor: colors.fill }]}>
                <AppText variant="small" tone="body">
                  {reason}
                </AppText>
              </View>
            ))}
          </View>
        )}
        {check && check.state === 'ok' && check.moved_from !== null && (
          <AppText variant="small" tone="highlight">
            {t('plan.check.moved', { from: clockOf(check.moved_from), to: clockOf(item.start) })}
          </AppText>
        )}
        {check && check.state === 'ok' && check.left !== null && (
          <AppText variant="small" tone="muted">
            {t(
              item.kind === 'check_in'
                ? 'plan.check.roomsLeft'
                : item.kind === 'transfer_in' || item.kind === 'transfer_out'
                  ? 'plan.check.vehiclesLeft'
                  : 'plan.check.left',
              { count: check.left },
            )}
          </AppText>
        )}
        {problem && (
          <View style={styles.problem}>
            <View style={[styles.tag, { backgroundColor: colors.fill }]}>
              <AppText variant="small" tone="text">
                {problem.state === 'gone' ? t('plan.check.gone') : t('plan.check.full', { time: clockOf(item.start) })}
              </AppText>
            </View>
            <AppText variant="small" tone="body">
              {problem.state === 'gone'
                ? t('plan.check.goneText')
                : problem.next !== null
                  ? t('plan.check.nextText', { time: clockOf(problem.next) })
                  : t('plan.check.noTimeText')}
            </AppText>
            {(onSwap || onRemove) && (
              <View style={styles.pair}>
                {onSwap && (
                  <View style={styles.half}>
                    <Button label={t('plan.menu.swapShort')} onPress={onSwap} />
                  </View>
                )}
                {onRemove && (
                  <View style={styles.half}>
                    <Button kind="outline" label={t('plan.menu.removeShort')} onPress={onRemove} />
                  </View>
                )}
              </View>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

/** A row of "All days": its number or icon, name, time and what it is, and its price. */
export function CompactRow({
  item,
  n,
  color,
  stayName,
  record,
  onPress,
}: {
  item: PlanItem;
  n: number | null;
  color: DayColor;
  stayName: string | null;
  record: PlanRecord | null;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const base = isBase(item);
  const Icon =
    item.kind === 'arrive' || item.kind === 'leave' ? Flag : item.kind.startsWith('transfer') ? Car : BedDouble;
  const title = base ? baseTitle(item, stayName, t) : item.name || metaOf(item, record, t);
  const sub = base ? baseLine(item, t) : `${timeRange(item)} · ${metaOf(item, record, t)}`;
  const problem = item.check && item.check.state !== 'ok';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${sub}`}
      style={({ pressed }) => [styles.compact, { borderColor: colors.border }, pressed && styles.pressed]}
    >
      <View style={styles.compactLead}>
        {n !== null ? <DayNumber n={n} color={color} /> : <Icon color={colors.highlight} size={20} strokeWidth={2} />}
      </View>
      <View style={styles.compactText}>
        <AppText variant="strong" tone="text" numberOfLines={2}>
          {title}
        </AppText>
        <AppText variant="small" tone={problem ? 'highlight' : 'muted'}>
          {problem
            ? item.check?.state === 'gone'
              ? t('plan.check.gone')
              : t('plan.check.full', { time: clockOf(item.start) })
            : sub}
        </AppText>
      </View>
      {item.booked && item.price_fils !== null && (
        <AppText variant="strong" tone="text">
          {jod(item.price_fils, t)}
        </AppText>
      )}
    </Pressable>
  );
}

/** All days, then each day with its date; the chosen one filled (canvas). */
export function DayTabs({
  days,
  selected,
  onSelect,
  bleed = false,
}: {
  days: readonly PlanDay[];
  selected: number | null;
  onSelect: (index: number | null) => void;
  /** In a padded page: the tabs scroll from the screen's edges. */
  bleed?: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const tab = (key: string, label: string, on: boolean, press: () => void) => (
    <Pressable
      key={key}
      onPress={press}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [
        styles.tab,
        {
          borderColor: on ? colors.highlightFill : colors.border,
          backgroundColor: on ? colors.highlightFill : colors.surface,
        },
        pressed && styles.pressed,
      ]}
    >
      <AppText variant="small" style={{ color: on ? colors.onHighlightFill : colors.text }}>
        {label}
      </AppText>
    </Pressable>
  );
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={bleed ? styles.bleed : undefined}
      contentContainerStyle={styles.tabs}
      accessibilityRole="tablist"
    >
      {tab('all', t('plan.allDays'), selected === null, () => onSelect(null))}
      {days.map((day, i) =>
        tab(day.date, `${dayLabel(i, t)} · ${shortDate(day.date)}`, selected === i, () => onSelect(i)),
      )}
    </ScrollView>
  );
}

/** The budget (Q286): what the plan comes to against it; restaurants and the entry ticket never counted. */
export function BudgetCard({
  budget,
  total,
  onFit,
  onChange,
  fitting,
}: {
  budget: number;
  total: number;
  onFit: () => void;
  onChange: () => void;
  fitting: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const over = total > budget;
  const pct = budget > 0 ? Math.min(100, Math.round((total / budget) * 100)) : 100;
  return (
    <View style={[styles.budget, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.budgetHead}>
        <AppText variant="strong" tone="text">
          {t('plan.budget.title', { price: jod(budget, t) })}
        </AppText>
        <View style={[styles.tag, { backgroundColor: over ? colors.fill : colors.highlightFill }]}>
          <AppText variant="small" style={{ color: over ? colors.text : colors.onHighlightFill }}>
            {t('plan.budget.thisPlan', { price: jod(total, t) })}
          </AppText>
        </View>
      </View>
      <View
        style={[styles.bar, { backgroundColor: colors.fill }]}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('plan.budget.bar', { total: jod(total, t), budget: jod(budget, t) })}
      >
        <View
          style={[styles.barFill, { width: `${pct}%`, backgroundColor: over ? colors.textBody : colors.highlightFill }]}
        />
      </View>
      <AppText variant="small" tone="muted">
        {over
          ? t('plan.budget.over', { price: jod(total - budget, t) })
          : t('plan.budget.left', { price: jod(budget - total, t) })}
      </AppText>
      {over && (
        <View style={styles.budgetActions}>
          <Button
            label={fitting ? t('plan.budget.fitting') : t('plan.budget.fit')}
            onPress={onFit}
            disabled={fitting}
          />
          <Button kind="outline" label={t('plan.budget.change')} onPress={onChange} />
          <AppText variant="small" tone="muted">
            {t('plan.budget.fitNote')}
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  number: {
    width: space['8'],
    height: space['8'],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rail: { width: space['8'], alignItems: 'center', alignSelf: 'stretch' },
  railLine: { width: space['1'] / 2, flex: 1, marginTop: space['1'] },
  leg: { flexDirection: 'row', gap: space['3'], minHeight: space['8'] },
  legChips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: space['2'], paddingVertical: space['1'] },
  legChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['1'],
    paddingHorizontal: space['3'],
    paddingVertical: space['1'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dashed: { borderStyle: 'dashed', borderWidth: 1 },
  baseText: { flex: 1, gap: space['1'] / 2, paddingVertical: space['2'] },
  stop: { flexDirection: 'row', gap: space['3'] },
  stopCard: {
    flex: 1,
    gap: space['3'],
    padding: space['3'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: space['1'],
  },
  stopTop: { flexDirection: 'row', gap: space['3'] },
  dim: { opacity: 0.55 },
  photo: { width: space['16'] + space['2'], height: space['16'] + space['2'], borderRadius: radius.md },
  stopText: { flex: 1, gap: space['1'] / 2, minWidth: 0 },
  more: {
    width: touchTargetMin,
    height: touchTargetMin,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -space['2'],
    marginEnd: -space['2'],
  },
  pressed: { opacity: 0.7 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2'] },
  reason: { paddingHorizontal: space['2'], paddingVertical: space['1'] / 2, borderRadius: radius.full },
  problem: { gap: space['2'] },
  tag: {
    alignSelf: 'flex-start',
    paddingHorizontal: space['2'],
    paddingVertical: space['1'] / 2,
    borderRadius: radius.full,
  },
  pair: { flexDirection: 'row', gap: space['3'] },
  half: { flex: 1 },
  compact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    minHeight: touchTargetMin + space['4'],
    paddingVertical: space['2'],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  compactLead: { width: space['8'], alignItems: 'center' },
  compactText: { flex: 1, gap: space['1'] / 2, minWidth: 0 },
  tabs: { gap: space['2'], paddingHorizontal: space['5'], paddingVertical: space['3'] },
  bleed: { marginHorizontal: -space['5'] },
  tab: {
    minHeight: touchTargetMin,
    justifyContent: 'center',
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  budget: { gap: space['2'], padding: space['4'], borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  budgetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space['2'] },
  bar: { height: space['1'] + space['1'] / 2, borderRadius: radius.full, overflow: 'hidden' },
  barFill: { height: space['1'] + space['1'] / 2, borderRadius: radius.full },
  budgetActions: { gap: space['3'], marginTop: space['2'] },
});
