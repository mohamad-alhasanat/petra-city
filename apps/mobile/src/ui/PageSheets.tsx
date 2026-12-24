// The Filters and Sort sheets of the five provider pages (Stage F1; canvas screens 4 and 5). The Filters sheet works on
// a copy: "Show N results" applies it (N counted live, offline), Clear all empties it, Close leaves the page as it was.
import { Info } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { formatJod, radius, space, touchTargetMin } from '@petra-city/shared';
import type { RankedCategory } from '@petra-city/shared';
import { optionLabel, orderedValues, unitLabel, useOptionLabels } from '../content/options';
import {
  DURATIONS,
  NO_FILTERS,
  PAGE_FILTERS,
  PAGE_SORTS,
  PRIVACY,
  RATING_STEPS,
  TOGGLES,
  TRIP_TOGGLES,
  filterListings,
  hiddenByUnit,
} from '../content/pages';
import { StepButton } from '../bookings/bookParts';
import type { FilterGroup, PageFilters, PageListing, PageOptions, SortKey, Toggle } from '../content/pages';
import { useTheme } from '../theme';
import { Segmented } from './choices';
import { AppText, Button } from './index';
import { kindListOfPage, kindWords, officialRatingWords } from './pages';
import { RangeSlider } from './RangeSlider';
import { Sheet } from './Sheet';

const JOD = 1000;

function ToggleChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      style={({ pressed }) => [
        styles.chip,
        on
          ? { backgroundColor: colors.highlightFill }
          : { backgroundColor: colors.bg, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth },
        pressed && styles.pressed,
      ]}
    >
      <AppText variant="strong" style={{ color: on ? colors.onHighlightFill : colors.text }}>
        {label}
      </AppText>
    </Pressable>
  );
}

