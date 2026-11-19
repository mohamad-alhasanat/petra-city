// The spot chosen on the pin screen (app/provider/pin.tsx), handed back to the screen that opened it (M2.3): the
// listing's pin, or (Stage F3) where a tour ends or one of its stops, or (Stage F4) where a Things To Do listing takes
// place when it is not at the meeting point.
import type { Position } from '@petra-city/shared';

/** What the spot is for. */
export type PinFor = 'listing' | 'tour_end' | 'stop' | 'venue';

let picked: { readonly position: Position; readonly for: PinFor } | null = null;

export function pickPin(position: Position, purpose: PinFor = 'listing') {
  picked = { position, for: purpose };
}

/** The spot chosen for `purpose` since the last call, once; null when none was chosen. */
export function takePickedPin(purpose: PinFor = 'listing'): Position | null {
  if (!picked || picked.for !== purpose) return null;
  const { position } = picked;
  picked = null;
  return position;
}

export const isPinFor = (value: unknown): value is PinFor =>
  value === 'listing' || value === 'tour_end' || value === 'stop' || value === 'venue';
