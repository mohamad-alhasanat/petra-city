import { afterEach, describe, expect, it } from 'vitest';
import type { Browser, TestApi } from '../testing/api.ts';
import { setUpOwner, startApi, stopApis } from '../testing/api.ts';

afterEach(stopApis);

// Test values only (in-memory database): no real people or addresses.
const VISITOR = { name: 'Visitor Test', email: 'Visitor@Example.test', password: 'visitor-pass-1', accept_terms: true };
const EMAIL = VISITOR.email.toLowerCase();

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
const me = (browser: Browser, token: string) => browser.send('GET', '/account/me', undefined, bearer(token));

/** The code in the newest email to this address. */
function lastCode(api: TestApi, to = EMAIL): string {
  const mail = api.mails.filter((m) => m.to === to).at(-1);
  const code = /\b(\d{6})\b/.exec(mail?.text ?? '')?.[1];
  if (!code) throw new Error(`No code emailed to ${to}`);
  return code;
}

/** Signs up and confirms the email; returns the session token. */
async function verifiedVisitor(api: TestApi, browser: Browser): Promise<string> {
  expect((await browser.post('/account/signup', VISITOR)).status).toBe(202);
  const res = await browser.post('/account/verify', { email: EMAIL, code: lastCode(api), password: VISITOR.password });
  expect(res.status).toBe(200);
  return res.body?.token as string;
}

