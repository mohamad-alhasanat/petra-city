// What the app accepts as Petra City's answers about an account. A reply from something in between (on 2026-11-13 the
// hosting's bot protection answered the app's requests with a 200 and {"message": "Access denied by Imunify360
// bot-protection…"}) must never be taken for the visitor's account, nor saved as it: the Account tab broke on it, and
// would again at the next launch from the saved copy.
import type { AccountSession, AccountView } from '@petra-city/shared';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** An account and its provider application (or none), as the API sends them (GET /account/me). */
export function isAccountView(value: unknown): value is AccountView {
  if (!isObject(value) || !isObject(value.account)) return false;
  const { id, email, name, created_at: createdAt } = value.account;
  const provider = value.provider;
  return (
    typeof id === 'string' &&
    typeof email === 'string' &&
    typeof name === 'string' &&
    typeof createdAt === 'string' &&
    (provider === null || provider === undefined || isObject(provider))
  );
}

/** A signed-in session: the token, the account and its provider application. */
export function isAccountSession(value: unknown): value is AccountSession {
  return isObject(value) && typeof value.token === 'string' && isAccountView(value);
}

/**
 * A reply that did not come from Petra City's API: a lone message. The API never answers with only a message (its
 * refusals carry an `error` code), but bot protection and other services in between do.
 */
export function isForeignReply(value: unknown): boolean {
  if (!isObject(value)) return false;
  const keys = Object.keys(value);
  return keys.length === 1 && keys[0] === 'message' && typeof value.message === 'string';
}

/** A box the API found a problem with, and the problem's code. */
export interface FieldProblem {
  readonly field: string;
  readonly message: string;
}

/** What an answer says: its JSON, or a refusal to show (the API's error code and field problems). */
export type Answer =
  | { readonly refused: false; readonly json: unknown }
  | {
      readonly refused: true;
      readonly status: number;
      readonly code: string;
      readonly fields: readonly FieldProblem[];
    };

/**
 * Reads an answer from its status and text. A body that is not JSON (a web page) or a lone message is not the API's:
 * it counts as the server not answering properly (`server_unreadable`, status 0, like no signal), never as data.
 */
export function readAnswer(status: number, ok: boolean, text: string): Answer {
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      return { refused: true, status: 0, code: 'server_unreadable', fields: [] };
    }
  }
  if (isForeignReply(json)) return { refused: true, status: 0, code: 'server_unreadable', fields: [] };
  if (!ok) {
    const body = isObject(json) ? json : {};
    const code = typeof body.error === 'string' ? body.error : status >= 500 ? 'unknown' : 'invalid_request';
    const fields = Array.isArray(body.fields) ? (body.fields as FieldProblem[]) : [];
    return { refused: true, status, code, fields };
  }
  return { refused: false, json };
}
