// The visitor's account in the app (step M1.3): guest, signed in (also offline, from what the phone saved), and the
// Tourist / Provider mode. Every account screen reads and changes it through useAccount().
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { AccountSession, AccountView, CodeSent, ProviderApplicationRequest } from '@petra-city/shared';
import { apiUrl } from '../config';
import { AccountApiError, call, upload } from './api';
import { resetStaySearch } from '../bookings/staySearch';
import { emailInToken, forgetGoogleChoice } from './google';
import { isAccountSession, isAccountView } from './shape';
import type { AccountMode } from './storage';
import {
  forgetSession,
  readMode,
  readSavedView,
  readToken,
  saveMode,
  saveToken,
  saveView,
  secureStorageAvailable,
} from './storage';

/** The account from an answer; anything else counts as the server not answering properly (shape.ts). */
function asView(value: unknown): AccountView {
  if (!isAccountView(value)) throw new AccountApiError(0, 'server_unreadable');
  return value;
}

export type AccountState =
  | { readonly status: 'loading' }
  /** An app build without secure storage: signing in needs the newer app. */
  | { readonly status: 'unavailable' }
  | { readonly status: 'guest' }
  /** `offline`: shown from what the phone saved; the API could not be reached. */
  | { readonly status: 'signed_in'; readonly view: AccountView; readonly offline: boolean };

interface AccountActions {
  readonly state: AccountState;
  readonly mode: AccountMode;
  readonly setMode: (mode: AccountMode) => void;
  /** The email and password of a sign-up (or a sign-in) waiting for its code, kept in memory only. */
  readonly pending: { readonly email: string; readonly password: string | null } | null;
  signUp(name: string, email: string, password: string): Promise<CodeSent>;
  verify(code: string, password?: string): Promise<void>;
  resend(): Promise<void>;
  signIn(email: string, password: string): Promise<'signed_in' | 'verify'>;
  /**
   * "Continue with Google" with the ID token Google's sheet gave (M1.4): signed in (a new account the first time), or
   * 'verify_google' when the address needs the emailed code once (Q274 A).
   */
  signInWithGoogle(idToken: string): Promise<'signed_in' | 'verify_google'>;
  /** The Google account waiting for its emailed code, kept in memory only, and the address the code went to. */
  readonly googlePending: { readonly idToken: string; readonly email: string | null } | null;
  /** The code that links the Google account to the account with its email, the first time. */
  verifyGoogle(code: string): Promise<void>;
  forgot(email: string): Promise<CodeSent>;
  reset(email: string, code: string, password: string): Promise<void>;
  refresh(): Promise<void>;
  signOut(): Promise<void>;
  updateName(name: string): Promise<void>;
  /** The visitor's phone for their bookings' contact details (C4, Q266). */
  updatePhone(phone: string): Promise<void>;
  changePassword(current: string, next: string): Promise<void>;
  /** Deleting asks once more who it is: the password, or the linked Google account picked again (Q273 A). */
  deleteAccount(proof: { readonly password: string } | { readonly id_token: string }): Promise<void>;
  apply(application: ProviderApplicationRequest): Promise<void>;
  /** A request signed in as this account (Provider Mode, M2: listings and offers). */
  authed<T>(path: string, options?: { method?: 'GET' | 'POST'; body?: unknown }): Promise<T>;
  /** A file sent signed in as this account (a provider's photo, M2.4). */
  authedUpload<T>(path: string, data: Blob, contentType: string): Promise<T>;
  /** An image source for one of this account's own files (a provider's photo), with the sign-in. */
  authedSource(path: string): { uri: string; headers: Record<string, string> };
}

