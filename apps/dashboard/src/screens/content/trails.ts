// The published trails a tour can follow (Stage F3, canvas screen 6): its "A trail it follows" list and the preview's
// trail name. Loaded once per visit.
import { useEffect, useState } from 'react';
import type { ContentListItem } from '@petra-city/shared';
import { api } from '../../api.ts';

export interface TrailChoice {
  readonly id: string;
  readonly title: string;
}

let once: Promise<TrailChoice[]> | null = null;

/**
 * Petra City's published trails in name order; null while they load (or when not `wanted`), none when they cannot be
 * loaded.
 */
export function usePublishedTrails(wanted = true): TrailChoice[] | null {
  const [trails, setTrails] = useState<TrailChoice[] | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let active = true;
    once ??= api<{ items: ContentListItem[] }>('/content/trails').then((res) =>
      res.items
        .filter((item) => item.live)
        .map((item) => ({ id: item.id, title: item.title }))
        .sort((a, b) => a.title.localeCompare(b.title)),
    );
    once.then(
      (list) => {
        if (active) setTrails(list);
      },
      () => {
        // Tried again on the next visit to the step.
        once = null;
        if (active) setTrails([]);
      },
    );
    return () => {
      active = false;
    };
  }, [wanted]);
  return trails;
}
