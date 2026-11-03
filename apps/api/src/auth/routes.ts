// Dashboard login and editor management (task 1.2). See docs/DASHBOARD_GUIDE.md → Access.
//
//   GET  /auth/status              who is signed in; whether the one-time setup is needed
//   POST /auth/setup               create the owner account (needs SETUP_CODE; only while no account exists)
//   POST /auth/login               sign in
//   POST /auth/logout              sign out
//   GET  /auth/me                  the signed-in user
//   POST /auth/password            change your own password (signs out your other sessions)
//   POST /auth/invitation          who an invitation link is for
//   POST /auth/invitation/accept   accept it: choose a password, become an editor, signed in
//   GET  /users                    owner: users and pending invitations
//   POST /users/invite             owner: invite an editor → a one-time link, shown once
//   POST /users/:id/disable        owner: disable an editor (ends their sessions)
//   POST /users/:id/enable         owner: enable again
import express from 'express';
import type { NextFunction, Request, Response, Router } from 'express';
import type { Knex } from 'knex';
import {
  AcceptInvitationRequestSchema,
  ChangePasswordRequestSchema,
  InvitationLookupRequestSchema,
  InviteRequestSchema,
  LoginRequestSchema,
  SetupRequestSchema,
  can,
  isUlid,
  newId,
} from '@petra-city/shared';
import type { AuthStatus, InvitationDetails, InviteResponse, Permission, PendingInvitation } from '@petra-city/shared';
import { writeAudit } from '../audit.ts';
import type { AuthConfig } from '../config.ts';
import { SETUP_CODE_MIN_LENGTH } from '../config.ts';
import { clientIp, readBody, sendError } from '../http.ts';
import { fromDbTime, toDbTime } from '../time.ts';
import { LIMIT_WINDOW_MS, isRateLimited, recordAttempt } from './rate-limit.ts';
import { dummyHash, hashPassword, newToken, sameSecret, tokenHash, verifyPassword } from './secrets.ts';
import type { SignedIn } from './sessions.ts';
import { clearSessionCookie, currentSession, endSession, endUserSessions, startSession } from './sessions.ts';
import type { UserRow } from './users.ts';
import { USER_COLUMNS, countUsers, findUserByEmail, findUserById, toUser } from './users.ts';

/** An invitation link works once, for 7 days. */
export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface AccessDependencies {
  readonly db: Knex;
  readonly config: AuthConfig;
  readonly now: () => Date;
}

interface InvitationRow {
  id: string;
  email: string;
  role: 'owner' | 'editor';
  token_hash: string;
  expires_at: string;
  used_at: string | null;
  created_by: string;
  created_at: string;
}

const signedIn = (res: Response): SignedIn | null => (res.locals.signedIn as SignedIn | null | undefined) ?? null;

/** Only for routes behind requireUser / requirePermission. */
function me(res: Response): SignedIn {
  const session = signedIn(res);
  if (!session) throw new Error('No signed-in user on a protected route');
  return session;
}

function tooManyAttempts(res: Response) {
  const seconds = LIMIT_WINDOW_MS / 1000;
  res.set('Retry-After', String(seconds));
  sendError(res, 429, 'too_many_attempts', { retry_after_s: seconds });
}