describe('visitor accounts (step M1.1)', () => {
  it('sign up with a code sent by email, then stay signed in with a token', async () => {
    const api = await startApi();
    const app = api.browser();
    const signup = await app.post('/account/signup', VISITOR);
    expect(signup).toMatchObject({ status: 202, body: { next: 'verify_email', expires_in_min: 10 } });
    expect(api.mails).toHaveLength(1);
    expect(api.mails[0]).toMatchObject({ to: EMAIL, subject: expect.stringMatching(/^Your Petra City code: \d{6}$/) });

    // The right password but no confirmed email: a new code, and the app asks for it.
    const early = await app.post('/account/signin', { email: EMAIL, password: VISITOR.password });
    expect(early).toMatchObject({ status: 403, body: { error: 'email_not_verified', next: 'verify_email' } });
    expect(api.mails).toHaveLength(2);

    const wrong = await app.post('/account/verify', { email: EMAIL, code: '000000', password: VISITOR.password });
    expect(lastCode(api)).not.toBe('000000');
    expect(wrong).toMatchObject({ status: 400, body: { fields: [{ field: 'code', message: 'code_invalid' }] } });

    const verified = await app.post('/account/verify', {
      email: EMAIL,
      code: lastCode(api),
      password: VISITOR.password,
    });
    expect(verified.status).toBe(200);
    expect(verified.body?.account).toMatchObject({ email: EMAIL, name: VISITOR.name, email_verified: true });
    const token = verified.body?.token as string;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);

    expect(await me(app, token)).toMatchObject({ status: 200, body: { account: { email: EMAIL } } });
    expect((await app.get('/account/me')).status).toBe(401);
    // Only a hash of the token is stored.
    const stored = (await api.db('account_sessions').first('token_hash', 'client')) as {
      token_hash: string;
      client: string;
    };
    expect(stored.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored.token_hash).not.toBe(token);
    expect(stored.client).toBe('app');

    expect((await app.send('POST', '/account/signout', {}, bearer(token))).status).toBe(204);
    expect((await me(app, token)).status).toBe(401);
    const again = await app.post('/account/signin', { email: EMAIL, password: VISITOR.password });
    expect(again.status).toBe(200);
  });

  it('never tells a stranger whether an email has an account', async () => {
    const api = await startApi();
    const app = api.browser();
    await verifiedVisitor(api, app);
    const mailsBefore = api.mails.length;

    // Signing up again with a taken email: the same answer, and an email to the owner (no code, nothing changed).
    const taken = await app.post('/account/signup', { ...VISITOR, password: 'someone-else-1' });
    expect(taken).toMatchObject({ status: 202, body: { next: 'verify_email' } });
    expect(api.mails.at(-1)).toMatchObject({ to: EMAIL, subject: 'Your Petra City account' });
    expect(api.mails.at(-1)?.text).not.toMatch(/\d{6}/);
    expect(api.mails.length).toBe(mailsBefore + 1);
    expect((await app.post('/account/signin', { email: EMAIL, password: 'someone-else-1' })).status).toBe(401);
    expect((await app.post('/account/signin', { email: EMAIL, password: VISITOR.password })).status).toBe(200);
    expect(await api.db('accounts').count({ n: '*' }).first()).toMatchObject({ n: 1 });

    // "Forgot password" for an unknown email: the same answer, and no email.
    const unknown = await app.post('/account/password/forgot', { email: 'nobody@example.test' });
    expect(unknown).toMatchObject({ status: 202, body: { next: 'reset_password' } });
    expect(api.mails.some((m) => m.to === 'nobody@example.test')).toBe(false);
    expect(await app.post('/account/signin', { email: 'nobody@example.test', password: 'whatever-1' })).toMatchObject({
      status: 401,
      body: { error: 'invalid_credentials' },
    });
  });

  it('accept a code once, for 10 minutes and 5 tries', async () => {
    const api = await startApi();
    const app = api.browser();
    await app.post('/account/signup', VISITOR);
    const code = lastCode(api);
    for (let i = 0; i < 5; i++) {
      const res = await app.post('/account/verify', {
        email: EMAIL,
        code: code === '111111' ? '222222' : '111111',
        password: VISITOR.password,
      });
      expect(res.status).toBe(400);
    }
    // After 5 wrong tries even the right code no longer works.
    expect((await app.post('/account/verify', { email: EMAIL, code, password: VISITOR.password })).status).toBe(400);

    await app.post('/account/resend', { email: EMAIL });
    const fresh = lastCode(api);
    api.advance(11 * 60 * 1000);
    expect((await app.post('/account/verify', { email: EMAIL, code: fresh, password: VISITOR.password })).status).toBe(
      400,
    );
    await app.post('/account/resend', { email: EMAIL });
    expect(
      (await app.post('/account/verify', { email: EMAIL, code: lastCode(api), password: VISITOR.password })).status,
    ).toBe(200);

    // A reset code works once.
    await app.post('/account/password/forgot', { email: EMAIL });
    const reset = lastCode(api);
    expect(
      (await app.post('/account/password/reset', { email: EMAIL, code: reset, password: 'new-pass-123' })).status,
    ).toBe(200);
    expect(
      (await app.post('/account/password/reset', { email: EMAIL, code: reset, password: 'other-pass-1' })).status,
    ).toBe(400);
  });

  it('confirm an email only with the password of the newest sign-up', async () => {
    const api = await startApi();
    const someone = api.browser();
    const owner = api.browser();
    // Someone signs up first with the owner's address; then the owner signs up with their own password.
    await someone.post('/account/signup', { ...VISITOR, password: 'not-the-owners-1' });
    await owner.post('/account/signup', VISITOR);
    const code = lastCode(api);
    expect(await someone.post('/account/verify', { email: EMAIL, code, password: 'not-the-owners-1' })).toMatchObject({
      status: 401,
      body: { error: 'invalid_credentials' },
    });
    expect((await owner.post('/account/verify', { email: EMAIL, code, password: VISITOR.password })).status).toBe(200);
    expect((await someone.post('/account/signin', { email: EMAIL, password: 'not-the-owners-1' })).status).toBe(401);
  });

  it('reset a forgotten password with a code, which signs out every phone', async () => {
    const api = await startApi();
    const app = api.browser();
    const first = await verifiedVisitor(api, app);
    expect((await app.post('/account/password/forgot', { email: EMAIL })).status).toBe(202);
    expect(api.mails.at(-1)?.subject).toMatch(/^Your Petra City password code: \d{6}$/);
    const reset = await app.post('/account/password/reset', {
      email: EMAIL,
      code: lastCode(api),
      password: 'brand-new-1',
    });
    expect(reset.status).toBe(200);
    expect((await me(app, first)).status).toBe(401);
    expect((await me(app, reset.body?.token as string)).status).toBe(200);
    expect((await app.post('/account/signin', { email: EMAIL, password: VISITOR.password })).status).toBe(401);
    expect((await app.post('/account/signin', { email: EMAIL, password: 'brand-new-1' })).status).toBe(200);
  });

  it('change the name and password, and delete the account with everything in it', async () => {
    const api = await startApi();
    const app = api.browser();
    const phone = await verifiedVisitor(api, app);
    const tablet = (await app.post('/account/signin', { email: EMAIL, password: VISITOR.password })).body
      ?.token as string;

    const renamed = await app.send('POST', '/account/me', { name: 'New Name' }, bearer(phone));
    expect(renamed).toMatchObject({ status: 200, body: { account: { name: 'New Name' } } });

    const short = await app.send(
      'POST',
      '/account/password',
      { current_password: VISITOR.password, new_password: 'short' },
      bearer(phone),
    );
    expect(short).toMatchObject({
      status: 400,
      body: { fields: [{ field: 'new_password', message: 'account_password_too_short' }] },
    });
    const wrong = await app.send(
      'POST',
      '/account/password',
      { current_password: 'wrong-pass-1', new_password: 'changed-pass-1' },
      bearer(phone),
    );
    expect(wrong).toMatchObject({ status: 403, body: { error: 'password_incorrect' } });
    const changed = await app.send(
      'POST',
      '/account/password',
      { current_password: VISITOR.password, new_password: 'changed-pass-1' },
      bearer(phone),
    );
    expect(changed.status).toBe(200);
    expect((await me(app, tablet)).status).toBe(401);
    expect((await me(app, phone)).status).toBe(200);

    expect((await app.send('POST', '/account/delete', { password: 'wrong-pass-1' }, bearer(phone))).status).toBe(403);
    expect((await app.send('POST', '/account/delete', { password: 'changed-pass-1' }, bearer(phone))).status).toBe(204);
    expect((await me(app, phone)).status).toBe(401);
    for (const table of ['accounts', 'account_sessions', 'account_codes']) {
      expect(await api.db(table).count({ n: '*' }).first(), table).toMatchObject({ n: 0 });
    }
    expect(api.mails.at(-1)).toMatchObject({ to: EMAIL, subject: 'Your Petra City account was deleted' });
  });

  it('refuse short passwords, too many sign-ins and too many codes', async () => {
    const api = await startApi();
    const app = api.browser();
    expect(await app.post('/account/signup', { ...VISITOR, password: 'seven77' })).toMatchObject({
      status: 400,
      body: { fields: [{ field: 'password', message: 'account_password_too_short' }] },
    });
    await verifiedVisitor(api, app);
    for (let i = 0; i < 5; i++) {
      expect((await app.post('/account/signin', { email: EMAIL, password: `wrong-pass-${i}` })).status).toBe(401);
    }
    const blocked = await app.post('/account/signin', { email: EMAIL, password: VISITOR.password });
    expect(blocked).toMatchObject({ status: 429, body: { error: 'too_many_attempts' } });
    expect(blocked.headers.get('retry-after')).toBe('900');

    // Codes: 5 an hour to one address.
    const other = 'other@example.test';
    await app.post('/account/signup', { ...VISITOR, email: other });
    for (let i = 0; i < 4; i++) expect((await app.post('/account/resend', { email: other })).status).toBe(202);
    expect((await app.post('/account/resend', { email: other })).status).toBe(429);
    expect(api.mails.filter((m) => m.to === other)).toHaveLength(5);
    api.advance(61 * 60 * 1000);
    expect((await app.post('/account/resend', { email: other })).status).toBe(202);
  });

  it('stay apart from the dashboard', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    const app = api.browser();
    const token = await verifiedVisitor(api, app);
    // A visitor's token opens nothing in the dashboard; the dashboard's cookie opens no visitor account.
    expect((await app.send('GET', '/auth/me', undefined, bearer(token))).status).toBe(401);
    expect((await app.send('GET', '/content/places', undefined, bearer(token))).status).toBe(401);
    expect((await owner.get('/account/me')).status).toBe(401);
    // Visitor sign-in failures never count against a dashboard login with the same email.
    expect(await api.db('login_attempts').where({ email: EMAIL }).count({ n: '*' }).first()).toMatchObject({ n: 0 });
  });

  it('answer mail_unavailable when the server cannot send email', async () => {
    const api = await startApi({ mail: false });
    const app = api.browser();
    expect(await app.post('/account/signup', VISITOR)).toMatchObject({
      status: 503,
      body: { error: 'mail_unavailable' },
    });
    expect(await api.db('accounts').count({ n: '*' }).first()).toMatchObject({ n: 0 });
    expect((await app.get('/health')).body).toMatchObject({ mail: 'not_configured' });
  });
});
