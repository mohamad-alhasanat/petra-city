// Provider Mode → add or change a listing (M2.3; Mohamad, 2026-11-07, Q81–Q86). The form follows the provider's
// category (LISTING_RULES): a restaurant gives its price range in words, others one price in JOD with its unit; a
// restaurant or a place to stay needs its pin on the map; an experience chooses its kind. "Send for review" is the one
// action: nothing reaches the app until Mohamad publishes it, and a live listing stays as it was meanwhile (Q86).
// In sections from 2026-11-08 (A2), with the listing's quality and tips on top as the provider types (Q94).
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { LISTING_RULES, formatJod, listingQuality, parseJod, space } from '@petra-city/shared';
import type { ListingInput, OptionLists, Position, ProviderListing, ProviderListings } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { AccountApiError } from '../../src/account/api';
import { checkAbove, fieldText, formText } from '../../src/account/errors';
import { takePickedPin } from '../../src/account/pin';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../../src/ui';
import { TextLink } from '../../src/ui/detail';
import { ChoiceList, Problem, TextField } from '../../src/ui/form';
import { emptyWeek, hoursFromWeek, weekFromHours, weekProblem } from '../../src/content/week';
import type { WeekDraft } from '../../src/content/week';
import { QualityCard } from '../../src/provider/QualityCard';
import { ListingPhotos } from '../../src/ui/photos';
import { WeekEditor } from '../../src/ui/week';

/** The fields the form shows a problem under; anything else shows above the button. */
const FIELDS = [
  'name',
  'description',
  'kind',
  'lng',
  'lat',
  'phone',
  'whatsapp',
  'website',
  'price_fils',
  'price_unit',
  'price_info',
  'duration_min',
];

