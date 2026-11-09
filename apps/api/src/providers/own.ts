// What a signed-in provider may reach from the app: their own approved business, and their own listings only.
import type { Response } from 'express';
import type { Knex } from 'knex';
import { isListingType, isUlid } from '@petra-city/shared';
import type { ListingType } from '@petra-city/shared';
import { myAccount } from '../accounts/sessions.ts';
import { sendError } from '../http.ts';
import type { ProviderRow } from './rows.ts';
import { findProviderByAccount } from './rows.ts';

type Values = Record<string, unknown>;

/** How the change log names a provider's change from the app (it has no dashboard user). */
export const providerNote = (provider: ProviderRow): string => `By the provider ${provider.business_name}`;

export function ownership(db: Knex) {
  /** The signed-in account's provider details, if approved; otherwise answers 403. */
  async function approvedProvider(res: Response): Promise<ProviderRow | null> {
    const row = await findProviderByAccount(db, myAccount(res).account.id);
    if (row?.status === 'approved') return row;
    sendError(res, 403, 'not_a_provider');
    return null;
  }

  /** One of the provider's own listings; otherwise answers 404 (another provider's listing is never revealed). */
  async function ownListing(
    provider: ProviderRow,
    typeParam: unknown,
    idParam: unknown,
    res: Response,
  ): Promise<{ type: ListingType; id: string; row: Values } | null> {
    const type = String(typeParam);
    const id = String(idParam);
    if (!isListingType(type) || !isUlid(id)) {
      sendError(res, 404, 'not_found');
      return null;
    }
    const row = (await db(type).where({ id, provider_id: provider.id }).first()) as Values | undefined;
    if (!row) {
      sendError(res, 404, 'not_found');
      return null;
    }
    return { type, id, row };
  }

  return { approvedProvider, ownListing };
}
