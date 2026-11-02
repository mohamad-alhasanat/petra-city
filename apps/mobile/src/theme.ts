import { useColorScheme } from 'react-native';
import { defaultTheme, themes } from '@petra-city/shared';
import type { ThemeName } from '@petra-city/shared';

/** The active theme: follows the system setting, dark by default (tokens.json "defaultTheme"). */
export function useTheme(): { name: ThemeName; colors: (typeof themes)[ThemeName] } {
  const scheme = useColorScheme();
  const name: ThemeName = scheme === 'light' ? 'light' : scheme === 'dark' ? 'dark' : defaultTheme;
  return { name, colors: themes[name] };
}

/** Font family names, as registered by the expo-font config plugin (file names without extension). */
export const fontFamily = {
  display: 'Cinzel-Bold',
  ui: 'Arimo-Regular',
  uiSemiBold: 'Arimo-SemiBold',
} as const;
