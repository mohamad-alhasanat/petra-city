// Plan my trip (Stage G1; the G canvas boards 3 and 4, approved 2026-12-11): six steps (When, Who is coming, Interests,
// Pace and hours, Stay with arriving and leaving, Budget in JOD), then the plan is made on this phone, offline, with our
// own rules (Q279): only published records, the visitor's own bookings kept at their times (Q297), never an overlap
// (Q290–Q301). Anyone can plan (Q280); the plan stays on this phone (Q285). "Change choices" on a plan opens these
// steps with its choices and makes it again.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Keyboard, StyleSheet, View } from 'react-native';
import {
  BOOKING_DAYS_AHEAD,
  MAX_CHILD_AGE,
  MAX_GUESTS,
  MAX_PLAN_DAYS,
  PACES,
  TripChoicesSchema,
  addDays,
  firstChoices,
  formatJod,
  makePlan,
  petraDate,
  space,
} from '@petra-city/shared';
import type { Plan, StayChoice, TripChoices } from '@petra-city/shared';
import { MonthButton } from '../../src/bookings/bookParts';
import { savedBookings, useAccountId } from '../../src/bookings/store';
import { useContent, useQuery } from '../../src/content/ContentProvider';
import { getTrip, saveTrip } from '../../src/content/db';
import { usePlanner, walkerOf } from '../../src/trip/data';
import { ownBookingsFor } from '../../src/trip/own';
import { Counter, TimeBox } from '../../src/trip/parts';
import { datesWords, jod, partyWords } from '../../src/trip/words';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Screen, layout } from '../../src/ui';
import { addMonths, monthName, monthOf, shortDate } from '../../src/ui/calendar';
import { MonthGrid } from '../../src/ui/days';
import { ChoiceList, MultiChoiceList, Problem, SwitchField, TextField } from '../../src/ui/form';
import { StepHeader } from '../../src/ui/steps';

const STEPS = ['when', 'who', 'interests', 'pace', 'stay', 'budget'] as const;
type StepName = (typeof STEPS)[number];

/** Which step asks each choice: a problem found later opens its step. */
const STEP_OF: Readonly<Record<string, StepName>> = {
  start: 'when',
  days: 'when',
  adults: 'who',
  children: 'who',
  interests: 'interests',
  pace: 'pace',
  day_start: 'pace',
  day_end: 'pace',
  wheelchair: 'pace',
  stroller: 'pace',
  stay: 'stay',
  arrive: 'stay',
  leave: 'stay',
  budget_fils: 'budget',
};

type Problems = Readonly<Record<string, string>>;

