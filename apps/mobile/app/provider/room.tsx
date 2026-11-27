// Provider Mode → one room type of a place to stay (Stage F8; Mohamad, 2026-11-24/25, Q220–Q226; canvas board 3): the
// name guests see, how many rooms of it, a whole place with its bedrooms (Q168), who fits ("sleeps" and "at most
// adults": children fill the rest, Q221), its beds, size and what is in the room, breakfast (Q223), extra beds with
// their price per night and free cribs (Q222), up to 3 of the listing's own photos (Q226) and its price per night for
// the whole room (Q225). Saved into Rooms and prices, which sends it with the listing; the API checks it. Booked in the
// app from Stage F9 (canvas board 7): its prices for chosen dates (Q233) and the fewest nights a stay takes (Q235).
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  BREAKFAST_CHOICES,
  COMMISSION_PERCENT,
  MAX_BEDROOMS,
  MAX_BEDS_OF_TYPE,
  MAX_BED_KINDS,
  MAX_EXTRA_BEDS,
  MAX_MIN_NIGHTS,
  MAX_ROOM_PHOTOS,
  MAX_ROOM_SLEEPS,
  MAX_ROOMS_OF_TYPE,
  VERSION_NAME_MAX,
  formatJod,
  parseJod,
  providerShareFils,
  radius,
  space,
} from '@petra-city/shared';
import type { BreakfastChoice } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import type { RoomBedDraft, RoomDraft, SeasonDraft } from '../../src/provider/draft';
import { wholeNumber } from '../../src/provider/draft';
import { FormHeading, NumberStepper } from '../../src/provider/ListingFields';
import { saveRoom } from '../../src/provider/rooms';
import { SeasonsField } from '../../src/provider/SeasonsField';
import type { RoomBox, RoomChoice, RoomPhoto } from '../../src/provider/rooms';
import { useTheme } from '../../src/theme';
import { RemoveAsk } from '../../src/provider/RemoveAsk';
import { AppText, Button, Card, Screen } from '../../src/ui';
import { ChoiceList, MultiChoiceList, Problem, SwitchField, TextField } from '../../src/ui/form';

