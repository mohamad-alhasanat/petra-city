// Walking preferences (Account, 2026-11-08, Q99): the route choice Go starts with. Saved on this phone only, so it
// works without an account, and signing out keeps it.
import { useState } from 'react';
import Storage from 'expo-sqlite/kv-store';
import { ROUTE_MODES } from '@petra-city/shared';
import type { RouteMode } from '@petra-city/shared';

const WALKING_KEY = 'petra_walking_mode';

const isRouteMode = (value: unknown): value is RouteMode => (ROUTE_MODES as readonly unknown[]).includes(value);

/** The saved choice; Shortest when none is saved or the phone's storage cannot be read. */
export function readWalkingMode(): RouteMode {
  try {
    const saved = Storage.getItemSync(WALKING_KEY);
    return isRouteMode(saved) ? saved : 'shortest';
  } catch {
    return 'shortest';
  }
}

/** The choice for the Walking preferences screen, saved at once. */
export function useWalkingMode(): [RouteMode, (mode: RouteMode) => void] {
  const [mode, setMode] = useState(readWalkingMode);
  const choose = (next: RouteMode) => {
    setMode(next);
    try {
      Storage.setItemSync(WALKING_KEY, next);
    } catch {
      // Not saved: Go starts on Shortest next time.
    }
  };
  return [mode, choose];
}
