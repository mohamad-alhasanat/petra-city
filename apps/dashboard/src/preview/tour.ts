// A tour's answers as the live preview reads them (Stage F3; canvas screens 4 and 6): the form as typed, read the way
// the app shows a published tour. A stop without its name or a readable spot is left out until it is complete (the
// app could never get it), and its number is kept so the dashboard can say why it is missing.
import type { LocalizedText } from '@petra-city/shared';
import { FITNESS_LEVELS, TOUR_ENDS } from '@petra-city/shared';

export type Spot = readonly [number, number];

export interface PreviewStop {
  readonly name: string;
  readonly location: Spot;
  readonly minutes: number | null;
}

export interface PreviewTour {
  readonly private: boolean | null;
  readonly transport: readonly string[];
  readonly pickup: boolean | null;
  readonly pickupInfo: string;
  readonly end: (typeof TOUR_ENDS)[number] | null;
  readonly endInfo: string;
  readonly endLocation: Spot | null;
  readonly ticket: boolean | null;
  readonly fitness: (typeof FITNESS_LEVELS)[number] | null;
  readonly uneven: boolean | null;
  readonly afterDark: boolean | null;
  readonly bring: readonly string[];
  readonly notSuitable: readonly string[];
  readonly stops: readonly PreviewStop[];
  /** The numbers (from 1) of the stops left out until their name and spot are complete. */
  readonly waiting: readonly number[];
  readonly trailId: string | null;
}

const yesNo = (value: unknown) => (typeof value === 'boolean' ? value : null);
const words = (value: unknown) => ((value as LocalizedText | null | undefined)?.en ?? '').trim();
const valuesOf = (value: unknown) =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
const oneOf = <T extends string>(list: readonly T[], value: unknown): T | null =>
  list.includes(value as T) ? (value as T) : null;

function spotOf(value: unknown): Spot | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [lng, lat] = value as unknown[];
  return typeof lng === 'number' && typeof lat === 'number' && Number.isFinite(lng) && Number.isFinite(lat)
    ? [lng, lat]
    : null;
}

/** A tour's answers in the record (its `details.tour`), or null when it has none. */
export function previewTourOf(record: Readonly<Record<string, unknown>>): PreviewTour | null {
  const tour = (record.details as { tour?: unknown } | null | undefined)?.tour;
  if (!tour || typeof tour !== 'object') return null;
  const answers = tour as Record<string, unknown>;
  const stops: PreviewStop[] = [];
  const waiting: number[] = [];
  (Array.isArray(answers.stops) ? (answers.stops as unknown[]) : []).forEach((raw, i) => {
    const stop = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const name = words(stop.name);
    const location = spotOf(stop.location);
    const minutes =
      typeof stop.minutes === 'number' && Number.isInteger(stop.minutes) && stop.minutes > 0 ? stop.minutes : null;
    if (name && location) stops.push({ name, location, minutes });
    else waiting.push(i + 1);
  });
  const pickup = yesNo(answers.pickup);
  const end = oneOf(TOUR_ENDS, answers.end);
  return {
    private: yesNo(answers.private),
    transport: valuesOf(answers.transport),
    pickup,
    pickupInfo: pickup === true ? words(answers.pickup_info) : '',
    end,
    endInfo: end === 'elsewhere' ? words(answers.end_info) : '',
    endLocation: end === 'elsewhere' ? spotOf(answers.end_location) : null,
    ticket: yesNo(answers.entry_ticket),
    fitness: oneOf(FITNESS_LEVELS, answers.fitness),
    uneven: yesNo(answers.uneven),
    afterDark: yesNo(answers.after_dark),
    bring: valuesOf(answers.bring),
    notSuitable: valuesOf(answers.not_suitable),
    stops,
    waiting,
    trailId: typeof answers.trail_id === 'string' && answers.trail_id !== '' ? answers.trail_id : null,
  };
}

/**
 * Where a sketch of the tour puts each spot, as shares (0–100) of its width and height: north up, the spots spread
 * over the box with a margin, one spot in the middle.
 */
export function sketchPositions(spots: readonly Spot[]): { x: number; y: number }[] {
  if (spots.length === 0) return [];
  const lngs = spots.map((s) => s[0]);
  const lats = spots.map((s) => s[1]);
  const [west, east] = [Math.min(...lngs), Math.max(...lngs)];
  const [south, north] = [Math.min(...lats), Math.max(...lats)];
  const share = (value: number, low: number, high: number) =>
    high > low ? 12 + (76 * (value - low)) / (high - low) : 50;
  return spots.map(([lng, lat]) => ({ x: share(lng, west, east), y: 100 - share(lat, south, north) }));
}