function Section({ title, children, hint }: { title: string; children: ReactNode; hint?: string | null }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.section, { borderBottomColor: colors.border }]}>
      <AppText variant="strong" tone="text" header>
        {title}
      </AppText>
      {children}
      {hint ? (
        <AppText variant="small" tone="muted">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

function SwitchRow({
  label,
  hint,
  on,
  onChange,
}: {
  label: string;
  hint?: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  const { colors } = useTheme();
  // The whole row turns it on or off (F8 try-out: the switch alone is under 44 pt tall); the switch stays the one
  // element screen readers find.
  return (
    <Pressable onPress={() => onChange(!on)} accessible={false} style={styles.switchRow}>
      <View style={styles.grow}>
        <AppText tone="text">{label}</AppText>
        {hint ? (
          <AppText variant="small" tone="muted">
            {hint}
          </AppText>
        ) : null}
      </View>
      <Switch
        value={on}
        onValueChange={onChange}
        accessibilityLabel={label}
        trackColor={{ false: colors.border, true: colors.highlightFill }}
        thumbColor={on ? colors.onHighlightFill : colors.text}
        ios_backgroundColor={colors.border}
      />
    </Pressable>
  );
}

/** A count with minus and plus (who's travelling, Stage F7): nothing chosen reads "Any". */
function CountRow({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.switchRow}>
      <AppText tone="text" style={styles.grow}>
        {label}
      </AppText>
      <View style={styles.counter}>
        <StepButton
          label={t('bookings.who.fewer', { who: label })}
          disabled={value <= 0}
          onPress={() => onChange(value - 1)}
          minus
        />
        {value === 0 ? (
          <AppText variant="strong" tone="muted" style={styles.count}>
            {t('pages.trip.any')}
          </AppText>
        ) : (
          <AppText variant="title" tone="text" style={styles.count}>
            {String(value)}
          </AppText>
        )}
        <StepButton
          label={t('bookings.who.more', { who: label })}
          disabled={value >= max}
          onPress={() => onChange(value + 1)}
        />
      </View>
    </View>
  );
}

/** The Filters sheet: the page's filters that find something, the price in one unit at a time (Q177). */
export function FilterSheet({
  visible,
  category,
  listings,
  options,
  filters,
  at,
  onApply,
  onClose,
}: {
  visible: boolean;
  category: RankedCategory;
  listings: readonly PageListing[];
  options: PageOptions;
  filters: PageFilters;
  at: Date;
  onApply: (filters: PageFilters) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const labels = useOptionLabels();
  const [draft, setDraft] = useState<PageFilters>(filters);
  /** A section's divider, as `Section` draws it. */
  const divided = [styles.section, { borderBottomColor: colors.border }];
  // The unit the price section shows: the chosen one, else the page's most used.
  const [unit, setUnit] = useState<string | null>(filters.price?.unit ?? options.units[0]?.unit ?? null);
  useEffect(() => {
    if (!visible) return;
    setDraft(filters);
    setUnit(filters.price?.unit ?? options.units[0]?.unit ?? null);
  }, [visible, filters, options.units]);

  const results = filterListings(listings, draft, at).length;
  const hidden = hiddenByUnit(listings, draft, at);
  const set = (change: Partial<PageFilters>) => setDraft({ ...draft, ...change });
  const toggle = (values: readonly string[], value: string) =>
    values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
  const shown = (group: FilterGroup) => {
    if (group === 'services') return options.services.length > 0;
    if (group === 'party') return options.maxPassengers > 0;
    if (group === 'kinds') return options.kinds.length > 0;
    if (group === 'price') return options.units.length > 0;
    if (group === 'durations') return options.durations.length > 0;
    if (group === 'languages') return options.languages.length > 0;
    if (group === 'privacy') return options.privacy.length > 0;
    if (group === 'fitness') return options.fitness.length > 0;
    if (group === 'dietary') return options.dietary.length > 0;
    // A place to stay's (Stage F8).
    if (group === 'officialRating') return options.officialRatings.length > 0;
    if (group === 'bedrooms') return options.bedrooms.length > 0;
    if (group === 'facilities') return options.facilities.length > 0;
    // A restaurant's (Stage F10).
    if (group === 'priceLevel') return options.priceLevels.length > 0;
    if (group === 'meals') return options.meals.length > 0;
    if (group === 'features') return options.features.length > 0;
    return options[group];
  };
  const groups = PAGE_FILTERS[category].filter(shown);
  // A trip's toggles sit with who's travelling (Stage F7, canvas board 8); every other toggle at the end.
  const tripPage = groups.includes('services') || groups.includes('party');
  const allToggles = groups.filter((g): g is Toggle => (TOGGLES as readonly string[]).includes(g));
  const tripToggles = tripPage ? allToggles.filter((g) => TRIP_TOGGLES.includes(g)) : [];
  const toggles = allToggles.filter((g) => !tripToggles.includes(g));
  const tourFilters =
    (category === 'tour_guides' || category === 'things_to_do') &&
    groups.some((g) => ['privacy', 'fitness', 'pickup', 'ticket', 'afterDark', 'dietary', 'handsOn'].includes(g));
  const list = kindListOfPage(category);
  // A trip's price is for the whole vehicle, or per hour (Stage F7).
  const unitWords = (value: string) =>
    tripPage && value === 'trip' ? t('pages.trip.unitVehicle') : unitLabel(t, labels, value);
  const toggleHint = (g: Toggle) =>
    g === 'instant'
      ? t('pages.instantHint')
      : g === 'freeCancel'
        ? t('pages.freeCancelHint')
        : g === 'afterDark'
          ? t('pages.tour.afterDarkHint')
          : g === 'handsOn'
            ? t('pages.experience.handsOnHint')
            : g === 'wheelchairVehicle'
              ? t('pages.trip.wheelchairHint')
              : undefined;
  const range = options.units.find((u) => u.unit === unit) ?? null;
  // Restaurants (Stage F10, canvas board 1): their dietary options sit with what they serve, before the guest rating.
  const restaurants = category === 'restaurants';
  const dietarySection = groups.includes('dietary') && (
    <Section title={t('pages.dietary')} hint={restaurants ? t('pages.restaurant.dietaryHint') : null}>
      <View style={styles.chips}>
        {orderedValues(labels, 'dietary', options.dietary, [])
          .filter((d) => options.dietary.includes(d))
          .map((d) => (
            <ToggleChip
              key={d}
              label={optionLabel(labels, 'dietary', d, d.replaceAll('_', ' '))}
              on={draft.dietary.includes(d)}
              onPress={() => set({ dietary: toggle(draft.dietary, d) })}
            />
          ))}
      </View>
    </Section>
  );
  const low = draft.price && draft.price.unit === unit ? draft.price.min : (range?.min ?? 0);
  const high = draft.price && draft.price.unit === unit ? draft.price.max : (range?.max ?? 0);

  return (
    <Sheet
      visible={visible}
      title={t('pages.filtersButton')}
      subtitle={t(`categories.names.${category}`)}
      onClose={onClose}
      footer={
        <>
          <Pressable
            onPress={() => setDraft(NO_FILTERS)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
          >
            <AppText variant="button" tone="highlight" style={styles.underline}>
              {t('pages.clearAll')}
            </AppText>
          </Pressable>
          <View style={styles.grow}>
            <Button label={t('pages.show', { count: results })} onPress={() => onApply(draft)} />
          </View>
        </>
      }
    >
      {groups.includes('openNow') && (
        <View style={styles.section}>
          <SwitchRow label={t('pages.filters.openNow')} on={draft.openNow} onChange={(on) => set({ openNow: on })} />
        </View>
      )}
      {/* A trip's (Stage F7, canvas board 8): its service, who's travelling, then its toggles. */}
      {groups.includes('services') && (
        <Section title={t('pages.trip.service')}>
          <View style={styles.chips}>
            {options.services.map((s) => (
              <ToggleChip
                key={s}
                label={t(`pages.trip.services.${s}`)}
                on={draft.services.includes(s)}
                onPress={() => set({ services: toggle(draft.services, s) as typeof draft.services })}
              />
            ))}
          </View>
        </Section>
      )}
      {groups.includes('party') && (
        <Section title={t('pages.trip.who')} hint={t('pages.trip.whoHint')}>
          <CountRow
            label={t('pages.trip.passengers')}
            value={draft.passengers}
            max={options.maxPassengers}
            onChange={(passengers) => set({ passengers })}
          />
          {options.maxBags > 0 && (
            <CountRow
              label={t('pages.trip.bagsLabel')}
              value={draft.bags}
              max={options.maxBags}
              onChange={(bags) => set({ bags })}
            />
          )}
        </Section>
      )}
      {tripToggles.length > 0 && (
        <View style={styles.section}>
          {tripToggles.map((g) => (
            <SwitchRow
              key={g}
              label={t(`pages.filters.${g}`)}
              hint={toggleHint(g)}
              on={draft[g]}
              onChange={(on) => set({ [g]: on })}
            />
          ))}
        </View>
      )}
      {/* A place to stay's official rating (Stage F8, canvas board 4): never mixed with the guests' rating. */}
      {groups.includes('officialRating') && (
        <Section title={t('pages.stay.officialRating')} hint={t('pages.stay.officialRatingHint')}>
          <View style={styles.chips}>
            {orderedValues(labels, 'official_rating', options.officialRatings, [])
              .filter((r) => options.officialRatings.includes(r))
              .map((r) => (
                <ToggleChip
                  key={r}
                  label={officialRatingWords(labels, r, t)}
                  on={draft.officialRatings.includes(r)}
                  onPress={() => set({ officialRatings: toggle(draft.officialRatings, r) })}
                />
              ))}
          </View>
        </Section>
      )}
      {groups.includes('kinds') && (
        <Section title={t(category === 'things_to_do' ? 'pages.kind' : 'pages.type')}>
          <View style={styles.chips}>
            {orderedValues(labels, list, options.kinds, [])
              .filter((k) => options.kinds.includes(k))
              .map((k) => (
                <ToggleChip
                  key={k}
                  label={kindWords(labels, list, k, t)}
                  on={draft.kinds.includes(k)}
                  onPress={() => set({ kinds: toggle(draft.kinds, k) })}
                />
              ))}
          </View>
        </Section>
      )}
      {/* A restaurant's (Stage F10, canvas board 1): its price level, meals, dietary options, seating and features. */}
      {groups.includes('priceLevel') && (
        <Section title={t('pages.restaurant.priceLevel')} hint={t('pages.restaurant.priceLevelHint')}>
          <View style={styles.chips}>
            {options.priceLevels.map((level) => (
              <ToggleChip
                key={level}
                label={t(`pages.restaurant.levels.${level}`)}
                on={draft.priceLevels.includes(level)}
                onPress={() => set({ priceLevels: toggle(draft.priceLevels, level) as typeof draft.priceLevels })}
              />
            ))}
          </View>
        </Section>
      )}
      {groups.includes('meals') && (
        <Section title={t('pages.restaurant.meals')}>
          <View style={styles.chips}>
            {orderedValues(labels, 'meal', options.meals, [])
              .filter((m) => options.meals.includes(m))
              .map((m) => (
                <ToggleChip
                  key={m}
                  label={optionLabel(labels, 'meal', m, m.replaceAll('_', ' '))}
                  on={draft.meals.includes(m)}
                  onPress={() => set({ meals: toggle(draft.meals, m) })}
                />
              ))}
          </View>
        </Section>
      )}
      {restaurants && dietarySection}
      {groups.includes('features') && (
        <Section title={t('pages.restaurant.features')} hint={t('pages.restaurant.featuresHint')}>
          <View style={styles.chips}>
            {orderedValues(labels, 'restaurant_feature', options.features, [])
              .filter((x) => options.features.includes(x))
              .map((x) => (
                <ToggleChip
                  key={x}
                  label={optionLabel(labels, 'restaurant_feature', x, x.replaceAll('_', ' '))}
                  on={draft.features.includes(x)}
                  onPress={() => set({ features: toggle(draft.features, x) })}
                />
              ))}
          </View>
        </Section>
      )}
      {groups.includes('bedrooms') && (
        <Section title={t('pages.stay.bedroomsTitle')} hint={t('pages.stay.bedroomsHint')}>
          <View style={styles.chips}>
            {options.bedrooms.map((b) => (
              <ToggleChip
                key={b}
                label={b >= 3 ? t('pages.stay.bedroomsMoreShort', { count: b }) : String(b)}
                on={draft.bedrooms === b}
                onPress={() => set({ bedrooms: draft.bedrooms === b ? 0 : b })}
              />
            ))}
          </View>
        </Section>
      )}
      {groups.includes('facilities') && (
        <Section title={t('pages.stay.facilities')} hint={t('pages.stay.facilitiesHint')}>
          <View style={styles.chips}>
            {orderedValues(labels, 'facility', options.facilities, [])
              .filter((x) => options.facilities.includes(x))
              .map((x) => (
                <ToggleChip
                  key={x}
                  label={optionLabel(labels, 'facility', x, x)}
                  on={draft.facilities.includes(x)}
                  onPress={() => set({ facilities: toggle(draft.facilities, x) })}
                />
              ))}
          </View>
        </Section>
      )}
      {groups.includes('privacy') && (
        <Section title={t('pages.tour.privacy')}>
          <View style={styles.chips}>
            {PRIVACY.filter((p) => options.privacy.includes(p)).map((p) => (
              <ToggleChip
                key={p}
                label={t(`pages.tour.${p}`)}
                on={draft.privacy.includes(p)}
                onPress={() => set({ privacy: toggle(draft.privacy, p) as typeof draft.privacy })}
              />
            ))}
          </View>
        </Section>
      )}
      {groups.includes('price') && range && unit && (
        <Section title={t('pages.price')} hint={hidden > 0 ? t('pages.hiddenByUnit', { count: hidden }) : null}>
          {options.units.length > 1 && (
            <Segmented
              label={t('pages.priceUnit')}
              items={options.units.map((u) => ({ key: u.unit, label: unitWords(u.unit) }))}
              selected={unit}
              onSelect={(next) => {
                setUnit(next);
                if (draft.price) set({ price: null });
              }}
            />
          )}
          {options.units.length === 1 && (
            <AppText variant="small" tone="muted">
              {unitWords(unit)}
            </AppText>
          )}
          {/* Every listing in this unit at one price: that price once, and nothing to slide. */}
          <View style={styles.amounts}>
            <AppText variant="strong" tone="text">
              {t('pages.amount', { amount: formatJod(low) })}
            </AppText>
            {range.max > range.min && (
              <AppText variant="strong" tone="text">
                {t('pages.amount', { amount: formatJod(high) })}
              </AppText>
            )}
          </View>
          {range.max > range.min && (
            <RangeSlider
              min={Math.floor(range.min / JOD) * JOD}
              max={Math.ceil(range.max / JOD) * JOD}
              step={JOD}
              low={low}
              high={high}
              lowLabel={t('pages.lowest')}
              highLabel={t('pages.highest')}
              format={(v) => t('pages.amount', { amount: formatJod(v) })}
              onChange={(min, max) => {
                const full = min <= Math.floor(range.min / JOD) * JOD && max >= Math.ceil(range.max / JOD) * JOD;
                set({ price: full ? null : { unit, min, max } });
              }}
            />
          )}
        </Section>
      )}
      {groups.includes('durations') && (
        <Section title={t('pages.howLong')}>
          <View style={styles.chips}>
            {DURATIONS.filter((d) => options.durations.includes(d)).map((d) => (
              <ToggleChip
                key={d}
                label={t(`pages.durations.${d}`)}
                on={draft.durations.includes(d)}
                onPress={() => set({ durations: toggle(draft.durations, d) as typeof draft.durations })}
              />
            ))}
          </View>
        </Section>
      )}
      {groups.includes('fitness') && (
        <Section title={t('pages.tour.fitnessTitle')}>
          <View style={styles.chips}>
            {options.fitness.map((level) => (
              <ToggleChip
                key={level}
                label={optionLabel(labels, 'fitness', level, t(`pages.tour.level.${level}`))}
                on={draft.fitness.includes(level)}
                onPress={() => set({ fitness: toggle(draft.fitness, level) as typeof draft.fitness })}
              />
            ))}
          </View>
        </Section>
      )}
      {groups.includes('rating') && (
        <Section title={t('pages.rating')} hint={t('pages.ratingHint')}>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {[null, ...RATING_STEPS].map((step) => (
              <ToggleChip
                key={String(step)}
                label={step === null ? t('pages.ratingAny') : t('pages.ratingAtLeast', { rating: step })}
                on={draft.rating === step}
                onPress={() => set({ rating: step })}
              />
            ))}
          </View>
        </Section>
      )}
      {groups.includes('languages') && (
        <Section title={t('pages.language')}>
          <View style={styles.chips}>
            {orderedValues(labels, 'language', options.languages, [])
              .filter((l) => options.languages.includes(l))
              .map((l) => (
                <ToggleChip
                  key={l}
                  label={optionLabel(labels, 'language', l, l)}
                  on={draft.languages.includes(l)}
                  onPress={() => set({ languages: toggle(draft.languages, l) })}
                />
              ))}
          </View>
        </Section>
      )}
      {!restaurants && dietarySection}
      {toggles.filter((g) => g !== 'openNow').length > 0 && (
        <View style={divided}>
          {toggles
            .filter((g) => g !== 'openNow')
            .map((g) => (
              <SwitchRow
                key={g}
                label={t(`pages.filters.${g}`)}
                hint={toggleHint(g)}
                on={draft[g]}
                onChange={(on) => set({ [g]: on })}
              />
            ))}
        </View>
      )}
      {tourFilters && (
        <AppText variant="small" tone="muted" style={divided}>
          {category === 'tour_guides' ? t('pages.tour.unanswered') : t('pages.experience.unanswered')}
        </AppText>
      )}
      {tripPage && (
        <AppText variant="small" tone="muted" style={divided}>
          {t(
            groups.includes('services')
              ? groups.includes('childSeat')
                ? 'pages.trip.notBookedFiltered'
                : 'pages.trip.notBookedFilteredNoSeats'
              : groups.includes('childSeat')
                ? 'pages.trip.notBookedFilteredNoService'
                : 'pages.trip.notBookedFilteredParty',
          )}
        </AppText>
      )}
      {restaurants && (groups.includes('priceLevel') || groups.includes('meals') || groups.includes('features')) && (
        <AppText variant="small" tone="muted" style={divided}>
          {t('pages.restaurant.unanswered')}
        </AppText>
      )}
    </Sheet>
  );
}

/** The Sort sheet: the Petra City order first, with "How we order results". */
export function SortSheet({
  visible,
  category,
  sort,
  locationOff,
  onSelect,
  onInfo,
  onClose,
}: {
  visible: boolean;
  category: RankedCategory;
  sort: SortKey;
  /** The visitor said no to their location: Nearest says how to turn it on. */
  locationOff: boolean;
  onSelect: (sort: SortKey) => void;
  onInfo: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Sheet visible={visible} title={t('pages.sortBy')} onClose={onClose}>
      <View accessibilityRole="radiogroup">
        {PAGE_SORTS[category].map((key) => {
          const on = key === sort;
          // A restaurant's price is its level (Stage F10): Budget first.
          const hint =
            key === 'nearest' && locationOff
              ? t('pages.sortHints.locationOff')
              : key === 'price' && category === 'restaurants'
                ? t('pages.sortHints.priceLevel')
                : t(`pages.sortHints.${key}`);
          return (
            <View key={key}>
              <Pressable
                onPress={() => onSelect(key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${t(`pages.sorts.${key}`)}. ${hint}`}
                style={({ pressed }) => [styles.radio, { borderBottomColor: colors.border }, pressed && styles.pressed]}
              >
                <View style={[styles.dot, { borderColor: on ? colors.highlight : colors.textMuted }]}>
                  {on && <View style={[styles.dotInner, { backgroundColor: colors.highlight }]} />}
                </View>
                <View style={styles.grow}>
                  <AppText variant="strong" tone="text">
                    {t(`pages.sorts.${key}`)}
                  </AppText>
                  <AppText variant="small" tone="muted">
                    {hint}
                  </AppText>
                </View>
              </Pressable>
              {key === 'order' && (
                <Pressable
                  onPress={onInfo}
                  accessibilityRole="link"
                  style={({ pressed }) => [styles.infoLink, pressed && styles.pressed]}
                >
                  <Info color={colors.highlight} size={18} strokeWidth={2} />
                  <AppText variant="strong" tone="highlight">
                    {t('order.title')}
                  </AppText>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  counter: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  count: { minWidth: space['8'] + space['4'], textAlign: 'center' },
  section: { paddingVertical: space['4'], gap: space['3'], borderBottomWidth: StyleSheet.hairlineWidth },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2'] },
  chip: {
    minHeight: touchTargetMin,
    minWidth: touchTargetMin,
    alignItems: 'center',
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
  grow: { flex: 1 },
  switchRow: { minHeight: touchTargetMin + space['3'], flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  amounts: { flexDirection: 'row', justifyContent: 'space-between' },
  clear: { minHeight: touchTargetMin, justifyContent: 'center', paddingHorizontal: space['2'] },
  underline: { textDecorationLine: 'underline' },
  radio: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space['3'] + space['1'] / 2,
    paddingVertical: space['3'],
    minHeight: touchTargetMin,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dot: {
    width: space['5'] + space['1'] / 2,
    height: space['5'] + space['1'] / 2,
    marginTop: space['1'] / 4,
    borderRadius: radius.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotInner: { width: space['2'] + space['1'] / 2, height: space['2'] + space['1'] / 2, borderRadius: radius.full },
  infoLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
    minHeight: touchTargetMin,
    paddingStart: space['8'] + space['1'],
  },
});
