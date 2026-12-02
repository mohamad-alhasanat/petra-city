import { afterEach, describe, expect, it } from 'vitest';
import { LEGAL_VERSION } from '@petra-city/shared';
import type { Browser, TestApi } from '../testing/api.ts';
import { startApi, stopApis } from '../testing/api.ts';
import { testGoogle } from '../testing/google.ts';
import type { TestGoogle } from '../testing/google.ts';
import { googleClientIds } from './google.ts';

afterEach(stopApis);

// Test values only (in-memory database; nothing reaches Google or a mailbox).
const GMAIL = { sub: '100000000000000000001', email: 'petra.city.test.visitor@gmail.com', name: 'Sara Test' };
const OUTLOOK = { sub: '100000000000000000002', email: 'petra.city.test.visitor@outlook.test', name: 'Omar Test' };
const WORK = {
  sub: '100000000000000000003',
  email: 'guide@siq-test.example',
  name: 'Work Test',
  hd: 'siq-test.example',
};
const PASSWORD = 'visitor-pass-1';
const MINUTE = 60 * 1000;

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
/** The account in an answer. */
const account = (res: { body: Record<string, unknown> | null }) => res.body?.account as Record<string, unknown>;

/** The code in the newest email to this address. */
function lastCode(api: TestApi, to: string): string {
  const mail = api.mails.filter((m) => m.to === to).at(-1);
  const code = /\b(\d{6})\b/.exec(mail?.text ?? '')?.[1];
  if (!code) throw new Error(`No code emailed to ${to}`);
  return code;
}

/** An account made with an email and a password, confirmed with its code. */
async function passwordAccount(api: TestApi, app: Browser, email: string, name = 'Password Test'): Promise<string> {
  expect((await app.post('/account/signup', { name, email, password: PASSWORD, accept_terms: true })).status).toBe(202);
  const res = await app.post('/account/verify', { email, code: lastCode(api, email), password: PASSWORD });
  expect(res.status).toBe(200);
  return res.body?.token as string;
}

async function setUp(): Promise<{ api: TestApi; app: Browser; google: TestGoogle }> {
  const google = await testGoogle();
  const api = await startApi({ google: google.verifier });
  return { api, app: api.browser(), google };
}

const continueWithGoogle = async (app: Browser, idToken: string) =>
  app.post('/account/google', { id_token: idToken, accept_terms: true });

