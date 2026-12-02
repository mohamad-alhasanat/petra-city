// Provider Mode → Earnings → a payout's statement (C4.2; canvas boards 3 and 4): when Petra City paid it and where to
// (the last 4 characters), the transfer's reference, and each booking with the price, Petra City's 20% and the
// provider's 80%. The same statement is emailed when the payout is sent; a payout notification opens it.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@petra-city/shared';
import type { PayoutStatementView } from '@petra-city/shared';
import { useAccount } from '../../../src/account/AccountProvider';
import { jod, shortDay } from '../../../src/bookings/parts';
import { LoadError, Loading } from '../../../src/provider/cards';
import { useTheme } from '../../../src/theme';
import { AppText, Card, Screen, layout } from '../../../src/ui';

/** An amount that never breaks before "JOD". */
const keep = (text: string) => text.replace(/ /g, '\u00a0');

export default function PayoutStatement() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { authed } = useAccount();
  const { colors } = useTheme();
  const [data, setData] = useState<PayoutStatementView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await authed<PayoutStatementView>(`/account/provider/payouts/${id}`));
    } catch (e) {
      setError(e);
    }
  }, [authed, id]);
  useEffect(() => {
    void load();
  }, [load]);

  const header = <Stack.Screen options={{ title: data ? data.number : t('statement.title') }} />;
  if (!data) {
    return (
      <Screen>
        {header}
        {error ? <LoadError error={error} onRetry={load} /> : <Loading />}
      </Screen>
    );
  }
  return (
    <Screen>
      {header}
      <View style={layout.gap}>
        {data.sandbox && (
          <AppText variant="small" tone="highlight">
            {t('statement.sandbox')}
          </AppText>
        )}
        <Card style={styles.gapCard}>
          <AppText variant="eyebrow" tone="highlight">
            {t('statement.eyebrow', { number: data.number })}
          </AppText>
          <AppText variant="display" tone="text">
            {jod(data.amount_fils)}
          </AppText>
          <AppText variant="body" tone="muted">
            {t('statement.payout', {
              date: shortDay(data.payout_day),
              last: shortDay(data.last_service_day),
            })}
          </AppText>
          <AppText variant="small" tone="muted">
            {t('statement.paidTo', {
              date: shortDay(data.paid_on),
              method: t(`earnings.methods.${data.method}`),
              ending: data.ending,
            })}
          </AppText>
          {data.reference && (
            <AppText variant="small" tone="muted">
              {t('statement.reference', { reference: data.reference })}
            </AppText>
          )}
        </Card>

        <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
          {t('statement.bookings', { count: data.bookings })}
        </AppText>
        <Card>
          {data.lines.map((line, i) => (
            <View
              key={line.code}
              style={[
                styles.line,
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
              ]}
            >
              <View style={styles.grow}>
                <AppText variant="strong" tone="text">
                  {line.listing_name}
                </AppText>
                <AppText variant="small" tone="muted">
                  {`${line.code} · ${shortDay(line.day)}`}
                </AppText>
                <AppText variant="small" tone="muted">
                  {t('statement.split', { total: keep(jod(line.total_fils)), ours: keep(jod(line.commission_fils)) })}
                </AppText>
              </View>
              <AppText variant="strong" tone="text">
                {jod(line.provider_fils)}
              </AppText>
            </View>
          ))}
        </Card>
        <AppText variant="small" tone="muted">
          {t('statement.note')}
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { marginTop: space['6'] },
  gapCard: { gap: space['2'] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space['3'], paddingVertical: space['3'] },
  grow: { flex: 1, gap: space['1'] },
});
