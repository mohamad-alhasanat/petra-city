// Calls to the API for visitor accounts (step M1.3). Browsing never uses this: it works offline from the content pack.
import { apiUrl } from '../config';
import type { FieldProblem } from './shape';
import { readAnswer } from './shape';

export type { FieldProblem } from './shape';

/**
 * A refusal from the API (its error code and field problems); `network` when it could not be reached, and
 * `server_unreadable` when something else answered in its place (shape.ts).
 */
export class AccountApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: readonly FieldProblem[];
  constructor(status: number, code: string, fields: readonly FieldProblem[] = []) {
    super(code);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** The answer's JSON, or the AccountApiError it stands for. */
async function answer<T>(res: Response): Promise<T> {
  let text: string;
  try {
    text = await res.text();
  } catch {
    throw new AccountApiError(0, 'network');
  }
  const read = readAnswer(res.status, res.ok, text);
  if (read.refused) throw new AccountApiError(read.status, read.code, read.fields);
  return read.json as T;
}

/** Sends a request; the answer's JSON, or an AccountApiError. */
export async function call<T>(
  path: string,
  { method = 'GET', body, token }: { method?: 'GET' | 'POST'; body?: unknown; token?: string | null } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${apiUrl}${path}`, {
      method,
      headers: {
        accept: 'application/json',
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new AccountApiError(0, 'network');
  }
  return answer<T>(res);
}

/** Sends a file (a provider's photo, M2.4) signed in with the token; the answer's JSON, or an AccountApiError. */
export async function upload<T>(path: string, data: Blob, contentType: string, token: string | null): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${apiUrl}${path}`, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': contentType,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: data,
    });
  } catch {
    throw new AccountApiError(0, 'network');
  }
  return answer<T>(res);
}

/** The problem for one field, if the API named one. */
export const fieldProblem = (error: unknown, field: string): string | null =>
  error instanceof AccountApiError ? (error.fields.find((f) => f.field === field)?.message ?? null) : null;
