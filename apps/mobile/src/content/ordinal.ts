// English ordinals for a place in the list ("1st", "2nd", "3rd", "4th", "11th", "22nd"), chosen here: the phone's
// JavaScript engine does not give i18next the ordinal plural forms, so every position read "th" (seen on 2026-11-21:
// "2th of 2 in Transportation"). The words stay in the words file (rank.position_ordinal_*), so Arabic can follow.
import type { TFunction } from 'i18next';

/** The English ordinal form of a number: one (1st, 21st), two (2nd), few (3rd), other (4th, 11th, 12th, 13th). */
export function ordinalForm(n: number): 'one' | 'two' | 'few' | 'other' {
  const lastTwo = Math.abs(n) % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return 'other';
  switch (Math.abs(n) % 10) {
    case 1:
      return 'one';
    case 2:
      return 'two';
    case 3:
      return 'few';
    default:
      return 'other';
  }
}

/** A place in the list in words: "2nd". */
export const positionWords = (t: TFunction, n: number): string =>
  t(`rank.position_ordinal_${ordinalForm(n)}`, { count: n });
