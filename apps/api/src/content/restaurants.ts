// Restaurants, Petra City's part (Stage F10; Mohamad approved the canvas and the plan on 2026-11-27, Q238–Q245).
//
// A restaurant's answers and menu are kept in its `details.restaurant` (no column of their own): the dashboard's save and
// the provider's save and send check here that every value it chose is in its list (Q88).
import type { Knex } from 'knex';
import type { FieldProblem, OptionList, RestaurantAnswers } from '@petra-city/shared';
import { optionValues } from './options.ts';

/**
 * What a restaurant's answers point at that is not in its list (Q88): a meal not in `meal`, a seating or feature option
 * not in `restaurant_feature`, a dietary option not in `dietary` (a provider's own waiting option counts for their
 * restaurant's own answer, `chooser`, Q143), or a dish's tag that is not one of Petra City's own dietary options (plan
 * approved 2026-11-27: dish tags take approved options only). `at` is the answers' path in the form; `chooser` as for
 * optionValues (undefined: the dashboard, which may choose any).
 */
export async function restaurantKnownProblems(
  db: Knex,
  answers: RestaurantAnswers | null | undefined,
  at: string,
  chooser?: string | null,
): Promise<FieldProblem[]> {
  if (!answers) return [];
  const problems: FieldProblem[] = [];
  const check = async (values: readonly string[], list: OptionList, field: string) => {
    if (values.length === 0) return;
    const known = await optionValues(db, list, chooser);
    if (values.some((v) => !known.has(v))) problems.push({ field: `${at}.${field}`, message: 'choice_required' });
  };
  await check(answers.meals ?? [], 'meal', 'meals');
  await check(answers.features ?? [], 'restaurant_feature', 'features');
  await check(answers.dietary ?? [], 'dietary', 'dietary');
  const tagged = (answers.menu ?? []).flatMap((s, i) =>
    s.dishes.flatMap((d, j) => ((d.dietary ?? []).length > 0 ? [{ i, j, tags: d.dietary ?? [] }] : [])),
  );
  if (tagged.length > 0) {
    const own = await optionValues(db, 'dietary', null);
    for (const { i, j, tags } of tagged) {
      if (tags.some((v) => !own.has(v))) {
        problems.push({ field: `${at}.menu.${i}.dishes.${j}.dietary`, message: 'choice_required' });
      }
    }
  }
  return problems;
}