/** The choices' problems, by field ("arrive.time"), as message codes. */
function problemsOf(choices: TripChoices): Problems {
  const parsed = TripChoicesSchema.safeParse(choices);
  if (parsed.success) return {};
  const out: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.join('.');
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

const stepOfProblem = (key: string): StepName => STEP_OF[key.split('.')[0] ?? ''] ?? 'when';

type Made =
  | { readonly state: 'making' }
  | { readonly state: 'nothing' }
  | { readonly state: 'over'; readonly plan: Plan; readonly needs: number }
  | null;

/** A new plan's id on this phone. */
const newTripId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** A plan with no stop, meal, event or stay: nothing fit the choices. */
const isEmpty = (plan: Plan): boolean =>
  plan.days.every((d) => d.items.every((i) => !['stop', 'meal', 'event', 'check_in', 'own'].includes(i.kind)));

export default function NewPlan() {
  const { t } = useTranslation();
  const router = useRouter();
  const { db } = useContent();
  const params = useLocalSearchParams<{ from?: string; step?: string }>();
  const source = usePlanner();
  const accountId = useAccountId();
  const editing = useQuery(
    (database) => (params.from ? getTrip(database, params.from) : Promise.resolve(null)),
    [params.from],
  );
  const today = petraDate(new Date());
  const last = addDays(today, BOOKING_DAYS_AHEAD);
  const [choices, setChoices] = useState<TripChoices | null>(null);
  const [step, setStep] = useState(0);
  const [month, setMonth] = useState(monthOf(today));
  const [shown, setShown] = useState<Problems>({});
  const [made, setMade] = useState<Made>(null);
  const [budgetText, setBudgetText] = useState('');
  /** No budget (Q286: the budget is optional); a new plan asks for one first. */
  const [noBudget, setNoBudget] = useState(false);
  /** Time boxes on the step whose words are not a time: Continue waits until they are. */
  const [wrongTimes, setWrongTimes] = useState<ReadonlySet<string>>(new Set());
  const wrongTime = (key: string) => (wrong: boolean) =>
    setWrongTimes((before) => {
      if (before.has(key) === wrong) return before;
      const after = new Set(before);
      if (wrong) after.add(key);
      else after.delete(key);
      return after;
    });

  // The first choices: the plan's being changed, or the starting ones (Petra City's day hours, Q294).
  useEffect(() => {
    if (choices || !source) return;
    if (params.from && editing === undefined) return;
    const start = editing?.plan.choices ?? firstChoices(today, source.data.settings);
    // A plan's first day already gone: from today.
    const fresh = start.start < today ? { ...start, start: today } : start;
    setChoices(fresh);
    setMonth(monthOf(fresh.start));
    setBudgetText(fresh.budget_fils === null ? '' : formatJod(fresh.budget_fils));
    setNoBudget(editing ? fresh.budget_fils === null : false);
    const asked = STEPS.indexOf(params.step as StepName);
    if (asked >= 0) setStep(asked);
  }, [source, editing, choices, params.from, params.step, today]);

  if (source === null) return <NoGuide />;
  if (!source || !choices) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('plan.title') }} />
        <ActivityIndicator />
      </Screen>
    );
  }

  const name = STEPS[step] as StepName;
  const set = (change: Partial<TripChoices>) => {
    setChoices({ ...choices, ...change });
    setShown({});
  };
  const problems = problemsOf(choices);
  const here = (key: string) =>
    shown[key] ? t(`plan.problems.${shown[key]}`, { defaultValue: t('plan.problems.check') }) : null;

  const next = () => {
    // A time typed wrong stays on its step, its words under it; the keyboard closes so they show.
    if (wrongTimes.size > 0) {
      Keyboard.dismiss();
      return;
    }
    const mine: Record<string, string> = Object.fromEntries(
      Object.entries(problems).filter(([key]) => stepOfProblem(key) === name),
    );
    if (name === 'budget' && !noBudget && choices.budget_fils === null) mine.budget_fils = 'budget_needed';
    if (Object.keys(mine).length > 0) {
      setShown(mine);
      return;
    }
    if (step < STEPS.length - 1) {
      setStep(step + 1);
      setShown({});
      return;
    }
    const first = Object.keys(problems)[0];
    if (first) {
      setStep(STEPS.indexOf(stepOfProblem(first)));
      setShown(problems);
      return;
    }
    make(choices);
  };

  const make = (asked: TripChoices) => {
    setMade({ state: 'making' });
    // Drawn first, then made: the phone shows "Making your plan…" while it works.
    setTimeout(() => {
      const walker = walkerOf(source, asked.stroller ? 'stroller' : 'shortest');
      const own = ownBookingsFor(accountId ? savedBookings(accountId) : null, source.data, asked);
      const plan = makePlan({ data: source.data, choices: asked, walk: walker.walk, now: new Date(), own });
      if (isEmpty(plan)) {
        setMade({ state: 'nothing' });
        return;
      }
      const budget = plan.issues.find((i) => i.kind === 'budget');
      if (budget && budget.kind === 'budget') {
        setMade({ state: 'over', plan, needs: budget.needs_fils });
        return;
      }
      void keep(plan);
    }, 50);
  };

  const keep = async (plan: Plan) => {
    if (!db) return;
    const id = params.from ?? newTripId();
    await saveTrip(db, id, plan);
    if (params.from) router.back();
    else router.replace({ pathname: '/plan/[id]', params: { id } });
  };

  if (made?.state === 'making') return <Making />;
  if (made?.state === 'nothing') {
    return (
      <Outcome
        title={t('plan.nothing.title')}
        text={t('plan.nothing.text', { dates: datesWords(choices), party: partyWords(choices, t) })}
        note={t('plan.nothing.note')}
        actions={
          <Button
            label={t('plan.changeChoices')}
            onPress={() => {
              setMade(null);
              setStep(0);
            }}
          />
        }
      />
    );
  }
  if (made?.state === 'over') {
    return (
      <Outcome
        title={t('plan.over.title', { price: jod(made.needs, t) })}
        text={t('plan.over.text', { budget: jod(choices.budget_fils ?? 0, t), price: jod(made.needs, t) })}
        actions={
          <View style={layout.gap}>
            <Button
              label={t('plan.over.changeBudget')}
              onPress={() => {
                setMade(null);
                setStep(STEPS.indexOf('budget'));
              }}
            />
            <Button
              kind="outline"
              label={t('plan.changeChoices')}
              onPress={() => {
                setMade(null);
                setStep(0);
              }}
            />
            <Button kind="outline" label={t('plan.over.anyway')} onPress={() => void keep(made.plan)} />
          </View>
        }
      />
    );
  }

  const footer = (
    <View style={styles.footer}>
      {step > 0 ? (
        <View style={styles.back}>
          <Button
            kind="outline"
            label={t('plan.back')}
            onPress={() => {
              setStep(step - 1);
              setShown({});
            }}
          />
        </View>
      ) : null}
      <View style={styles.continue}>
        <Button label={step === STEPS.length - 1 ? t('plan.make') : t('plan.continue')} onPress={next} />
      </View>
    </View>
  );

  const settings = source.data.settings;
  const days = choices.days;
  const stayOptions: { value: StayChoice; label: string; hint?: string }[] = [
    ...(days > 1 ? [{ value: 'find' as const, label: t('plan.stay.find'), hint: t('plan.stay.findHint') }] : []),
    { value: 'own', label: t('plan.stay.own') },
    { value: 'day_visit', label: days > 1 ? t('plan.stay.dayVisits') : t('plan.stay.dayVisit') },
  ];
  const firstDay = shortDate(choices.start);
  const lastDay = shortDate(addDays(choices.start, days - 1));

  return (
    // A new step opens at its top (the screen is made anew for it).
    <Screen key={name} footer={footer}>
      <Stack.Screen options={{ title: t('plan.title') }} />
      <StepHeader step={step + 1} total={STEPS.length} name={t(`plan.steps.${name}`)} />
      <AppText variant="display" tone="text" style={styles.intro}>
        {t(`plan.intro.${name}`)}
      </AppText>

      {name === 'when' && (
        <View style={layout.gap}>
          <AppText variant="strong" tone="text">
            {t('plan.when.first')}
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
            marks={{}}
            selected={choices.start}
            onSelect={(day) => set({ start: day })}
            range={days > 1 ? { from: choices.start, to: addDays(choices.start, days - 1) } : null}
          />
          <Problem text={here('start')} />
          <Counter
            label={t('plan.when.days')}
            hint={t('plan.when.daysHint', { max: MAX_PLAN_DAYS })}
            value={days}
            min={1}
            max={MAX_PLAN_DAYS}
            onChange={(n) => set({ days: n, stay: n === 1 && choices.stay === 'find' ? 'day_visit' : choices.stay })}
          />
          <AppText variant="small" tone="muted">
            {t('plan.when.line', { dates: datesWords(choices) })}
          </AppText>
        </View>
      )}

      {name === 'who' && (
        <View style={layout.gap}>
          <Counter
            label={t('plan.who.adults')}
            value={choices.adults}
            min={1}
            max={MAX_GUESTS - choices.children.length}
            onChange={(n) => set({ adults: n })}
          />
          <Counter
            label={t('plan.who.children')}
            hint={t('plan.who.childrenHint')}
            value={choices.children.length}
            min={0}
            max={MAX_GUESTS - choices.adults}
            onChange={(n) =>
              set({
                children:
                  n > choices.children.length
                    ? [...choices.children, ...Array.from({ length: n - choices.children.length }, () => 8)]
                    : choices.children.slice(0, n),
              })
            }
          />
          {choices.children.map((age, i) => (
            <Counter
              key={i}
              label={t('plan.who.age', { n: i + 1 })}
              value={age}
              min={0}
              max={MAX_CHILD_AGE}
              unit={(v) => t('plan.who.yearsWord', { count: v })}
              onChange={(v) => set({ children: choices.children.map((a, j) => (j === i ? v : a)) })}
            />
          ))}
          <Problem text={here('children') ?? here('adults')} />
          <AppText variant="small" tone="muted">
            {t('plan.who.note')}
          </AppText>
        </View>
      )}

      {name === 'interests' && (
        <View style={layout.gap}>
          <AppText tone="muted">{t('plan.interests.lede')}</AppText>
          <MultiChoiceList
            label={t('plan.steps.interests')}
            options={source.data.interests.map((i) => ({ value: i.value, label: i.label }))}
            values={choices.interests}
            onChange={(values) => set({ interests: values })}
            empty={t('plan.interests.none')}
            error={here('interests')}
          />
          <AppText variant="small" tone="muted">
            {t('plan.interests.note')}
          </AppText>
        </View>
      )}

      {name === 'pace' && (
        <View style={layout.gap}>
          <ChoiceList
            label={t('plan.pace.label')}
            options={PACES.map((pace) => ({
              value: pace,
              label: t(`plan.pace.${pace}`),
              hint: t('plan.pace.hint', { stops: settings.paces[pace].stops, km: settings.paces[pace].km }),
            }))}
            value={choices.pace}
            onChange={(pace) => set({ pace })}
            error={here('pace')}
          />
          <AppText variant="small" tone="muted">
            {t('plan.pace.note')}
          </AppText>
          <AppText variant="title" tone="text" style={layout.section}>
            {t('plan.pace.yourDay')}
          </AppText>
          <View style={styles.pair}>
            <TimeBox
              label={t('plan.pace.start')}
              value={choices.day_start}
              onChange={(v) => v && set({ day_start: v })}
              error={here('day_start')}
              required
              onWrong={wrongTime('day_start')}
            />
            <TimeBox
              label={t('plan.pace.finish')}
              value={choices.day_end}
              onChange={(v) => v && set({ day_end: v })}
              error={here('day_end')}
              required
              onWrong={wrongTime('day_end')}
            />
          </View>
          <AppText variant="small" tone="muted">
            {t('plan.pace.dayNote')}
          </AppText>
          <AppText variant="title" tone="text" style={layout.section}>
            {t('plan.pace.needs')}
          </AppText>
          <SwitchField
            label={t('plan.pace.wheelchair')}
            hint={t('plan.pace.wheelchairHint')}
            value={choices.wheelchair}
            onChange={(on) => set({ wheelchair: on })}
          />
          <SwitchField
            label={t('plan.pace.stroller')}
            hint={t('plan.pace.strollerHint')}
            value={choices.stroller}
            onChange={(on) => set({ stroller: on })}
          />
        </View>
      )}

      {name === 'stay' && (
        <View style={layout.gap}>
          <ChoiceList
            label={t('plan.stay.label')}
            options={stayOptions}
            value={choices.stay}
            onChange={(stay) => set({ stay })}
            error={here('stay')}
          />
          <AppText variant="title" tone="text" style={layout.section}>
            {t('plan.stay.arriving', { day: firstDay })}
          </AppText>
          <SwitchField
            label={t('plan.stay.transferIn')}
            hint={t('plan.stay.transferInHint')}
            value={choices.arrive.transfer}
            onChange={(on) => set({ arrive: { ...choices.arrive, transfer: on } })}
          />
          {choices.arrive.transfer ? (
            <>
              <TextField
                label={t('plan.stay.from')}
                hint={t('plan.stay.placeHint')}
                value={choices.arrive.place}
                maxLength={200}
                onChangeText={(place) => set({ arrive: { ...choices.arrive, place } })}
                error={here('arrive.place')}
              />
              <TimeBox
                label={t('plan.stay.pickup')}
                hint={t('plan.stay.pickupHint')}
                value={choices.arrive.time}
                onChange={(time) => set({ arrive: { ...choices.arrive, time } })}
                error={here('arrive.time')}
                onWrong={wrongTime('arrive')}
              />
            </>
          ) : (
            <EndTime
              label={t('plan.stay.arriveTime')}
              notSure={t('plan.stay.arriveNotSure', { day: firstDay })}
              value={choices.arrive.time}
              onChange={(time) => set({ arrive: { ...choices.arrive, time } })}
              error={here('arrive.time')}
              onWrong={wrongTime('arrive')}
            />
          )}
          <AppText variant="title" tone="text" style={layout.section}>
            {t('plan.stay.leaving', { day: lastDay })}
          </AppText>
          <SwitchField
            label={t('plan.stay.transferOut')}
            hint={t('plan.stay.transferOutHint')}
            value={choices.leave.transfer}
            onChange={(on) => set({ leave: { ...choices.leave, transfer: on } })}
          />
          {choices.leave.transfer ? (
            <>
              <TextField
                label={t('plan.stay.to')}
                hint={t('plan.stay.placeHint')}
                value={choices.leave.place}
                maxLength={200}
                onChangeText={(place) => set({ leave: { ...choices.leave, place } })}
                error={here('leave.place')}
              />
              <TimeBox
                label={t('plan.stay.pickup')}
                value={choices.leave.time}
                onChange={(time) => set({ leave: { ...choices.leave, time } })}
                error={here('leave.time')}
                onWrong={wrongTime('leave')}
              />
            </>
          ) : (
            <EndTime
              label={t('plan.stay.leaveTime')}
              hint={t('plan.stay.leaveHint')}
              notSure={t('plan.stay.leaveNotSure', { day: lastDay })}
              value={choices.leave.time}
              onChange={(time) => set({ leave: { ...choices.leave, time } })}
              error={here('leave.time')}
              onWrong={wrongTime('leave')}
            />
          )}
        </View>
      )}

      {name === 'budget' && (
        <View style={layout.gap}>
          {!noBudget && (
            <TextField
              label={t('plan.budget.label')}
              hint={t('plan.budget.hint')}
              value={budgetText}
              keyboardType="numeric"
              maxLength={7}
              onChangeText={(text) => {
                setBudgetText(text);
                const n = Number(text.replace(',', '.'));
                set({ budget_fils: text.trim() === '' || !Number.isFinite(n) ? null : Math.round(n * 1000) });
              }}
              error={here('budget_fils')}
            />
          )}
          <SwitchField
            label={t('plan.budget.none')}
            hint={t('plan.budget.noneHint')}
            value={noBudget}
            onChange={(on) => {
              setNoBudget(on);
              setShown({});
              if (on) {
                setBudgetText('');
                set({ budget_fils: null });
              }
            }}
          />
          <Card>
            <View style={layout.gap}>
              <AppText variant="strong" tone="text">
                {t('plan.budget.notCounted')}
              </AppText>
              <AppText variant="small" tone="muted">
                {t('plan.budget.restaurants')}
              </AppText>
              <AppText variant="small" tone="muted">
                {t('plan.budget.ticket')}
              </AppText>
              <AppText variant="small" tone="muted">
                {t('plan.budget.free')}
              </AppText>
            </View>
          </Card>
        </View>
      )}
    </Screen>
  );
}

