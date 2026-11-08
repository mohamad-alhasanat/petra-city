import '../src/i18n';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nManager } from 'react-native';
import { AccountProvider } from '../src/account/AccountProvider';
import { ContentProvider } from '../src/content/ContentProvider';
import { FirstLaunch } from '../src/content/FirstLaunch';
import { applyThemeChoice, fontFamily, readThemeChoice, useTheme } from '../src/theme';

// Left to right even on a phone set to Arabic, until the app has Arabic (Mohamad, 2026-11-06). app.json's
// expo-localization setting does this from the first launch in a new build; these calls cover a build made before it
// (from the app's second launch).
I18nManager.allowRTL(false);
I18nManager.forceRTL(false);
// The theme chosen in Account, before the first screen is drawn.
applyThemeChoice(readThemeChoice());

export default function RootLayout() {
  const { name, colors } = useTheme();
  return (
    <ContentProvider>
      <AccountProvider>
        <StatusBar style={name === 'dark' ? 'light' : 'dark'} />
        <FirstLaunch />
        <Stack
          screenOptions={{
            contentStyle: { backgroundColor: colors.bg },
            headerStyle: { backgroundColor: colors.bg },
            headerTintColor: colors.highlight,
            headerTitleStyle: { fontFamily: fontFamily.uiSemiBold, color: colors.text },
            headerShadowVisible: false,
            headerBackButtonDisplayMode: 'minimal',
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          {/* Provider Mode's own tabs (Q91, 2026-11-08); its forms (listing, offer, pin) open over them. */}
          <Stack.Screen name="provider/(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
        </Stack>
      </AccountProvider>
    </ContentProvider>
  );
}
