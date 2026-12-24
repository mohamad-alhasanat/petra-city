// The quality of a provider's listing (Q94, Mohamad 2026-11-08), shown to the provider with tips and, later, to
// Mohamad in the review: Excellent, Good or Needs work.
// - Good: 3 photos (the number needed to send a listing once drafts arrive, as on Viator), a description of 120
//   characters or more, and a price (a restaurant: its price level or its price range in words, Q83, Stage F10).
// - Excellent: 5 photos, 300 characters, a price, and the hours where visitors need them: a restaurant's opening hours
//   and when a Things To Do experience runs.
import type { ListingInput } from './listings.ts';
import { LISTING_RULES, routesListing, tripBooking } from './listings.ts';
import type { ProviderCategory } from './model.ts';
import { stayColumns, stayPrice } from './questions/stay.ts';
import { transportColumns, transportPrice } from './questions/transport.ts';

export const QUALITY_LEVELS = ['needs_work', 'good', 'excellent'] as const;
export type QualityLevel = (typeof QUALITY_LEVELS)[number];

/** What each level asks for. */
export const QUALITY_RULES = {
  good: { photos: 3, characters: 120 },
  excellent: { photos: 5, characters: 300 },
} as const;

/** The categories whose listings need their hours to be Excellent. */
export const HOURS_FOR_EXCELLENT: readonly ProviderCategory[] = ['restaurant', 'experience'];

/** One thing to add for the next level. */
export type QualityTip =
  | { readonly kind: 'photos'; readonly count: number }
  | { readonly kind: 'characters'; readonly count: number }
  | { readonly kind: 'price' }
  | { readonly kind: 'price_range' }
  /** A place to stay is priced by its room types (Stage F8). */
  | { readonly kind: 'rooms' }
  | { readonly kind: 'hours' };

export interface ListingQuality {
  readonly level: QualityLevel;
  /** The level the tips lead to; null when the listing is Excellent. */
  readonly next: Exclude<QualityLevel, 'needs_work'> | null;
  readonly tips: readonly QualityTip[];
}

/**
 * A listing's quality from what the provider filled in and how many photos it has. A transport trip booked in the app
 * (Stage F7) is priced by its vehicles, a place to stay (Stage F8) by its room types.
 */
export function listingQuality(
  category: ProviderCategory,
  listing: Pick<ListingInput, 'description' | 'price_fils' | 'price_unit' | 'price_info' | 'hours'> & {
    readonly transport?: ListingInput['transport'];
    readonly stay?: ListingInput['stay'];
    readonly restaurant?: ListingInput['restaurant'];
  },
  photos: number,
): ListingQuality {
  const inWords = LISTING_RULES[category].priceInWords;
  const characters = listing.description.trim().length;
  // A trip booked in the app is priced by its vehicles; the new Driver's listing by its routes (Stage H).
  const trip =
    listing.transport && (tripBooking(category, listing.transport) || routesListing(category, listing.transport))
      ? listing.transport
      : null;
  const stay = LISTING_RULES[category].questions === 'stay' && listing.stay ? listing.stay : null;
  const priced = inWords
    ? (listing.price_info ?? '').trim() !== '' || (listing.restaurant?.price_level ?? null) !== null
    : trip
      ? transportPrice(transportColumns(trip)) !== null
      : stay
        ? stayPrice(stayColumns(stay)) !== null
        : listing.price_fils !== null && listing.price_unit !== null;
  const hours = !HOURS_FOR_EXCELLENT.includes(category) || listing.hours !== null;
  const reaches = (rule: { photos: number; characters: number }) =>
    photos >= rule.photos && characters >= rule.characters && priced;

  const level: QualityLevel =
    reaches(QUALITY_RULES.excellent) && hours ? 'excellent' : reaches(QUALITY_RULES.good) ? 'good' : 'needs_work';
  if (level === 'excellent') return { level, next: null, tips: [] };

  const next = level === 'good' ? 'excellent' : 'good';
  const rule = QUALITY_RULES[next];
  const tips: QualityTip[] = [];
  if (photos < rule.photos) tips.push({ kind: 'photos', count: rule.photos - photos });
  if (characters < rule.characters) tips.push({ kind: 'characters', count: rule.characters - characters });
  if (!priced) {
    tips.push({ kind: inWords ? 'price_range' : LISTING_RULES[category].questions === 'stay' ? 'rooms' : 'price' });
  }
  if (next === 'excellent' && !hours) tips.push({ kind: 'hours' });
  return { level, next, tips };
}
