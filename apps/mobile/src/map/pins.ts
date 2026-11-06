// The district map's pins (Mohamad, 2026-11-06): a round pin with the point's category icon. The glyph images come
// from `pnpm map:pins` (scripts/map/pins.ts, where the list of glyphs and their Lucide icons lives).
import type { PinGlyph } from './pins.generated';

export type { PinGlyph };

/** The glyph of a place, by its category. */
export function placeGlyph(category: unknown): PinGlyph {
  switch (category) {
    case 'landmark':
      return 'landmark';
    case 'village':
      return 'village';
    case 'nature_viewpoint':
      return 'viewpoint';
    case 'food':
      return 'restaurant';
    case 'accommodation':
      return 'accommodation';
    case 'visitor_center':
      return 'info';
    default:
      return 'other';
  }
}

/** The glyph of a service, by its type. */
export function serviceGlyph(type: unknown): PinGlyph {
  switch (type) {
    case 'toilet':
    case 'water':
    case 'first_aid':
    case 'atm':
    case 'pharmacy':
    case 'transport':
    case 'sos':
      return type;
    case 'visitor_center':
      return 'info';
    default:
      return 'other';
  }
}
