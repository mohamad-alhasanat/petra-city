// The map's colours, from the theme tokens only (brand rule: the five colours, white and greys).
import type { themes } from '@petra-city/shared';

type ThemeColors = (typeof themes)[keyof typeof themes];

/**
 * The pins (Mohamad, 2026-11-06): sand pins with a black glyph for places, experiences and viewpoints; smaller grey ones
 * for services; ember ones for safe high ground (attention: an icon with a black label). The chosen pin is the strongest
 * contrast of the theme (white in dark, near-black in light). Every pin has a thin black outline, so it stands out on
 * the dark and the light map.
 */
export function pinColors(colors: ThemeColors) {
  return {
    place: { fill: colors.highlightFill, glyph: colors.onHighlightFill },
    service: { fill: colors.textMuted, glyph: colors.bg },
    safe: { fill: colors.attention, glyph: colors.onAttention },
    selected: { fill: colors.text, glyph: colors.bg },
    ring: colors.highlightFill,
    outline: colors.onHighlightFill,
  };
}

/** Trails on the map: the accent (sand in dark, red in light); closed parts dashed in ember. */
export const trailColor = (colors: ThemeColors): string => colors.highlight;
