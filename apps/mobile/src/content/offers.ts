// Offers in the app (Q66, Q75): the ones on today in Petra, each with the restaurant, place to stay or experience it
// comes from. An offer whose provider is not in the app is left out. Plain data, so it is tested without a phone.
import { offerIsOn } from '@petra-city/shared';
import type { ContentRecord } from './db';

export interface OfferWithProvider {
  readonly offer: ContentRecord;
  readonly kind: 'places' | 'activities';
  readonly provider: ContentRecord;
}

/** The offers on today, with their providers, the ones ending soonest first. */
export function offersOn(
  offers: readonly ContentRecord[],
  places: readonly ContentRecord[],
  activities: readonly ContentRecord[],
  at: Date,
): OfferWithProvider[] {
  const placesById = new Map(places.map((p) => [p.id, p]));
  const activitiesById = new Map(activities.map((a) => [a.id, a]));
  return offers
    .flatMap((offer): OfferWithProvider[] => {
      if (!offerIsOn(offer, at)) return [];
      const fromExperience = typeof offer.activity_id === 'string';
      const provider = fromExperience
        ? activitiesById.get(offer.activity_id as string)
        : typeof offer.place_id === 'string'
          ? placesById.get(offer.place_id)
          : undefined;
      return provider ? [{ offer, kind: fromExperience ? 'activities' : 'places', provider }] : [];
    })
    .sort(
      (a, b) => String(a.offer.ends_on).localeCompare(String(b.offer.ends_on)) || a.offer.id.localeCompare(b.offer.id),
    );
}

/** The offers on today from one provider (shown on its page). */
export function offersFrom(
  offers: readonly ContentRecord[],
  kind: 'places' | 'activities',
  id: string,
  at: Date,
): ContentRecord[] {
  const key = kind === 'places' ? 'place_id' : 'activity_id';
  return offers.filter((offer) => offer[key] === id && offerIsOn(offer, at));
}
