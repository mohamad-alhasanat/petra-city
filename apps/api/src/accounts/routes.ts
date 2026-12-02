// Visitor accounts (Mohamad, 2026-11-07; step M1.1). Browsing needs no account; an account is needed to book, pay,
// review, or apply as a service provider. The phone app sends `Authorization: Bearer <token>` (sessions.ts).
//
//   POST /account/signup            name, email, password → a code by email (the same answer if the email is taken)
//   POST /account/verify            email, code, password → email confirmed, signed in
//   POST /account/resend            email → a new code, for an address not confirmed yet
//   POST /account/signin            email, password → signed in (not confirmed yet: a new code, email_not_verified)
//   POST /account/signout           ends this session
//   GET  /account/me                the signed-in account
//   POST /account/me                change the name
//   POST /account/password          change the password (ends the other sessions)
//   POST /account/password/forgot   email → a code to choose a new password (the same answer for unknown emails)
//   POST /account/password/reset    email, code, new password → signed in; every other session ends
//   POST /account/google            Google's ID token → signed in; a new account (the tap accepts the Terms), or the
//                                   account with the same email (Google vouches for it, or a code the first time)
//   POST /account/google/code       Google's ID token + the emailed code → the Google account linked, signed in
//   POST /account/delete            password (or the linked Google account picked again) → the account, its sessions,
//                                   codes and provider application are deleted;
//                                   a provider's listings and offers are deleted permanently (Q90)
//   POST /account/provider          apply as a service provider, or apply again after a rejection (step M1.2)
//
// Nothing here tells a stranger whether an email has an account: sign-up and "forgot password" answer the same way,
// and a wrong email takes as long as a wrong password. Confirming an email also needs the password, so someone who
// signs up first with another person's address cannot keep a password on the account that person then confirms.
// Google sign-in (M1.4) follows the same rule: an account never confirmed loses its password when Google proves the
// address belongs to someone.
import express from 'express';
import type { Request, Response, Router } from 'express';
import type { Knex } from 'knex';
import {
  AcceptAgreementRequestSchema,
  ChangeAccountPasswordRequestSchema,
  ProviderApplicationRequestSchema,
  DeleteAccountRequestSchema,
  ForgotPasswordRequestSchema,
  GoogleCodeRequestSchema,
  GoogleSignInRequestSchema,
  LEGAL_VERSION,
  ResendCodeRequestSchema,
  ResetPasswordRequestSchema,
  SignInRequestSchema,
  SignUpRequestSchema,
  ContactPhoneRequestSchema,
  UpdateAccountRequestSchema,
  VerifyEmailRequestSchema,
  newId,
} from '@petra-city/shared';
import type { AccountAttemptKind, AccountCodePurpose, AccountSession, AccountView, CodeSent } from '@petra-city/shared';
import { writeAudit } from '../audit.ts';
import { dummyHash, hashPassword, verifyPassword } from '../auth/secrets.ts';
import { cancelVisitorBookings, emailCancelledBookings, forgetVisitorTrips } from '../bookings/routes.ts';
import { deleteFiles, deleteProviderListings, dropUnusedMedia, logDeleted } from '../content/delete.ts';
import type { Storage } from '../storage/types.ts';
import type { AuthConfig } from '../config.ts';
import type { PackBuilder } from '../content/pack.ts';
import { clientIp, readBody, sendError } from '../http.ts';
import type { MailMessage, Mailer } from '../mail.ts';
import { providerMoney } from '../payouts/money.ts';
import { toDbTime } from '../time.ts';
import { CODE_TTL_MS, issueCode, useCode } from './codes.ts';
import { accountDeleted, alreadyRegistered, googleAdded, resetPassword, verifyEmail } from './emails.ts';
import { GOOGLE_FRESH_MS, googleVouchesFor, nameFromEmail } from './google.ts';
import type { GoogleIdentity, GoogleVerifier } from './google.ts';
import { accountLimited, recordAccountAttempt, retryAfterSeconds } from './limits.ts';
import type { AccountRow } from './rows.ts';
import { profileMediaIds, providerRecord } from '../providers/profile.ts';
import { deleteProviderDocuments, documentsSummaryOf } from '../providers/documents.ts';
import { findProviderByAccount, toApplication } from '../providers/rows.ts';
import { findAccountByEmail, findAccountByGoogle, toAccount } from './rows.ts';
import { endAccountSession, endAccountSessions, myAccount, requireAccount, startAccountSession } from './sessions.ts';

