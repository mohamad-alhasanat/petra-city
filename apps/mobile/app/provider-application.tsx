// Your application (A3, 2026-11-08): where a provider application stands, what happens next, and what was sent. It
// opens after sending and from Account while the application waits; checked again with the API each time it opens.
// The decision comes by email (in Notifications too once they arrive, stage B).
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { ScrollText, ShieldCheck } from 'lucide-react-native';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { PETRA_TIME_ZONE, radius, space } from '@petra-city/shared';
import { useAccount } from '../src/account/AccountProvider';
import { BusinessCard } from '../src/provider/cards';
import { summaryLine, summaryOf } from '../src/provider/documents';
import { useTheme } from '../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../src/ui';
import { Row, RowGroup } from '../src/ui/rows';

type Stage = 'done' | 'now' | 'later';

/** One step of "What happens next": a dot (filled when done, a ring now, faint later) on a line to the next. */
function Step({ title, hint, stage, last }: { title: string; hint?: string; stage: Stage; last?: boolean }) {
  const { colors } = useTheme();
  const dot =
    stage === 'done'
      ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
      : stage === 'now'
        ? { backgroundColor: colors.bg, borderColor: colors.highlight }
        : { backgroundColor: colors.bg, borderColor: colors.border };
  return (
    <View style={styles.step}>
      <View style={styles.track}>
        <View style={[styles.dot, dot]} />
        {!last && <View style={[styles.line, { backgroundColor: colors.border }]} />}
      </View>
      <View style={styles.stepText}>
        <AppText variant="strong" tone={stage === 'later' ? 'muted' : 'text'}>
          {title}
        </AppText>
        {hint ? (
          <AppText variant="small" tone="muted">
            {hint}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

export default function ProviderApplication() {
  const { t } = useTranslation();
  const router = useRouter();
  const { state, refresh, setMode } = useAccount();
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  const provider = state.status === 'signed_in' ? state.view.provider : null;

  if (!provider) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('apply.statusTitle') }} />
        <AppText style={layout.gapBelow}>{t('apply.none')}</AppText>
        {state.status === 'signed_in' && (
          <Button label={t('account.provider.title')} onPress={() => router.replace('/provider-apply')} />
        )}
      </Screen>
    );
  }

  const sentOn = new Date(provider.submitted_at).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: PETRA_TIME_ZONE,
  });
  const status = t(`account.provider.status.${provider.status}`);
  const documents = summaryOf(provider);
  const noDocuments =
    provider.status === 'pending' && documents.required && documents.checked + documents.waiting === 0;
  return (
    <Screen>
      <Stack.Screen options={{ title: t('apply.statusTitle') }} />
      <BusinessCard provider={provider} note={status} noteLook={provider.status === 'approved' ? 'gold' : 'line'} />

      {provider.status === 'pending' && (
        <>
          {noDocuments && (
            <View style={styles.lede}>
              <Notice kind="attention">
                <AppText tone="onAttention">{t('documents.applicationNeeded')}</AppText>
              </Notice>
            </View>
          )}
          <AppText tone="muted" style={styles.lede}>
            {t('account.provider.pending')}
          </AppText>
          <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
            {t('apply.whatNext')}
          </AppText>
          <Card>
            <Step title={t('apply.timeline.sent')} hint={sentOn} stage="done" />
            <Step title={t('apply.timeline.review')} hint={t('apply.timeline.reviewHint')} stage="now" />
            <Step title={t('apply.timeline.decision')} hint={t('apply.timeline.decisionHint')} stage="later" />
            <Step title={t('apply.timeline.listings')} hint={t('apply.timeline.listingsHint')} stage="later" last />
          </Card>
        </>
      )}

      {provider.status === 'rejected' && (
        <View style={styles.lede}>
          {provider.review_note && (
            <AppText style={layout.gapBelow}>{t('apply.reason', { note: provider.review_note })}</AppText>
          )}
          <Button kind="secondary" label={t('account.provider.again')} onPress={() => router.push('/provider-apply')} />
        </View>
      )}

      {provider.status === 'approved' && (
        <View style={styles.lede}>
          <AppText style={layout.gapBelow}>{t('apply.approvedText')}</AppText>
          <Button
            label={t('apply.openProviderMode')}
            onPress={() => {
              // Back to the tabs, which open Provider Mode's own tabs (app/(tabs)/_layout.tsx).
              setMode('provider');
              router.dismissTo('/account');
            }}
          />
        </View>
      )}

      <RowGroup title={t('apply.yourDetails')} style={styles.section}>
        <Row title={t('apply.category')} hint={t(`apply.categories.${provider.category}`)} />
        <Row title={t('apply.locationShort')} hint={provider.location} />
        <Row
          title={t('apply.phone')}
          hint={provider.whatsapp ? `${provider.phone} · WhatsApp ${provider.whatsapp}` : provider.phone}
        />
      </RowGroup>
      <RowGroup style={styles.gap}>
        {provider.status !== 'rejected' && (
          <Row
            icon={ShieldCheck}
            title={t('documents.title')}
            hint={summaryLine(t, documents)}
            onPress={() => router.push('/licence-documents')}
          />
        )}
        <Row
          icon={ScrollText}
          title={t('legal.provider')}
          onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'provider' } })}
        />
      </RowGroup>
    </Screen>
  );
}

const styles = StyleSheet.create({
  lede: { marginTop: space['4'] },
  heading: { marginTop: space['8'], marginBottom: space['3'] },
  section: { marginTop: space['8'] },
  gap: { marginTop: space['3'] },
  step: { flexDirection: 'row', gap: space['3'] },
  track: { alignItems: 'center', width: space['4'] },
  dot: { width: space['3'] + space['1'], height: space['3'] + space['1'], borderRadius: radius.full, borderWidth: 2 },
  line: { width: 2, flex: 1, minHeight: space['6'], marginVertical: space['1'] },
  stepText: { flex: 1, gap: space['1'], paddingBottom: space['4'] },
});
