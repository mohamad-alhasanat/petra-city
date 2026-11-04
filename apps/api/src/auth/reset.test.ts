import { afterEach, describe, expect, it } from 'vitest';
import { EDITOR, OWNER, addEditor, setUpOwner, startApi, stopApis } from '../testing/api.ts';
import { LIMITS } from './rate-limit.ts';
import { ResetError, findAccount, passwordProblem, resetPassword } from './reset.ts';

afterEach(stopApis);

const NEW_PASSWORD = 'a-new-test-password-2';
const options = { bcryptCost: 4, now: new Date('2026-11-03T10:00:00.000Z') };

describe('password reset on the server', () => {
  it("resets the owner's password, ends every session and clears the login limit", async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    // Someone (or Mohamad) has used up the tries for the account.
    const other = api.browser();
    for (let i = 0; i < LIMITS.accountAndIp; i++) {
      await other.post('/auth/login', { email: OWNER.email, password: `wrong-${i}` });
    }
    expect((await other.post('/auth/login', { email: OWNER.email, password: OWNER.password })).status).toBe(429);

    const user = await findAccount(api.db, null);
    expect(user.role).toBe('owner');
    await resetPassword(api.db, user, NEW_PASSWORD, options);

    expect((await owner.get('/auth/me')).status).toBe(401);
    expect((await other.post('/auth/login', { email: OWNER.email, password: OWNER.password })).status).toBe(401);
    expect((await api.browser().post('/auth/login', { email: OWNER.email, password: NEW_PASSWORD })).status).toBe(200);

    const log = await api.db('audit_log').where({ action: 'user.password_reset' }).first();
    expect(log).toMatchObject({ entity_id: user.id, user_id: null });
    expect(JSON.stringify(log)).not.toContain(NEW_PASSWORD);
  });

  it("resets an editor's password by email", async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    await addEditor(api, owner);
    const user = await findAccount(api.db, ` ${EDITOR.email.toUpperCase()} `);
    await resetPassword(api.db, user, NEW_PASSWORD, options);
    expect((await api.browser().post('/auth/login', { email: EDITOR.email, password: NEW_PASSWORD })).status).toBe(200);
    // The owner is not touched.
    expect((await owner.get('/auth/me')).status).toBe(200);
  });

  it('refuses a short password and unknown or invited accounts', async () => {
    const api = await startApi();
    const owner = await setUpOwner(api);
    expect(passwordProblem('short')).toMatch(/at least 12/);
    expect(passwordProblem('x'.repeat(73))).toMatch(/72 bytes/);
    const user = await findAccount(api.db, null);
    await expect(resetPassword(api.db, user, 'short', options)).rejects.toBeInstanceOf(ResetError);
    await expect(findAccount(api.db, 'nobody@example.test')).rejects.toBeInstanceOf(ResetError);
    await owner.post('/users/invite', { name: 'Invited Test', email: 'invited@example.test' });
    await expect(findAccount(api.db, 'invited@example.test')).rejects.toThrow(/invitation/);
  });
});
