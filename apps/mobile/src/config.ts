// The app's settings, from app.json → expo.extra (CLAUDE.md: the app knows one address only, the manifest URL; every
// file URL inside the content comes from the manifest).
import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as {
  manifestUrl?: string;
  apiUrl?: string;
  reportEmail?: string | null;
  googleWebClientId?: unknown;
};

/**
 * The content list. EXPO_PUBLIC_MANIFEST_URL points a development build at the content pack the API on this computer
 * publishes (docs/DEV_SETUP.md), for example http://192.168.1.10:3000/content/manifest.json. The phone keeps what it
 * downloaded by each file's fingerprint, so switching back to the live list downloads the live files again.
 */
export const manifestUrl: string = (
  process.env.EXPO_PUBLIC_MANIFEST_URL ||
  extra.manifestUrl ||
  'https://petracity.siqexperiance.com/content/manifest.json'
).trim();

/**
 * The API, for visitor accounts only (step M1.3); browsing never calls it. EXPO_PUBLIC_API_URL points a development
 * build at the API on this computer (docs/DEV_SETUP.md), for example http://192.168.1.10:3000/api.
 */
export const apiUrl: string = (
  process.env.EXPO_PUBLIC_API_URL ||
  extra.apiUrl ||
  'https://petracity.siqexperiance.com/api'
)
  .trim()
  .replace(/\/+$/, '');

/** The app's version (app.json), shown in Account. */
export const appVersion: string | null = Constants.expoConfig?.version ?? null;

/** Where "Report an error" writes to (Q33, email). Null until the address is chosen (Q59). */
export const reportEmail: string | null = extra.reportEmail ?? null;

/**
 * Google sign-in (M1.4): the Web OAuth client ID of Petra City's Google Cloud project, which the API accepts too
 * (GOOGLE_CLIENT_IDS). Not secret. EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID overrides it for a development build. Null until it
 * is set: then "Continue with Google" is not shown. Read only as text: Expo turns a null in app.json's extra into {}.
 */
export const googleWebClientId: string | null =
  (
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
    (typeof extra.googleWebClientId === 'string' ? extra.googleWebClientId : '')
  ).trim() || null;
