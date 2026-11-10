// A booking's QR code (C2.1; the canvas's "A booking"): the code as a QR the provider can scan at the meeting point
// (C2.2), drawn by a small JavaScript library (qrcode-generator, MIT) with react-native-svg, so it shows without signal.
// Always dark modules on a light ground, in both themes, with the quiet border scanners need.
import qrcode from 'qrcode-generator';
import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { radius, space, themes } from '@petra-city/shared';

/** The quiet border around the code, in modules. */
const QUIET = 2;

export function QrCode({ value, size, label }: { value: string; size: number; label: string }) {
  const { path, total } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    const count = qr.getModuleCount();
    let d = '';
    for (let row = 0; row < count; row += 1) {
      for (let col = 0; col < count; col += 1) {
        if (qr.isDark(row, col)) d += `M${col + QUIET} ${row + QUIET}h1v1h-1z`;
      }
    }
    return { path: d, total: count + QUIET * 2 };
  }, [value]);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{
        width: size + space['3'],
        height: size + space['3'],
        borderRadius: radius.xl,
        backgroundColor: themes.light.surface,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${total} ${total}`}>
        <Rect x={0} y={0} width={total} height={total} fill={themes.light.surface} />
        <Path d={path} fill={themes.dark.bg} />
      </Svg>
    </View>
  );
}