export default function ListingForm() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { id, added } = useLocalSearchParams<{ id?: string; added?: string }>();
  const { authed, state } = useAccount();
  const provider = state.status === 'signed_in' ? state.view.provider : null;
  const rule = provider ? LISTING_RULES[provider.category] : null;

  const [existing, setExisting] = useState<ProviderListing | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [loadError, setLoadError] = useState<unknown>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<ListingInput['kind']>(null);
  const [pin, setPin] = useState<Position | null>(null);
  const [phone, setPhone] = useState(provider?.phone ?? '');
  const [whatsapp, setWhatsapp] = useState(provider?.whatsapp ?? '');
  const [website, setWebsite] = useState('');
  const [price, setPrice] = useState('');
  const [unit, setUnit] = useState<ListingInput['price_unit']>(null);
  const [priceInfo, setPriceInfo] = useState('');
  const [duration, setDuration] = useState('');
  const [hoursOn, setHoursOn] = useState(false);
  const [week, setWeek] = useState<WeekDraft>(emptyWeek);
  const [hoursNote, setHoursNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [checked, setChecked] = useState(false);

  /** The form filled from a saved listing. */
  const fill = useCallback((item: ProviderListing) => {
    const l = item.listing;
    setExisting(item);
    setName(l.name);
    setDescription(l.description);
    setKind(l.kind);
    setPin(l.lng !== null && l.lat !== null ? [l.lng, l.lat] : null);
    setPhone(l.phone);
    setWhatsapp(l.whatsapp ?? '');
    setWebsite(l.website ?? '');
    setPrice(l.price_fils !== null ? formatJod(l.price_fils) : '');
    setUnit(l.price_unit);
    setPriceInfo(l.price_info ?? '');
    setDuration(l.duration_min !== null ? String(l.duration_min) : '');
    const hours = weekFromHours(l.hours);
    setHoursOn(hours.on);
    setWeek(hours.week);
    setHoursNote(hours.note);
  }, []);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    try {
      const all = await authed<ProviderListings>('/account/listings');
      const found = all.listings.find((l) => l.id === id);
      if (found) fill(found);
      else setLoadError(new AccountApiError(404, 'not_found'));
    } catch (e) {
      setLoadError(e);
    } finally {
      setLoading(false);
    }
  }, [authed, fill, id]);
  useEffect(() => {
    void load();
  }, [load]);

  // The choice lists Mohamad keeps in the dashboard (Q88): this category's kinds, and the price units.
  const [lists, setLists] = useState<OptionLists | null>(null);
  useEffect(() => {
    let active = true;
    authed<{ lists: OptionLists }>('/account/options').then(
      (res) => active && setLists(res.lists),
      (e: unknown) => active && setLoadError(e),
    );
    return () => {
      active = false;
    };
  }, [authed]);

  // Back from the map: the spot chosen there.
  useFocusEffect(
    useCallback(() => {
      const picked = takePickedPin();
      if (picked) setPin(picked);
    }, []),
  );

  if (!provider || !rule || provider.status !== 'approved') {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('provider.form.title') }} />
        <AppText>{t('accountErrors.not_a_provider')}</AppText>
      </Screen>
    );
  }

  const hoursIssue = weekProblem(hoursOn, week);
  const kindChoices = (rule.kindList ? (lists?.[rule.kindList] ?? []) : []).map((o) => ({
    value: o.value,
    label: o.label,
  }));
  const priceFils = parseJod(price);
  const durationMin = duration.trim() === '' ? null : Number(duration.trim());
  const quality = listingQuality(
    provider.category,
    {
      description,
      price_fils: rule.priceInWords ? null : priceFils,
      price_unit: rule.priceInWords ? null : unit,
      price_info: rule.priceInWords ? priceInfo : null,
      hours: hoursFromWeek(hoursOn, week, hoursNote),
    },
    existing?.photos.length ?? 0,
  );

  async function send() {
    setChecked(true);
    if (hoursIssue) return;
    setBusy(true);
    setError(null);
    const data: ListingInput = {
      name: name.trim(),
      description: description.trim(),
      kind: rule?.kindList ? kind : null,
      lng: pin ? pin[0] : null,
      lat: pin ? pin[1] : null,
      phone: phone.trim(),
      whatsapp: whatsapp.trim() || null,
      website: website.trim() || null,
      hours: hoursFromWeek(hoursOn, week, hoursNote),
      price_fils: rule?.priceInWords ? null : priceFils,
      price_unit: rule?.priceInWords ? null : unit,
      price_info: rule?.priceInWords ? priceInfo.trim() || null : null,
      duration_min: rule?.duration && durationMin !== null && Number.isInteger(durationMin) ? durationMin : null,
    };
    try {
      if (existing) {
        await authed(`/account/listings/${existing.type}/${existing.id}`, {
          method: 'POST',
          body: { revision: existing.revision, data },
        });
        router.back();
      } else {
        // Made: the same screen opens on it, so photos can be added straight away (M2.4).
        const made = await authed<ProviderListing>('/account/listings', { method: 'POST', body: { data } });
        router.replace({ pathname: '/provider/listing', params: { id: made.id, added: '1' } });
      }
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const hoursError = (() => {
    if (checked && hoursIssue) return t('provider.form.hoursProblem', { day: t(`days.${hoursIssue}`) });
    if (error instanceof AccountApiError && error.fields.some((f) => f.field.startsWith('hours'))) {
      return t('provider.form.hoursProblem', { day: '' });
    }
    return null;
  })();
  // Problems in the hours show under the week, not again above the button.
  const hoursFields =
    error instanceof AccountApiError ? error.fields.map((f) => f.field).filter((f) => f.startsWith('hours')) : [];
  const priceTyped = price.trim() === '' || priceFils !== null;
  const required = name.trim() !== '' && description.trim() !== '' && phone.trim() !== '';

  if (loadError !== null) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('provider.form.edit') }} />
        <Notice kind="attention">
          <AppText tone="onAttention">{formText(t, loadError)}</AppText>
        </Notice>
        <View style={layout.section}>
          <Button kind="secondary" label={t('provider.retry')} onPress={() => void load()} />
        </View>
      </Screen>
    );
  }

  if (loading || !lists) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('provider.form.edit') }} />
        <View style={styles.center}>
          <ActivityIndicator color={colors.highlight} />
          <AppText tone="muted">{t('provider.loading')}</AppText>
        </View>
      </Screen>
    );
  }
  // A refusal about boxes higher up is also named next to the button, where the provider tapped.
  const pinLabel = rule.locationRequired ? t('provider.form.pin') : t('provider.form.pinOptional');
  const above = checkAbove(t, error, {
    name: t('provider.form.name'),
    kind: provider.category === 'experience' ? t('provider.form.kind') : t('provider.form.type'),
    description: t('provider.form.description'),
    lng: pinLabel,
    lat: pinLabel,
    phone: t('apply.phone'),
    whatsapp: t('apply.whatsapp'),
    website: t('provider.form.website'),
    price_info: t('provider.form.priceRange'),
    price_fils: t('provider.form.price'),
    price_unit: t('provider.form.unit'),
    duration_min: t('provider.form.duration'),
    hours: t('provider.form.hours'),
  });
  return (
    <Screen
      footer={
        <View style={styles.footer}>
          <Problem text={above} />
          <Button
            label={busy ? t('common.wait') : t('provider.form.send')}
            onPress={() => void send()}
            disabled={busy || !required || !priceTyped}
          />
        </View>
      }
    >
      <Stack.Screen options={{ title: existing ? t('provider.form.edit') : t('provider.form.title') }} />
      <AppText variant="eyebrow" tone="highlight">
        {t(`apply.categories.${provider.category}`)}
      </AppText>
      <AppText tone="muted" style={layout.gapBelow}>
        {t('provider.form.intro')}
      </AppText>

      {added === '1' && (
        <View style={layout.gapBelow}>
          <Notice>
            <AppText>{t('provider.form.addedNotice')}</AppText>
          </Notice>
        </View>
      )}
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
      {existing?.live && (
        <View style={layout.gapBelow}>
          <Notice>
            <AppText>{t('provider.form.liveNote')}</AppText>
          </Notice>
        </View>
      )}

      <QualityCard quality={quality} />

      <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
        {t('provider.form.sections.listing')}
      </AppText>
      <TextField
        label={t('provider.form.name')}
        value={name}
        onChangeText={setName}
        maxLength={200}
        error={fieldText(t, error, 'name')}
      />
      {kindChoices.length > 0 && (
        <ChoiceList
          label={provider.category === 'experience' ? t('provider.form.kind') : t('provider.form.type')}
          options={kindChoices}
          value={kind}
          onChange={setKind}
          error={fieldText(t, error, 'kind')}
        />
      )}
      <TextField
        label={t('provider.form.description')}
        hint={`${t('provider.form.descriptionHint')} ${t('provider.form.characters', { count: description.trim().length })}`}
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={4000}
        error={fieldText(t, error, 'description')}
      />

      <View style={styles.part}>
        {existing ? (
          <ListingPhotos listing={existing} onChanged={(next) => setExisting(next)} />
        ) : (
          <>
            <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
              {t('provider.photos.title')}
            </AppText>
            <AppText tone="muted" style={layout.gapBelow}>
              {t('provider.photos.afterSend')}
            </AppText>
          </>
        )}
      </View>

      <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
        {t('provider.form.sections.price')}
      </AppText>
      {rule.priceInWords ? (
        <TextField
          label={t('provider.form.priceRange')}
          hint={t('provider.form.priceRangeHint')}
          value={priceInfo}
          onChangeText={setPriceInfo}
          maxLength={200}
          error={fieldText(t, error, 'price_info')}
        />
      ) : (
        <>
          <TextField
            label={t('provider.form.price')}
            hint={t('provider.form.priceHint')}
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            error={!priceTyped ? t('accountErrors.fields.number_invalid') : fieldText(t, error, 'price_fils')}
          />
          <ChoiceList
            label={t('provider.form.unit')}
            options={(lists?.price_unit ?? []).map((o) => ({ value: o.value, label: o.label }))}
            value={unit}
            onChange={setUnit}
            error={fieldText(t, error, 'price_unit')}
          />
        </>
      )}
      {rule.duration && (
        <TextField
          label={t('provider.form.duration')}
          hint={t('provider.form.durationHint')}
          value={duration}
          onChangeText={setDuration}
          keyboardType="number-pad"
          maxLength={5}
          error={fieldText(t, error, 'duration_min')}
        />
      )}

      <View style={styles.part}>
        <WeekEditor
          on={hoursOn}
          onToggle={setHoursOn}
          week={week}
          onChange={setWeek}
          note={hoursNote}
          onNote={setHoursNote}
          problem={hoursError}
        />
      </View>

      <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
        {t('provider.form.sections.location')}
      </AppText>
      <Card style={styles.block}>
        <View style={layout.row}>
          <MapPin color={colors.highlight} size={22} strokeWidth={2} />
          <AppText variant="strong" tone="text" style={styles.grow}>
            {rule.locationRequired ? t('provider.form.pin') : t('provider.form.pinOptional')}
          </AppText>
        </View>
        <AppText tone="muted" style={styles.small}>
          {pin ? t('provider.form.pinSet') : t('provider.form.pinNone')}
        </AppText>
        <View style={styles.pinActions}>
          <TextLink
            label={pin ? t('provider.form.pinChange') : t('provider.form.pinChoose')}
            onPress={() =>
              router.push({
                pathname: '/provider/pin',
                params: pin ? { lng: String(pin[0]), lat: String(pin[1]) } : {},
              })
            }
          />
          {pin && !rule.locationRequired && (
            <TextLink label={t('provider.form.pinRemove')} onPress={() => setPin(null)} />
          )}
        </View>
        <Problem text={fieldText(t, error, 'lng') ?? fieldText(t, error, 'lat')} />
      </Card>

      <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
        {t('provider.form.sections.contact')}
      </AppText>
      <TextField
        label={t('apply.phone')}
        hint={t('provider.form.phoneHint')}
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
        error={fieldText(t, error, 'phone')}
      />
      <TextField
        label={t('apply.whatsapp')}
        hint={t('provider.form.whatsappHint')}
        value={whatsapp}
        onChangeText={setWhatsapp}
        keyboardType="phone-pad"
        error={fieldText(t, error, 'whatsapp')}
      />
      <TextField
        label={t('provider.form.website')}
        value={website}
        onChangeText={setWebsite}
        placeholder="https://"
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        error={fieldText(t, error, 'website')}
      />

      <Problem text={formText(t, error, [...FIELDS, ...hoursFields])} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: space['2'] },
  center: { alignItems: 'center', gap: space['3'], paddingVertical: space['8'] },
  block: { marginBottom: space['5'] },
  grow: { flex: 1 },
  heading: { marginTop: space['4'], marginBottom: space['3'] },
  part: { marginTop: space['2'] },
  small: { marginTop: space['1'] },
  pinActions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space['5'] },
});
