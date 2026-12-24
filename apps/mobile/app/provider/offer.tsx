// Provider Mode → add or change an offer (M2.3; Q66, Q75): a deal on one of the provider's restaurants, places to stay
// or experiences, in their own words, shown in the app from its first day to its last once Mohamad publishes it.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { space } from '@petra-city/shared';
import type { ProviderListings, ProviderOfferInput, ProviderOfferView } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { AccountApiError } from '../../src/account/api';
import { checkAbove, fieldText, formText } from '../../src/account/errors';
import { AgreementLine, useAgreementGate } from '../../src/provider/agreement';
import { listingName } from '../../src/provider/cards';
import { useTheme } from '../../src/theme';
import { AppText, Button, Notice, Screen, layout } from '../../src/ui';
import { ChoiceList, Problem, TextField } from '../../src/ui/form';

const FIELDS = ['listing_id', 'title', 'details', 'starts_on', 'ends_on'];

export default function OfferForm() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { authed } = useAccount();
  // The new Provider Agreement first (Q209): sending an offer stays off until it is accepted.
  const agreement = useAgreementGate();
  const [data, setData] = useState<ProviderListings | null>(null);
  const [existing, setExisting] = useState<ProviderOfferView | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [listingId, setListingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const all = await authed<ProviderListings>('/account/listings');
      setData(all);
      const found = id ? all.offers.find((o) => o.id === id) : undefined;
      if (id && !found) {
        setLoadError(new AccountApiError(404, 'not_found'));
        return;
      }
      if (found) {
        setExisting(found);
        setListingId(found.offer.listing_id);
        setTitle(found.offer.title);
        setDetails(found.offer.details ?? '');
        setStartsOn(found.offer.starts_on ?? '');
        setEndsOn(found.offer.ends_on);
      } else {
        const listings = all.listings;
        if (listings.length === 1) setListingId(listings[0]!.id);
      }
    } catch (e) {
      setLoadError(e);
    }
  }, [authed, id]);
  useEffect(() => {
    void load();
  }, [load]);

  async function send() {
    if (!listingId) return;
    setBusy(true);
    setError(null);
    const offer: ProviderOfferInput = {
      listing_id: listingId,
      title: title.trim(),
      details: details.trim() || null,
      starts_on: startsOn.trim() || null,
      ends_on: endsOn.trim(),
    };
    try {
      if (existing) {
        await authed(`/account/offers/${existing.id}`, {
          method: 'POST',
          body: { revision: existing.revision, data: offer },
        });
      } else {
        await authed('/account/offers', { method: 'POST', body: { data: offer } });
      }
      router.back();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const screenTitle = existing ? t('provider.offer.edit') : t('provider.offer.title');
  if (loadError !== null) {
    return (
      <Screen>
        <Stack.Screen options={{ title: screenTitle }} />
        <Notice kind="attention">
          <AppText tone="onAttention">{formText(t, loadError)}</AppText>
        </Notice>
        <View style={layout.section}>
          <Button kind="secondary" label={t('provider.retry')} onPress={() => void load()} />
        </View>
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: screenTitle }} />
        <View style={styles.center}>
          <ActivityIndicator color={colors.highlight} />
          <AppText tone="muted">{t('provider.loading')}</AppText>
        </View>
      </Screen>
    );
  }

  const listings = data.listings;
  const ready = listingId !== null && title.trim() !== '' && endsOn.trim() !== '';
  // A refusal about boxes higher up is also named next to the button, where the provider tapped.
  const above = checkAbove(t, error, {
    listing_id: t('provider.offer.listing'),
    title: t('provider.offer.titleLabel'),
    details: t('provider.offer.details'),
    starts_on: t('provider.offer.startsOn'),
    ends_on: t('provider.offer.endsOn'),
  });
  return (
    <Screen
      footer={
        <View style={styles.footer}>
          <Problem text={above} />
          <AgreementLine gate={agreement} />
          <Button
            label={busy ? t('common.wait') : t('provider.form.send')}
            onPress={() => void send()}
            disabled={busy || !ready || agreement.outdated}
          />
        </View>
      }
    >
      <Stack.Screen options={{ title: screenTitle }} />
      <AppText tone="muted" style={layout.gapBelow}>
        {t('provider.offer.intro')}
      </AppText>
      {existing?.state === 'sent_back' && existing.review_note && (
        <View style={layout.gapBelow}>
          <Notice kind="attention">
            <AppText variant="strong" tone="onAttention">
              {t('provider.state.sent_back')}
            </AppText>
            <AppText tone="onAttention">{t('provider.reason', { note: existing.review_note })}</AppText>
          </Notice>
        </View>
      )}
      {listings.length > 1 && (
        <ChoiceList
          label={t('provider.offer.listing')}
          options={listings.map((l) => ({ value: l.id, label: listingName(t, l.listing) }))}
          value={listingId}
          onChange={setListingId}
          error={fieldText(t, error, 'listing_id')}
        />
      )}
      <TextField
        label={t('provider.offer.titleLabel')}
        hint={t('provider.offer.titleHint')}
        value={title}
        onChangeText={setTitle}
        maxLength={120}
        error={fieldText(t, error, 'title')}
      />
      <TextField
        label={t('provider.offer.details')}
        value={details}
        onChangeText={setDetails}
        multiline
        maxLength={2000}
        error={fieldText(t, error, 'details')}
      />
      <TextField
        label={t('provider.offer.startsOn')}
        hint={t('provider.offer.dateHint')}
        value={startsOn}
        onChangeText={setStartsOn}
        placeholder="2026-12-01"
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        error={fieldText(t, error, 'starts_on')}
      />
      <TextField
        label={t('provider.offer.endsOn')}
        hint={t('provider.offer.dateHint')}
        value={endsOn}
        onChangeText={setEndsOn}
        placeholder="2026-12-31"
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        error={fieldText(t, error, 'ends_on')}
      />
      <Problem text={formText(t, error, FIELDS)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: space['2'] },
  center: { alignItems: 'center', gap: space['3'], paddingVertical: space['8'] },
});
