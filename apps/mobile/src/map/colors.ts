// Each map layer's colour, from the theme tokens only (brand rule: the five colours, white and greys).
import type { themes } from '@petra-city/shared';
import type { MapLayer } from './layers';

type ThemeColors = (typeof themes)[keyof typeof themes];

export function layerColors(colors: ThemeColors): Record<MapLayer, string> {
  return {
    landmarks: colors.highlightFill,
    trails: colors.highlight,
    services: colors.textMuted,
    food: colors.primary,
    accommodation: colors.text,
    safe: colors.attention,
  };
}
