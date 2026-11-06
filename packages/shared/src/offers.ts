// Offers in the app (Q66, Q75): an offer shows from its first day (or as soon as it is published) until its last day,
// as dates in Petra, and only while the restaurant, place to stay or experience it comes from is in the app.
import { petraDate } from './events.ts';

/** Whether an offer (its `starts_on` and `ends_on`) is on today in Petra. One with no last day is never shown. */
export function offerIsOn(offer: Readonly<Record<string, unknown>>, at: Date): boolean {
  const today = petraDate(at);
  if (typeof offer.ends_on !== 'string' || offer.ends_on < today) return false;
  return typeof offer.starts_on !== 'string' || offer.starts_on <= today;
}
