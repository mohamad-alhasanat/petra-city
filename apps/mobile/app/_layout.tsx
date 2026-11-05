import '../src/i18n';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ContentProvider } from '../src/content/ContentProvider';
import { FirstLaunch } from '../src/content/FirstLaunch';
import { fontFamily, useTheme } from '../src/theme';

export default function RootLayout() {
  const { name, colors } = useTheme();
  return (
    <ContentProvider>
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
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
      </Stack>
    </ContentProvider>
  );
}
