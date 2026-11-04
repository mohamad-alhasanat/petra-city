// Who is signed in, and what they may do: shared by every route that needs a dashboard user.
import type { NextFunction, Request, Response } from 'express';
import type { Knex } from 'knex';
import { can } from '@petra-city/shared';
import type { Permission } from '@petra-city/shared';
import { sendError } from '../http.ts';
import type { SignedIn } from './sessions.ts';
import { currentSession } from './sessions.ts';

export const signedIn = (res: Response): SignedIn | null =>
  (res.locals.signedIn as SignedIn | null | undefined) ?? null;

/** The signed-in user. Only for routes behind requireUser / requirePermission. */
export function me(res: Response): SignedIn {
  const session = signedIn(res);
  if (!session) throw new Error('No signed-in user on a protected route');
  return session;
}

/** Finds the session for each request (and extends it while in use). */
export const loadSession =
  (db: Knex, now: () => Date, cookie: { secure: boolean }) =>
  async (req: Request, res: Response, next: NextFunction) => {
    res.locals.signedIn = await currentSession(db, req, res, now(), cookie);
    next();
  };

export const requireUser = (_req: Request, res: Response, next: NextFunction) =>
  signedIn(res) ? next() : sendError(res, 401, 'not_signed_in');

export const requirePermission = (permission: Permission) => (_req: Request, res: Response, next: NextFunction) => {
  const session = signedIn(res);
  if (!session) return sendError(res, 401, 'not_signed_in');
  if (!can(session.user.role, permission)) return sendError(res, 403, 'forbidden');
  next();
};
