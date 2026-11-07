// The spot chosen on the pin screen (app/provider/pin.tsx), handed back to the listing form that opened it (M2.3).
import type { Position } from '@petra-city/shared';

let picked: Position | null = null;

export function pickPin(position: Position) {
  picked = position;
}

/** The spot chosen since the last call, once; null when none was chosen. */
export function takePickedPin(): Position | null {
  const position = picked;
  picked = null;
  return position;
}
