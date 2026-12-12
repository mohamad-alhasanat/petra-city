// The sheets of a plan's page (Stage G1, the G canvas boards 8–10): a stop's menu, Swap, Move, Add a stop, and "Not
// enough time". A change is made only where it fits; one that does not is never saved and the sheet says why (Q296).
import type { TFunction } from 'i18next';
import { ArrowLeftRight, CalendarDays, Clock, Info, Navigation, Plus, Trash2 } from 'lucide-react-native';
import type { ComponentType } from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import {
  addStates,
  clockOf,
  moveTargets,
  radius,
  refKey,
  space,
  swapOptions,
  touchTargetMin,
} from '@petra-city/shared';
import type {
  AddState,
  EditInput,
  MoveTarget,
  Plan,
  PlanItem,
  PlanRef,
  PlanRefType,
  SwapOption,
  Why,
} from '@petra-city/shared';
import { useQuery } from '../content/ContentProvider';
import { listFavourites, searchRecords } from '../content/db';
import { useTheme } from '../theme';
import { AppText, Button } from '../ui';
import { shortDate } from '../ui/calendar';
import { TextField } from '../ui/form';
import { Sheet } from '../ui/Sheet';
import { dayLabel, jod, lengthWords, timeRange, whyWords } from './words';

const PLAN_TYPES: readonly PlanRefType[] = ['places', 'activities', 'amenities', 'trails', 'events'];
const isPlanType = (kind: string): kind is PlanRefType => (PLAN_TYPES as readonly string[]).includes(kind);

/** Works out something slow after the sheet has drawn its spinner. */
function useLater<T>(work: (() => T) | null, deps: readonly unknown[]): T | null {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    setValue(null);
    if (!work) return;
    const timer = setTimeout(() => setValue(work()), 30);
    return () => clearTimeout(timer);
    // The caller lists what the work depends on.
  }, deps);
  return value;
}

function MenuRow({
  icon: Icon,
  label,
  onPress,
}: {
  icon: ComponentType<{ color: string; size: number; strokeWidth: number }>;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.menuRow, { borderColor: colors.border }, pressed && styles.pressed]}
    >
      <Icon color={colors.highlight} size={22} strokeWidth={2} />
      <AppText variant="strong" tone="text">
        {label}
      </AppText>
    </Pressable>
  );
}

/** A stop's menu (canvas board 8): its page, Go, Swap, Move, Remove, as far as each applies. */
export function StopMenu({
  item,
  onClose,
  onOpen,
  onGo,
  onSwap,
  onMove,
  onRemove,
}: {
  item: PlanItem | null;
  onClose: () => void;
  onOpen: (() => void) | null;
  onGo: (() => void) | null;
  onSwap: (() => void) | null;
  onMove: (() => void) | null;
  onRemove: (() => void) | null;
}) {
  const { t } = useTranslation();
  return (
    <Sheet visible={item !== null} title={item?.name ?? ''} onClose={onClose}>
      <View>
        {onOpen && <MenuRow icon={Info} label={t('plan.menu.open')} onPress={onOpen} />}
        {onGo && <MenuRow icon={Navigation} label={t('plan.menu.go')} onPress={onGo} />}
        {onSwap && <MenuRow icon={ArrowLeftRight} label={t('plan.menu.swap')} onPress={onSwap} />}
        {onMove && <MenuRow icon={CalendarDays} label={t('plan.menu.move')} onPress={onMove} />}
        {onRemove && <MenuRow icon={Trash2} label={t('plan.menu.remove')} onPress={onRemove} />}
      </View>
    </Sheet>
  );
}

/** "15 JOD less", "5 JOD more", "Same price"; null when neither has a price. */
function diffWords(diff: number | null, t: TFunction): string | null {
  if (diff === null) return null;
  if (diff === 0) return t('plan.swap.same');
  return diff < 0 ? t('plan.swap.less', { price: jod(-diff, t) }) : t('plan.swap.more', { price: jod(diff, t) });
}

/** "Your later stops move 30 min later; you are back by 17:50." */
function shiftWords(option: SwapOption, t: TFunction): string | null {
  const parts: string[] = [];
  if (option.shift > 0) parts.push(t('plan.swap.later', { time: lengthWords(option.shift, t) }));
  else if (option.shift < 0) parts.push(t('plan.swap.earlier', { time: lengthWords(-option.shift, t) }));
  if (option.back !== null) parts.push(t('plan.swap.back', { time: clockOf(option.back) }));
  return parts.length > 0 ? `${parts.join('; ')}.` : null;
}

