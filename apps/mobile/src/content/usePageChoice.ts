// Each provider page's filters and sort, kept on this phone (Stage F1): the page opens as the visitor left it, also
// after the app is closed. Nothing leaves the phone.
import { useCallback, useEffect, useState } from 'react';
import type { RankedCategory } from '@petra-city/shared';
import { useContent } from './ContentProvider';
import { getMeta, setMeta } from './db';
import { FIRST_CHOICE, readChoice } from './pages';
import type { PageChoice } from './pages';

const keyOf = (category: RankedCategory) => `page.${category}`;

/** The page's choice (undefined while it is read), and a way to change it. */
export function usePageChoice(category: RankedCategory): [PageChoice | undefined, (choice: PageChoice) => void] {
  const { db } = useContent();
  const [choice, setChoice] = useState<PageChoice>();
  useEffect(() => {
    if (!db) return;
    let alive = true;
    getMeta(db, keyOf(category))
      .then((text) => {
        if (alive) setChoice(readChoice(text));
      })
      .catch(() => {
        if (alive) setChoice(FIRST_CHOICE);
      });
    return () => {
      alive = false;
    };
  }, [db, category]);
  const save = useCallback(
    (next: PageChoice) => {
      setChoice(next);
      if (db) setMeta(db, keyOf(category), JSON.stringify(next)).catch(() => undefined);
    },
    [db, category],
  );
  return [choice, save];
}
