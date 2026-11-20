// Become a Service Provider in Petra (step M1.3; in 5 steps from Stage F6): what you offer, your business, where you
// work and your phone, the licence documents (Q206: photos, needed on Tour Guides, Transportation and Accommodation,
// optional on the others), then the answers to check and the Provider Agreement. Reviewed in the dashboard. A refused
// applicant sees the reason, with the answers they sent to change and send again. The answers go to the API as before;
// one it refuses opens its step, with the reason. The photos follow the application, one by one; any that could not
// be sent can be sent again at once, or later from Licence documents.
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, View } from 'react-native';
import { PROVIDER_CATEGORIES, needsDocuments, space } from '@petra-city/shared';
import type { OptionLists, OptionView, ProviderCategory } from '@petra-city/shared';
import { useAccount } from '../src/account/AccountProvider';
import { AccountApiError } from '../src/account/api';
import { checkAbove, fieldText, formText } from '../src/account/errors';
import { ApplyDocuments } from '../src/provider/ApplyDocuments';
import type { LocalDocument } from '../src/provider/ApplyDocuments';
import { sendDocumentPhoto, summaryOf } from '../src/provider/documents';
import { useTheme } from '../src/theme';
import { AppText, Button, Notice, Screen, layout } from '../src/ui';
import { Choices } from '../src/ui/choices';
import { Problem, TextField } from '../src/ui/form';
import { LegalLink } from '../src/ui/legal';
import { Row, RowGroup } from '../src/ui/rows';
import { StepHeader } from '../src/ui/steps';

const STEPS = ['offer', 'business', 'contact', 'documents', 'agreement'] as const;

/** The step that asks each answer: a refused answer opens it. */
const STEP_OF: Readonly<Record<string, number>> = {
  category: 1,
  business_name: 2,
  description: 2,
  location: 3,
  phone: 3,
  whatsapp: 3,
  accept_agreement: 5,
};

/** A long answer, shortened for the check on the last step. */
const short = (text: string) => (text.length > 140 ? `${text.slice(0, 140).trimEnd()}…` : text);

