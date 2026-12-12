// The plans on this phone (Stage G1, Q285: drafts stay on the phone), read again each time a screen comes into view,
// so a plan changed on another screen shows at once, without reloading the whole guide.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useContent } from '../content/ContentProvider';
import { getTrip, listTrips } from '../content/db';
import type { SavedTrip } from '../content/db';

/** The plans, newest first; undefined while reading. */
export function useTrips(): readonly SavedTrip[] | undefined {
  const { db, revision } = useContent();
  const [trips, setTrips] = useState<readonly SavedTrip[]>();
  useFocusEffect(
    useCallback(() => {
      if (!db) return;
      let alive = true;
      void listTrips(db).then((list) => {
        if (alive) setTrips(list);
      });
      return () => {
        alive = false;
      };
    }, [db, revision]),
  );
  return trips;
}

/** One plan: undefined while reading, null when it is not on this phone (deleted, or made by an older app). */
export function useTrip(id: string): {
  readonly trip: SavedTrip | null | undefined;
  readonly setTrip: (trip: SavedTrip | null) => void;
} {
  const { db } = useContent();
  const [trip, setTrip] = useState<SavedTrip | null>();
  useFocusEffect(
    useCallback(() => {
      if (!db) return;
      let alive = true;
      void getTrip(db, id).then((found) => {
        if (alive) setTrip(found);
      });
      return () => {
        alive = false;
      };
    }, [db, id]),
  );
  return { trip, setTrip };
}
