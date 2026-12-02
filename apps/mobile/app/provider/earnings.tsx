// Provider Mode → Earnings (C4.1; Mohamad 2026-11-29, Q246–Q268; canvas board 4): the next payout (the 22nd, or the
// next Sunday when it is a Friday or Saturday) with what it pays, what Petra City holds until each service starts,
// what was paid, this month's and last month's 80%, the bookings' money, and where payouts go. A provider is paid
// only after the service has started; under 20 JOD the money waits for the next payout. From C4.2: their payouts,
// each opening its statement; a payout not sent on its day says so.
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { ChevronRight, Phone, Wallet } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { space } from '@petra-city/shared';
import type { EarningsView, MoneyLineView, PayoutListItemView } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { jod, shortDay } from '../../src/bookings/parts';
import { LoadError, Loading } from '../../src/provider/cards';
import { moneyStateWords } from '../../src/provider/money';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Screen, layout } from '../../src/ui';
import { Row, RowGroup } from '../../src/ui/rows';

/** "December" for a month ('YYYY-MM'). */
const monthName = (month: string) =>
  new Date(`${month}-01T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });

export default function Earnings() {
  const { t } = useTranslation();
  const router = useRouter();
  const { authed } = useAccount();
  const { colors } = useTheme();
  const [data, setData] = useState<EarningsView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await authed<EarningsView>('/account/provider/earnings'));
    } catch (e) {
      setError(e);
    }
  }, [authed]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const header = <Stack.Screen options={{ title: t('earnings.title') }} />;
  if (!data) {
    return (
      <Screen>
        {header}
        {error ? <LoadError error={error} onRetry={load} /> : <Loading />}
      </Screen>
    );
  }
  const next = data.next_payout;
  // An older server sends no payouts (C4.2).
  const payouts = data.payouts ?? [];
  const method = data.details ? t(`earnings.methods.${data.details.method}`) : null;
  return (
    <Screen>
      {header}
      <View style={layout.gap}>
        {data.sandbox && (
          <AppText variant="small" tone="highlight">
            {t('earnings.sandbox')}
          </AppText>
        )}

        <Card>
          <AppText variant="eyebrow" tone="highlight">
            {next.payout_day < data.today
              ? t('earnings.nextLate', { date: shortDay(next.payout_day) })
              : t('earnings.next', { date: shortDay(next.payout_day) })}
          </AppText>
          <AppText variant="display" tone="text">
            {jod(next.amount_fils)}
          </AppText>
          {next.payout_day < data.today && (
            <AppText variant="small" tone="highlight">
              {t('earnings.lateNote')}
            </AppText>
          )}
          <AppText variant="body" tone="muted">
            {t('earnings.nextNote', { last: shortDay(next.last_service_day) })}
          </AppText>
          <AppText variant="small" tone="muted">
            {data.details && method
              ? t('earnings.nextTo', { method, ending: data.details.ending })
              : t('earnings.noDetails')}
          </AppText>
          {data.below_minimum && (
            <AppText variant="small" tone="muted">
              {t('earnings.below')}
            </AppText>
          )}
        </Card>

        <Card>
          <Total
            title={t('earnings.held')}
            note={t('earnings.heldNote', { count: data.held.bookings })}
            amount={data.held.amount_fils}
          />
          <Total
            title={t('earnings.ready', { date: shortDay(next.payout_day) })}
            note={t('earnings.readyNote', { count: next.bookings, last: shortDay(next.last_service_day) })}
            amount={next.amount_fils}
          />
          <Total
            title={t('earnings.paid')}
            note={t('earnings.paidNote', { count: data.paid.bookings })}
            amount={data.paid.amount_fils}
          />
        </Card>

        <View style={styles.months}>
          {data.months.map((m) => (
            <Card key={m.month} style={styles.month}>
              <AppText variant="eyebrow" tone="muted">
                {monthName(m.month)}
              </AppText>
              <AppText variant="title" tone="text">
                {jod(m.amount_fils)}
              </AppText>
              <AppText variant="small" tone="muted">
                {t('earnings.monthNote')}
              </AppText>
            </Card>
          ))}
        </View>
      </View>

      <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
        {t('earnings.bookings')}
      </AppText>
      {data.lines.length === 0 ? (
        <Card style={styles.gapCard}>
          <Wallet color={colors.highlight} size={28} strokeWidth={2} />
          <AppText variant="strong" tone="text">
            {t('earnings.emptyTitle')}
          </AppText>
          <AppText variant="body" tone="muted">
            {t('earnings.emptyText')}
          </AppText>
          <Button kind="outline" label={t('earnings.emptyAction')} onPress={() => router.push('/provider/listings')} />
        </Card>
      ) : (
        <Card>
          {data.lines.map((line, i) => (
            <LineRow key={line.booking_id} line={line} first={i === 0} />
          ))}
        </Card>
      )}

      <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
        {t('earnings.payouts')}
      </AppText>
      {payouts.length === 0 ? (
        <Card>
          <AppText variant="body" tone="muted">
            {t('earnings.payoutsNone')}
          </AppText>
        </Card>
      ) : (
        <>
          <Card>
            {payouts.map((payout, i) => (
              <PayoutRow
                key={payout.id}
                payout={payout}
                first={i === 0}
                onPress={() => router.push({ pathname: '/provider/payout/[id]', params: { id: payout.id } })}
              />
            ))}
          </Card>
          <AppText variant="small" tone="muted" style={styles.note}>
            {t('earnings.payoutsNote')}
          </AppText>
        </>
      )}

      <RowGroup style={styles.heading}>
        <Row
          icon={Wallet}
          title={t('earnings.details')}
          hint={
            data.details && method
              ? t('earnings.detailsWhere', { method, ending: data.details.ending })
              : t('earnings.detailsNone')
          }
          onPress={() => router.push('/provider/payout-details')}
        />
        <Row
          icon={Phone}
          title={t('earnings.phone')}
          hint={data.visitor_phone ?? t('earnings.phoneNone')}
          onPress={() => router.push('/provider/visitor-phone')}
        />
      </RowGroup>

      <Card style={[styles.heading, styles.gapCard]}>
        <AppText variant="strong" tone="text">
          {t('earnings.howTitle')}
        </AppText>
        <AppText variant="small" tone="muted">
          {t('earnings.how1')}
        </AppText>
        <AppText variant="small" tone="muted">
          {t('earnings.how2')}
        </AppText>
      </Card>
    </Screen>
  );
}

/** One of the three totals: held, ready for the next payout, paid. */
function Total({ title, note, amount }: { title: string; note: string; amount: number }) {
  return (
    <View style={styles.total}>
      <View style={styles.grow}>
        <AppText variant="strong" tone="text">
          {title}
        </AppText>
        <AppText variant="small" tone="muted">
          {note}
        </AppText>
      </View>
      <AppText variant="strong" tone="text">
        {jod(amount)}
      </AppText>
    </View>
  );
}

/** A payout in the list (C4.2): its day and how, its statement, and the amount; it opens the statement. */
function PayoutRow({ payout, first, onPress }: { payout: PayoutListItemView; first: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('earnings.payoutA11y', { number: payout.number, amount: jod(payout.amount_fils) })}
      onPress={onPress}
      style={({ pressed }) => [
        styles.line,
        !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
        pressed && { opacity: 0.7 },
      ]}
    >
      <View style={styles.grow}>
        <AppText variant="strong" tone="text">
          {t('earnings.payoutLine', {
            date: shortDay(payout.paid_on),
            method: t(`earnings.methods.${payout.method}`),
          })}
        </AppText>
        <AppText variant="small" tone="muted">
          {payout.sandbox
            ? t('earnings.statementSandbox', { number: payout.number })
            : t('earnings.statement', { number: payout.number })}
        </AppText>
      </View>
      <AppText variant="strong" tone="text">
        {jod(payout.amount_fils)}
      </AppText>
      <ChevronRight color={colors.textMuted} size={20} strokeWidth={2} />
    </Pressable>
  );
}

/** A booking's line: the listing and guests, its day and its money's state, and the provider's 80%. */
function LineRow({ line, first }: { line: MoneyLineView; first: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const day = shortDay(line.day);
  const extra = line.late_cancel && line.state !== 'refunded' ? ` · ${t('earnings.lateCancel')}` : '';
  return (
    <View style={[styles.line, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
      <View style={styles.grow}>
        <AppText variant="strong" tone="text">
          {t('earnings.line', { listing: line.listing_name, count: line.guests })}
        </AppText>
        <AppText variant="small" tone="muted">
          {`${day}${extra}`}
        </AppText>
        <AppText variant="small" tone="highlight">
          {moneyStateWords(t, line)}
        </AppText>
      </View>
      <AppText variant="strong" tone={line.provider_fils > 0 ? 'text' : 'muted'}>
        {line.provider_fils > 0 ? `+${jod(line.provider_fils)}` : jod(0)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { marginTop: space['8'] },
  months: { flexDirection: 'row', gap: space['3'] },
  gapCard: { gap: space['2'] },
  month: { flex: 1 },
  total: { flexDirection: 'row', alignItems: 'center', gap: space['3'], paddingVertical: space['3'] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space['3'], paddingVertical: space['3'], minHeight: 44 },
  note: { marginTop: space['2'] },
  grow: { flex: 1, gap: space['1'] },
});