/** A route parameter's JSON, or the fallback when it is missing or unreadable. */
function parsed<T>(text: string | undefined, fallback: T): T {
  try {
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function ListingRoom() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { authedSource } = useAccount();
  const params = useLocalSearchParams<{
    index: string;
    fresh?: string;
    room?: string;
    problems?: string;
    features?: string;
    beds?: string;
    photos?: string;
  }>();
  const index = Number(params.index ?? 0);
  const fresh = params.fresh === '1';
  const start = parsed<RoomDraft | null>(params.room, null);
  const featureChoices = parsed<RoomChoice[]>(params.features, []);
  const bedChoices = parsed<RoomChoice[]>(params.beds, []);
  const gallery = parsed<RoomPhoto[]>(params.photos, []);
  /** Each box's problem from the last send (cleared once the box changes). */
  const [sent, setSent] = useState(parsed<Partial<Record<RoomBox, string>>>(params.problems, {}));
  const [name, setName] = useState(start?.name ?? '');
  const [count, setCount] = useState(start?.count ?? '1');
  const [wholePlace, setWholePlace] = useState(start?.wholePlace ?? false);
  const [bedrooms, setBedrooms] = useState(start?.bedrooms ?? '');
  const [beds, setBeds] = useState<readonly RoomBedDraft[]>(start?.beds ?? []);
  const [sleeps, setSleeps] = useState(start?.sleeps ?? '');
  const [maxAdults, setMaxAdults] = useState(start?.maxAdults ?? '');
  const [size, setSize] = useState(start?.size ?? '');
  const [features, setFeatures] = useState<readonly string[]>(start?.features ?? []);
  const [breakfast, setBreakfast] = useState<BreakfastChoice | null>(start?.breakfast ?? null);
  const [extraBeds, setExtraBeds] = useState(start?.extraBeds ?? '0');
  const [extraBedPrice, setExtraBedPrice] = useState(start?.extraBedPrice ?? '');
  const [cribs, setCribs] = useState(start?.cribs ?? false);
  // Only photos the listing still has (one deleted meanwhile drops out).
  const [photos, setPhotos] = useState<readonly string[]>(
    (start?.photos ?? []).filter((id) => gallery.some((p) => p.id === id)),
  );
  const [price, setPrice] = useState(start?.price ?? '');
  const [minNights, setMinNights] = useState(start?.minNights ?? '1');
  const [seasons, setSeasons] = useState<readonly SeasonDraft[]>(start?.seasons ?? []);
  const [checked, setChecked] = useState(false);

  const changed = (box: RoomBox) => setSent((s) => ({ ...s, [box]: undefined }));
  const fils = parseJod(price);
  const extraFils = parseJod(extraBedPrice);
  const extra = wholeNumber(extraBeds);
  const notNumber = t('accountErrors.fields.number_invalid');
  const typedWhole = (text: string) => text.trim() === '' || wholeNumber(text) !== null;
  const sleepsN = wholeNumber(sleeps);
  const adultsN = wholeNumber(maxAdults);
  // Only what is typed wrong stops saving; what is missing is named when the listing is sent.
  const problems = {
    count: typedWhole(count) ? null : notNumber,
    bedrooms: !wholePlace || typedWhole(bedrooms) ? null : notNumber,
    sleeps: typedWhole(sleeps) ? null : notNumber,
    maxAdults: !typedWhole(maxAdults)
      ? notNumber
      : sleepsN !== null && adultsN !== null && adultsN > sleepsN
        ? t('provider.stay.adultsTooMany')
        : null,
    size: typedWhole(size) ? null : notNumber,
    extraBeds: typedWhole(extraBeds) ? null : notNumber,
    extraBedPrice: extraBedPrice.trim() === '' || extraFils !== null ? null : notNumber,
    beds: beds.every((b) => wholeNumber(b.count) !== null) ? null : notNumber,
    price: price.trim() === '' || fils !== null ? null : notNumber,
    minNights: typedWhole(minNights) ? null : notNumber,
  };
  const shown = (box: keyof typeof problems) => (checked ? problems[box] : null) ?? sent[box] ?? null;
  const blocked = Object.values(problems).some((p) => p !== null);
  const boxLabels: Record<keyof typeof problems, string> = {
    count: t('provider.stay.count'),
    bedrooms: t('provider.stay.bedrooms'),
    sleeps: t('provider.stay.sleeps'),
    maxAdults: t('provider.stay.maxAdults'),
    size: t('provider.stay.size'),
    extraBeds: t('provider.stay.extraBeds'),
    extraBedPrice: t('provider.stay.extraBedPrice'),
    beds: t('provider.stay.beds'),
    price: t('provider.stay.price'),
    minNights: t('provider.stay.minNights'),
  };
  const wrongBoxes = (Object.keys(problems) as (keyof typeof problems)[])
    .filter((box) => problems[box] !== null)
    .map((box) => boxLabels[box])
    .join(', ');

  function save() {
    setChecked(true);
    if (blocked || !start) return;
    saveRoom(index, {
      id: start.id,
      name: name.trim(),
      count: count.trim(),
      wholePlace,
      bedrooms: wholePlace ? bedrooms.trim() : '',
      beds,
      sleeps: sleeps.trim(),
      maxAdults: maxAdults.trim(),
      size: size.trim(),
      features,
      breakfast,
      extraBeds: extraBeds.trim(),
      extraBedPrice: extra !== null && extra > 0 ? extraBedPrice.trim() : '',
      cribs,
      photos,
      price: price.trim(),
      minNights: minNights.trim() || '1',
      seasons: [...seasons],
    });
    router.back();
  }

  const bedLabel = (type: string) => bedChoices.find((c) => c.value === type)?.label ?? type;
  const bedCount = (type: string) => beds.find((b) => b.type === type)?.count ?? '1';
  return (
    <Screen
      footer={
        <View style={styles.footer}>
          {checked && blocked && <Problem text={t('accountErrors.checkAbove', { fields: wrongBoxes })} />}
          <Button label={t('provider.stay.saveRoom')} onPress={save} />
          {!fresh && (
            <RemoveAsk
              label={t('provider.stay.removeRoom')}
              question={t('provider.stay.removeRoomAsk')}
              onRemove={() => {
                saveRoom(index, null);
                router.back();
              }}
            />
          )}
        </View>
      }
    >
      <Stack.Screen options={{ title: t('provider.stay.roomNumber', { n: index + 1 }) }} />
      <TextField
        label={t('provider.stay.roomName')}
        hint={t('provider.stay.roomNameHint')}
        value={name}
        onChangeText={(v) => {
          setName(v);
          changed('name');
        }}
        maxLength={VERSION_NAME_MAX}
        error={sent.name ?? null}
      />
      <NumberStepper
        label={t('provider.stay.count')}
        hint={t('provider.stay.countHint')}
        value={count}
        onChange={(v) => {
          setCount(v);
          changed('count');
        }}
        min={1}
        max={MAX_ROOMS_OF_TYPE}
        error={shown('count')}
      />
      <SwitchField
        label={t('provider.stay.wholePlace')}
        hint={t('provider.stay.wholePlaceHint')}
        value={wholePlace}
        onChange={(v) => {
          setWholePlace(v);
          changed('wholePlace');
        }}
        error={sent.wholePlace ?? null}
      />
      {wholePlace && (
        <NumberStepper
          label={t('provider.stay.bedrooms')}
          value={bedrooms}
          onChange={(v) => {
            setBedrooms(v);
            changed('bedrooms');
          }}
          min={1}
          max={MAX_BEDROOMS}
          error={shown('bedrooms')}
        />
      )}

      <FormHeading>{t('provider.stay.whoFits')}</FormHeading>
      <NumberStepper
        label={t('provider.stay.sleeps')}
        value={sleeps}
        onChange={(v) => {
          setSleeps(v);
          changed('sleeps');
        }}
        min={1}
        max={MAX_ROOM_SLEEPS}
        error={shown('sleeps')}
      />
      <NumberStepper
        label={t('provider.stay.maxAdults')}
        value={maxAdults}
        onChange={(v) => {
          setMaxAdults(v);
          changed('maxAdults');
        }}
        min={1}
        max={MAX_ROOM_SLEEPS}
        error={shown('maxAdults')}
      />
      <AppText variant="small" tone="muted" style={styles.note}>
        {t('provider.stay.fitsNote')}
      </AppText>

      <FormHeading>{t('provider.stay.beds')}</FormHeading>
      <MultiChoiceList
        label={t('provider.stay.bedTypes')}
        options={bedChoices}
        values={beds.map((b) => b.type)}
        onChange={(types) => {
          setBeds(types.map((type) => ({ type, count: bedCount(type) })));
          changed('beds');
        }}
        max={MAX_BED_KINDS}
        maxText={t('provider.stay.bedsFull', { max: MAX_BED_KINDS })}
        empty={t('provider.form.listEmpty')}
        error={shown('beds')}
      />
      {beds.map((b) => (
        <NumberStepper
          key={b.type}
          label={t('provider.stay.howMany', { bed: bedLabel(b.type) })}
          value={b.count}
          onChange={(v) => {
            setBeds(beds.map((x) => (x.type === b.type ? { ...x, count: v } : x)));
            changed('beds');
          }}
          min={1}
          max={MAX_BEDS_OF_TYPE}
        />
      ))}
      <TextField
        label={t('provider.stay.size')}
        value={size}
        onChangeText={(v) => {
          setSize(v);
          changed('size');
        }}
        keyboardType="number-pad"
        error={shown('size')}
      />
      <MultiChoiceList
        label={t('provider.stay.features')}
        options={featureChoices}
        values={features}
        onChange={(v) => {
          setFeatures(v);
          changed('features');
        }}
        empty={t('provider.form.listEmpty')}
        error={sent.features ?? null}
      />
      <ChoiceList
        label={t('provider.stay.breakfast')}
        options={BREAKFAST_CHOICES.map((value) => ({ value, label: t(`provider.stay.breakfastValues.${value}`) }))}
        value={breakfast}
        onChange={(v) => {
          setBreakfast(v);
          changed('breakfast');
        }}
        error={sent.breakfast ?? null}
      />

      <FormHeading>{t('provider.stay.extras')}</FormHeading>
      <NumberStepper
        label={t('provider.stay.extraBeds')}
        value={extraBeds}
        onChange={(v) => {
          setExtraBeds(v);
          changed('extraBeds');
        }}
        min={0}
        max={MAX_EXTRA_BEDS}
        error={shown('extraBeds')}
      />
      {extra !== null && extra > 0 && (
        <TextField
          label={t('provider.stay.extraBedPrice')}
          hint={t('provider.stay.extraBedPriceHint', {
            sleeps: (sleepsN ?? 0) + extra,
          })}
          value={extraBedPrice}
          onChangeText={(v) => {
            setExtraBedPrice(v);
            changed('extraBedPrice');
          }}
          keyboardType="decimal-pad"
          error={shown('extraBedPrice')}
        />
      )}
      <SwitchField
        label={t('provider.stay.cribs')}
        hint={t('provider.stay.cribsHint')}
        value={cribs}
        onChange={(v) => {
          setCribs(v);
          changed('cribs');
        }}
        error={sent.cribs ?? null}
      />

      <FormHeading>{t('provider.stay.photos')}</FormHeading>
      <AppText variant="small" tone="muted" style={styles.note}>
        {gallery.length === 0 ? t('provider.stay.photosNone') : t('provider.stay.photosHint', { max: MAX_ROOM_PHOTOS })}
      </AppText>
      {gallery.length > 0 && (
        <View style={styles.photos}>
          {gallery.map((photo, i) => {
            const at = photos.indexOf(photo.id);
            const picked = at >= 0;
            const full = !picked && photos.length >= MAX_ROOM_PHOTOS;
            return (
              <Pressable
                key={photo.id}
                onPress={() => {
                  setPhotos(picked ? photos.filter((p) => p !== photo.id) : [...photos, photo.id]);
                  changed('photos');
                }}
                disabled={full}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: picked, disabled: full }}
                accessibilityLabel={t('provider.stay.photoLabel', { n: i + 1 })}
                style={[
                  styles.photo,
                  { borderColor: picked ? colors.highlight : colors.border, opacity: full ? 0.45 : 1 },
                ]}
              >
                <Image source={authedSource(photo.url)} style={styles.photoImage} contentFit="cover" />
                {picked && (
                  <View style={[styles.photoMark, { backgroundColor: colors.highlight }]}>
                    <AppText variant="small" style={{ color: colors.bg }}>
                      {String(at + 1)}
                    </AppText>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      )}
      <Problem text={sent.photos ?? null} />

      <TextField
        label={t('provider.stay.price')}
        hint={t(wholePlace ? 'provider.stay.priceHintPlace' : 'provider.stay.priceHint')}
        value={price}
        onChangeText={(v) => {
          setPrice(v);
          changed('price');
        }}
        keyboardType="decimal-pad"
        error={shown('price')}
      />
      {fils !== null && fils > 0 && (
        <Card style={styles.block}>
          <AppText variant="small" tone="muted">
            {t('provider.form.splitTitle')}
          </AppText>
          <AppText variant="strong" tone="text">
            {t('provider.form.split', {
              price: formatJod(fils),
              percent: COMMISSION_PERCENT,
              yours: formatJod(providerShareFils(fils)),
            })}
          </AppText>
        </Card>
      )}

      {/* Booking (Stage F9, canvas board 7): prices for chosen dates, then the fewest nights. */}
      <FormHeading>{t('provider.stay.seasons')}</FormHeading>
      <SeasonsField
        seasons={seasons}
        onChange={(next) => {
          setSeasons(next);
          changed('seasons');
        }}
        error={sent.seasons ?? null}
      />
      <FormHeading>{t('provider.stay.minNightsTitle')}</FormHeading>
      <NumberStepper
        label={t('provider.stay.minNights')}
        hint={t('provider.stay.minNightsHint', { max: MAX_MIN_NIGHTS })}
        value={minNights}
        onChange={(v) => {
          setMinNights(v);
          changed('minNights');
        }}
        min={1}
        max={MAX_MIN_NIGHTS}
        error={shown('minNights')}
      />
      {(wholeNumber(minNights) ?? 1) > 1 && (
        <AppText variant="small" tone="muted" style={styles.note}>
          {t('provider.stay.minNightsNote', { count: wholeNumber(minNights) ?? 1 })}
        </AppText>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { marginTop: -space['3'], marginBottom: space['5'] },
  block: { marginBottom: space['5'], gap: space['1'] },
  footer: { gap: space['3'] },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: space['3'], marginBottom: space['3'] },
  photo: {
    width: 96,
    height: 96,
    borderRadius: radius.md,
    borderWidth: 2,
    overflow: 'hidden',
  },
  photoImage: { width: '100%', height: '100%' },
  photoMark: {
    position: 'absolute',
    top: space['1'],
    end: space['1'],
    width: 24,
    height: 24,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
