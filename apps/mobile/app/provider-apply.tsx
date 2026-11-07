// Become a Service Provider in Petra (step M1.3): text only (Mohamad, 2026-11-07), reviewed in the dashboard. A
// rejected applicant sees the reason here and can change the details and apply again.
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, View } from 'react-native';
import { PROVIDER_CATEGORIES, space } from '@petra-city/shared';
import type { ProviderCategory } from '@petra-city/shared';
import { useAccount } from '../src/account/AccountProvider';
import { checkAbove, fieldText, formText } from '../src/account/errors';
import { AppText, Button, Notice, Screen, layout } from '../src/ui';
import { ChoiceList, Problem, TextField } from '../src/ui/form';
import { LegalLink } from '../src/ui/legal';
import { useTheme } from '../src/theme';

export default function ProviderApply() {
  const { t } = useTranslation();
  const router = useRouter();
  const { state, apply } = useAccount();
  const before = state.status === 'signed_in' ? state.view.provider : null;
  const [category, setCategory] = useState<ProviderCategory | null>(before?.category ?? null);
  const [businessName, setBusinessName] = useState(before?.business_name ?? '');
  const [phone, setPhone] = useState(before?.phone ?? '');
  const [whatsapp, setWhatsapp] = useState(before?.whatsapp ?? '');
  const [description, setDescription] = useState(before?.description ?? '');
  const [location, setLocation] = useState(before?.location ?? '');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const { colors } = useTheme();
  const [error, setError] = useState<unknown>(null);

  if (state.status !== 'signed_in') {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('apply.title') }} />
        <AppText>{t('apply.signInFirst')}</AppText>
      </Screen>
    );
  }

  async function submit() {
    if (!category || !agreed) return;
    setBusy(true);
    setError(null);
    try {
      await apply({
        category,
        business_name: businessName.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || null,
        description: description.trim(),
        location: location.trim(),
        accept_agreement: true,
      });
      router.back();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const fields = ['category', 'business_name', 'phone', 'whatsapp', 'description', 'location', 'accept_agreement'];
  return (
    <Screen>
      <Stack.Screen options={{ title: t('apply.title') }} />
      <AppText style={layout.gapBelow}>{t('apply.intro')}</AppText>
      {before?.status === 'rejected' && before.review_note && (
        <Notice kind="attention">
          <AppText variant="strong" tone="onAttention">
            {t('apply.rejected')}
          </AppText>
          <AppText tone="onAttention">{t('apply.reason', { note: before.review_note })}</AppText>
        </Notice>
      )}
      <ChoiceList
        label={t('apply.category')}
        options={PROVIDER_CATEGORIES.map((value) => ({ value, label: t(`apply.categories.${value}`) }))}
        value={category}
        onChange={setCategory}
        error={fieldText(t, error, 'category')}
      />
      <TextField
        label={t('apply.businessName')}
        value={businessName}
        onChangeText={setBusinessName}
        autoComplete="organization"
        textContentType="organizationName"
        error={fieldText(t, error, 'business_name')}
      />
      <TextField
        label={t('apply.phone')}
        hint={t('apply.phoneHint')}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        error={fieldText(t, error, 'phone')}
      />
      <TextField
        label={t('apply.whatsapp')}
        hint={t('apply.whatsappHint')}
        value={whatsapp}
        onChangeText={setWhatsapp}
        keyboardType="phone-pad"
        error={fieldText(t, error, 'whatsapp')}
      />
      <TextField
        label={t('apply.description')}
        hint={t('apply.descriptionHint')}
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={2000}
        error={fieldText(t, error, 'description')}
      />
      <TextField
        label={t('apply.location')}
        hint={t('apply.locationHint')}
        value={location}
        onChangeText={setLocation}
        maxLength={300}
        error={fieldText(t, error, 'location')}
      />
      <View style={styles.agree}>
        <Switch
          value={agreed}
          onValueChange={setAgreed}
          accessibilityLabel={t('apply.agreeLabel')}
          trackColor={{ false: colors.border, true: colors.highlightFill }}
          thumbColor={agreed ? colors.onHighlightFill : colors.textMuted}
        />
        <AppText style={styles.grow}>
          {t('apply.agreeStart')}
          <LegalLink document="provider" label={t('legal.provider')} />
          {t('apply.agreeEnd')}
        </AppText>
      </View>
      <Problem text={formText(t, error, fields)} />
      {/* A refusal about boxes higher up is also named here, next to the button. */}
      <Problem
        text={checkAbove(t, error, {
          category: t('apply.category'),
          business_name: t('apply.businessName'),
          phone: t('apply.phone'),
          whatsapp: t('apply.whatsapp'),
          description: t('apply.description'),
          location: t('apply.location'),
        })}
      />
      <View style={layout.section}>
        <Button
          label={busy ? t('common.wait') : t('apply.submit')}
          onPress={() => void submit()}
          disabled={
            busy ||
            !agreed ||
            category === null ||
            businessName.trim() === '' ||
            phone.trim() === '' ||
            description.trim() === '' ||
            location.trim() === ''
          }
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  agree: { flexDirection: 'row', alignItems: 'center', gap: space['3'], marginBottom: space['4'] },
  grow: { flex: 1 },
});