describe('Google sign-in (M1.4)', () => {
  it('one tap makes a confirmed account with Google’s name; the next tap opens it (Q272 A)', async () => {
    const { api, app, google } = await setUp();
    const made = await continueWithGoogle(app, await google.token(GMAIL, api.now()));
    expect(made.status).toBe(201);
    expect(made.body?.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(made.body?.account).toMatchObject({
      email: GMAIL.email,
      name: GMAIL.name,
      email_verified: true,
      terms_version: LEGAL_VERSION,
      password_set: false,
      google_linked_at: api.now().toISOString(),
    });
    // No code and no email for a new account made with Google.
    expect(api.mails).toHaveLength(0);
    const row = await api.db('accounts').where({ email: GMAIL.email }).first('password_hash', 'google_sub');
    expect(row).toMatchObject({ password_hash: null, google_sub: GMAIL.sub });

    api.advance(5 * MINUTE);
    const again = await continueWithGoogle(app, await google.token(GMAIL, api.now()));
    expect(again.status).toBe(200);
    expect(account(again).id).toBe(account(made).id);
    expect(await api.db('accounts').count({ n: '*' }).first()).toMatchObject({ n: 1 });

    // Email and password do not open it (it has no password), whatever is typed.
    const typed = await app.post('/account/signin', { email: GMAIL.email, password: PASSWORD });
    expect(typed).toMatchObject({ status: 401, body: { error: 'invalid_credentials' } });
  });

  it('accepting the Terms is part of the tap, and a token is required', async () => {
    const { api, app, google } = await setUp();
    const token = await google.token(GMAIL, api.now());
    expect((await app.post('/account/google', { id_token: token })).status).toBe(400);
    expect((await app.post('/account/google', { accept_terms: true })).status).toBe(400);
    expect(await api.db('accounts').count({ n: '*' }).first()).toMatchObject({ n: 0 });
  });

  it('a Gmail address with an account and a password: linked at once, and its owner gets an email', async () => {
    const { api, app, google } = await setUp();
    await passwordAccount(api, app, GMAIL.email);
    const before = api.mails.length;
    const res = await continueWithGoogle(app, await google.token(GMAIL, api.now()));
    expect(res.status).toBe(200);
    expect(res.body?.account).toMatchObject({ email: GMAIL.email, name: 'Password Test', password_set: true });
    expect(account(res).google_linked_at).not.toBeNull();
    const sent = api.mails.slice(before);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: GMAIL.email, subject: 'Google sign-in added to your Petra City account' });
    // The password still works too.
    expect((await app.post('/account/signin', { email: GMAIL.email, password: PASSWORD })).status).toBe(200);
  });

  it('a work (Google Workspace) address is vouched for too', async () => {
    const { api, app, google } = await setUp();
    await passwordAccount(api, app, WORK.email);
    const res = await continueWithGoogle(app, await google.token(WORK, api.now()));
    expect(res.status).toBe(200);
    expect(account(res).google_linked_at).not.toBeNull();
  });

  it('another address with an account: a code the first time, then Google opens it directly (Q274 A)', async () => {
    const { api, app, google } = await setUp();
    await passwordAccount(api, app, OUTLOOK.email);
    const idToken = await google.token(OUTLOOK, api.now());
    const asked = await continueWithGoogle(app, idToken);
    expect(asked).toMatchObject({ status: 202, body: { next: 'verify_google', expires_in_min: 10 } });
    // Today's code email, unchanged (the canvas, board 7).
    expect(api.mails.at(-1)).toMatchObject({
      to: OUTLOOK.email,
      subject: expect.stringMatching(/^Your Petra City code: \d{6}$/),
    });
    const code = lastCode(api, OUTLOOK.email);

    const wrong = await app.post('/account/google/code', {
      id_token: idToken,
      code: code === '000000' ? '111111' : '000000',
    });
    expect(wrong).toMatchObject({ status: 400, body: { fields: [{ field: 'code', message: 'code_invalid' }] } });
    // The sign-up code of another purpose does not link Google.
    expect(
      await api.db('account_codes').where({ purpose: 'link_google' }).whereNull('used_at').count({ n: '*' }).first(),
    ).toMatchObject({ n: 1 });

    api.advance(2 * MINUTE);
    const linked = await app.post('/account/google/code', { id_token: idToken, code });
    expect(linked.status).toBe(200);
    expect(linked.body?.account).toMatchObject({ email: OUTLOOK.email, password_set: true });
    expect(api.mails.at(-1)?.subject).toBe('Google sign-in added to your Petra City account');

    api.advance(MINUTE);
    const direct = await continueWithGoogle(app, await google.token(OUTLOOK, api.now()));
    expect(direct.status).toBe(200);
    expect(account(direct).id).toBe(account(linked).id);
  });

  it('a code is never needed for a new account on any address', async () => {
    const { api, app, google } = await setUp();
    const made = await continueWithGoogle(app, await google.token(OUTLOOK, api.now()));
    expect(made.status).toBe(201);
    expect(api.mails).toHaveLength(0);
  });

  it('an account never confirmed is taken over: its password goes, Google’s name and the tap’s Terms count', async () => {
    const { api, app, google } = await setUp();
    // Someone started an account with this address and a password, and never confirmed it.
    const started = { name: 'Not The Owner', email: GMAIL.email, password: 'someone-elses-pass', accept_terms: true };
    expect((await app.post('/account/signup', started)).status).toBe(202);
    const res = await continueWithGoogle(app, await google.token(GMAIL, api.now()));
    expect(res.status).toBe(200);
    expect(res.body?.account).toMatchObject({
      name: GMAIL.name,
      email_verified: true,
      password_set: false,
      terms_version: LEGAL_VERSION,
    });
    // The earlier password and the earlier code no longer open it.
    expect((await app.post('/account/signin', { email: GMAIL.email, password: started.password })).status).toBe(401);
    expect(await api.db('account_codes').whereNull('used_at').count({ n: '*' }).first()).toMatchObject({ n: 0 });
    // No "Google sign-in added" email: the account had no owner's password.
    expect(api.mails.every((m) => !m.subject.startsWith('Google sign-in added'))).toBe(true);
  });

  it('a Google account other than the linked one gets a code, then replaces it', async () => {
    const { api, app, google } = await setUp();
    await continueWithGoogle(app, await google.token(GMAIL, api.now()));
    const recreated = { ...GMAIL, sub: '100000000000000000009' };
    const idToken = await google.token(recreated, api.now());
    expect(await continueWithGoogle(app, idToken)).toMatchObject({ status: 202, body: { next: 'verify_google' } });
    const res = await app.post('/account/google/code', { id_token: idToken, code: lastCode(api, GMAIL.email) });
    expect(res.status).toBe(200);
    expect(await api.db('accounts').where({ email: GMAIL.email }).first('google_sub')).toEqual({
      google_sub: recreated.sub,
    });
  });

  it('refuses tokens that are not Google’s, not for Petra City, expired, or for an unconfirmed address', async () => {
    const { api, app, google } = await setUp();
    const cases = [
      await google.token(GMAIL, api.now(), { audience: 'someone-else.apps.googleusercontent.com' }),
      await google.token(GMAIL, api.now(), { issuer: 'https://accounts.example.test' }),
      await google.token(GMAIL, api.now(), { signedByOther: true }),
      await google.token(GMAIL, new Date(api.now().getTime() - 2 * 60 * MINUTE)),
      'not-a-token-at-all-not-a-token',
    ];
    for (const idToken of cases) {
      expect(await continueWithGoogle(app, idToken)).toMatchObject({
        status: 401,
        body: { error: 'google_token_invalid' },
      });
    }
    const unconfirmed = await continueWithGoogle(
      app,
      await google.token({ ...GMAIL, email_verified: false }, api.now()),
    );
    expect(unconfirmed).toMatchObject({ status: 403, body: { error: 'google_email_unverified' } });
    expect(await api.db('accounts').count({ n: '*' }).first()).toMatchObject({ n: 0 });
  });

  it('a disabled account stays closed to Google', async () => {
    const { api, app, google } = await setUp();
    await continueWithGoogle(app, await google.token(GMAIL, api.now()));
    await api.db('accounts').where({ email: GMAIL.email }).update({ status: 'disabled' });
    expect(await continueWithGoogle(app, await google.token(GMAIL, api.now()))).toMatchObject({
      status: 403,
      body: { error: 'account_disabled' },
    });
  });

  it('without GOOGLE_CLIENT_IDS the button answers google_unavailable', async () => {
    const google = await testGoogle();
    const api = await startApi();
    const res = await api.browser().post('/account/google', {
      id_token: await google.token(GMAIL, api.now()),
      accept_terms: true,
    });
    expect(res).toMatchObject({ status: 503, body: { error: 'google_unavailable' } });
    expect((await api.browser().get('/health')).body).toMatchObject({ google: 'not_configured' });
  });

  it('an account without a password is deleted by picking its Google account again (Q273 A)', async () => {
    const { api, app, google } = await setUp();
    const made = await continueWithGoogle(app, await google.token(GMAIL, api.now()));
    const session = made.body?.token as string;

    // Another Google account does not delete it.
    const other = await google.token({ ...OUTLOOK }, api.now());
    expect(await app.send('POST', '/account/delete', { id_token: other }, bearer(session))).toMatchObject({
      status: 403,
      body: { error: 'google_account_mismatch' },
    });
    // A pick older than 10 minutes does not either.
    const old = await google.token(GMAIL, api.now());
    api.advance(11 * MINUTE);
    expect(await app.send('POST', '/account/delete', { id_token: old }, bearer(session))).toMatchObject({
      status: 401,
      body: { error: 'google_token_invalid' },
    });
    // Nor a password, since it has none.
    expect((await app.send('POST', '/account/delete', { password: PASSWORD }, bearer(session))).status).toBe(403);

    const fresh = await google.token(GMAIL, api.now());
    expect((await app.send('POST', '/account/delete', { id_token: fresh }, bearer(session))).status).toBe(204);
    expect(await api.db('accounts').count({ n: '*' }).first()).toMatchObject({ n: 0 });
    expect(api.mails.at(-1)?.subject).toBe('Your Petra City account was deleted');
  });

  it('“Set a password” is the emailed code flow; afterwards both ways open the account', async () => {
    const { api, app, google } = await setUp();
    await continueWithGoogle(app, await google.token(GMAIL, api.now()));
    expect((await app.post('/account/password/forgot', { email: GMAIL.email })).status).toBe(202);
    // No password yet: the email says the code sets one.
    expect(api.mails.at(-1)?.subject).toMatch(/^Your Petra City code to set a password: \d{6}$/);
    expect(api.mails.at(-1)?.text).toContain('you still sign in with Google');
    const reset = await app.post('/account/password/reset', {
      email: GMAIL.email,
      code: lastCode(api, GMAIL.email),
      password: PASSWORD,
    });
    expect(reset.status).toBe(200);
    expect(reset.body?.account).toMatchObject({ password_set: true });
    expect(account(reset).google_linked_at).not.toBeNull();
    expect((await app.post('/account/signin', { email: GMAIL.email, password: PASSWORD })).status).toBe(200);
    expect((await continueWithGoogle(app, await google.token(GMAIL, api.now()))).status).toBe(200);
    // With a password now, the next code is for a new password, as before.
    expect((await app.post('/account/password/forgot', { email: GMAIL.email })).status).toBe(202);
    expect(api.mails.at(-1)?.subject).toMatch(/^Your Petra City password code: \d{6}$/);
  });

  it('the already-registered email names Continue with Google', async () => {
    const { api, app, google } = await setUp();
    await continueWithGoogle(app, await google.token(GMAIL, api.now()));
    const again = { name: 'Someone', email: GMAIL.email, password: PASSWORD, accept_terms: true };
    expect((await app.post('/account/signup', again)).status).toBe(202);
    expect(api.mails.at(-1)?.text).toContain('Made it with Google? Use Continue with Google there.');
  });
});

describe('GOOGLE_CLIENT_IDS', () => {
  it('keeps only Google OAuth client IDs', () => {
    expect(
      googleClientIds(' 123-abc.apps.googleusercontent.com, nonsense ;456-def.apps.googleusercontent.com '),
    ).toEqual(['123-abc.apps.googleusercontent.com', '456-def.apps.googleusercontent.com']);
    expect(googleClientIds(undefined)).toEqual([]);
  });
});
