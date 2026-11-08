// The look of the bottom tabs, shared by the visitor's tabs and Provider Mode's own tabs (Q91, 2026-11-08).
import { touchTargetMin } from '@petra-city/shared';
import { fontFamily, useTheme } from '../theme';

/** The size and stroke of a tab's icon (Lucide). */
export const TAB_ICON = { size: 24, strokeWidth: 2 } as const;

/** The tabs' screen options: no header, the highlight for the open tab, the surface behind. */
export function useTabOptions() {
  const { colors } = useTheme();
  return {
    headerShown: false,
    tabBarActiveTintColor: colors.highlight,
    tabBarInactiveTintColor: colors.textMuted,
    tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, minHeight: touchTargetMin + 20 },
    tabBarLabelStyle: { fontFamily: fontFamily.uiSemiBold, fontSize: 12 },
  };
}
