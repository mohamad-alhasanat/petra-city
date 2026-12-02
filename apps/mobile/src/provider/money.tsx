// When a provider is paid for a booking (C4; Mohamad 2026-11-29, Q246–Q268; canvas boards 4 and 6): held until the
// service starts, then in the payout of the 22nd (the next Sunday when it is a Friday or Saturday) for services that
// started by the 20th; waiting under 20 JOD; paid, with its statement (C4.2); or not paid out when the visitor was
// refunded, Petra City's "Provider didn't show" included (C4.2, Q255).
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@petra-city/shared';
import type { MoneyLineView } from '@petra-city/shared';
import { shortDay } from '../bookings/parts';
import { AppText } from '../ui';

type Money = Pick<MoneyLineView, 'state' | 'payout_day' | 'late_cancel'> &
  Partial<Pick<MoneyLineView, 'no_show' | 'payout_number'>>;

/** The money's state in a few words ("Ready for Tue 22 Dec"). */
export function moneyStateWords(t: TFunction, money: Money): string {
  const date = money.payout_day ? shortDay(money.payout_day) : '';
  if (money.no_show) return t('money.states.noShow');
  return money.state === 'due' ? t('money.states.due', { date }) : t(`money.states.${money.state}`);
}

/** What it means for the provider ("Paid on Sun 24 Jan, after the service starts."). */
export function moneyLineWords(t: TFunction, money: Money): string {
  const date = money.payout_day ? shortDay(money.payout_day) : '';
  if (money.no_show) return t('money.lines.noShow');
  if (money.state === 'paid' && money.payout_number) {
    return t('money.lines.paidStatement', { date, number: money.payout_number });
  }
  const line =
    money.state === 'held' || money.state === 'due' || money.state === 'paid'
      ? t(`money.lines.${money.state}`, { date })
      : t(`money.lines.${money.state}`);
  return money.late_cancel && money.state !== 'refunded' && money.state !== 'refund_due'
    ? `${line} ${t('money.lines.lateCancel')}`
    : line;
}

/** "When you're paid" on a provider's booking (board 6). */
export function MoneyLine({ money }: { money: Money }) {
  const { t } = useTranslation();
  return (
    <View style={styles.money}>
      <AppText variant="small" tone="muted">
        {t('money.title')}
      </AppText>
      <AppText variant="strong" tone="highlight">
        {moneyStateWords(t, money)}
      </AppText>
      <AppText variant="small" tone="muted">
        {moneyLineWords(t, money)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  money: { gap: space['1'], paddingTop: space['3'], paddingBottom: space['3'] },
});
