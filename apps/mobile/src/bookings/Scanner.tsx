// Scanning a visitor's QR code (C2.2, Q117; the canvas's P9 "Scan the QR code"): the camera reads the booking code from
// the QR code on the visitor's phone. It is its own screen (app/provider/scan.tsx), not a pop-up: on Android a camera
// picture inside a pop-up window can stay black. The camera came with a new build of the app (2026-11-11): a build
// without it shows no Scan button (typing the code works on every phone). Petra City uses the camera only for this, and
// the picture never leaves the phone.
import type * as CameraModule from 'expo-camera';
import { requireOptionalNativeModule } from 'expo';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { BOOKING_CODE_PATTERN, normalBookingCode, radius, space } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText, Button } from '../ui';

/** Whether this build of the app has the camera. */
export const canScan = requireOptionalNativeModule('ExpoCamera') !== null;

export type Camera = typeof CameraModule;

// The code read on the scan screen, waiting for Check in a visitor to take it when it shows again.
let scanned: string | null = null;
export const keepScanned = (code: string): void => {
  scanned = code;
};
export const takeScanned = (): string | null => {
  const code = scanned;
  scanned = null;
  return code;
};

/** The camera, asking for it first; `onCode` gets a booking code ("PC-7K2Q") read from a QR code. */
export function ScanView({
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
        <AppText tone="body">{permission.canAskAgain ? t('scanner.allowText') : t('scanner.settingsText')}</AppText>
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
      <View style={[styles.panel, { backgroundColor: colors.bg, borderTopColor: colors.border }]}>
        <AppText tone="text" style={styles.center}>
          {notACode ? t('scanner.notACode') : t('scanner.hint')}
        </AppText>
        <Button kind="outline" label={t('scanner.close')} onPress={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  loading: { marginTop: space['10'] },
  ask: { padding: space['5'], gap: space['3'] },
  buttons: { marginTop: space['3'], gap: space['3'] },
  panel: {
    padding: space['5'],
    gap: space['4'],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  center: { textAlign: 'center' },
});
