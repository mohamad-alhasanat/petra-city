// A plan (Stage G1; the G canvas boards 5–11, approved 2026-12-11): the map with numbered stops in each day's colour,
// the day tabs, the budget, every stop with its time and the walk to it, and the changes: Swap, Move, Remove, Add, Make
// it fit my budget. Each change is made only where the day still keeps every time; one that does not is never saved
// and the app says why (Q296). "Check times and prices" asks our API once for the whole plan (no account, Q280).
// Booking the plan comes in G2; weather and Ask in G3.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Maximize2, SlidersHorizontal, Ticket, WifiOff, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, Modal, Pressable, StyleSheet, View } from 'react-native';
import {
  addItem,
  applyCheck,
  bookedItems,
  checkRequestOf,
  dayRoom,
  droppable,
  fitBudget,
  planTotal,
  radius,
  removeItem,
  space,
  touchTargetMin,
} from '@petra-city/shared';
import type { DayRoom, Edited, Plan, PlanCheckView, PlanItem, PlanRef, Position, Why } from '@petra-city/shared';
import { AccountApiError, call } from '../../src/account/api';
import { useContent } from '../../src/content/ContentProvider';
import { formatDistance } from '../../src/content/text';
import { deleteTrip, saveTrip } from '../../src/content/db';
import { PlanMap } from '../../src/map';
import type { PlanMapLeg, PlanMapStop } from '../../src/map';
import { useTheme } from '../../src/theme';
import { useEditInput, usePlanner, useWalker } from '../../src/trip/data';
import type { Walker } from '../../src/trip/data';
import {
  BaseRow,
  BudgetCard,
  CompactRow,
  DayTabs,
  LegRow,
  StopCard,
  isBase,
  numbersOf,
  recordOf,
  useDayColors,
} from '../../src/trip/PlanParts';
import type { DayColor } from '../../src/trip/PlanParts';
import { AddSheet, DeleteSheet, MoveSheet, NotFitSheet, StopMenu, SwapSheet } from '../../src/trip/PlanSheets';
import { useTrip } from '../../src/trip/store';
import { dayLabel, guestsWords, jod, planLine, planName, shortDayWords } from '../../src/trip/words';
import { AppText, Button, Notice, Screen, layout } from '../../src/ui';
import { longDay } from '../../src/ui/calendar';
import { TextLink } from '../../src/ui/detail';
import { RECORD_PATH } from '../../src/ui/lists';

/** The numbered stops and the walks of the days shown, for the map. */
function mapOf(
  plan: Plan,
  walker: Walker,
  only: number | null,
  color: (index: number) => DayColor,
): { stops: PlanMapStop[]; legs: PlanMapLeg[] } {
  const stops: PlanMapStop[] = [];
  const legs: PlanMapLeg[] = [];
  const bases = new Set<string>();
  plan.days.forEach((day, index) => {
    if (only !== null && only !== index) return;
    const c = color(index);
    const numbers = numbersOf(day);
    let here: Position | null = null;
    for (const item of day.items) {
      if (item.at && here && item.leg && item.leg.length_m > 0) {
        for (const piece of walker.path(here, item.at)) {
          legs.push({ line: piece.line, color: c.fill, unchecked: piece.unchecked });
        }
      }
      if (item.at) {
        const n = numbers.get(item.id);
        const key = `${index}:${item.at[0]},${item.at[1]}`;
        if (n !== undefined) stops.push({ id: item.id, n: String(n), at: item.at, color: c.fill, onColor: c.on });
        else if (!bases.has(key)) {
          bases.add(key);
          stops.push({ id: item.id, n: '', at: item.at, color: c.fill, onColor: c.on });
        }
      }
      here = item.end_at ?? item.at ?? here;
    }
  });
  return { stops, legs };
}

type CheckState = 'idle' | 'checking' | 'offline' | 'error';

