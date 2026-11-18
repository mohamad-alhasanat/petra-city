// Two thumbs on one track (Stage F1, the price filter in one unit at a time, Q177; canvas screen 4): the lowest and the
// highest value, in steps. Each thumb is a 44 pt target and an adjustable control: a screen reader moves it a step up
// or down. Plain React Native (PanResponder): no new library.
import { useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import { useTheme } from '../theme';

/** The thumb's size: 26 pt, inside its 44 pt target. */
const THUMB = space['6'] + space['1'] / 2;

export function RangeSlider({
  min,
  max,
  step,
  low,
  high,
  onChange,
  lowLabel,
  highLabel,
  format,
}: {
  min: number;
  max: number;
  step: number;
  low: number;
  high: number;
  onChange: (low: number, high: number) => void;
  lowLabel: string;
  highLabel: string;
  format: (value: number) => string;
}) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  // The latest values, for the touch handlers made once.
  const latest = useRef({ min, max, step, low, high, width, onChange });
  latest.current = { min, max, step, low, high, width, onChange };
  const span = Math.max(max - min, 1);
  const x = (value: number) => ((value - min) / span) * width;

  const snap = (value: number) => {
    const s = latest.current;
    const stepped = s.min + Math.round((value - s.min) / s.step) * s.step;
    return Math.min(s.max, Math.max(s.min, stepped));
  };
  const move = (which: 'low' | 'high', value: number) => {
    const s = latest.current;
    const v = snap(value);
    if (which === 'low') s.onChange(Math.min(v, s.high), s.high);
    else s.onChange(s.low, Math.max(v, s.low));
  };

  const responder = (which: 'low' | 'high') => {
    let start = 0;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        start = which === 'low' ? latest.current.low : latest.current.high;
      },
      onPanResponderMove: (_e, gesture) => {
        const s = latest.current;
        if (s.width <= 0) return;
        move(which, start + (gesture.dx / s.width) * Math.max(s.max - s.min, 1));
      },
    });
  };
  const lowPan = useRef(responder('low')).current;
  const highPan = useRef(responder('high')).current;

  const thumb = (which: 'low' | 'high', value: number, label: string, pan: ReturnType<typeof responder>) => (
    <View
      {...pan.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: format(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) =>
        move(which, value + (event.nativeEvent.actionName === 'increment' ? step : -step))
      }
      style={[styles.target, { start: x(value) - touchTargetMin / 2 + THUMB / 2 }]}
    >
      <View style={[styles.thumb, { backgroundColor: colors.text, borderColor: colors.highlight }]} />
    </View>
  );

  return (
    <View style={styles.wrap} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width - THUMB)}>
      <View style={[styles.track, { backgroundColor: colors.border }]} />
      <View
        style={[
          styles.track,
          { backgroundColor: colors.highlight, start: x(low) + THUMB / 2, width: x(high) - x(low) },
        ]}
      />
      {width > 0 && thumb('low', low, lowLabel, lowPan)}
      {width > 0 && thumb('high', high, highLabel, highPan)}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: touchTargetMin, justifyContent: 'center' },
  track: {
    position: 'absolute',
    start: THUMB / 2,
    end: THUMB / 2,
    height: space['1'],
    borderRadius: radius.full,
  },
  target: {
    position: 'absolute',
    top: 0,
    width: touchTargetMin,
    height: touchTargetMin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.full, borderWidth: 2 },
});
