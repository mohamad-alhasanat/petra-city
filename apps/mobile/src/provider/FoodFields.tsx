// Food in Provider Mode (Stage F4; Mohamad, 2026-11-19, Q185–Q187, Q193; canvas screens 1 and 3): food served, and with
// it only, the sample menu in the provider's own words (one box, Q186) and the dietary options (an open list with "Add
// your own", Q187). Asked first in a Things To Do listing's step The experience, and at the end of a tour's The tour.
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { MENU_MAX, space } from '@petra-city/shared';
import type { TourInput } from '@petra-city/shared';
import { fieldText } from '../account/errors';
import { AppText } from '../ui';
import { Segmented } from '../ui/choices';
import { MultiChoiceList, Problem, TextField } from '../ui/form';
import { AddOwnOption, WaitingNote } from './AddOwnOption';
import type { FieldsProps } from './ListingFields';

type Said = 'yes' | 'no' | 'unsaid';
type FoodAnswers = Pick<TourInput, 'food' | 'menu' | 'dietary'>;

export function FoodFields({
  form,
  set,
  lists,
  error,
  addOption,
  answers,
}: Omit<FieldsProps, 'category'> & { answers: 'tour' | 'experience' }) {
  const { t } = useTranslation();
  const food: FoodAnswers = answers === 'tour' ? form.tour : form.experience;
  const setFood = (patch: Partial<FoodAnswers>) =>
    answers === 'tour' ? set('tour', { ...form.tour, ...patch }) : set('experience', { ...form.experience, ...patch });
  const problem = (key: string) => fieldText(t, error, `${answers}.${key}`);
  const served: Said = food.food === null ? 'unsaid' : food.food ? 'yes' : 'no';
  const options = (lists.dietary ?? []).map((o) => ({ value: o.value, label: o.label, waiting: o.waiting }));
  const dietaryLabel = t('provider.food.dietary');
  const tour = answers === 'tour';

  return (
    <>
      <View style={styles.question}>
        <AppText variant="strong" tone="text">
          {t('provider.food.served')}
        </AppText>
        <Segmented
          label={t('provider.food.served')}
          items={[
            { key: 'yes' as const, label: t('provider.form.yes') },
            { key: 'no' as const, label: t('provider.form.no') },
            { key: 'unsaid' as const, label: t('provider.form.unsaid') },
          ]}
          selected={served}
          onSelect={(value) =>
            // The sample menu and dietary options go with food served only (Q185).
            setFood(value === 'yes' ? { food: true } : { food: value === 'no' ? false : null, menu: null, dietary: [] })
          }
        />
        <AppText variant="small" tone="muted">
          {tour ? t('provider.food.servedHintTour') : t('provider.food.servedHint')}
        </AppText>
        <Problem text={problem('food')} />
      </View>
      {food.food === true && (
        <>
          <TextField
            label={t('provider.food.menu')}
            hint={tour ? t('provider.food.menuHintTour') : t('provider.food.menuHint')}
            value={food.menu ?? ''}
            onChangeText={(v) => setFood({ menu: v })}
            multiline
            maxLength={MENU_MAX}
            error={problem('menu')}
          />
          <MultiChoiceList
            label={dietaryLabel}
            hint={t('provider.food.dietaryHint')}
            options={options}
            values={food.dietary}
            onChange={(values) => setFood({ dietary: values })}
            empty={t('provider.form.listEmpty')}
            error={problem('dietary')}
            footer={
              addOption && (
                <AddOwnOption
                  shape="chip"
                  fieldLabel={dietaryLabel}
                  onAdd={async (words) => {
                    const option = await addOption('dietary', words);
                    if (!food.dietary.includes(option.value)) setFood({ dietary: [...food.dietary, option.value] });
                  }}
                />
              )
            }
          />
          <WaitingNote
            labels={(lists.dietary ?? [])
              .filter((o) => o.waiting && food.dietary.includes(o.value))
              .map((o) => o.label)}
          />
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  question: { gap: space['2'], marginBottom: space['5'] },
});
