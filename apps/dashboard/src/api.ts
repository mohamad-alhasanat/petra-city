// The dashboard's only way to the API (same site: /api). The session cookie travels by itself.
import type { ApiErrorCode } from '@petra-city/shared';

export interface FieldProblem {
  readonly field: string;
  readonly message: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | 'network' | 'unknown';
  readonly fields: readonly FieldProblem[];
  constructor(status: number, code: ApiError['code'], fields: readonly FieldProblem[] = []) {
    super(code);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

let onSessionEnded: (() => void) | null = null;
/** Called when a request finds the session has ended (signed out elsewhere, expired, or disabled). */
export function setSessionEndedHandler(handler: (() => void) | null) {
  onSessionEnded = handler;
}

export async function api<T>(path: string, options: { method?: 'GET' | 'POST'; body?: unknown } = {}): Promise<T> {
  const method = options.method ?? (options.body === undefined ? 'GET' : 'POST');
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      // Every change is sent as JSON (the API refuses anything else).
      headers: method === 'GET' ? {} : { 'content-type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(options.body ?? {}),
    });
  } catch {
    throw new ApiError(0, 'network');
  }
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => null)) as { error?: ApiErrorCode; fields?: FieldProblem[] } | null;
  if (!res.ok) {
    const code = data?.error ?? 'unknown';
    if (code === 'not_signed_in') onSessionEnded?.();
    throw new ApiError(res.status, code, data?.fields ?? []);
  }
  return data as T;
}

export const post = <T>(path: string, body: unknown = {}) => api<T>(path, { method: 'POST', body });
