// "Continue with Google" on the phone (M1.4; Mohamad, 2026-11-29, Q269–Q271; plan approved 2026-12-02): Google's own
// account sheet (Android's Credential Manager, through react-native-nitro-google-signin) gives an ID token, which the
// API checks with Google. Android only until Sign in with Apple is added (Q270: the App Store requires it whenever an
// iPhone app offers Google). Google's password never reaches Petra City.
import { Platform, TurboModuleRegistry } from 'react-native';
import { googleWebClientId } from '../config';

type Library = typeof import('react-native-nitro-google-signin');
type Nitro = typeof import('react-native-nitro-modules');

/** What picking a Google account gave. */
export type GooglePick =
  | { readonly kind: 'token'; readonly idToken: string }
  /** The sheet was closed: nothing is shown (the canvas, board 6). */
  | { readonly kind: 'cancelled' }
  | { readonly kind: 'problem'; readonly problem: GoogleProblem };
/** no_account: no Google account on the phone; no_play_services: a phone without Google Play services. */
export type GoogleProblem = 'no_account' | 'no_play_services' | 'unavailable';

let library: Library | null | undefined;
/**
 * The library, loaded on first use and only when this app build has its native parts: a build made before M1.4 has
 * none, and then shows no button. They are looked up before loading, because React Native reports a module that fails
 * while loading as a fatal error (a red screen, or a closed app), which never reaches a try/catch here (2026-12-02).
 */
function load(): Library | null {
  if (library !== undefined) return library;
  library = null;
  if (Platform.OS !== 'android' || TurboModuleRegistry.get('NitroModules') == null) return library;
  try {
    // Loaded here, not imported at the top, for the reason above.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const nitro = require('react-native-nitro-modules') as Nitro | undefined;
    if (!nitro?.NitroModules.hasHybridObject('NitroGoogleSignin')) return library;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    library = (require('react-native-nitro-google-signin') as Library | undefined) ?? null;
  } catch {
    library = null;
  }
  return library;
}

/** "Continue with Google" is offered: Android, with Petra City's Google client set, in a build that has the library. */
export function googleSignInOffered(): boolean {
  return Platform.OS === 'android' && googleWebClientId !== null && load() !== null;
}

let configured = false;

/** Opens Google's account sheet (the "Sign in with Google" flow, as Google asks for a button) and gives its result. */
export async function pickGoogleAccount(): Promise<GooglePick> {
  const google = Platform.OS === 'android' && googleWebClientId ? load() : null;
  if (!google || !googleWebClientId) return { kind: 'problem', problem: 'unavailable' };
  try {
    if (!configured) {
      google.GoogleOneTapSignIn.configure({ webClientId: googleWebClientId });
      configured = true;
    }
    await google.GoogleOneTapSignIn.checkPlayServices();
    const response = await google.GoogleOneTapSignIn.presentExplicitSignIn();
    if (google.isSuccessResponse(response)) return { kind: 'token', idToken: response.data.idToken };
    if (google.isCancelledResponse(response)) return { kind: 'cancelled' };
    return { kind: 'problem', problem: 'no_account' };
  } catch (error) {
    if (google.isErrorWithCode(error)) {
      if (error.code === google.statusCodes.SIGN_IN_CANCELLED) return { kind: 'cancelled' };
      if (error.code === google.statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        return { kind: 'problem', problem: 'no_play_services' };
      }
    }
    return { kind: 'problem', problem: 'unavailable' };
  }
}

/** Signing out of Petra City also makes Google ask which account next time (the canvas, READ ME). */
export async function forgetGoogleChoice(): Promise<void> {
  if (!configured) return;
  try {
    await load()?.GoogleOneTapSignIn.signOut();
  } catch {
    // Nothing to forget, or Google is not reachable: the next sheet still lets the visitor pick.
  }
}

/** The email address an ID token names, for the code screen's words (the API checks the token itself). */
export function emailInToken(idToken: string): string | null {
  try {
    const part = idToken.split('.')[1] ?? '';
    const json = globalThis.atob(
      part
        .replace(/-/g, '+')
        .replace(/_/g, '/')
        .padEnd(Math.ceil(part.length / 4) * 4, '='),
    );
    const email = (JSON.parse(json) as { email?: unknown }).email;
    return typeof email === 'string' ? email : null;
  } catch {
    return null;
  }
}
