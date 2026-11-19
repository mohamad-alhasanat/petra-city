// An activity's answers point at real things (Stages F3 and F4; Q182–Q193): their choices are in their lists, and the
// trail a tour or an experience follows is one of Petra City's published trails. Checked when the dashboard saves a
// listing and when a provider saves or sends one from Provider Mode.
import type { Knex } from 'knex';
import type { ExperienceAnswers, FieldProblem, OptionList, TourAnswers } from '@petra-city/shared';
import { optionValues } from './options.ts';

/** The answers kept as values of a choice list, and their list (Q187 dietary options; F3's three). */
export const ANSWER_LIST_FIELDS: readonly (readonly [
  'transport' | 'bring' | 'not_suitable' | 'dietary',
  OptionList,
])[] = [
  ['transport', 'tour_transport'],
  ['bring', 'bring_item'],
  ['not_suitable', 'not_suitable'],
  ['dietary', 'dietary'],
];

/**
 * What an activity's answers point at that is not there: a choice not in its list (a provider's own waiting choices
 * count for them, `chooser`), or a trail that is not published. `at` is the answers' path in the form.
 */
export async function answersKnownProblems(
  db: Knex,
  answers: TourAnswers | ExperienceAnswers | null | undefined,
  at: string,
  chooser?: string | null,
): Promise<FieldProblem[]> {
  if (!answers) return [];
  const problems: FieldProblem[] = [];
  for (const [key, list] of ANSWER_LIST_FIELDS) {
    const values = answers[key] ?? [];
    if (values.length === 0) continue;
    const known = await optionValues(db, list, chooser);
    if (values.some((value) => !known.has(value))) problems.push({ field: `${at}.${key}`, message: 'choice_required' });
  }
  // Who leads a Things To Do listing (Q191): one value of its list.
  const ledBy = 'led_by' in answers ? answers.led_by : null;
  if (ledBy && !(await optionValues(db, 'led_by', chooser)).has(ledBy)) {
    problems.push({ field: `${at}.led_by`, message: 'choice_required' });
  }
  if (answers.trail_id) {
    const trail = await db('trails').where({ id: answers.trail_id }).whereNotNull('published_data').first('id');
    if (!trail) problems.push({ field: `${at}.trail_id`, message: 'trail_unknown' });
  }
  return problems;
}
