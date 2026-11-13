// Where a signed-in visitor's session lives on the phone (step M1.3).
// - The token: in the phone's secure storage (iOS Keychain, Android Keystore), never in plain files.
// - The account details and the chosen mode: in the app's own storage, so the Account tab opens offline.
// An app build made before the secure storage module was added cannot sign in (it says so instead of crashing).
import Storage from 'expo-sqlite/kv-store';
import { requireOptionalNativeModule } from 'expo';
import type { AccountView } from '@petra-city/shared';
import { isAccountView } from './shape';

const TOKEN_KEY = 'petra_account_token';
const VIEW_KEY = 'petra_account_view';
const MODE_KEY = 'petra_account_mode';

/** False in a build made before step M1.3: then accounts ask for the app to be updated. */
export const secureStorageAvailable = requireOptionalNativeModule('ExpoSecureStore') !== null;

async function secure() {
  if (!secureStorageAvailable) throw new Error('Secure storage is not in this build of the app');
  return import('expo-secure-store');
}

export async function readToken(): Promise<string | null> {
  if (!secureStorageAvailable) return null;
  return (await secure()).getItemAsync(TOKEN_KEY);
}

export async function saveToken(token: string): Promise<void> {
  await (await secure()).setItemAsync(TOKEN_KEY, token);
}

export async function forgetSession(): Promise<void> {
  if (secureStorageAvailable) await (await secure()).deleteItemAsync(TOKEN_KEY);
  try {
    Storage.removeItemSync(VIEW_KEY);
    Storage.removeItemSync(MODE_KEY);
    // My bookings saved for offline (C2.1, bookings/store.ts); a provider's bookings and their check-ins made without
    // signal (C2.2, bookings/providerStore.ts).
    Storage.removeItemSync('petra_my_bookings');
    Storage.removeItemSync('petra_provider_bookings');
    Storage.removeItemSync('petra_provider_check_ins');
  } catch {
    // Nothing saved.
  }
}

export function readSavedView(): AccountView | null {
  try {
    const saved = Storage.getItemSync(VIEW_KEY);
    if (!saved) return null;
    const view: unknown = JSON.parse(saved);
    if (isAccountView(view)) return view;
    // Not an account (saved from a reply that was not the API's, shape.ts): forgotten, so the tab never breaks on it.
    Storage.removeItemSync(VIEW_KEY);
    return null;
  } catch {
    return null;
  }
}

export function saveView(view: AccountView): void {
  if (!isAccountView(view)) return;
  try {
    Storage.setItemSync(VIEW_KEY, JSON.stringify(view));
  } catch {
    // Not saved: the Account tab shows it again once online.
  }
}

export type AccountMode = 'tourist' | 'provider';

export function readMode(): AccountMode {
  try {
    return Storage.getItemSync(MODE_KEY) === 'provider' ? 'provider' : 'tourist';
  } catch {
    return 'tourist';
  }
}

export function saveMode(mode: AccountMode): void {
  try {
    Storage.setItemSync(MODE_KEY, mode);
  } catch {
    // Not saved: the next launch opens in Tourist Mode.
  }
}
