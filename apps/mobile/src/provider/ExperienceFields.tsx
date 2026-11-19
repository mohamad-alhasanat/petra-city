// A Things To Do listing's own questions in Provider Mode (Stage F4; Mohamad, 2026-11-19, Q185–Q191; canvas screens 1
// and 2): food, how visitors take part, who leads it, where it takes place (the meeting point, or somewhere else with
// its own pin and words, so visitors can press Go to reach it), then the tour's questions (Q188 B). Asked in Add a
// listing's step The experience and in Change a listing. Every answer is optional: visitors see only what is answered.
import { useRouter } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { PARTICIPATION, TOUR_WORDS_MAX, space } from '@petra-city/shared';
import type { ExperienceInput } from '@petra-city/shared';
import { fieldText } from '../account/errors';
import { useTheme } from '../theme';
import { AppText, Card } from '../ui';
import { Segmented } from '../ui/choices';
import { TextLink } from '../ui/detail';
import { ChoiceList, Problem, TextField } from '../ui/form';
import { AddOwnOption, WaitingNote } from './AddOwnOption';
import { FoodFields } from './FoodFields';
import type { FieldsProps } from './ListingFields';
import { TourFields } from './TourFields';

/** "Not said" among the choices of one: never a value of a list (theirs are words in lower case with underscores). */
const UNSAID = 'unsaid';

export function ExperienceFields(props: Omit<FieldsProps, 'category'>) {
  const { form, set, lists, error, addOption } = props;
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const answers = form.experience;
  const setAnswers = (patch: Partial<ExperienceInput>) => set('experience', { ...answers, ...patch });
  const problem = (key: string) => fieldText(t, error, `experience.${key}`);
  const leaders = (lists.led_by ?? []).map((o) => ({ value: o.value, label: o.label }));
  // A value no longer in the list (renamed away) stays shown, so the provider sees what is chosen.
  if (answers.led_by && !leaders.some((o) => o.value === answers.led_by)) {
    leaders.push({ value: answers.led_by, label: answers.led_by.replaceAll('_', ' ') });
  }

  return (
    <>
      <FoodFields {...props} answers="experience" />

      <View style={styles.question}>
        <AppText variant="strong" tone="text">
          {t('provider.experience.participation')}
        </AppText>
        <Segmented
          label={t('provider.experience.participation')}
          items={[
            ...PARTICIPATION.map((way) => ({ key: way, label: t(`provider.experience.ways.${way}`) })),
            { key: UNSAID, label: t('provider.form.unsaid') },
          ]}
          selected={answers.participation ?? UNSAID}
          onSelect={(value) => setAnswers({ participation: value === UNSAID ? null : value })}
        />
        <AppText variant="small" tone="muted">
          {t('provider.experience.participationHint')}
        </AppText>
        <Problem text={problem('participation')} />
      </View>

      <ChoiceList
        label={t('provider.experience.ledBy')}
        hint={t('provider.experience.ledByHint')}
        options={[...leaders, { value: UNSAID, label: t('provider.form.unsaid') }]}
        value={answers.led_by ?? UNSAID}
        onChange={(value) => setAnswers({ led_by: value === UNSAID ? null : value })}
        error={problem('led_by')}
        footer={
          addOption && (
            <AddOwnOption
              shape="row"
              fieldLabel={t('provider.experience.ledByOwn')}
              onAdd={async (words) => setAnswers({ led_by: (await addOption('led_by', words)).value })}
            />
          )
        }
      />
      <WaitingNote
        labels={(lists.led_by ?? []).filter((o) => o.waiting && o.value === answers.led_by).map((o) => o.label)}
      />

      <ChoiceList
        label={t('provider.experience.venue')}
        options={[
          { value: 'meeting_point', label: t('provider.experience.venueMeeting') },
          { value: 'elsewhere', label: t('provider.experience.venueElsewhere') },
          { value: UNSAID, label: t('provider.form.unsaid') },
        ]}
        value={answers.venue ?? UNSAID}
        onChange={(value) =>
          // The place's words and pin go with "somewhere else" only (Q189).
          setAnswers(
            value === 'elsewhere'
              ? { venue: 'elsewhere' }
              : { venue: value === UNSAID ? null : value, venue_info: null, venue_location: null },
          )
        }
        error={problem('venue')}
      />
      {answers.venue === 'elsewhere' && (
        <>
          <Card style={styles.block}>
            <View style={styles.row}>
              <MapPin color={colors.highlight} size={22} strokeWidth={2} />
              <AppText variant="strong" tone="text" style={styles.grow}>
                {answers.venue_location ? t('provider.experience.venuePinSet') : t('provider.experience.venuePinNone')}
              </AppText>
            </View>
            <TextLink
              label={answers.venue_location ? t('provider.form.pinChange') : t('provider.form.pinChoose')}
              onPress={() =>
                router.push({
                  pathname: '/provider/pin',
                  params: answers.venue_location
                    ? {
                        for: 'venue',
                        lng: String(answers.venue_location[0]),
                        lat: String(answers.venue_location[1]),
                      }
                    : { for: 'venue' },
                })
              }
            />
            <Problem text={problem('venue_location')} />
          </Card>
          <TextField
            label={t('provider.experience.venueInfo')}
            hint={t('provider.experience.venueInfoHint')}
            value={answers.venue_info ?? ''}
            onChangeText={(v) => setAnswers({ venue_info: v })}
            maxLength={TOUR_WORDS_MAX}
            error={problem('venue_info')}
          />
        </>
      )}

      <TourFields {...props} answers="experience" />
    </>
  );
}

const styles = StyleSheet.create({
  question: { gap: space['2'], marginBottom: space['5'] },
  block: { marginBottom: space['5'], gap: space['1'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  grow: { flex: 1 },
});