function Waiting() {
  const { colors } = useTheme();
  return (
    <View style={styles.waiting}>
      <ActivityIndicator color={colors.highlight} />
    </View>
  );
}

/** Swap (canvas board 9): the next ones that fit the same time, the group and the interests, in the Petra City order. */
export function SwapSheet({
  plan,
  input,
  item,
  dayIndex,
  onClose,
  onSwap,
}: {
  plan: Plan;
  input: EditInput;
  item: PlanItem | null;
  dayIndex: number;
  onClose: () => void;
  onSwap: (plan: Plan) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const found = useLater(item ? () => swapOptions(plan, input, item.id) : null, [item?.id, plan, input]);
  const date = plan.days[dayIndex]?.date ?? '';
  return (
    <Sheet
      visible={item !== null}
      title={t('plan.swap.title', { name: item?.name ?? '' })}
      subtitle={t('plan.swap.lede', { date: date ? shortDate(date) : '' })}
      onClose={onClose}
    >
      {!found ? (
        <Waiting />
      ) : (
        <View style={styles.list}>
          {found.options.length === 0 && <AppText tone="muted">{t('plan.swap.none')}</AppText>}
          {found.options.map((option) => {
            const diff = diffWords(option.diff_fils, t);
            const shift = shiftWords(option, t);
            return (
              <View
                key={option.key}
                style={[styles.option, { backgroundColor: colors.bg, borderColor: colors.border }]}
              >
                <AppText variant="strong" tone="text">
                  {option.name}
                </AppText>
                <AppText variant="small" tone="text">
                  {[timeRange(option.item), option.item.price_fils !== null ? jod(option.item.price_fils, t) : null]
                    .filter(Boolean)
                    .join(' · ')}
                </AppText>
                {diff && (
                  <AppText variant="small" tone="highlight">
                    {diff}
                  </AppText>
                )}
                {shift && (
                  <AppText variant="small" tone="muted">
                    {shift}
                  </AppText>
                )}
                <Button label={t('plan.swap.do')} onPress={() => onSwap(option.plan)} />
              </View>
            );
          })}
          {found.too_long > 0 && (
            <AppText variant="small" tone="muted">
              {t('plan.swap.tooLong', { count: found.too_long })}
            </AppText>
          )}
        </View>
      )}
    </Sheet>
  );
}

/** Move (canvas board 10): each other day, where its walk and time fit, or why not. */
export function MoveSheet({
  plan,
  input,
  item,
  dayIndex,
  onClose,
  onMove,
}: {
  plan: Plan;
  input: EditInput;
  item: PlanItem | null;
  dayIndex: number;
  onClose: () => void;
  onMove: (plan: Plan) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const targets = useLater<MoveTarget[]>(item ? () => moveTargets(plan, input, item.id) : null, [
    item?.id,
    plan,
    input,
  ]);
  const key = item?.ref ? refKey(item.ref) : null;
  const timeOn = (target: Extract<MoveTarget, { ok: true }>): string | null => {
    const moved = target.plan.days
      .find((d) => d.date === target.date)
      ?.items.find((i) => i.ref !== null && refKey(i.ref) === key);
    return moved ? timeRange(moved) : null;
  };
  return (
    <Sheet
      visible={item !== null}
      title={t('plan.move.title', { name: item?.name ?? '' })}
      onClose={onClose}
      footer={<Button label={t('plan.move.keep', { day: dayLabel(dayIndex, t) })} onPress={onClose} />}
    >
      {!targets ? (
        <Waiting />
      ) : (
        <View style={styles.list} accessibilityRole="radiogroup">
          {targets.map((target) => {
            const index = plan.days.findIndex((d) => d.date === target.date);
            const name = `${dayLabel(index, t)} · ${shortDate(target.date)}`;
            if (!target.ok) {
              return (
                <View
                  key={target.date}
                  style={[styles.option, styles.off, { borderColor: colors.textMuted }]}
                  accessible
                  accessibilityState={{ disabled: true }}
                >
                  <AppText variant="strong" tone="text">
                    {name}
                  </AppText>
                  <AppText variant="small" tone="body">
                    {whyWords(target.why, t)}
                  </AppText>
                </View>
              );
            }
            const time = timeOn(target);
            return (
              <Pressable
                key={target.date}
                onPress={() => onMove(target.plan)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.option,
                  { backgroundColor: colors.bg, borderColor: colors.border },
                  pressed && styles.pressed,
                ]}
              >
                <AppText variant="strong" tone="text">
                  {name}
                </AppText>
                <AppText variant="small" tone="highlight">
                  {time ? t('plan.move.fits', { time }) : t('plan.move.fitsDay')}
                </AppText>
              </Pressable>
            );
          })}
          <AppText variant="small" tone="muted">
            {t('plan.move.note')}
          </AppText>
        </View>
      )}
    </Sheet>
  );
}

interface AddRowData {
  readonly ref: PlanRef;
  readonly title: string;
  readonly kind: string;
}

/** Add a stop (canvas board 10): from Saved places or a search, only what fits the day. */
export function AddSheet({
  plan,
  input,
  dayIndex,
  visible,
  onClose,
  onAdd,
}: {
  plan: Plan;
  input: EditInput;
  dayIndex: number;
  visible: boolean;
  onClose: () => void;
  onAdd: (ref: PlanRef) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [tab, setTab] = useState<'saved' | 'search'>('saved');
  const [query, setQuery] = useState('');
  const [why, setWhy] = useState<string | null>(null);
  const favourites = useQuery((db) => listFavourites(db), [visible]);
  const hits = useQuery((db) => (tab === 'search' ? searchRecords(db, query) : Promise.resolve([])), [tab, query]);
  const rows: AddRowData[] = (
    tab === 'saved'
      ? (favourites ?? []).map((f) => ({ kind: f.kind as string, id: f.id, title: f.title }))
      : (hits ?? []).map((h) => ({ kind: h.kind as string, id: h.id, title: h.title as string | null }))
  ).flatMap((r) =>
    r.title !== null && isPlanType(r.kind) ? [{ ref: { type: r.kind, id: r.id }, title: r.title, kind: r.kind }] : [],
  );
  const date = plan.days[dayIndex]?.date ?? '';
  const refsKey = rows.map((r) => refKey(r.ref)).join(',');
  const states = useLater<Map<string, AddState>>(
    visible && date
      ? () =>
          addStates(
            plan,
            input,
            date,
            rows.map((r) => r.ref),
          )
      : null,
    [visible, date, plan, input, refsKey],
  );
  const tabButton = (value: 'saved' | 'search', label: string) => (
    <Pressable
      onPress={() => {
        setTab(value);
        setWhy(null);
      }}
      accessibilityRole="tab"
      accessibilityState={{ selected: tab === value }}
      style={({ pressed }) => [
        styles.tab,
        {
          backgroundColor: tab === value ? colors.highlightFill : colors.surface,
          borderColor: tab === value ? colors.highlightFill : colors.border,
        },
        pressed && styles.pressed,
      ]}
    >
      <AppText variant="small" style={{ color: tab === value ? colors.onHighlightFill : colors.text }}>
        {label}
      </AppText>
    </Pressable>
  );
  return (
    <Sheet visible={visible} title={t('plan.add.title', { day: dayLabel(dayIndex, t) })} onClose={onClose}>
      <View style={styles.list}>
        <View style={styles.tabs} accessibilityRole="tablist">
          {tabButton('saved', t('plan.add.saved'))}
          {tabButton('search', t('plan.add.search'))}
        </View>
        {tab === 'search' && (
          <TextField
            label={t('plan.add.searchLabel')}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            returnKeyType="search"
            maxLength={80}
          />
        )}
        {rows.length === 0 && (
          <AppText tone="muted">
            {tab === 'saved'
              ? t('plan.add.noSaved')
              : query.trim()
                ? t('plan.add.noResults')
                : t('plan.add.typeToSearch')}
          </AppText>
        )}
        {rows.length > 0 && !states && <Waiting />}
        {states &&
          rows.map((row) => {
            const key = refKey(row.ref);
            const state = states.get(key);
            if (!state || state.state === 'not_stop') return null;
            const kindWords = t(`search.kinds.${row.kind}`);
            return (
              <View key={key} style={[styles.addRow, { borderColor: colors.border }]}>
                <View style={styles.addTop}>
                  <View style={styles.addText}>
                    <AppText variant="strong" tone="text">
                      {row.title}
                    </AppText>
                    <AppText variant="small" tone="muted">
                      {state.state === 'fits'
                        ? t('plan.add.fitsAt', {
                            kind: kindWords,
                            time: `${clockOf(state.start)}–${clockOf(state.end)}`,
                          })
                        : state.state === 'no' && state.duration !== null
                          ? t('plan.add.takes', { kind: kindWords, time: lengthWords(state.duration, t) })
                          : kindWords}
                    </AppText>
                  </View>
                  {state.state === 'fits' && (
                    <Pressable
                      onPress={() => onAdd(row.ref)}
                      accessibilityRole="button"
                      accessibilityLabel={t('plan.add.addName', { name: row.title })}
                      style={({ pressed }) => [
                        styles.small,
                        { borderColor: colors.highlight },
                        pressed && styles.pressed,
                      ]}
                    >
                      <Plus color={colors.highlight} size={18} strokeWidth={2} />
                      <AppText variant="small" tone="highlight">
                        {t('plan.add.add')}
                      </AppText>
                    </Pressable>
                  )}
                  {state.state === 'no' && (
                    <Pressable
                      onPress={() => setWhy(why === key ? null : key)}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: why === key }}
                      style={({ pressed }) => [styles.small, { borderColor: colors.border }, pressed && styles.pressed]}
                    >
                      <AppText variant="small" tone="text">
                        {t('plan.add.whyNot')}
                      </AppText>
                    </Pressable>
                  )}
                  {state.state === 'in_plan' && (
                    <AppText variant="small" tone="muted" style={styles.inPlan}>
                      {t('plan.add.inPlan', {
                        day: dayLabel(
                          plan.days.findIndex((d) => d.date === state.date),
                          t,
                        ),
                      })}
                    </AppText>
                  )}
                </View>
                {state.state === 'no' && why === key && (
                  <AppText variant="small" tone="body">
                    {whyWords(state.why, t)}
                  </AppText>
                )}
              </View>
            );
          })}
        <AppText variant="small" tone="muted">
          {t('plan.add.note')}
        </AppText>
      </View>
    </Sheet>
  );
}

