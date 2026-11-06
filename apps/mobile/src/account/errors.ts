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
 * The words for a refusal that is not about one of `fields` (shown above the button), or null when every problem has
 * a box of its own.
 */
export function formText(t: TFunction, error: unknown, fields: readonly string[] = []): string | null {
  if (error === null || error === undefined) return null;
  if (!(error instanceof AccountApiError)) return t('accountErrors.unknown');
  if (error.code === 'invalid_request' && error.fields.length > 0) {
    const other = error.fields.find((f) => !fields.includes(f.field));
    return other
      ? t(`accountErrors.fields.${other.message}`, { defaultValue: t('accountErrors.fields.value_invalid') })
      : null;
  }
  return t(`accountErrors.${error.code}`, { defaultValue: t('accountErrors.unknown') });
}
