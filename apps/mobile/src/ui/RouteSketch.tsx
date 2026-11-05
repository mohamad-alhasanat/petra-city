// A drawing of a trail's recorded route (task 2.3), until the offline map arrives with the development build (2.8):
// the line exactly as recorded, closed parts dashed in ember, and its points. North is up; no background map.
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { radius, space } from '@petra-city/shared';
import type { Walk } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText } from './index';

export function RouteSketch({ walk, closed }: { walk: Walk; closed: ReadonlySet<string> }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { width: screen } = useWindowDimensions();
  const width = screen - space['5'] * 2;
  const height = Math.round(width * 0.62);
  const pad = space['4'];
  if (walk.line.length < 2) return null;

  // Degrees to a flat picture: a degree of longitude is shorter than one of latitude by cos(latitude).
  const lngs = walk.line.map((p) => p[0]);
  const lats = walk.line.map((p) => p[1]);
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const kx = Math.cos((midLat * Math.PI) / 180);
  const spanX = (Math.max(...lngs) - Math.min(...lngs)) * kx || 1e-9;
  const spanY = Math.max(...lats) - Math.min(...lats) || 1e-9;
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
  const offX = (width - spanX * scale) / 2;
  const offY = (height - spanY * scale) / 2;
  const xy = (p: readonly [number, number]) =>
    `${(offX + (p[0] - Math.min(...lngs)) * kx * scale).toFixed(1)},${(offY + (Math.max(...lats) - p[1]) * scale).toFixed(1)}`;
  const point = (p: readonly [number, number]) => xy(p).split(',').map(Number) as [number, number];

  return (
    <View>
      <View
        style={[styles.box, { width, height, backgroundColor: colors.surface, borderColor: colors.border }]}
        accessible
        accessibilityLabel={t('trail.sketchLabel')}
      >
        <Svg width={width} height={height}>
          {walk.segments.map((s) => {
            const coords = s.edge.geometry.coordinates.map((p) => xy(p)).join(' ');
            const isClosed = closed.has(s.edge.id);
            return (
              <Polyline
                key={s.edge.id}
                points={coords}
                fill="none"
                stroke={isClosed ? colors.attention : colors.highlight}
                strokeWidth={4}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={isClosed ? '8 6' : undefined}
              />
            );
          })}
          {walk.points.map((p, i) => {
            const [cx, cy] = point(p.node.location);
            const end = i === 0 || i === walk.points.length - 1;
            return (
              <Circle
                key={`${p.node.id}:${i}`}
                cx={cx}
                cy={cy}
                r={end ? 6 : 4}
                fill={colors.surface}
                stroke={colors.highlight}
                strokeWidth={2}
              />
            );
          })}
        </Svg>
      </View>
      <AppText variant="small" tone="muted" style={styles.caption}>
        {t('trail.sketchNote')}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  caption: { marginTop: space['2'] },
});