export default function PlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { db } = useContent();
  const { trip, setTrip } = useTrip(id);
  const source = usePlanner();
  const plan = trip?.plan ?? null;
  const walker = useWalker(source, plan?.choices.stroller ?? false);
  const input = useEditInput(source, walker);
  const dayColor = useDayColors();
  const [dayIndex, setDayIndex] = useState<number | null>(null);
  const [menuFor, setMenuFor] = useState<PlanItem | null>(null);
  const [swapFor, setSwapFor] = useState<PlanItem | null>(null);
  const [moveFor, setMoveFor] = useState<PlanItem | null>(null);
  const [adding, setAdding] = useState(false);
  const [notFit, setNotFit] = useState<{ readonly why: Why; readonly day: number } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [fullMap, setFullMap] = useState(false);
  const [check, setCheck] = useState<CheckState>('idle');
  const [fitting, setFitting] = useState(false);
  const [fitNeeds, setFitNeeds] = useState<number | null>(null);

  const map = useMemo(
    () => (plan && walker ? mapOf(plan, walker, dayIndex, dayColor) : null),
    [plan, walker, dayIndex, dayColor],
  );
  // The day shown with fewer stops than its pace: is there time for one more that matches the interests, and if not,
  // why (the card under the day says so only when nothing fits).
  const room = useMemo((): DayRoom | null => {
    const day = plan && dayIndex !== null ? plan.days[dayIndex] : undefined;
    if (!plan || !input || !day) return null;
    const stops = day.items.filter((i) => i.kind === 'stop').length;
    if (stops >= input.data.settings.paces[plan.choices.pace].stops) return null;
    return dayRoom(plan, input, day.date);
  }, [plan, input, dayIndex]);

  if (trip === undefined || source === undefined) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('plan.yourPlan') }} />
        <View style={styles.center}>
          <ActivityIndicator color={colors.highlight} />
        </View>
      </Screen>
    );
  }
  if (trip === null || !plan) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('plan.yourPlan') }} />
        <View style={styles.center}>
          <AppText variant="title" tone="text" style={styles.centerText}>
            {t('plan.missing.title')}
          </AppText>
          <AppText tone="muted" style={styles.centerText}>
            {t('plan.missing.text')}
          </AppText>
        </View>
        <Button label={t('plan.missing.back')} onPress={() => router.back()} />
      </Screen>
    );
  }
  if (source === null || !input || !walker) {
    return (
      <Screen>
        <Stack.Screen options={{ title: planName(plan, t) }} />
        <View style={styles.center}>
          <AppText variant="title" tone="text" style={styles.centerText}>
            {t('plan.noGuide.title')}
          </AppText>
          <AppText tone="muted" style={styles.centerText}>
            {t('plan.noGuide.text')}
          </AppText>
        </View>
      </Screen>
    );
  }

  const data = source.data;
  const ticketUrl = data.settings.ticket_url;
  const interests = new Map(data.interests.map((i) => [i.value, i.label]));
  const stayName = plan.days.flatMap((d) => d.items).find((i) => i.kind === 'check_in')?.name ?? null;
  const dayOf = (item: PlanItem): number => plan.days.findIndex((d) => d.items.some((i) => i.id === item.id));
  const total = planTotal(plan);
  const booked = bookedItems(plan);
  const asked = checkRequestOf(plan, data);
  const budget = plan.choices.budget_fils;

  const keep = async (next: Plan) => {
    if (!db) return;
    await saveTrip(db, id, next);
    setTrip({ ...trip, plan: next, updated_at: new Date().toISOString() });
  };
  const apply = (edited: Edited, day: number) => {
    if (edited.ok) void keep(edited.plan);
    else setNotFit({ why: edited.why, day });
  };
  const remove = (item: PlanItem) => apply(removeItem(plan, input, item.id), dayOf(item));
  const add = (ref: PlanRef) => {
    const day = dayIndex ?? 0;
    const date = plan.days[day]?.date;
    setAdding(false);
    if (date) apply(addItem(plan, input, date, ref), day);
  };
  const runCheck = async () => {
    if (!asked) return;
    setCheck('checking');
    try {
      const view = await call<PlanCheckView>('/plans/check', { method: 'POST', body: asked.request });
      await keep(applyCheck(plan, { data, walk: walker.walk }, asked.ids, view));
      setCheck('idle');
    } catch (e) {
      setCheck(e instanceof AccountApiError && e.code === 'network' ? 'offline' : 'error');
    }
  };
  const fit = () => {
    setFitting(true);
    // Drawn first, then worked out: it tries the cheaper ones on the paths.
    setTimeout(() => {
      const fitted = fitBudget(plan, input);
      void keep(fitted.plan);
      setFitNeeds(fitted.needs_fils);
      setFitting(false);
    }, 30);
  };
  const changeChoices = (step?: string) =>
    router.push({ pathname: '/plan/new', params: step ? { from: id, step } : { from: id } });

  const menuItem = menuFor;
  const menuRef = menuItem?.ref ?? null;
  const days = dayIndex === null ? plan.days.map((_, i) => i) : [dayIndex];
  const checkedAt = plan.checked_at
    ? new Date(plan.checked_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : null;

  const mapView =
    PlanMap && map ? (
      <View>
        <PlanMap stops={map.stops} legs={map.legs} label={t('plan.mapLabel', { name: planName(plan, t) })} />
        <Pressable
          onPress={() => setFullMap(true)}
          accessibilityRole="button"
          accessibilityLabel={t('plan.fullMap')}
          style={({ pressed }) => [
            styles.mapButton,
            { backgroundColor: colors.bg, borderColor: colors.border },
            pressed && styles.pressed,
          ]}
        >
          <Maximize2 color={colors.highlight} size={20} strokeWidth={2} />
        </Pressable>
      </View>
    ) : null;

  // The total on its own line and the button the screen's width, as when booking: its words never break in two.
  const footer =
    asked !== null ? (
      <View style={styles.footer}>
        <View style={styles.sum}>
          <AppText variant="title" tone="text">
            {jod(total, t)}
          </AppText>
          <AppText variant="small" tone="muted" style={styles.shrink}>
            {`${t('plan.bookings', { count: booked.length })} · ${guestsWords(plan.choices, t)}`}
          </AppText>
        </View>
        <Button
          label={check === 'checking' ? t('plan.check.checking') : t('plan.check.do')}
          onPress={() => void runCheck()}
          disabled={check === 'checking'}
        />
      </View>
    ) : undefined;

  return (
    <Screen hero={mapView} footer={footer}>
      <Stack.Screen
        options={{
          title: planName(plan, t),
          headerRight: () => (
            <Pressable
              onPress={() => changeChoices()}
              accessibilityRole="button"
              accessibilityLabel={t('plan.changeChoices')}
              hitSlop={space['2']}
              style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
            >
              <SlidersHorizontal color={colors.highlight} size={22} strokeWidth={2} />
            </Pressable>
          ),
        }}
      />
      <View style={styles.topLine}>
        <AppText variant="small" tone="muted">
          {`${planLine(plan, t)} · ${t('plan.draft')}`}
        </AppText>
      </View>
      <DayTabs days={plan.days} selected={dayIndex} onSelect={setDayIndex} bleed />

      <View style={layout.gap}>
        {budget !== null && (
          <BudgetCard
            budget={budget}
            total={total}
            fitting={fitting}
            onFit={fit}
            onChange={() => changeChoices('budget')}
          />
        )}
        {fitNeeds !== null && budget !== null && fitNeeds > budget && (
          <Notice kind="attention">
            <AppText tone="onAttention">{t('plan.budget.stillOver', { price: jod(fitNeeds, t) })}</AppText>
          </Notice>
        )}
        {check === 'offline' && (
          <View style={[styles.banner, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <WifiOff color={colors.highlight} size={20} strokeWidth={2} />
            <AppText variant="small" tone="body" style={styles.bannerText}>
              {t('plan.check.offline')}
            </AppText>
          </View>
        )}
        {check === 'error' && (
          <Notice kind="attention">
            <AppText tone="onAttention">{t('plan.check.error')}</AppText>
          </Notice>
        )}
        {asked !== null && check !== 'offline' && (
          <AppText variant="small" tone="muted">
            {checkedAt ? t('plan.check.at', { time: checkedAt }) : t('plan.check.notYet')}
          </AppText>
        )}
        {plan.issues.map((issue, i) => (
          <Notice key={i} kind="attention">
            <AppText tone="onAttention">
              {issue.kind === 'no_meal'
                ? t(issue.why ? `plan.issue.no_meal_${issue.why}` : 'plan.issue.no_meal', {
                    meal: t(`plan.meal.${issue.meal}`).toLowerCase(),
                    date: longDay(issue.date),
                  })
                : issue.kind === 'own'
                  ? t('plan.issue.own', { name: issue.name, code: issue.code })
                  : issue.kind === 'walks'
                    ? t('plan.issue.walks', { date: longDay(issue.date) })
                    : issue.kind === 'no_transfer'
                      ? t(`plan.issue.no_transfer_${issue.end}`)
                      : issue.kind === 'budget'
                        ? t('plan.issue.budget', { price: jod(issue.needs_fils, t) })
                        : t('plan.issue.no_stay')}
            </AppText>
          </Notice>
        ))}

        {days.map((index) => {
          const day = plan.days[index];
          if (!day) return null;
          const color = dayColor(index);
          const numbers = numbersOf(day);
          if (dayIndex === null) {
            return (
              <View key={day.date} style={styles.section}>
                <AppText variant="eyebrow" tone="highlight">
                  {`${dayLabel(index, t)} · ${longDay(day.date)}`}
                </AppText>
                {day.items
                  .filter((item) => !(item.kind === 'start' || item.kind === 'back'))
                  .map((item) => (
                    <CompactRow
                      key={item.id}
                      item={item}
                      n={numbers.get(item.id) ?? null}
                      color={color}
                      stayName={stayName}
                      record={recordOf(data, item)}
                      onPress={() => setDayIndex(index)}
                    />
                  ))}
              </View>
            );
          }
          const lastStop = [...day.items].reverse().find((i) => !isBase(i));
          const stops = day.items.filter((i) => i.kind === 'stop').length;
          const last = index === plan.days.length - 1;
          const short =
            room && room.state !== 'room'
              ? shortDayWords(room, last ? plan.choices.leave.time : null, plan.choices.stay, t)
              : null;
          return (
            <View key={day.date} style={styles.dayList}>
              <AppText variant="small" tone="muted">
                {t('plan.dayLine', { walk: formatDistance(day.walk_m), count: stops })}
              </AppText>
              {day.items.flatMap((item) => {
                const out = item.leg ? [<LegRow key={`${item.id}:leg`} leg={item.leg} />] : [];
                if (isBase(item)) return [...out, <BaseRow key={item.id} item={item} stayName={stayName} />];
                const canDrop = droppable(item);
                return [
                  ...out,
                  <StopCard
                    key={item.id}
                    item={item}
                    n={numbers.get(item.id) ?? null}
                    color={color}
                    record={recordOf(data, item)}
                    interests={interests}
                    last={item === lastStop}
                    onMenu={item.ref || canDrop ? () => setMenuFor(item) : null}
                    onSwap={canDrop ? () => setSwapFor(item) : null}
                    onRemove={canDrop ? () => remove(item) : null}
                  />,
                ];
              })}
              {short && (
                <View style={[styles.dashedCard, { borderColor: colors.textMuted }]}>
                  <AppText variant="strong" tone="text">
                    {short.title}
                  </AppText>
                  <AppText variant="small" tone="body">
                    {short.text}
                  </AppText>
                  {short.action && (
                    <Button
                      kind="outline"
                      label={short.action.label}
                      onPress={() => short.action && changeChoices(short.action.step)}
                    />
                  )}
                </View>
              )}
              <Button
                kind="outline"
                label={t('plan.add.button', { day: dayLabel(index, t) })}
                onPress={() => setAdding(true)}
              />
              <AppText variant="small" tone="muted">
                {t('plan.timesNote')}
              </AppText>
            </View>
          );
        })}

        {plan.left_out.length > 0 && (
          <View style={[styles.dashedCard, { borderColor: colors.textMuted }]}>
            <AppText variant="strong" tone="text">
              {t('plan.leftOut.title', {
                names: plan.left_out.map((l) => l.name).join(', '),
                count: plan.left_out.length,
              })}
            </AppText>
            <AppText variant="small" tone="body">
              {t('plan.leftOut.text')}
            </AppText>
            <Button kind="outline" label={t('plan.leftOut.hours')} onPress={() => changeChoices('pace')} />
          </View>
        )}

        <View style={[styles.banner, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ticket color={colors.highlight} size={20} strokeWidth={2} />
          <View style={styles.bannerText}>
            <AppText variant="small" tone="body">
              {t('plan.ticket')}
            </AppText>
            {/* The official site from Settings → Trip planner (Q302); Petra City never sells the ticket on its own. */}
            {ticketUrl !== null && (
              <TextLink label={t('plan.ticketOpen')} onPress={() => void Linking.openURL(ticketUrl)} />
            )}
          </View>
        </View>

        <View style={layout.section}>
          <Button kind="outline" label={t('plan.delete.button')} onPress={() => setDeleting(true)} />
        </View>
      </View>

      <StopMenu
        item={menuItem}
        onClose={() => setMenuFor(null)}
        onOpen={
          menuRef
            ? () => {
                setMenuFor(null);
                router.push({ pathname: RECORD_PATH[menuRef.type], params: { id: menuRef.id } });
              }
            : null
        }
        onGo={
          menuRef && menuItem?.at
            ? () => {
                setMenuFor(null);
                router.push({ pathname: '/go', params: { kind: menuRef.type, id: menuRef.id } });
              }
            : null
        }
        onSwap={
          menuItem && droppable(menuItem)
            ? () => {
                setMenuFor(null);
                setSwapFor(menuItem);
              }
            : null
        }
        onMove={
          menuItem && !menuItem.fixed && (menuItem.kind === 'stop' || menuItem.kind === 'event') && plan.days.length > 1
            ? () => {
                setMenuFor(null);
                setMoveFor(menuItem);
              }
            : null
        }
        onRemove={
          menuItem && droppable(menuItem)
            ? () => {
                setMenuFor(null);
                remove(menuItem);
              }
            : null
        }
      />
      <SwapSheet
        plan={plan}
        input={input}
        item={swapFor}
        dayIndex={swapFor ? dayOf(swapFor) : 0}
        onClose={() => setSwapFor(null)}
        onSwap={(next) => {
          setSwapFor(null);
          void keep(next);
        }}
      />
      <MoveSheet
        plan={plan}
        input={input}
        item={moveFor}
        dayIndex={moveFor ? dayOf(moveFor) : 0}
        onClose={() => setMoveFor(null)}
        onMove={(next) => {
          setMoveFor(null);
          void keep(next);
        }}
      />
      <AddSheet
        plan={plan}
        input={input}
        dayIndex={dayIndex ?? 0}
        visible={adding}
        onClose={() => setAdding(false)}
        onAdd={add}
      />
      <NotFitSheet why={notFit?.why ?? null} dayIndex={notFit?.day ?? 0} onClose={() => setNotFit(null)} />
      <DeleteSheet
        visible={deleting}
        onClose={() => setDeleting(false)}
        onDelete={() => {
          setDeleting(false);
          if (db) void deleteTrip(db, id).then(() => router.back());
        }}
      />
      {PlanMap && map && (
        <Modal visible={fullMap} animationType="slide" onRequestClose={() => setFullMap(false)}>
          <View style={[styles.full, { backgroundColor: colors.bg }]}>
            <PlanMap stops={map.stops} legs={map.legs} label={planName(plan, t)} full />
            <View style={styles.fullTop}>
              <DayTabs days={plan.days} selected={dayIndex} onSelect={setDayIndex} />
            </View>
            <Pressable
              onPress={() => setFullMap(false)}
              accessibilityRole="button"
              accessibilityLabel={t('plan.closeMap')}
              style={({ pressed }) => [
                styles.close,
                { backgroundColor: colors.bg, borderColor: colors.border },
                pressed && styles.pressed,
              ]}
            >
              <X color={colors.text} size={22} strokeWidth={2} />
            </Pressable>
          </View>
        </Modal>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: space['3'], paddingVertical: space['10'] },
  // The screen's width, centred: sized to its own words, Android can draw a title wider than it measured and cut it.
  centerText: { textAlign: 'center', alignSelf: 'stretch' },
  pressed: { opacity: 0.7 },
  headerButton: { width: touchTargetMin, height: touchTargetMin, alignItems: 'center', justifyContent: 'center' },
  mapButton: {
    position: 'absolute',
    top: space['3'],
    end: space['3'],
    width: touchTargetMin,
    height: touchTargetMin,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The page's body starts over the map's lower edge (Screen's hero): this keeps the line below it.
  topLine: { paddingTop: space['6'] + space['3'] },
  section: { gap: 0 },
  dayList: { gap: space['2'] },
  banner: {
    flexDirection: 'row',
    gap: space['3'],
    alignItems: 'flex-start',
    padding: space['4'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bannerText: { flex: 1 },
  dashedCard: { gap: space['2'], padding: space['4'], borderRadius: radius.lg, borderWidth: 1, borderStyle: 'dashed' },
  footer: { gap: space['2'] },
  sum: { flexDirection: 'row', alignItems: 'baseline', gap: space['3'] },
  shrink: { flexShrink: 1 },
  full: { flex: 1 },
  fullTop: { position: 'absolute', top: space['10'], start: 0, end: 0 },
  close: {
    position: 'absolute',
    top: space['10'] + space['16'],
    end: space['4'],
    width: touchTargetMin,
    height: touchTargetMin,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