export function accessRoutes({ db, config, now }: AccessDependencies): Router {
  const router = express.Router();
  const cookie = { secure: config.cookieSecure };
  const setupCode = config.setupCode && config.setupCode.length >= SETUP_CODE_MIN_LENGTH ? config.setupCode : null;

  // Who is signed in, for every login and user route.
  router.use(['/auth', '/users'], async (req: Request, res: Response, next: NextFunction) => {
    res.locals.signedIn = await currentSession(db, req, res, now(), cookie);
    next();
  });

  const requireUser = (_req: Request, res: Response, next: NextFunction) =>
    signedIn(res) ? next() : sendError(res, 401, 'not_signed_in');

  const requirePermission = (permission: Permission) => (_req: Request, res: Response, next: NextFunction) => {
    const session = signedIn(res);
    if (!session) return sendError(res, 401, 'not_signed_in');
    if (!can(session.user.role, permission)) return sendError(res, 403, 'forbidden');
    next();
  };

  router.get('/auth/status', async (_req, res) => {
    const setupRequired = (await countUsers(db)) === 0;
    const session = signedIn(res);
    const body: AuthStatus = {
      setup_required: setupRequired,
      setup_enabled: setupRequired && setupCode !== null,
      user: session ? toUser(session.user) : null,
    };
    res.json(body);
  });

  router.post('/auth/setup', async (req, res) => {
    if ((await countUsers(db)) > 0) return sendError(res, 409, 'setup_closed');
    if (!setupCode) return sendError(res, 403, 'setup_disabled');
    const body = readBody(SetupRequestSchema, req, res);
    if (!body) return;
    const t = now();
    const ip = clientIp(req);
    if (await isRateLimited(db, { email: null, ip }, t)) return tooManyAttempts(res);
    if (!sameSecret(body.setup_code, setupCode)) {
      await recordAttempt(db, { email: null, ip, success: false }, t);
      return sendError(res, 403, 'invalid_setup_code');
    }
    const row: UserRow = {
      id: newId(t.getTime()),
      email: body.email,
      name: body.name,
      role: 'owner',
      password_hash: await hashPassword(body.password, config.bcryptCost),
      status: 'active',
      invited_by: null,
      last_login_at: toDbTime(t),
      created_at: toDbTime(t),
      updated_at: toDbTime(t),
    };
    // Two setups at the same moment are not guarded against: the setup code is known only to Mohamad.
    await db('users').insert(row);
    await recordAttempt(db, { email: row.email, ip, success: true }, t);
    await writeAudit(
      db,
      { userId: row.id, action: 'user.setup_owner', entityType: 'user', entityId: row.id, after: toUser(row) },
      t,
    );
    await startSession(db, row.id, req, res, t, cookie);
    res.status(201).json({ user: toUser(row) });
  });

  router.post('/auth/login', async (req, res) => {
    const body = readBody(LoginRequestSchema, req, res);
    if (!body) return;
    const t = now();
    const ip = clientIp(req);
    if (await isRateLimited(db, { email: body.email, ip }, t)) return tooManyAttempts(res);
    const user = await findUserByEmail(db, body.email);
    // Same work whether or not the email has an account, so the answer time reveals nothing.
    const passwordOk = await verifyPassword(body.password, user?.password_hash ?? (await dummyHash(config.bcryptCost)));
    if (!user?.password_hash || !passwordOk) {
      await recordAttempt(db, { email: body.email, ip, success: false }, t);
      return sendError(res, 401, 'invalid_credentials');
    }
    if (user.status !== 'active') {
      await recordAttempt(db, { email: body.email, ip, success: false }, t);
      return sendError(res, 403, 'account_disabled');
    }
    await recordAttempt(db, { email: body.email, ip, success: true }, t);
    await db('users')
      .where({ id: user.id })
      .update({ last_login_at: toDbTime(t) });
    await startSession(db, user.id, req, res, t, cookie);
    res.json({ user: toUser({ ...user, last_login_at: toDbTime(t) }) });
  });

  router.post('/auth/logout', async (_req, res) => {
    const session = signedIn(res);
    if (session) await endSession(db, session.sessionHash);
    clearSessionCookie(res, cookie);
    res.status(204).end();
  });

  router.get('/auth/me', requireUser, (_req, res) => {
    res.json({ user: toUser(me(res).user) });
  });

  router.post('/auth/password', requireUser, async (req, res) => {
    const body = readBody(ChangePasswordRequestSchema, req, res);
    if (!body) return;
    const { user, sessionHash } = me(res);
    const t = now();
    const ip = clientIp(req);
    if (await isRateLimited(db, { email: user.email, ip }, t)) return tooManyAttempts(res);
    if (!user.password_hash || !(await verifyPassword(body.current_password, user.password_hash))) {
      await recordAttempt(db, { email: user.email, ip, success: false }, t);
      return sendError(res, 403, 'password_incorrect');
    }
    await db('users')
      .where({ id: user.id })
      .update({ password_hash: await hashPassword(body.new_password, config.bcryptCost), updated_at: toDbTime(t) });
    await endUserSessions(db, user.id, sessionHash);
    await writeAudit(
      db,
      { userId: user.id, action: 'user.password_changed', entityType: 'user', entityId: user.id },
      t,
    );
    res.status(204).end();
  });

  /** An invitation that can still be used, with its invited user. */
  async function openInvitation(token: string, t: Date): Promise<{ invitation: InvitationRow; user: UserRow } | null> {
    const invitation = (await db('invitations')
      .where({ token_hash: tokenHash(token) })
      .whereNull('used_at')
      .andWhere('expires_at', '>', toDbTime(t))
      .first()) as InvitationRow | undefined;
    if (!invitation) return null;
    const user = await findUserByEmail(db, invitation.email);
    return user?.status === 'invited' ? { invitation, user } : null;
  }

  router.post('/auth/invitation', async (req, res) => {
    const body = readBody(InvitationLookupRequestSchema, req, res);
    if (!body) return;
    const t = now();
    const ip = clientIp(req);
    if (await isRateLimited(db, { email: null, ip }, t)) return tooManyAttempts(res);
    const found = await openInvitation(body.token, t);
    if (!found) {
      await recordAttempt(db, { email: null, ip, success: false }, t);
      return sendError(res, 404, 'invalid_invitation');
    }
    const details: InvitationDetails = {
      email: found.user.email,
      name: found.user.name,
      role: found.invitation.role,
      expires_at: fromDbTime(found.invitation.expires_at),
    };
    res.json(details);
  });

  router.post('/auth/invitation/accept', async (req, res) => {
    const body = readBody(AcceptInvitationRequestSchema, req, res);
    if (!body) return;
    const t = now();
    const ip = clientIp(req);
    if (await isRateLimited(db, { email: null, ip }, t)) return tooManyAttempts(res);
    const found = await openInvitation(body.token, t);
    if (!found) {
      await recordAttempt(db, { email: null, ip, success: false }, t);
      return sendError(res, 404, 'invalid_invitation');
    }
    const passwordHash = await hashPassword(body.password, config.bcryptCost);
    const accepted = await db.transaction(async (trx) => {
      // Marks the link used; if another request used it first, nothing changes.
      const used = await trx('invitations')
        .where({ id: found.invitation.id })
        .whereNull('used_at')
        .update({ used_at: toDbTime(t) });
      if (used !== 1) return false;
      await trx('users')
        .where({ id: found.user.id, status: 'invited' })
        .update({
          name: body.name,
          password_hash: passwordHash,
          status: 'active',
          last_login_at: toDbTime(t),
          updated_at: toDbTime(t),
        });
      return true;
    });
    if (!accepted) return sendError(res, 404, 'invalid_invitation');
    const user = (await findUserById(db, found.user.id)) as UserRow;
    await recordAttempt(db, { email: user.email, ip, success: true }, t);
    await writeAudit(
      db,
      {
        userId: user.id,
        action: 'user.invitation_accepted',
        entityType: 'user',
        entityId: user.id,
        after: toUser(user),
      },
      t,
    );
    await startSession(db, user.id, req, res, t, cookie);
    res.status(201).json({ user: toUser(user) });
  });

  router.get('/users', requirePermission('users.manage'), async (_req, res) => {
    const users = (await db('users').orderBy('created_at').select(USER_COLUMNS)) as UserRow[];
    const invitations = (await db('invitations')
      .whereNull('used_at')
      .andWhere('expires_at', '>', toDbTime(now()))
      .orderBy('created_at')
      .select('id', 'email', 'expires_at', 'created_at')) as Pick<
      InvitationRow,
      'id' | 'email' | 'expires_at' | 'created_at'
    >[];
    const pending: PendingInvitation[] = invitations.map((i) => ({
      id: i.id,
      email: i.email,
      expires_at: fromDbTime(i.expires_at),
      created_at: fromDbTime(i.created_at),
    }));
    res.json({ users: users.map(toUser), invitations: pending });
  });

  router.post('/users/invite', requirePermission('users.manage'), async (req, res) => {
    const body = readBody(InviteRequestSchema, req, res);
    if (!body) return;
    const owner = me(res).user;
    const t = now();
    const existing = await findUserByEmail(db, body.email);
    if (existing && existing.status !== 'invited') return sendError(res, 409, 'user_exists');

    const token = newToken();
    const expiresAt = new Date(t.getTime() + INVITATION_TTL_MS);
    const user: UserRow = existing
      ? { ...existing, name: body.name, updated_at: toDbTime(t) }
      : {
          id: newId(t.getTime()),
          email: body.email,
          name: body.name,
          role: 'editor',
          password_hash: null,
          status: 'invited',
          invited_by: owner.id,
          last_login_at: null,
          created_at: toDbTime(t),
          updated_at: toDbTime(t),
        };
    await db.transaction(async (trx) => {
      if (existing) {
        await trx('users')
          .where({ id: existing.id })
          .update({ name: body.name, updated_at: toDbTime(t) });
        // A new link replaces the earlier ones: they stop working now.
        await trx('invitations')
          .where({ email: body.email })
          .whereNull('used_at')
          .update({ expires_at: toDbTime(t) });
      } else {
        await trx('users').insert(user);
      }
      await trx('invitations').insert({
        id: newId(t.getTime()),
        email: body.email,
        role: 'editor',
        token_hash: tokenHash(token),
        expires_at: toDbTime(expiresAt),
        used_at: null,
        created_by: owner.id,
        created_at: toDbTime(t),
      });
    });
    await writeAudit(
      db,
      { userId: owner.id, action: 'user.invited', entityType: 'user', entityId: user.id, after: toUser(user) },
      t,
    );
    const response: InviteResponse = { user: toUser(user), token, expires_at: expiresAt.toISOString() };
    res.status(201).json(response);
  });

  async function setDisabled(req: Request, res: Response, disabled: boolean) {
    const owner = me(res).user;
    const id = String(req.params.id ?? '');
    if (id === owner.id) return sendError(res, 400, 'cannot_change_own_account');
    const user = isUlid(id) ? await findUserById(db, id) : undefined;
    if (!user) return sendError(res, 404, 'not_found');
    const t = now();
    const status = disabled ? 'disabled' : user.password_hash ? 'active' : 'invited';
    if (status !== user.status) {
      await db('users')
        .where({ id })
        .update({ status, updated_at: toDbTime(t) });
      if (disabled) {
        await endUserSessions(db, id);
        await db('invitations')
          .where({ email: user.email })
          .whereNull('used_at')
          .update({ expires_at: toDbTime(t) });
      }
      await writeAudit(
        db,
        {
          userId: owner.id,
          action: disabled ? 'user.disabled' : 'user.enabled',
          entityType: 'user',
          entityId: id,
          before: { status: user.status },
          after: { status },
        },
        t,
      );
    }
    res.json({ user: toUser({ ...user, status, updated_at: status !== user.status ? toDbTime(t) : user.updated_at }) });
  }

  router.post('/users/:id/disable', requirePermission('users.manage'), (req, res) => setDisabled(req, res, true));
  router.post('/users/:id/enable', requirePermission('users.manage'), (req, res) => setDisabled(req, res, false));

  return router;
}