/** When the visitor gets to (or leaves) Petra without a transfer, or "Not sure yet" (the day's usual hours). */
function EndTime({
  label,
  hint,
  notSure,
  value,
  onChange,
  error,
  onWrong,
}: {
  label: string;
  hint?: string;
  notSure: string;
  value: string | null;
  onChange: (value: string | null) => void;
  error: string | null;
  onWrong: (wrong: boolean) => void;
}) {
  const { t } = useTranslation();
  const [unsure, setUnsure] = useState(value === null);
  return (
    <>
      {!unsure && (
        <TimeBox label={label} hint={hint} value={value} onChange={onChange} error={error} onWrong={onWrong} />
      )}
      <SwitchField
        label={t('plan.stay.notSure')}
        hint={notSure}
        value={unsure}
        onChange={(on) => {
          setUnsure(on);
          if (on) onChange(null);
        }}
      />
    </>
  );
}

function Making() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Screen>
      <Stack.Screen options={{ title: t('plan.title') }} />
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.highlight} />
        <AppText variant="title" tone="text" style={styles.centerText}>
          {t('plan.making.title')}
        </AppText>
        <AppText tone="muted" style={styles.centerText}>
          {t('plan.making.text')}
        </AppText>
        <AppText variant="small" tone="muted" style={styles.centerText}>
          {t('plan.making.offline')}
        </AppText>
      </View>
    </Screen>
  );
}

