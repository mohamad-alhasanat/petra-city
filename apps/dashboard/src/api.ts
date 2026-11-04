// The dashboard's only way to the API (same site: /api). The session cookie travels by itself.
import type { ApiErrorCode, FieldProblem } from '@petra-city/shared';

export type { FieldProblem } from '@petra-city/shared';

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | 'network' | 'unknown';
  /** Fields the API refused (400). */
  readonly fields: readonly FieldProblem[];
  /** What stops publishing (422 publish_blocked). */
  readonly problems: readonly FieldProblem[];
  constructor(
    status: number,
    code: ApiError['code'],
    fields: readonly FieldProblem[] = [],
    problems: readonly FieldProblem[] = [],
  ) {
    super(code);
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.problems = problems;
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
  return answer<T>(res);
}

/** The API's answer: the JSON body, or an ApiError with the code, field problems and publish problems. */
async function answer<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => null)) as {
    error?: ApiErrorCode;
    fields?: FieldProblem[];
    problems?: FieldProblem[];
  } | null;
  if (!res.ok) {
    const code = data?.error ?? 'unknown';
    if (code === 'not_signed_in') onSessionEnded?.();
    throw new ApiError(res.status, code, data?.fields ?? [], data?.problems ?? []);
  }
  return data as T;
}

export const post = <T>(path: string, body: unknown = {}) => api<T>(path, { method: 'POST', body });

/**
 * Sends a finished file (task 1.6): a WebP photo converted in this browser, or an audio recording as it is. The file
 * itself is the body; the browser adds this site as the origin, which the API checks.
 */
export async function uploadFile<T>(path: string, file: Blob, contentType: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': contentType },
      body: file,
    });
  } catch {
    throw new ApiError(0, 'network');
  }
  return answer<T>(res);
}