const AccountContext = createContext<AccountActions | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccountState>({ status: 'loading' });
  const [mode, setModeState] = useState<AccountMode>(readMode);
  const [pending, setPending] = useState<AccountActions['pending']>(null);
  const [googlePending, setGooglePending] = useState<AccountActions['googlePending']>(null);
  const token = useRef<string | null>(null);

  const showView = useCallback((view: AccountView, offline = false) => {
    saveView(view);
    setState({ status: 'signed_in', view, offline });
    // Provider Mode only while the application is approved.
    if (view.provider?.status !== 'approved') {
      setModeState('tourist');
      saveMode('tourist');
    }
  }, []);

  const signedOut = useCallback(async () => {
    token.current = null;
    // The search bar's dates and party (Stage F9) are this person's: the next one starts without them.
    resetStaySearch();
    await forgetSession();
    setModeState('tourist');
    setState({ status: 'guest' });
  }, []);

  const startSession = useCallback(
    async (session: AccountSession) => {
      // A reply that is not a session (shape.ts) never signs in, nor is saved.
      if (!isAccountSession(session)) throw new AccountApiError(0, 'server_unreadable');
      await saveToken(session.token);
      token.current = session.token;
      setPending(null);
      setGooglePending(null);
      showView({ account: session.account, provider: session.provider });
    },
    [showView],
  );

  const refresh = useCallback(async () => {
    if (!token.current) return;
    try {
      showView(asView(await call<unknown>('/account/me', { token: token.current })));
    } catch (error) {
      // Signed out elsewhere (password changed, account deleted): this phone signs out too.
      if (error instanceof AccountApiError && error.status === 401) await signedOut();
      else {
        // Offline: what the phone saved; without it (rare), the guest card until the next check online.
        const saved = readSavedView();
        setState(saved ? { status: 'signed_in', view: saved, offline: true } : { status: 'guest' });
      }
    }
  }, [showView, signedOut]);

  // On launch: the saved session opens at once (offline too), then is checked with the API.
  useEffect(() => {
    if (!secureStorageAvailable) {
      setState({ status: 'unavailable' });
      return;
    }
    let active = true;
    void (async () => {
      const saved = await readToken().catch(() => null);
      if (!active) return;
      if (!saved) {
        setState({ status: 'guest' });
        return;
      }
      token.current = saved;
      const view = readSavedView();
      if (view) setState({ status: 'signed_in', view, offline: true });
      await refresh();
    })();
    return () => {
      active = false;
    };
  }, [refresh]);

  const authed = useCallback(
    <T,>(path: string, options: { method?: 'GET' | 'POST'; body?: unknown } = {}) =>
      call<T>(path, { ...options, token: token.current }),
    [],
  );

  const authedUpload = useCallback(
    <T,>(path: string, data: Blob, contentType: string) => upload<T>(path, data, contentType, token.current),
    [],
  );
  const authedSource = useCallback(
    (path: string) => ({
      uri: `${apiUrl}${path}`,
      headers: token.current ? { Authorization: `Bearer ${token.current}` } : ({} as Record<string, string>),
    }),
    [],
  );

  const actions = useMemo<AccountActions>(
    () => ({
      state,
      mode,
      pending,
      setMode: (next) => {
        if (next === 'provider' && (state.status !== 'signed_in' || state.view.provider?.status !== 'approved')) return;
        setModeState(next);
        saveMode(next);
      },
      async signUp(name, email, password) {
        // The button says "By creating an account you agree to the Terms of Use and the Privacy Policy" (Q79).
        const sent = await call<CodeSent>('/account/signup', {
          method: 'POST',
          body: { name, email, password, accept_terms: true },
        });
        setPending({ email, password });
        return sent;
      },
      async verify(code, password) {
        const email = pending?.email;
        const secret = password ?? pending?.password;
        if (!email || !secret) throw new AccountApiError(400, 'invalid_request');
        await startSession(
          await call<AccountSession>('/account/verify', { method: 'POST', body: { email, code, password: secret } }),
        );
      },
      async resend() {
        if (!pending) return;
        await call<CodeSent>('/account/resend', { method: 'POST', body: { email: pending.email } });
      },
      async signIn(email, password) {
        try {
          await startSession(
            await call<AccountSession>('/account/signin', { method: 'POST', body: { email, password } }),
          );
          return 'signed_in';
        } catch (error) {
          // The right password, but the email is not confirmed yet: a new code was sent.
          if (error instanceof AccountApiError && error.code === 'email_not_verified') {
            setPending({ email, password });
            return 'verify';
          }
          throw error;
        }
      },
      googlePending,
      async signInWithGoogle(idToken) {
        // The line under the button says continuing accepts the Terms of Use and the Privacy Policy (Q272 A).
        const answer = await call<unknown>('/account/google', {
          method: 'POST',
          body: { id_token: idToken, accept_terms: true },
        });
        if ((answer as Partial<CodeSent> | null)?.next === 'verify_google') {
          setGooglePending({ idToken, email: emailInToken(idToken) });
          return 'verify_google';
        }
        await startSession(answer as AccountSession);
        return 'signed_in';
      },
      async verifyGoogle(code) {
        if (!googlePending) throw new AccountApiError(400, 'invalid_request');
        await startSession(
          await call<AccountSession>('/account/google/code', {
            method: 'POST',
            body: { id_token: googlePending.idToken, code },
          }),
        );
      },
      forgot: (email) => call<CodeSent>('/account/password/forgot', { method: 'POST', body: { email } }),
      async reset(email, code, password) {
        await startSession(
          await call<AccountSession>('/account/password/reset', { method: 'POST', body: { email, code, password } }),
        );
      },
      refresh,
      async signOut() {
        // Ended on the server when online; this phone forgets it in any case.
        await call('/account/signout', { method: 'POST', body: {}, token: token.current }).catch(() => undefined);
        // Google asks which account next time (M1.4).
        await forgetGoogleChoice();
        await signedOut();
      },
      async updateName(name) {
        showView(asView(await call<unknown>('/account/me', { method: 'POST', body: { name }, token: token.current })));
      },
      async updatePhone(phone) {
        showView(
          asView(await call<unknown>('/account/phone', { method: 'POST', body: { phone }, token: token.current })),
        );
      },
      async changePassword(current, next) {
        showView(
          asView(
            await call<unknown>('/account/password', {
              method: 'POST',
              body: { current_password: current, new_password: next },
              token: token.current,
            }),
          ),
        );
      },
      async deleteAccount(proof) {
        await call('/account/delete', { method: 'POST', body: proof, token: token.current });
        await forgetGoogleChoice();
        await signedOut();
      },
      async apply(application) {
        showView(
          asView(await call<unknown>('/account/provider', { method: 'POST', body: application, token: token.current })),
        );
      },
      authed,
      authedUpload,
      authedSource,
    }),
    [
      state,
      mode,
      pending,
      googlePending,
      startSession,
      refresh,
      signedOut,
      showView,
      authed,
      authedUpload,
      authedSource,
    ],
  );

  return <AccountContext.Provider value={actions}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountActions {
  const value = useContext(AccountContext);
  if (!value) throw new Error('useAccount needs the AccountProvider (app/_layout.tsx)');
  return value;
}
