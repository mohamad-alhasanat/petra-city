import { useState } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import Storage from 'expo-sqlite/kv-store';
import { defaultTheme, themes } from '@petra-city/shared';
import type { ThemeName } from '@petra-city/shared';

/** The active theme: the visitor's choice in Account, else the phone's setting, dark by default (tokens.json). */
export function useTheme(): { name: ThemeName; colors: (typeof themes)[ThemeName] } {
  const scheme = useColorScheme();
  const name: ThemeName = scheme === 'light' ? 'light' : scheme === 'dark' ? 'dark' : defaultTheme;
  return { name, colors: themes[name] };
}

/** The theme choices in Account (Mohamad, 2026-11-06): follow the phone, or always dark, or always light. */
export const THEME_CHOICES = ['phone', 'dark', 'light'] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

const THEME_KEY = 'theme';
const isThemeChoice = (value: unknown): value is ThemeChoice => (THEME_CHOICES as readonly unknown[]).includes(value);

/** The saved choice; "phone" when none is saved or the phone's storage cannot be read. */
export function readThemeChoice(): ThemeChoice {
  try {
    const saved = Storage.getItemSync(THEME_KEY);
    return isThemeChoice(saved) ? saved : 'phone';
  } catch {
    return 'phone';
  }
}

/** Makes the whole app follow a choice: `useColorScheme()` then returns the chosen scheme everywhere. */
export function applyThemeChoice(choice: ThemeChoice): void {
  try {
    Appearance.setColorScheme(choice === 'phone' ? 'auto' : choice);
  } catch {
    // No appearance module (the web build): the app keeps following the browser.
  }
}

/** The choice for the Account screen, saved on the phone and applied at once. */
export function useThemeChoice(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const [choice, setChoice] = useState(readThemeChoice);
  const choose = (next: ThemeChoice) => {
    setChoice(next);
    applyThemeChoice(next);
    try {
      Storage.setItemSync(THEME_KEY, next);
    } catch {
      // Not saved: the choice holds until the app is closed.
    }
  };
  return [choice, choose];
}

/** Font family names, as registered by the expo-font config plugin (file names without extension). */
export const fontFamily = {
  display: 'Cinzel-Bold',
  ui: 'Arimo-Regular',
  uiSemiBold: 'Arimo-SemiBold',
} as const;
