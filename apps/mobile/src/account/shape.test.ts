import { describe, expect, it } from 'vitest';
import { isAccountSession, isAccountView, isForeignReply, readAnswer } from './shape.ts';

// What the hosting's bot protection answered the app on 2026-11-13, with a 200.
const BLOCKED = {
  message: 'Access denied by Imunify360 bot-protection. IPs used for automation should be whitelisted',
};

const account = {
  id: '01M75XYCRYWH4NQ7M1CPZSV4KS',
  email: 'visitor@example.test',
  name: 'Lina Test',
  email_verified: true,
  created_at: '2026-11-11T09:00:00.000Z',
};

describe('isAccountView', () => {
  it('takes an account with no provider application, or with one', () => {
    expect(isAccountView({ account, provider: null })).toBe(true);
    expect(isAccountView({ account, provider: { id: 'p', status: 'approved' } })).toBe(true);
  });

  it('never takes a reply that is not an account', () => {
    expect(isAccountView(BLOCKED)).toBe(false);
    expect(isAccountView(null)).toBe(false);
    expect(isAccountView({ account: { ...account, created_at: undefined }, provider: null })).toBe(false);
    expect(isAccountView({ account, provider: 'approved' })).toBe(false);
  });
});

describe('isAccountSession', () => {
  it('needs the token as well as the account', () => {
    expect(isAccountSession({ token: 'abc', account, provider: null })).toBe(true);
    expect(isAccountSession({ account, provider: null })).toBe(false);
    expect(isAccountSession(BLOCKED)).toBe(false);
  });
});

describe('isForeignReply', () => {
  it('is a lone message, which the API never sends', () => {
    expect(isForeignReply(BLOCKED)).toBe(true);
    expect(isForeignReply({ error: 'not_signed_in' })).toBe(false);
    expect(isForeignReply({ message: 'x', items: [] })).toBe(false);
    expect(isForeignReply(null)).toBe(false);
  });
});

describe('readAnswer', () => {
  it("gives the API's JSON, and nothing for an empty answer", () => {
    expect(readAnswer(200, true, JSON.stringify({ account, provider: null }))).toEqual({
      refused: false,
      json: { account, provider: null },
    });
    expect(readAnswer(204, true, '')).toEqual({ refused: false, json: null });
  });

  it('counts the bot protection and web pages as the server not answering properly, never as data', () => {
    const unreadable = { refused: true, status: 0, code: 'server_unreadable', fields: [] };
    expect(readAnswer(200, true, JSON.stringify(BLOCKED))).toEqual(unreadable);
    expect(readAnswer(200, true, '<!DOCTYPE html><title>One moment, please...</title>')).toEqual(unreadable);
    expect(readAnswer(502, false, '<html>Bad gateway</html>')).toEqual(unreadable);
    expect(readAnswer(403, false, JSON.stringify(BLOCKED))).toEqual(unreadable);
  });

  it("keeps the API's refusals: the code, the status and the field problems", () => {
    expect(readAnswer(401, false, JSON.stringify({ error: 'not_signed_in' }))).toEqual({
      refused: true,
      status: 401,
      code: 'not_signed_in',
      fields: [],
    });
    const fields = [{ field: 'name', message: 'text_required' }];
    expect(readAnswer(400, false, JSON.stringify({ error: 'invalid_request', fields }))).toEqual({
      refused: true,
      status: 400,
      code: 'invalid_request',
      fields,
    });
    expect(readAnswer(500, false, '')).toEqual({ refused: true, status: 500, code: 'unknown', fields: [] });
  });
});
