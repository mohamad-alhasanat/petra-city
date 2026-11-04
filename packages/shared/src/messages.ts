// Every refusal names its reason as a code, which the dashboard turns into words (apps/dashboard/src/locales/en.json →
// "fields"). Checks written in our schemas carry their own codes ('text_required', 'outside_boundary', …); this map
// gives zod's built-in checks codes too, so no field problem ever reaches an editor as zod's technical English.
import { z } from 'zod';

/** The codes for zod's built-in checks. Each has words in the dashboard (a test checks it). */
export const BUILT_IN_MESSAGES = [
  'value_required',
  'value_invalid',
  'field_unknown',
  'text_required',
  'text_too_long',
  'too_many',
  'too_few',
  'number_too_big',
  'number_too_small',
  'format_invalid',
  'url_invalid',
  'email_invalid',
  'choice_required',
] as const;
export type BuiltInMessage = (typeof BUILT_IN_MESSAGES)[number];

type Issue = Parameters<NonNullable<z.core.$ZodConfig['customError']>>[0];

/** The code for one of zod's built-in issues. */
export function builtInMessage(issue: Issue): BuiltInMessage {
  switch (issue.code) {
    case 'invalid_type':
      return issue.input === undefined ? 'value_required' : 'value_invalid';
    case 'unrecognized_keys':
      return 'field_unknown';
    case 'too_big':
      if (issue.origin === 'string') return 'text_too_long';
      if (issue.origin === 'array' || issue.origin === 'set') return 'too_many';
      return 'number_too_big';
    case 'too_small':
      if (issue.origin === 'string') return 'text_required';
      if (issue.origin === 'array' || issue.origin === 'set') return 'too_few';
      return 'number_too_small';
    case 'invalid_format':
      if (issue.format === 'url') return 'url_invalid';
      if (issue.format === 'email') return 'email_invalid';
      return 'format_invalid';
    case 'invalid_value':
      return 'choice_required';
    default:
      return 'value_invalid';
  }
}

/** Makes zod name every built-in problem with a code. Call once where requests are checked (the API). */
export function useMessageCodes(): void {
  z.config({ customError: (issue) => builtInMessage(issue) });
}
