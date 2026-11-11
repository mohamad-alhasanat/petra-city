// Provider Mode → Scan the QR code (C2.2, Mohamad 2026-11-10; Q117): the camera over the screen reads the booking code
// from the QR code on the visitor's phone, then goes back to Check in a visitor, which checks it in. Opened only from
// Check in a visitor, in a build that has the camera.
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { space } from '@petra-city/shared';
import type { Camera } from '../../src/bookings/Scanner';
import { ScanView, canScan, keepScanned } from '../../src/bookings/Scanner';
import { useTheme } from '../../src/theme';

export default function Scan() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const [camera, setCamera] = useState<Camera | null>(null);
  useEffect(() => {
    // Loaded only in a build that has the camera: an older build would stop at it.
    if (canScan) void import('expo-camera').then(setCamera);
  }, []);
  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <Stack.Screen options={{ title: t('scanner.title') }} />
      {camera ? (
        <ScanView
          camera={camera}
          onCode={(code) => {
            keepScanned(code);
            router.back();
          }}
          onClose={() => router.back()}
        />
      ) : (
        <ActivityIndicator color={colors.highlight} style={styles.loading} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  loading: { marginTop: space['10'] },
});