function Outcome({ title, text, note, actions }: { title: string; text: string; note?: string; actions: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Screen>
      <Stack.Screen options={{ title: t('plan.title') }} />
      <View style={styles.center}>
        <AppText variant="title" tone="text" style={styles.centerText}>
          {title}
        </AppText>
        <AppText tone="muted" style={styles.centerText}>
          {text}
        </AppText>
        {note ? (
          <AppText variant="small" tone="muted" style={styles.centerText}>
            {note}
          </AppText>
        ) : null}
      </View>
      {actions}
    </Screen>
  );
}

function NoGuide() {
  const { t } = useTranslation();
  const { syncNow, syncing } = useContent();
  return (
    <Outcome
      title={t('plan.noGuide.title')}
      text={t('plan.noGuide.text')}
      actions={<Button label={t('plan.noGuide.retry')} onPress={() => void syncNow()} disabled={syncing} />}
    />
  );
}

const styles = StyleSheet.create({
  intro: { marginBottom: space['5'] },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pair: { flexDirection: 'row', gap: space['3'] },
  footer: { flexDirection: 'row', gap: space['3'] },
  back: { flex: 1 },
  continue: { flex: 2 },
  center: { alignItems: 'center', gap: space['3'], paddingVertical: space['10'] },
  // The screen's width, centred: sized to its own words, Android can draw a title wider than it measured and cut it.
  centerText: { textAlign: 'center', alignSelf: 'stretch' },
});