export default function ProviderApply() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { state, apply, authed, authedUpload } = useAccount();
  const before = state.status === 'signed_in' ? state.view.provider : null;
  // A refused applicant's documents are kept 14 days: applying again, they count.
  const [earlier] = useState(() => {
    if (!before) return 0;
    const s = summaryOf(before);
    return s.checked + s.waiting + s.refused;
  });
  const [step, setStep] = useState(1);
  const [category, setCategory] = useState<ProviderCategory | null>(before?.category ?? null);
  const [businessName, setBusinessName] = useState(before?.business_name ?? '');
  const [description, setDescription] = useState(before?.description ?? '');
  const [location, setLocation] = useState(before?.location ?? '');
  const [phone, setPhone] = useState(before?.phone ?? '');
  const [whatsapp, setWhatsapp] = useState(before?.whatsapp ?? '');
  const [agreed, setAgreed] = useState(false);
  const [photos, setPhotos] = useState<LocalDocument[]>([]);
  const [types, setTypes] = useState<readonly OptionView[]>([]);
  /** Photos that could not be sent after the application went: sent again, or later from Licence documents. */
  const [unsent, setUnsent] = useState<LocalDocument[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const signedIn = state.status === 'signed_in';

  // Petra City's Document types list (Q202): each photo takes one of them, once the list has any.
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    authed<{ lists: OptionLists }>('/account/options').then(
      (res) => active && setTypes(res.lists.document_type ?? []),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [authed, signedIn]);

  if (state.status !== 'signed_in') {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('apply.title') }} />
        <AppText>{t('apply.signInFirst')}</AppText>
      </Screen>
    );
  }

  /** What each step needs before Continue: on three pages, one photo at least (Q206), each with its type. */
  const documentsNeeded = category !== null && needsDocuments(category);
  const ready = [
    category !== null,
    businessName.trim() !== '' && description.trim() !== '',
    location.trim() !== '' && phone.trim() !== '',
    (!documentsNeeded || photos.length + earlier > 0) && (types.length === 0 || photos.every((p) => p.type !== null)),
    agreed,
  ];

  /** Sends the photos one by one; returns those that could not be sent. */
  async function sendPhotos(list: readonly LocalDocument[]): Promise<LocalDocument[]> {
    const failed: LocalDocument[] = [];
    for (const photo of list) {
      try {
        await sendDocumentPhoto(authedUpload, photo.uri, { type: photo.type });
      } catch {
        failed.push(photo);
      }
    }
    return failed;
  }

  async function sendAgain() {
    if (!unsent) return;
    setBusy(true);
    const failed = await sendPhotos(unsent);
    setBusy(false);
    if (failed.length === 0) router.replace('/provider-application');
    else setUnsent(failed);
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
      const failed = await sendPhotos(photos);
      if (failed.length > 0) {
        setUnsent(failed);
        return;
      }
      router.replace('/provider-application');
    } catch (e) {
      setError(e);
      if (e instanceof AccountApiError) {
        const steps = e.fields.map((f) => STEP_OF[f.field]).filter((s): s is number => s !== undefined);
        if (steps.length > 0) setStep(Math.min(...steps));
      }
    } finally {
      setBusy(false);
    }
  }

  const footer = (
    <View style={styles.footer}>
      {step > 1 && (
        <View style={styles.back}>
          <Button kind="outline" label={t('apply.back')} onPress={() => setStep(step - 1)} disabled={busy} />
        </View>
      )}
      <View style={styles.next}>
        {step < STEPS.length ? (
          <Button label={t('apply.continue')} onPress={() => setStep(step + 1)} disabled={!ready[step - 1]} />
        ) : (
          <Button
            label={busy ? t('common.wait') : t('apply.submit')}
            onPress={() => void submit()}
            disabled={busy || !ready.every(Boolean)}
          />
        )}
      </View>
    </View>
  );

  const categoryName = category ? t(`apply.categories.${category}`) : '';
  if (unsent) {
    return (
      <Screen
        footer={
          <View style={styles.footer}>
            <View style={styles.back}>
              <Button
                kind="outline"
                label={t('documents.apply.later')}
                onPress={() => router.replace('/provider-application')}
                disabled={busy}
              />
            </View>
            <View style={styles.next}>
              <Button
                label={busy ? t('common.wait') : t('documents.apply.again')}
                onPress={() => void sendAgain()}
                disabled={busy}
              />
            </View>
          </View>
        }
      >
        <Stack.Screen options={{ title: t('apply.title') }} />
        <AppText variant="title" tone="text">
          {t('documents.apply.sentTitle')}
        </AppText>
        <AppText tone="muted" style={styles.agree}>
          {t('documents.apply.unsent', { count: unsent.length })}
        </AppText>
      </Screen>
    );
  }
  return (
    // A new step starts at its top.
    <Screen key={step} footer={footer}>
      <Stack.Screen options={{ title: t('apply.title') }} />
      <StepHeader step={step} total={STEPS.length} name={t(`apply.steps.${STEPS[step - 1]}`)} />

      {step === 1 && (
        <>
          <AppText tone="muted" style={layout.gapBelow}>
            {t('apply.intro')}
          </AppText>
          {before?.status === 'rejected' && before.review_note && (
            <Notice kind="attention">
              <AppText variant="strong" tone="onAttention">
                {t('apply.rejected')}
              </AppText>
              <AppText tone="onAttention">{t('apply.reason', { note: before.review_note })}</AppText>
            </Notice>
          )}
          <AppText variant="title" tone="text">
            {t('apply.category')}
          </AppText>
          <AppText tone="muted" style={layout.gapBelow}>
            {t('apply.categoryHint')}
          </AppText>
          <Choices
            label={t('apply.category')}
            options={PROVIDER_CATEGORIES.map((key) => ({
              key,
              title: t(`apply.categories.${key}`),
              text: t(`apply.categoryHints.${key}`),
            }))}
            selected={category}
            onSelect={setCategory}
          />
          <Problem text={fieldText(t, error, 'category')} />
        </>
      )}

      {step === 2 && (
        <>
          <TextField
            label={t('apply.businessName')}
            value={businessName}
            onChangeText={setBusinessName}
            autoComplete="organization"
            textContentType="organizationName"
            error={fieldText(t, error, 'business_name')}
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
        </>
      )}

      {step === 3 && (
        <>
          <TextField
            label={t('apply.location')}
            hint={t('apply.locationHint')}
            value={location}
            onChangeText={setLocation}
            maxLength={300}
            error={fieldText(t, error, 'location')}
          />
          <AppText tone="muted" style={layout.gapBelow}>
            {t('apply.contactNote')}
          </AppText>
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
        </>
      )}

      {step === 4 && (
        <ApplyDocuments category={category} photos={photos} onChange={setPhotos} types={types} earlier={earlier} />
      )}

      {step === 5 && (
        <>
          <RowGroup title={t('apply.check')}>
            <Row title={t('apply.category')} hint={categoryName} value={t('apply.change')} onPress={() => setStep(1)} />
            <Row
              title={t('apply.businessName')}
              hint={businessName.trim()}
              value={t('apply.change')}
              onPress={() => setStep(2)}
            />
            <Row
              title={t('apply.description')}
              hint={short(description.trim())}
              value={t('apply.change')}
              onPress={() => setStep(2)}
            />
            <Row
              title={t('apply.locationShort')}
              hint={location.trim()}
              value={t('apply.change')}
              onPress={() => setStep(3)}
            />
            <Row
              title={t('apply.phone')}
              hint={whatsapp.trim() ? `${phone.trim()} · WhatsApp ${whatsapp.trim()}` : phone.trim()}
              value={t('apply.change')}
              onPress={() => setStep(3)}
            />
            <Row
              title={t('documents.title')}
              hint={
                photos.length > 0
                  ? t('documents.apply.count', { count: photos.length })
                  : earlier > 0
                    ? t('documents.apply.earlier', { count: earlier })
                    : t('documents.apply.skipped')
              }
              value={t('apply.change')}
              onPress={() => setStep(4)}
            />
          </RowGroup>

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
          <Problem text={fieldText(t, error, 'accept_agreement')} />
          <Problem text={formText(t, error, Object.keys(STEP_OF))} />
          {/* A refusal about an answer on another step is also named here, next to the button. */}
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
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', gap: space['3'] },
  back: { flex: 1 },
  next: { flex: 2 },
  agree: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    marginTop: space['6'],
    marginBottom: space['4'],
  },
  grow: { flex: 1 },
});
