// Small HTTP helpers shared by the API's routes.
import type { NextFunction, Request, Response } from 'express';
import type { ApiErrorCode } from '@petra-city/shared';
import { useMessageCodes } from '@petra-city/shared';
import type { z } from 'zod';

// Every field problem is sent as a code the dashboard can put into words, zod's built-in checks included.
useMessageCodes();

/** Sends `{ "error": code, ...extra }`. Error responses never include internals. */
export function sendError(res: Response, status: number, error: ApiErrorCode, extra: Record<string, unknown> = {}) {
  res.status(status).json({ error, ...extra });
}

/**
 * Validates the JSON body against a schema. On failure it answers 400 with the problem fields and their
 * message codes (never the submitted values), and returns null.
 */
export function readBody<T extends z.ZodType>(schema: T, req: Request, res: Response): z.infer<T> | null {
  return validate(schema, req.body ?? {}, res);
}

/** Like readBody, for a value inside the body (field names are relative to it). */
export function validate<T extends z.ZodType>(schema: T, value: unknown, res: Response): z.infer<T> | null {
  const result = schema.safeParse(value);
  if (result.success) return result.data as z.infer<T>;
  sendError(res, 400, 'invalid_request', {
    fields: result.error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
  });
  return null;
}

/** The one dashboard route that takes a file instead of JSON, and the file types it takes. */
const UPLOAD_PATH = /\/media\/upload$/;
/**
 * A provider's photo from the app, signed in with a bearer token: a listing's photo (M2.4), or their business profile's
 * logo or cover (B3). A WebP file.
 */
const PROVIDER_PHOTO_PATH =
  /\/account\/(listings\/[a-z]+\/[0-9A-Z]{26}\/photos|provider\/profile\/photos\/(logo|cover))$/;
export const UPLOAD_TYPES = ['image/webp', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg'];
/** A provider's licence document from the app (Stage F6): a photo made smaller on the phone, WebP or JPEG. */
const PROVIDER_DOCUMENT_PATH = /\/account\/provider\/documents(\/[0-9A-Z]{26}\/replace)?$/;
export const PROVIDER_DOCUMENT_TYPES = ['image/webp', 'image/jpeg'];
/** A licence document Petra City uploads for a provider in the dashboard (Stage F6, Q210): a PDF or a photo. */
const DOCUMENT_UPLOAD_PATH = /\/providers\/[0-9A-Z]{26}\/documents$/;
export const DOCUMENT_UPLOAD_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
/**
 * The sandbox's payment page (Part 6), in the phone's browser: its buttons are a form. Its address carries the page's
 * key (43 characters, the only way in), so another site cannot send it.
 */
export const SANDBOX_PAY_PATH = /\/pay\/sandbox\/[A-Za-z0-9_-]{43}$/;

/**
 * Cross-site request protection for every request that changes something (besides the SameSite=Strict cookie):
 * the body must be JSON (an HTML form on another site cannot send that without the browser asking first),
 * and when the browser says where the request comes from, it must be this site.
 */
export function sameSiteJsonOnly(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  // A photo or recording upload (task 1.6) sends the file itself. Another site cannot send these types without the
  // browser asking first, and this one must also say where it comes from: this site, and nowhere else.
  // A provider's photo from the app: its sign-in is a bearer token, which a browser never sends by itself, so another
  // site cannot send it in their name; the phone sends no Origin.
  if (PROVIDER_PHOTO_PATH.test(req.path) && req.is('image/webp') && /^Bearer /.test(req.get('authorization') ?? '')) {
    return next();
  }
  if (
    PROVIDER_DOCUMENT_PATH.test(req.path) &&
    req.is(PROVIDER_DOCUMENT_TYPES) &&
    /^Bearer /.test(req.get('authorization') ?? '')
  ) {
    return next();
  }
  if (
    (UPLOAD_PATH.test(req.path) && req.is(UPLOAD_TYPES)) ||
    (DOCUMENT_UPLOAD_PATH.test(req.path) && req.is(DOCUMENT_UPLOAD_TYPES))
  ) {
    const from = req.get('origin');
    if (!from || originHost(from) !== req.get('host')) return sendError(res, 403, 'bad_origin');
    return next();
  }
  if (SANDBOX_PAY_PATH.test(req.path) && req.is('application/x-www-form-urlencoded')) {
    const from = req.get('origin');
    if (from && from !== 'null' && originHost(from) !== req.get('host')) return sendError(res, 403, 'bad_origin');
    return next();
  }
  if (!req.is('application/json')) return sendError(res, 415, 'json_required');
  const origin = req.get('origin');
  if (origin && originHost(origin) !== req.get('host')) return sendError(res, 403, 'bad_origin');
  next();
}

function originHost(origin: string): string | null {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

/** The value of one cookie from the request, or null. */
export function readCookie(req: Request, name: string): string | null {
  for (const part of (req.get('cookie') ?? '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

/**
 * The visitor's IP address. Behind Cloudflare the real address is in CF-Connecting-IP. That header can be faked
 * by someone calling the server directly, so it only feeds the per-IP limit; the per-account limits do not use it.
 */
export function clientIp(req: Request): string | null {
  const value = req.get('cf-connecting-ip') ?? req.socket.remoteAddress ?? null;
  return value ? value.slice(0, 45) : null;
}
