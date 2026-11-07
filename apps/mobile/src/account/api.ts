// Calls to the API for visitor accounts (step M1.3). Browsing never uses this: it works offline from the content pack.
import { apiUrl } from '../config';

export interface FieldProblem {
  readonly field: string;
  readonly message: string;
}

/** A refusal from the API (its error code and field problems), or `network` when it could not be reached. */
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
  const text = await res.text();
  let json: Record<string, unknown> | null;
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const code = typeof json?.error === 'string' ? json.error : res.status >= 500 ? 'unknown' : 'invalid_request';
    throw new AccountApiError(res.status, code, (json?.fields as FieldProblem[] | undefined) ?? []);
  }
  return json as T;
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
  const text = await res.text();
  let json: Record<string, unknown> | null;
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    const code = typeof json?.error === 'string' ? json.error : res.status >= 500 ? 'unknown' : 'invalid_request';
    throw new AccountApiError(res.status, code, (json?.fields as FieldProblem[] | undefined) ?? []);
  }
  return json as T;
}

/** The problem for one field, if the API named one. */
export const fieldProblem = (error: unknown, field: string): string | null =>
  error instanceof AccountApiError ? (error.fields.find((f) => f.field === field)?.message ?? null) : null;
