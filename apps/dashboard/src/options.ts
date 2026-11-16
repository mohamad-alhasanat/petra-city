// The choice lists (Q88), loaded once per visit and shared by every form; reloaded after a change on the Choice lists
// page. Until they arrive (or if they cannot load), forms fall back to the built-in words.
import { useEffect, useState } from 'react';
import type { OptionList, OptionLists } from '@petra-city/shared';
import { api } from './api.ts';

let current: OptionLists | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<(lists: OptionLists) => void>();

function publish(lists: OptionLists) {
  current = lists;
  for (const listener of listeners) listener(lists);
}

/** Loads the lists again (after a change), and tells every form. */
export async function reloadOptions(): Promise<OptionLists> {
  const res = await api<{ lists: OptionLists }>('/options');
  publish(res.lists);
  return res.lists;
}

/** Sets the lists from an answer that already holds them (the Choice lists page's changes). */
export const setOptions = (lists: OptionLists) => publish(lists);

/** The lists as loaded so far (null before): for code that re-renders with useOptions. */
export const currentOptions = (): OptionLists | null => current;

/** The choice lists, or null until they are loaded. */
export function useOptions(): OptionLists | null {
  const [lists, setLists] = useState<OptionLists | null>(current);
  useEffect(() => {
    listeners.add(setLists);
    if (!current && !loading) {
      loading = reloadOptions()
        .then(() => undefined)
        .catch(() => undefined)
        .finally(() => {
          loading = null;
        });
    }
    return () => {
      listeners.delete(setLists);
    };
  }, []);
  return lists;
}

/**
 * The options of a list in their order, as { value, label, waiting }; `only` keeps the values a field allows. A
 * provider's option waiting for review (Part 4) is left out, unless the record holds it (`held`).
 */
export function choicesOf(
  lists: OptionLists | null,
  list: OptionList,
  only?: readonly string[],
  held: readonly string[] = [],
): { value: string; label: string; waiting: boolean }[] | null {
  const options = lists?.[list];
  if (!options) return null;
  return options
    .filter((o) => (!only || only.includes(o.value)) && (!o.waiting || held.includes(o.value)))
    .map((o) => ({ value: o.value, label: o.label, waiting: o.waiting }));
}
