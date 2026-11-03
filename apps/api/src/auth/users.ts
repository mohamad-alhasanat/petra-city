import type { Knex } from 'knex';
import type { Role, User, UserStatus } from '@petra-city/shared';
import { fromDbTime } from '../time.ts';

/** A users row as the database returns it. */
export interface UserRow {
  id: string;
  email: string;
  name: string;
  role: Role;
  password_hash: string | null;
  status: UserStatus;
  invited_by: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export const USER_COLUMNS = [
  'id',
  'email',
  'name',
  'role',
  'password_hash',
  'status',
  'invited_by',
  'last_login_at',
  'created_at',
  'updated_at',
] as const;

/** The user as the API sends it: never the password hash. */
export function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    status: row.status,
    invited_by: row.invited_by,
    last_login_at: fromDbTime(row.last_login_at),
    created_at: fromDbTime(row.created_at),
    updated_at: fromDbTime(row.updated_at),
  };
}

export async function findUserByEmail(db: Knex, email: string): Promise<UserRow | undefined> {
  return db<UserRow>('users').where({ email }).first(USER_COLUMNS);
}

export async function findUserById(db: Knex, id: string): Promise<UserRow | undefined> {
  return db<UserRow>('users').where({ id }).first(USER_COLUMNS);
}

export async function countUsers(db: Knex): Promise<number> {
  const row = (await db('users').count({ n: '*' }).first()) as { n: number | string } | undefined;
  return Number(row?.n ?? 0);
}
