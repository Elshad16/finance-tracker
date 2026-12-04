import { themedStyles } from '../theme';
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient as SvgLinearGradient,
  Path,
  Stop,
} from 'react-native-svg';

import { buildDonutSegments, segmentMidAngle, type DonutInput } from '../lib/chart';
import { colors } from '../theme';

function polarPoint(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
}

function annularArc(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  startAngle: number,
  endAngle: number,
): string {
  const sweep = endAngle - startAngle;
  if (sweep >= 359.999) {
    const o1 = polarPoint(cx, cy, outer, 0);
    const o2 = polarPoint(cx, cy, outer, 180);
    const i1 = polarPoint(cx, cy, inner, 0);
    const i2 = polarPoint(cx, cy, inner, 180);
    return [
      `M ${o1.x} ${o1.y}`,
      `A ${outer} ${outer} 0 1 1 ${o2.x} ${o2.y}`,
      `A ${outer} ${outer} 0 1 1 ${o1.x} ${o1.y} Z`,
      `M ${i1.x} ${i1.y}`,
      `A ${inner} ${inner} 0 1 0 ${i2.x} ${i2.y}`,
      `A ${inner} ${inner} 0 1 0 ${i1.x} ${i1.y} Z`,
    ].join(' ');
  }

  const large = sweep > 180 ? 1 : 0;
  const p1 = polarPoint(cx, cy, outer, startAngle);
  const p2 = polarPoint(cx, cy, outer, endAngle);
  const p3 = polarPoint(cx, cy, inner, endAngle);
  const p4 = polarPoint(cx, cy, inner, startAngle);
  return [
    `M ${p1.x} ${p1.y}`,
    `A ${outer} ${outer} 0 ${large} 1 ${p2.x} ${p2.y}`,
    `L ${p3.x} ${p3.y}`,
    `A ${inner} ${inner} 0 ${large} 0 ${p4.x} ${p4.y}`,
    'Z',
  ].join(' ');
}

/**
 * Кольцевая диаграмма: толстое кольцо (внутренний радиус 55% внешнего),
 * зазоры между сегментами, скруглённые края, выбор сегмента «выдвигает» его
 * и делает стеклянным (SVG-градиент белого + светлая обводка), остальные тускнеют.
 */
export function DonutChart({
  data,
  size = 230,
  innerRatio = 0.55,
  selectedId = null,
  onSelect,
  gapDeg = 3,
  maxSegments = 6,
  minShare = 0.03,
  children,
}: {
  data: DonutInput[];
  size?: number;
  /** Внутренний радиус относительно внешнего (0.55 по умолчанию). */
  innerRatio?: number;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  gapDeg?: number;
  maxSegments?: number;
  minShare?: number;
  children?: React.ReactNode;
}) {
  const segments = useMemo(
    () => buildDonutSegments(data, { gapDeg, maxSegments, minShare }),
    [data, gapDeg, maxSegments, minShare],
  );

  const outer = size / 2 - 8;
  const inner = outer * innerRatio;
  const mid = (outer + inner) / 2;
  const cx = size / 2;
  const cy = size / 2;

  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 480,
      useNativeDriver: true,
    }).start();
  }, [segments.length, progress]);

  const hasSelection = segments.some((segment) => segment.id === selectedId);
  const single = segments.length === 1;

  return (
    <View style={{ width: size, height: size }}>
      <Animated.View
        style={{
          opacity: progress,
          transform: [
            {
              scale: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [0.94, 1],
              }),
            },
          ],
        }}
      >
        <Svg width={size} height={size}>
          <Defs>
            <SvgLinearGradient id="donutGlass" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.55} />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.12} />
            </SvgLinearGradient>
          </Defs>

          <Circle
            cx={cx}
            cy={cy}
            r={mid}
            stroke={colors.surfaceAlt}
            strokeWidth={outer - inner}
            fill="none"
          />

          {single ? (
            <Circle
              cx={cx}
              cy={cy}
              r={mid}
              stroke={segments[0].color}
              strokeWidth={outer - inner}
              fill="none"
              onPress={() => onSelect?.(null)}
            />
          ) : (
            segments.map((segment) => {
              const selected = segment.id === selectedId;
              const dimmed = hasSelection && !selected;
              const midAngle = segmentMidAngle(segment);
              const rad = ((midAngle - 90) * Math.PI) / 180;
              const shift = selected ? 7 : 0;
              const dx = Math.cos(rad) * shift;
              const dy = Math.sin(rad) * shift;
              const d = annularArc(cx, cy, outer, inner, segment.startAngle, segment.endAngle);

              return (
                <G
                  key={segment.id}
                  transform={`translate(${dx}, ${dy})`}
                  opacity={dimmed ? 0.5 : 1}
                >
                  <Path
                    d={d}
                    fill={segment.color}
                    stroke={segment.color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    onPress={() =>
                      onSelect?.(segment.id === selectedId ? null : segment.id)
                    }
                  />
                  {selected ? (
                    <Path
                      d={d}
                      fill="url(#donutGlass)"
                      stroke="rgba(255,255,255,0.65)"
                      strokeWidth={1}
                      pointerEvents="none"
                    />
                  ) : null}
                </G>
              );
            })
          )}
        </Svg>
      </Animated.View>

      <View style={styles.center} pointerEvents="none">
        {children}
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
  },
}));
