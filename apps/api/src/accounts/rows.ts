// Account rows ⇄ what the API sends (step M1.1). The password hash never leaves the API.
import type { Knex } from 'knex';
import type { Account, AccountStatus } from '@petra-city/shared';
import { fromDbTime } from '../time.ts';

/** An accounts row as the database returns it. */
export interface AccountRow {
  id: string;
  email: string;
  name: string;
  password_hash: string | null;
  email_verified_at: string | null;
  status: AccountStatus;
  last_login_at: string | null;
  terms_version: string | null;
  terms_accepted_at: string | null;
  phone: string | null;
  created_at: string;
  updated_at: string;
}

export const ACCOUNT_COLUMNS = [
  'id',
  'email',
  'name',
  'password_hash',
  'email_verified_at',
  'status',
  'last_login_at',
  'terms_version',
  'terms_accepted_at',
  'phone',
  'created_at',
  'updated_at',
] as const;

/** The account as its owner sees it. */
export function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    email_verified: row.email_verified_at !== null,
    created_at: fromDbTime(row.created_at) as string,
    terms_version: row.terms_version,
    phone: row.phone,
  };
}

export const findAccountByEmail = (db: Knex, email: string): Promise<AccountRow | undefined> =>
  db<AccountRow>('accounts').where({ email }).first(ACCOUNT_COLUMNS);

export const findAccountById = (db: Knex, id: string): Promise<AccountRow | undefined> =>
  db<AccountRow>('accounts').where({ id }).first(ACCOUNT_COLUMNS);
