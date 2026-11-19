// A tour's answers point at real things (Stage F3, Q182–Q184): their choices are in their lists, and the trail it
// follows is one of Petra City's published trails. Checked when the dashboard saves a tour and when a tour guide saves
// or sends one from Provider Mode.
import type { Knex } from 'knex';
import type { FieldProblem, OptionList, TourAnswers } from '@petra-city/shared';
import { optionValues } from './options.ts';

/** The tour's answers kept as values of a choice list, and their list. */
export const TOUR_LIST_FIELDS: readonly (readonly ['transport' | 'bring' | 'not_suitable', OptionList])[] = [
  ['transport', 'tour_transport'],
  ['bring', 'bring_item'],
  ['not_suitable', 'not_suitable'],
];

/**
 * What a tour's answers point at that is not there: a choice not in its list (a provider's own waiting choices count
 * for them, `chooser`), or a trail that is not published. `at` is the answers' path in the form.
 */
export async function tourKnownProblems(
  db: Knex,
  answers: TourAnswers | null | undefined,
  at: string,
  chooser?: string | null,
): Promise<FieldProblem[]> {
  if (!answers) return [];
  const problems: FieldProblem[] = [];
  for (const [key, list] of TOUR_LIST_FIELDS) {
    const values = answers[key] ?? [];
    if (values.length === 0) continue;
    const known = await optionValues(db, list, chooser);
    if (values.some((value) => !known.has(value))) problems.push({ field: `${at}.${key}`, message: 'choice_required' });
  }
  if (answers.trail_id) {
    const trail = await db('trails').where({ id: answers.trail_id }).whereNotNull('published_data').first('id');
    if (!trail) problems.push({ field: `${at}.trail_id`, message: 'trail_unknown' });
  }
  return problems;
}
