// The app's settings, from app.json → expo.extra (CLAUDE.md: the app knows one address only, the manifest URL; every
// file URL inside the content comes from the manifest).
import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as {
  manifestUrl?: string;
  apiUrl?: string;
  reportEmail?: string | null;
};

export const manifestUrl: string = extra.manifestUrl ?? 'https://petracity.siqexperiance.com/content/manifest.json';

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
