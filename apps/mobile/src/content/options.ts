// The choice lists (Q88), as Mohamad named and ordered them in the dashboard: they come with the content pack
// (options.json). Until a pack has them, the app's own words and order are used.
import { useQuery } from './ContentProvider';
import { listRecords } from './db';
import { en } from './text';

export interface OptionLabels {
  /** `${list}:${value}` → the option's words. */
  readonly words: ReadonlyMap<string, string>;
  /** A list's values in Mohamad's order. */
  readonly order: ReadonlyMap<string, readonly string[]>;
}

const EMPTY: OptionLabels = { words: new Map(), order: new Map() };

export function useOptionLabels(): OptionLabels {
  return (
    useQuery(async (db) => {
      const rows = (await listRecords(db, 'options')).slice().sort((a, b) => Number(a.position) - Number(b.position));
      const words = new Map<string, string>();
      const order = new Map<string, string[]>();
      for (const row of rows) {
        const list = String(row.list);
        const value = String(row.value);
        const label = en(row.label);
        if (label) words.set(`${list}:${value}`, label);
        order.set(list, [...(order.get(list) ?? []), value]);
      }
      return { words, order } as OptionLabels;
    }, []) ?? EMPTY
  );
}

/** The words of an option, or the fallback (the app's own words) when the pack has none for it. */
export const optionLabel = (labels: OptionLabels, list: string, value: unknown, fallback: string): string =>
  labels.words.get(`${list}:${String(value)}`) ?? fallback;

/**
 * Values in Mohamad's order for a list (Q88), then any value the records use that the list does not hold yet, then
 * the built-in ones, so nothing is ever left out.
 */
export function orderedValues(labels: OptionLabels, list: string, used: readonly string[], builtIn: readonly string[]) {
  const ordered = [...(labels.order.get(list) ?? []), ...builtIn, ...used];
  return [...new Set(ordered)];
}
