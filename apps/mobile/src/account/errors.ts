// Words for the API's refusals on the account screens (step M1.3), in the app's own strings (src/i18n/en.json →
// accountErrors). A field problem shows under its box; anything else above the button.
import type { TFunction } from 'i18next';
import { AccountApiError, fieldProblem } from './api';

/** The words for one field's problem, or undefined. */
export function fieldText(t: TFunction, error: unknown, field: string): string | undefined {
  const code = fieldProblem(error, field);
  return code
    ? t(`accountErrors.fields.${code}`, { defaultValue: t('accountErrors.fields.value_invalid') })
    : undefined;
}

/**
 * When a send is refused for problems in boxes higher up a long form, the words shown next to the button, naming those
 * boxes ("Check above: Description, The price is"), so the refusal is seen where the person tapped (Mohamad,
 * 2026-11-07). Null when there is none. `labels` names each field; a nested field (`hours.periods.0…`) goes by its
 * first part.
 */
export function checkAbove(t: TFunction, error: unknown, labels: Readonly<Record<string, string>>): string | null {
  if (!(error instanceof AccountApiError) || error.code !== 'invalid_request') return null;
  const names = error.fields
    .map((f) => labels[f.field] ?? labels[f.field.split('.')[0] ?? ''])
    .filter((name): name is string => typeof name === 'string');
  const unique = [...new Set(names)];
  return unique.length > 0 ? t('accountErrors.checkAbove', { fields: unique.join(', ') }) : null;
}

/**
 * The words for a refusal that is not about one of `fields` (shown above the button), or null when every problem has
 * a box of its own. A field ending in a dot stands for everything under it ("tour." for a tour's answers).
 */
export function formText(t: TFunction, error: unknown, fields: readonly string[] = []): string | null {
  if (error === null || error === undefined) return null;
  if (!(error instanceof AccountApiError)) return t('accountErrors.unknown');
  if (error.code === 'invalid_request' && error.fields.length > 0) {
    const boxed = (field: string) => fields.some((f) => (f.endsWith('.') ? field.startsWith(f) : f === field));
    const other = error.fields.find((f) => !boxed(f.field));
    return other
      ? t(`accountErrors.fields.${other.message}`, { defaultValue: t('accountErrors.fields.value_invalid') })
      : null;
  }
  return t(`accountErrors.${error.code}`, { defaultValue: t('accountErrors.unknown') });
}
