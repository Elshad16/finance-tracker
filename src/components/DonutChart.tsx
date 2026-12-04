import { themedStyles } from '../theme';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import { colors } from '../theme';
import { FadeInView } from './FadeIn';

export interface DonutSegment {
  value: number;
  color: string;
}

export function DonutChart({
  segments,
  size = 220,
  strokeWidth = 26,
  children,
}: {
  segments: DonutSegment[];
  size?: number;
  strokeWidth?: number;
  children?: React.ReactNode;
}) {
  const cx = size / 2;
  const cy = size / 2;
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;

  const total = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  const visible = segments.filter((s) => s.value > 0);

  let offset = 0;
  const arcs = visible.map((s, i) => {
    const share = total > 0 ? s.value / total : 0;
    const dash = share * circumference;
    const gap = visible.length > 1 ? Math.min(8, dash * 0.3) : 0;
    const arc = (
      <Circle
        key={`${s.color}-${i}`}
        cx={cx}
        cy={cy}
        r={r}
        stroke={s.color}
        strokeWidth={strokeWidth}
        strokeDasharray={`${Math.max(dash - gap, 0.5)} ${circumference}`}
        strokeDashoffset={-offset}
        strokeLinecap={visible.length > 1 ? 'round' : 'butt'}
        fill="none"
      />
    );
    offset += dash;
    return arc;
  });

  return (
    <FadeInView style={{ width: size, height: size }} offset={6} duration={260}>
      <Svg width={size} height={size}>
        <Circle
          cx={cx}
          cy={cy}
          r={r}
          stroke={colors.primarySoft}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <G rotation={-90} origin={`${cx}, ${cy}`}>
          {arcs}
        </G>
      </Svg>
      <View style={styles.center} pointerEvents="none">
        {children}
      </View>
    </FadeInView>
  );
}

const styles = themedStyles((colors) => ({
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