export interface AccountDependencies {
  readonly db: Knex;
  readonly config: AuthConfig;
  /** Sends the codes; null when MAIL_FROM is not set (then sign-up answers mail_unavailable). */
  readonly mailer: Mailer | null;
  readonly now: () => Date;
  /** Rebuilds the app's content when a deleted provider's listings leave it; null when no content store is set. */
  readonly pack?: PackBuilder | null;
  /** The private uploads, where a deleted provider's photos are deleted from. */
  readonly uploads?: Storage | null;
  /** Checks Google's ID tokens (M1.4); null when GOOGLE_CLIENT_IDS is not set. */
  readonly google?: GoogleVerifier | null;
}

const codeSent = (next: CodeSent['next']): CodeSent => ({ next, expires_in_min: CODE_TTL_MS / 60_000 });

function tooMany(res: Response, kind: AccountAttemptKind) {
  const seconds = retryAfterSeconds(kind);
  res.set('Retry-After', String(seconds));
  sendError(res, 429, 'too_many_attempts', { retry_after_s: seconds });
}

const wrongCode = (res: Response) =>
  sendError(res, 400, 'invalid_request', { fields: [{ field: 'code', message: 'code_invalid' }] });

export function accountRoutes({
  db,
  config,
  mailer,
  now,
  pack = null,
  uploads = null,
  google = null,
}: AccountDependencies): Router {
  const router = express.Router();

  /** Sends an email; false (and logged) if the mail program failed. */
  async function send(message: MailMessage): Promise<boolean> {
    if (!mailer) return false;
    try {
      await mailer(message);
      return true;
    } catch (error) {
      console.error('Account email not sent:', error);
      return false;
    }
  }

  /** The account and its provider application, as the app shows them. */
  async function view(account: AccountRow): Promise<AccountView> {
    const provider = await findProviderByAccount(db, account.id);
    return {
      account: toAccount(account),
      provider: provider ? toApplication(provider, await documentsSummaryOf(db, provider, now())) : null,
    };
  }

  /** Sends a new code unless this email or address had too many; true when it went out (or was not due). */
  async function sendCode(account: AccountRow, purpose: AccountCodePurpose, req: Request, t: Date) {
    const who = { email: account.email, ip: clientIp(req) };
    if (await accountLimited(db, 'send_code', who, t)) return 'limited' as const;
    await recordAccountAttempt(db, 'send_code', { ...who, success: true }, t);
    const code = await issueCode(db, account.id, purpose, t);
    // The code that links Google comes in today's code email, unchanged (M1.4, the canvas, board 7).
    const message =
      purpose === 'reset_password'
        ? resetPassword(account.email, code, Boolean(account.password_hash))
        : verifyEmail(account.email, code);
    return (await send(message)) ? ('sent' as const) : ('failed' as const);
  }

  async function signIn(req: Request, res: Response, account: AccountRow, t: Date, status = 200) {
    await db('accounts')
      .where({ id: account.id })
      .update({ last_login_at: toDbTime(t) });
    const token = await startAccountSession(db, account.id, 'app', req, t);
    const body: AccountSession = { token, ...(await view(account)) };
    res.status(status).json(body);
  }

  /** The account and whether the password is right, taking as long when the email has no account. */
  async function checkPassword(email: string, password: string) {
    const account = await findAccountByEmail(db, email);
    const hash = account?.password_hash ?? (await dummyHash(config.bcryptCost));
    const right = await verifyPassword(password, hash);
    return { account, right: right && Boolean(account?.password_hash) };
  }

  router.post('/account/signup', async (req, res) => {
    if (!mailer) return sendError(res, 503, 'mail_unavailable');
    const body = readBody(SignUpRequestSchema, req, res);
    if (!body) return;
    const t = now();
    const ip = clientIp(req);
    if (await accountLimited(db, 'sign_up', { email: null, ip }, t)) return tooMany(res, 'sign_up');
    await recordAccountAttempt(db, 'sign_up', { email: body.email, ip, success: true }, t);
    // Hashed in every case, so a taken email answers as slowly as a new one.
    const passwordHash = await hashPassword(body.password, config.bcryptCost);
    const existing = await findAccountByEmail(db, body.email);
    // The Terms of Use and Privacy Policy in force, accepted with the button (Q79).
    const terms = { terms_version: LEGAL_VERSION, terms_accepted_at: toDbTime(t) };
    if (existing?.email_verified_at) {
      // Taken: the same answer to the app; the email tells the owner how to sign in.
      if (!(await accountLimited(db, 'send_code', { email: body.email, ip }, t))) {
        await recordAccountAttempt(db, 'send_code', { email: body.email, ip, success: true }, t);
        await send(alreadyRegistered(body.email));
      }
      return res.status(202).json(codeSent('verify_email'));
    }
    let account: AccountRow;
    if (existing) {
      // Not confirmed yet: the newest sign-up's name and password count (confirming needs that password).
      await db('accounts')
        .where({ id: existing.id })
        .update({ name: body.name, password_hash: passwordHash, ...terms, updated_at: toDbTime(t) });
      account = { ...existing, name: body.name, password_hash: passwordHash, ...terms };
    } else {
      account = {
        id: newId(t.getTime()),
        email: body.email,
        name: body.name,
        password_hash: passwordHash,
        email_verified_at: null,
        status: 'active',
        last_login_at: null,
        ...terms,
        phone: null,
        google_sub: null,
        google_linked_at: null,
        created_at: toDbTime(t),
        updated_at: toDbTime(t),
      };
      try {
        await db('accounts').insert(account);
      } catch {
        // The same email signed up at the same moment: that sign-up sends the code.
        return res.status(202).json(codeSent('verify_email'));
      }
    }
    const sent = await sendCode(account, 'verify_email', req, t);
    if (sent === 'limited') return tooMany(res, 'send_code');
    if (sent === 'failed') return sendError(res, 503, 'mail_unavailable');
    res.status(202).json(codeSent('verify_email'));
  });

  router.post('/account/verify', async (req, res) => {
    const body = readBody(VerifyEmailRequestSchema, req, res);
    if (!body) return;
    const t = now();
    const ip = clientIp(req);
    if (await accountLimited(db, 'check_code', { email: body.email, ip }, t)) return tooMany(res, 'check_code');
    if (await accountLimited(db, 'sign_in', { email: body.email, ip }, t)) return tooMany(res, 'sign_in');
    const { account, right } = await checkPassword(body.email, body.password);
    if (!account || !right) {
      await recordAccountAttempt(db, 'sign_in', { email: body.email, ip, success: false }, t);
      return sendError(res, 401, 'invalid_credentials');
    }
    if (account.status !== 'active') return sendError(res, 403, 'account_disabled');
    if (!account.email_verified_at) {
      if (!(await useCode(db, account.id, 'verify_email', body.code, t))) {
        await recordAccountAttempt(db, 'check_code', { email: body.email, ip, success: false }, t);
        return wrongCode(res);
      }
      await db('accounts')
        .where({ id: account.id })
        .update({ email_verified_at: toDbTime(t), updated_at: toDbTime(t) });
      account.email_verified_at = toDbTime(t);
    }
    await recordAccountAttempt(db, 'sign_in', { email: body.email, ip, success: true }, t);
    await signIn(req, res, account, t);
  });

  router.post('/account/resend', async (req, res) => {
    if (!mailer) return sendError(res, 503, 'mail_unavailable');
    const body = readBody(ResendCodeRequestSchema, req, res);
    if (!body) return;
    const t = now();
    const account = await findAccountByEmail(db, body.email);
    if (account && !account.email_verified_at && account.status === 'active') {
      if ((await sendCode(account, 'verify_email', req, t)) === 'limited') return tooMany(res, 'send_code');
    }
    res.status(202).json(codeSent('verify_email'));
  });

  router.post('/account/signin', async (req, res) => {
    const body = readBody(SignInRequestSchema, req, res);
    if (!body) return;
    const t = now();
    const ip = clientIp(req);
    if (await accountLimited(db, 'sign_in', { email: body.email, ip }, t)) return tooMany(res, 'sign_in');
    const { account, right } = await checkPassword(body.email, body.password);
    if (!account || !right) {
      await recordAccountAttempt(db, 'sign_in', { email: body.email, ip, success: false }, t);
      return sendError(res, 401, 'invalid_credentials');
    }
    if (account.status !== 'active') {
      await recordAccountAttempt(db, 'sign_in', { email: body.email, ip, success: false }, t);
      return sendError(res, 403, 'account_disabled');
    }
    await recordAccountAttempt(db, 'sign_in', { email: body.email, ip, success: true }, t);
    if (!account.email_verified_at) {
      // The right password, but the email is not confirmed: a new code, and the app opens the code screen.
      const sent = await sendCode(account, 'verify_email', req, t);
      if (sent === 'limited') return tooMany(res, 'send_code');
      if (sent === 'failed') return sendError(res, 503, 'mail_unavailable');
      return sendError(res, 403, 'email_not_verified', { next: 'verify_email' });
    }
    await signIn(req, res, account, t);
  });

  router.post('/account/password/forgot', async (req, res) => {
    if (!mailer) return sendError(res, 503, 'mail_unavailable');
    const body = readBody(ForgotPasswordRequestSchema, req, res);
    if (!body) return;
    const t = now();
    const account = await findAccountByEmail(db, body.email);
    // An unknown email gets the same answer (no code is sent).
    if (account && account.status === 'active') {
      if ((await sendCode(account, 'reset_password', req, t)) === 'limited') return tooMany(res, 'send_code');
    }
    res.status(202).json(codeSent('reset_password'));
  });

  router.post('/account/password/reset', async (req, res) => {
    const body = readBody(ResetPasswordRequestSchema, req, res);
    if (!body) return;
    const t = now();
    const ip = clientIp(req);
    if (await accountLimited(db, 'check_code', { email: body.email, ip }, t)) return tooMany(res, 'check_code');
    const account = await findAccountByEmail(db, body.email);
    const passwordHash = await hashPassword(body.password, config.bcryptCost);
    if (!account || account.status !== 'active' || !(await useCode(db, account.id, 'reset_password', body.code, t))) {
      await recordAccountAttempt(db, 'check_code', { email: body.email, ip, success: false }, t);
      return wrongCode(res);
    }
    // The code proves the email belongs to this person, so it also confirms the address.
    const verifiedAt = account.email_verified_at ?? toDbTime(t);
    await db('accounts')
      .where({ id: account.id })
      .update({ password_hash: passwordHash, email_verified_at: verifiedAt, updated_at: toDbTime(t) });
    await endAccountSessions(db, account.id);
    await recordAccountAttempt(db, 'sign_in', { email: body.email, ip, success: true }, t);
    await signIn(req, res, { ...account, password_hash: passwordHash, email_verified_at: verifiedAt }, t);
  });

  // ── Google sign-in (M1.4) ───────────────────────────────────────────────────────────────────

  /** Google's ID token, checked: the Google account, or null once an error answer was sent. */
  async function googleIdentity(req: Request, res: Response, idToken: string, t: Date) {
    if (!google) {
      sendError(res, 503, 'google_unavailable');
      return null;
    }
    const ip = clientIp(req);
    if (await accountLimited(db, 'sign_in', { email: null, ip }, t)) {
      tooMany(res, 'sign_in');
      return null;
    }
    let identity: GoogleIdentity | null;
    try {
      identity = await google(idToken, t);
    } catch (error) {
      // Google's keys could not be fetched: not the visitor's fault, and nothing is counted.
      console.error('Google sign-in: Google could not be reached:', error);
      sendError(res, 503, 'google_unavailable');
      return null;
    }
    if (!identity) {
      await recordAccountAttempt(db, 'sign_in', { email: null, ip, success: false }, t);
      sendError(res, 401, 'google_token_invalid');
      return null;
    }
    if (!identity.emailVerified) {
      sendError(res, 403, 'google_email_unverified');
      return null;
    }
    return identity;
  }

  /** Signs in to the account a Google account opens. */
  async function googleSignIn(req: Request, res: Response, account: AccountRow, t: Date, status = 200) {
    const ip = clientIp(req);
    if (account.status !== 'active') {
      await recordAccountAttempt(db, 'sign_in', { email: account.email, ip, success: false }, t);
      return sendError(res, 403, 'account_disabled');
    }
    await recordAccountAttempt(db, 'sign_in', { email: account.email, ip, success: true }, t);
    await signIn(req, res, account, t, status);
  }

  /**
   * Links the Google account to the account with its email (Google vouched for the address, or the code proved it),
   * then signs in. An account never confirmed was started by someone who may not own the address: Google has now shown
   * who does, so its password goes, the address counts as confirmed, and the name and the accepted Terms become this
   * tap's. The owner of an account with a password hears about it by email (the canvas, board 7).
   */
  async function linkGoogle(req: Request, res: Response, account: AccountRow, identity: GoogleIdentity, t: Date) {
    const confirmed = account.email_verified_at !== null;
    const changes: Partial<AccountRow> = confirmed
      ? { google_sub: identity.sub, google_linked_at: toDbTime(t), updated_at: toDbTime(t) }
      : {
          google_sub: identity.sub,
          google_linked_at: toDbTime(t),
          email_verified_at: toDbTime(t),
          password_hash: null,
          name: identity.name ?? account.name,
          terms_version: LEGAL_VERSION,
          terms_accepted_at: toDbTime(t),
          updated_at: toDbTime(t),
        };
    try {
      await db('accounts').where({ id: account.id }).update(changes);
    } catch {
      // The same Google account was linked a moment ago (two taps at once): that account opens.
      const linked = await findAccountByGoogle(db, identity.sub);
      if (linked) return googleSignIn(req, res, linked, t);
      throw new Error('Google account not linked');
    }
    // The codes sent before stop working (a sign-up's, or this link's).
    await db('account_codes').where({ account_id: account.id }).whereNull('used_at').delete();
    if (confirmed && account.password_hash) await send(googleAdded(account.email));
    await googleSignIn(req, res, { ...account, ...changes }, t);
  }

  router.post('/account/google', async (req, res) => {
    const body = readBody(GoogleSignInRequestSchema, req, res);
    if (!body) return;
    const t = now();
    const ip = clientIp(req);
    const identity = await googleIdentity(req, res, body.id_token, t);
    if (!identity) return;
    // 1. The Google account opens the account it is linked to.
    const linked = await findAccountByGoogle(db, identity.sub);
    if (linked) return googleSignIn(req, res, linked, t);
    const existing = await findAccountByEmail(db, identity.email);
    // 2. No account with this email: a new one, confirmed by Google; the tap accepts the Terms of Use and the Privacy
    //    Policy (Q272 A). Its name can be changed in Account settings.
    if (!existing) {
      if (await accountLimited(db, 'sign_up', { email: null, ip }, t)) return tooMany(res, 'sign_up');
      await recordAccountAttempt(db, 'sign_up', { email: identity.email, ip, success: true }, t);
      const account: AccountRow = {
        id: newId(t.getTime()),
        email: identity.email,
        name: identity.name ?? nameFromEmail(identity.email),
        password_hash: null,
        email_verified_at: toDbTime(t),
        status: 'active',
        last_login_at: null,
        terms_version: LEGAL_VERSION,
        terms_accepted_at: toDbTime(t),
        phone: null,
        google_sub: identity.sub,
        google_linked_at: toDbTime(t),
        created_at: toDbTime(t),
        updated_at: toDbTime(t),
      };
      try {
        await db('accounts').insert(account);
      } catch {
        // Two taps at once: the other one made the account.
        const made = await findAccountByGoogle(db, identity.sub);
        if (made) return googleSignIn(req, res, made, t);
        return sendError(res, 409, 'user_exists');
      }
      return googleSignIn(req, res, account, t, 201);
    }
    if (existing.status !== 'active') return sendError(res, 403, 'account_disabled');
    // 3. Google vouches for the address (Gmail, or a work account) and no other Google account is linked: linked now.
    if (googleVouchesFor(identity) && existing.google_sub === null) return linkGoogle(req, res, existing, identity, t);
    // 4. Otherwise a code to the address, once (Q274 A): the app opens "Check your email".
    if (!mailer) return sendError(res, 503, 'mail_unavailable');
    const sent = await sendCode(existing, 'link_google', req, t);
    if (sent === 'limited') return tooMany(res, 'send_code');
    if (sent === 'failed') return sendError(res, 503, 'mail_unavailable');
    res.status(202).json(codeSent('verify_google'));
  });

  router.post('/account/google/code', async (req, res) => {
    const body = readBody(GoogleCodeRequestSchema, req, res);
    if (!body) return;
    const t = now();
    const ip = clientIp(req);
    if (await accountLimited(db, 'check_code', { email: null, ip }, t)) return tooMany(res, 'check_code');
    const identity = await googleIdentity(req, res, body.id_token, t);
    if (!identity) return;
    const linked = await findAccountByGoogle(db, identity.sub);
    if (linked) return googleSignIn(req, res, linked, t);
    const account = await findAccountByEmail(db, identity.email);
    if (!account || account.status !== 'active' || !(await useCode(db, account.id, 'link_google', body.code, t))) {
      await recordAccountAttempt(db, 'check_code', { email: identity.email, ip, success: false }, t);
      return wrongCode(res);
    }
    await linkGoogle(req, res, account, identity, t);
  });

  // ── Signed in ───────────────────────────────────────────────────────────────────────────────

  router.post('/account/signout', requireAccount, async (_req, res) => {
    await endAccountSession(db, myAccount(res).sessionHash);
    res.status(204).end();
  });

  router.get('/account/me', requireAccount, async (_req, res) => {
    res.json(await view(myAccount(res).account));
  });

  // The visitor's phone for their bookings' contact details (C4, Q266); a booking keeps it too.
  router.post('/account/phone', requireAccount, async (req, res) => {
    const body = readBody(ContactPhoneRequestSchema, req, res);
    if (!body) return;
    const { account } = myAccount(res);
    await db('accounts')
      .where({ id: account.id })
      .update({ phone: body.phone, updated_at: toDbTime(now()) });
    // Their coming bookings take the new number (the ones still holding one: not ended, contacts not closed).
    await db('bookings')
      .where({ account_id: account.id })
      .whereNotNull('visitor_phone')
      .update({ visitor_phone: body.phone });
    res.json(await view({ ...account, phone: body.phone }));
  });

  router.post('/account/me', requireAccount, async (req, res) => {
    const body = readBody(UpdateAccountRequestSchema, req, res);
    if (!body) return;
    const { account } = myAccount(res);
    await db('accounts')
      .where({ id: account.id })
      .update({ name: body.name, updated_at: toDbTime(now()) });
    res.json(await view({ ...account, name: body.name }));
  });

  router.post('/account/password', requireAccount, async (req, res) => {
    const body = readBody(ChangeAccountPasswordRequestSchema, req, res);
    if (!body) return;
    const { account, sessionHash } = myAccount(res);
    if (!account.password_hash || !(await verifyPassword(body.current_password, account.password_hash))) {
      return sendError(res, 403, 'password_incorrect');
    }
    await db('accounts')
      .where({ id: account.id })
      .update({ password_hash: await hashPassword(body.new_password, config.bcryptCost), updated_at: toDbTime(now()) });
    // Every other phone or browser signed in to this account is signed out.
    await endAccountSessions(db, account.id, sessionHash);
    res.json(await view(account));
  });

  router.post('/account/provider', requireAccount, async (req, res) => {
    const body = readBody(ProviderApplicationRequestSchema, req, res);
    if (!body) return;
    const { account } = myAccount(res);
    const t = now();
    const existing = await findProviderByAccount(db, account.id);
    // Approved details change only through Mohamad (the provider tools come with step M2).
    if (existing?.status === 'approved') return sendError(res, 409, 'not_allowed_now');
    // The Provider Agreement in force, accepted with the 18-or-over confirmation (Q79).
    const { accept_agreement: _accepted, ...details } = body;
    const values = {
      ...details,
      agreement_version: LEGAL_VERSION,
      agreement_accepted_at: toDbTime(t),
      status: 'pending',
      review_note: null,
      reviewed_by: null,
      reviewed_at: null,
      submitted_at: toDbTime(t),
      updated_at: toDbTime(t),
    };
    if (existing) {
      await db('providers').where({ id: existing.id }).update(values);
    } else {
      await db('providers').insert({
        id: newId(t.getTime()),
        account_id: account.id,
        created_at: toDbTime(t),
        ...values,
      });
    }
    res.status(existing ? 200 : 201).json(await view(account));
  });

  /**
   * A provider accepts the Provider Agreement in force (Q209, Stage F6): the version they read in the app must be the
   * one in force (an older app shows an older text, so it is refused). Recorded with its date, as when applying.
   */
  router.post('/account/provider/agreement', requireAccount, async (req, res) => {
    const body = readBody(AcceptAgreementRequestSchema, req, res);
    if (!body) return;
    const { account } = myAccount(res);
    const provider = await findProviderByAccount(db, account.id);
    if (!provider || provider.status === 'rejected') return sendError(res, 403, 'not_a_provider');
    if (body.version !== LEGAL_VERSION) return sendError(res, 409, 'agreement_outdated');
    const t = now();
    if (provider.agreement_version !== LEGAL_VERSION) {
      await db('providers')
        .where({ id: provider.id })
        .update({ agreement_version: LEGAL_VERSION, agreement_accepted_at: toDbTime(t), updated_at: toDbTime(t) });
      await writeAudit(
        db,
        {
          userId: null,
          action: 'provider.agreement',
          entityType: 'providers',
          entityId: provider.id,
          after: { agreement_version: LEGAL_VERSION },
          note: `By the provider ${provider.business_name}`,
        },
        t,
      );
    }
    res.json(await view(account));
  });

  router.post('/account/delete', requireAccount, async (req, res) => {
    const body = readBody(DeleteAccountRequestSchema, req, res);
    if (!body) return;
    const { account } = myAccount(res);
    if ('password' in body) {
      if (!account.password_hash || !(await verifyPassword(body.password, account.password_hash))) {
        return sendError(res, 403, 'password_incorrect');
      }
    } else {
      // An account without a password: its Google account, picked again just now (Q273 A).
      const t = now();
      const identity = await googleIdentity(req, res, body.id_token, t);
      if (!identity) return;
      if (account.google_sub === null || identity.sub !== account.google_sub) {
        return sendError(res, 403, 'google_account_mismatch');
      }
      if (t.getTime() - identity.issuedAt.getTime() > GOOGLE_FRESH_MS)
        return sendError(res, 401, 'google_token_invalid');
    }
    // A provider's listings and offers are deleted permanently with the account (Q90), with their photos, and their
    // business profile with its photos (B3).
    const provider = await findProviderByAccount(db, account.id);
    // A provider still owed money for services that started waits for their last payout, made whatever the amount
    // (C4, Q249): the app says how much and when.
    if (provider) {
      const money = await providerMoney(db, provider, now());
      const owed = money.lines.filter((l) => l.state === 'due' || l.state === 'waiting');
      if (owed.length > 0) {
        if (provider.leaving_at === null) {
          await db('providers')
            .where({ id: provider.id })
            .update({ leaving_at: toDbTime(now()) });
        }
        const days = owed.map((l) => l.payout_day ?? money.next.payout_day).sort();
        return sendError(res, 409, 'payout_pending', {
          owed_fils: owed.reduce((n, l) => n + l.provider_fils, 0),
          payout_day: days.at(-1) ?? money.next.payout_day,
        });
      }
    }
    // Their phone leaves their bookings with them (C4, Privacy Policy).
    await db('bookings').where({ account_id: account.id }).update({ visitor_phone: null });
    const profile = provider ? await providerRecord(db, provider.id) : null;
    const t = now();
    const removed = provider ? await db.transaction((trx) => deleteProviderListings(trx, provider.id, t)) : null;
    if (removed) await emailCancelledBookings(db, removed.bookings ?? [], mailer);
    // Their own upcoming bookings as a visitor are cancelled as if they cancelled them (the refund rule, Q79); the record
    // stays without them (Privacy Policy).
    await cancelVisitorBookings(db, account.id, t, mailer);
    // Their trips forget the places and flight they typed (Stage F7, Privacy Policy).
    await forgetVisitorTrips(db, account.id);
    // Their licence documents and their files (Stage F6, Privacy Policy).
    if (provider) await deleteProviderDocuments(db, uploads, [provider.id]);
    // Its sessions, codes, provider application and reviews (D1) go with it (ON DELETE CASCADE). Rate-limit lines keep
    // the email for 30 days at most.
    const reviewed = (await db('reviews').where({ account_id: account.id }).first('id')) !== undefined;
    await db('accounts').where({ id: account.id }).delete();
    // Their reviews leave the app at once (the pack's reviews file).
    if (reviewed && pack) await pack.refreshReviews();
    if (profile) {
      await deleteFiles(uploads, await db.transaction((trx) => dropUnusedMedia(trx, profileMediaIds(profile))));
    }
    if (removed) {
      await deleteFiles(uploads, removed.files);
      await logDeleted(db, removed, { userId: null, note: 'The provider deleted their account' }, t);
      if ((removed.deleted.some((d) => d.live) || profile?.profile_published) && pack) {
        await pack.build(null, 'account.delete');
      }
    }
    await send(accountDeleted(account.email));
    res.status(204).end();
  });

  return router;
}
