// Scanning a visitor's QR code (C2.2, Q117; the canvas's P9 "Scan the QR code"): the camera, full screen, reads the
// booking code from the QR code on the visitor's phone. The camera came with a new build of the app: a build without it
// shows no Scan button (typing the code works on every phone). Petra City uses the camera only for this, and the
// picture never leaves the phone.
import type * as CameraModule from 'expo-camera';
import { requireOptionalNativeModule } from 'expo';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BOOKING_CODE_PATTERN, normalBookingCode, radius, space } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText, Button } from '../ui';

/** Whether this build of the app has the camera. */
export const canScan = requireOptionalNativeModule('ExpoCamera') !== null;

type Camera = typeof CameraModule;

/** The camera over the whole screen; `onCode` gets a booking code ("PC-7K2Q") read from a QR code. */
export function Scanner({
  open,
  onCode,
  onClose,
}: {
  open: boolean;
  onCode: (code: string) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [camera, setCamera] = useState<Camera | null>(null);
  useEffect(() => {
    // Loaded only in a build that has the camera: an older build would stop at it.
    if (open && canScan && !camera) void import('expo-camera').then(setCamera);
  }, [open, camera]);
  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg }]}>
        {camera ? (
          <ScanView camera={camera} onCode={onCode} onClose={onClose} />
        ) : (
          <ActivityIndicator color={colors.highlight} style={styles.loading} />
        )}
      </SafeAreaView>
    </Modal>
  );
}

function ScanView({
  camera,
  onCode,
  onClose,
}: {
  camera: Camera;
  onCode: (code: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [permission, ask] = camera.useCameraPermissions();
  const [notACode, setNotACode] = useState(false);
  // The camera reads the same QR code many times a second: the first booking code is enough.
  const done = useRef(false);

  function read(data: string) {
    if (done.current) return;
    const code = normalBookingCode(data);
    if (!BOOKING_CODE_PATTERN.test(code)) {
      setNotACode(true);
      return;
    }
    done.current = true;
    onCode(code);
  }

  if (!permission) return <ActivityIndicator color={colors.highlight} style={styles.loading} />;
  if (!permission.granted) {
    return (
      <View style={styles.ask}>
        <AppText variant="title" tone="text">
          {t('scanner.title')}
        </AppText>
        <AppText tone="muted">{permission.canAskAgain ? t('scanner.allowText') : t('scanner.settingsText')}</AppText>
        <View style={styles.buttons}>
          {permission.canAskAgain ? (
            <Button label={t('scanner.allow')} onPress={() => void ask()} />
          ) : (
            <Button label={t('scanner.settings')} onPress={() => void Linking.openSettings()} />
          )}
          <Button kind="outline" label={t('scanner.close')} onPress={onClose} />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.grow}>
      <camera.CameraView
        style={styles.grow}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={(result) => read(result.data)}
      />
      <View style={[styles.panel, { backgroundColor: colors.bg }]}>
        <AppText tone="text" style={styles.center}>
          {notACode ? t('scanner.notACode') : t('scanner.hint')}
        </AppText>
        <Button kind="outline" label={t('scanner.close')} onPress={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  grow: { flex: 1 },
  loading: { marginTop: space['10'] },
  ask: { padding: space['5'], gap: space['3'] },
  buttons: { marginTop: space['3'], gap: space['3'] },
  panel: {
    padding: space['5'],
    gap: space['4'],
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  center: { textAlign: 'center' },
});
