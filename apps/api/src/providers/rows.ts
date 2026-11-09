// Service-provider rows ⇄ what the API sends (step M1.2).
import type { Knex } from 'knex';
import type { ProfileStatus, ProviderApplication, ProviderCategory, ProviderStatus } from '@petra-city/shared';
import { fromDbTime } from '../time.ts';

export interface ProviderRow {
  id: string;
  account_id: string;
  category: ProviderCategory;
  business_name: string;
  phone: string;
  whatsapp: string | null;
  description: string;
  location: string;
  status: ProviderStatus;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  submitted_at: string;
  agreement_version: string | null;
  agreement_accepted_at: string | null;
  created_at: string;
  updated_at: string;
  /** Where the business profile stands (B3); its other columns are read with providerRecord (profile.ts). */
  profile_status: ProfileStatus | null;
}

/** The application as its applicant sees it (who reviewed it stays in the dashboard). */
export function toApplication(row: ProviderRow): ProviderApplication {
  return {
    category: row.category,
    business_name: row.business_name,
    phone: row.phone,
    whatsapp: row.whatsapp,
    description: row.description,
    location: row.location,
    status: row.status,
    review_note: row.review_note,
    submitted_at: fromDbTime(row.submitted_at) as string,
    reviewed_at: fromDbTime(row.reviewed_at),
  };
}

export const findProviderByAccount = (db: Knex, accountId: string): Promise<ProviderRow | undefined> =>
  db<ProviderRow>('providers').where({ account_id: accountId }).first();

export const findProviderById = (db: Knex, id: string): Promise<ProviderRow | undefined> =>
  db<ProviderRow>('providers').where({ id }).first();
