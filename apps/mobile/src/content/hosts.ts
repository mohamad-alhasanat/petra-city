// The providers' approved business profiles (B3, Mohamad 2026-11-09; Q95), from the content pack's hosts file: the
// "Hosted by" card on their listings and their own page, offline. A provider's listings carry their id (provider_id).
import type { PackHost } from '@petra-city/shared';
import { useQuery } from './ContentProvider';
import { getRecord, listRecords } from './db';
import type { ContentRecord } from './db';

/** One provider's approved profile; null when they have none in the app (undefined while it is read). */
export function useHost(id: unknown): PackHost | null | undefined {
  const key = typeof id === 'string' && id !== '' ? id : null;
  return useQuery(async (db) => (key ? ((await getRecord(db, 'hosts', key)) as PackHost | null) : null), [key]);
}

/** Every approved profile by provider id, for lists that show who hosts each listing. */
export function useHosts(): ReadonlyMap<string, PackHost> {
  const hosts = useQuery(async (db) => (await listRecords(db, 'hosts')) as unknown as PackHost[], []);
  return new Map((hosts ?? []).map((h) => [h.id, h]));
}

/** A provider's listings in the app: places (restaurants, places to stay), experiences and tours, and services. */
export interface HostListings {
  readonly places: readonly ContentRecord[];
  readonly activities: readonly ContentRecord[];
  readonly amenities: readonly ContentRecord[];
}

export function useHostListings(id: string): HostListings | undefined {
  return useQuery(
    async (db) => {
      const theirs = (records: ContentRecord[]) => records.filter((r) => r.provider_id === id);
      return {
        places: theirs(await listRecords(db, 'places')),
        activities: theirs(await listRecords(db, 'activities')),
        amenities: theirs(await listRecords(db, 'amenities')),
      };
    },
    [id],
  );
}