/** "Not enough time" (canvas board 10): why the change cannot be made; nothing was changed (Q296). */
export function NotFitSheet({ why, dayIndex, onClose }: { why: Why | null; dayIndex: number; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const time = why && ['late', 'walk_limit', 'no_path', 'closed', 'open_end'].includes(why.kind);
  return (
    <Sheet
      visible={why !== null}
      title={time ? t('plan.notFit.title', { day: dayLabel(dayIndex, t) }) : t('plan.notFit.cant')}
      onClose={onClose}
      footer={<Button label={t('plan.notFit.keep')} onPress={onClose} />}
    >
      <View style={styles.list}>
        <View style={[styles.round, { backgroundColor: colors.bg }]}>
          <Clock color={colors.highlight} size={26} strokeWidth={2} />
        </View>
        {why && <AppText tone="body">{whyWords(why, t)}</AppText>}
        <AppText variant="small" tone="muted">
          {t('plan.notFit.nothing')}
        </AppText>
      </View>
    </Sheet>
  );
}

/** Deleting a plan from this phone (it cannot be undone). */
export function DeleteSheet({
  visible,
  onClose,
  onDelete,
}: {
  visible: boolean;
  onClose: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      visible={visible}
      title={t('plan.delete.title')}
      onClose={onClose}
      footer={
        <View style={styles.list}>
          <Button kind="attention" label={t('plan.delete.do')} onPress={onDelete} />
          <Button kind="outline" label={t('plan.delete.keep')} onPress={onClose} />
        </View>
      }
    >
      <AppText tone="body">{t('plan.delete.text')}</AppText>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['4'],
    minHeight: touchTargetMin + space['3'],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.7 },
  waiting: { paddingVertical: space['8'], alignItems: 'center' },
  list: { gap: space['3'] },
  option: { gap: space['2'], padding: space['4'], borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  off: { borderStyle: 'dashed', borderWidth: 1 },
  tabs: { flexDirection: 'row', gap: space['2'] },
  tab: {
    minHeight: touchTargetMin,
    justifyContent: 'center',
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  addRow: { gap: space['2'], paddingVertical: space['3'], borderBottomWidth: StyleSheet.hairlineWidth },
  addTop: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  addText: { flex: 1, gap: space['1'] / 2, minWidth: 0 },
  small: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['1'],
    minHeight: touchTargetMin,
    paddingHorizontal: space['3'],
    borderRadius: radius.full,
    borderWidth: 1,
  },
  inPlan: { maxWidth: space['24'] + space['6'], textAlign: 'right' },
  round: {
    width: space['12'] + space['2'],
    height: space['12'] + space['2'],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
