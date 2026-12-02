import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

import { colors } from '../theme';

export type IconName =
  | 'home'
  | 'list'
  | 'chart'
  | 'calc'
  | 'settings'
  | 'plus'
  | 'minus'
  | 'arrowDownLeft'
  | 'arrowUpRight'
  | 'target'
  | 'bell'
  | 'search'
  | 'chevronLeft'
  | 'chevronRight'
  | 'calendar'
  | 'repeat'
  | 'wallet'
  | 'tag'
  | 'close'
  | 'check';

interface IconDef {
  paths?: string[];
  circles?: Array<{ cx: number; cy: number; r: number }>;
}

const ICONS: Record<IconName, IconDef> = {
  home: {
    paths: ['M3.5 10.4 12 3.5l8.5 6.9V20a1 1 0 0 1-1 1h-4.6v-6.2H9.1V21H4.5a1 1 0 0 1-1-1z'],
  },
  list: {
    paths: [
      'M8.5 6.5H20M8.5 12H20M8.5 17.5H20',
      'M4 6.5h.01M4 12h.01M4 17.5h.01',
    ],
  },
  chart: {
    paths: ['M4.5 20V11M9.8 20V4.5M15.1 20v-6M20.4 20H3.5'],
  },
  calc: {
    paths: [
      'M6.5 3.5h11a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z',
      'M7.5 7.5h9',
      'M8.5 12h1M12 12h1M15.5 12h1',
      'M8.5 16h1M12 16h1M15.5 16h1',
    ],
  },
  settings: {
    paths: ['M4 7h16M4 12h16M4 17h16'],
    circles: [
      { cx: 9, cy: 7, r: 2 },
      { cx: 15, cy: 12, r: 2 },
      { cx: 8, cy: 17, r: 2 },
    ],
  },
  plus: { paths: ['M12 5.5v13M5.5 12h13'] },
  minus: { paths: ['M5.5 12h13'] },
  arrowDownLeft: { paths: ['M17 7 7 17M7 17h7.5M7 17V9.5'] },
  arrowUpRight: { paths: ['M7 17 17 7M17 7h-7.5M17 7v7.5'] },
  target: {
    paths: ['M12 12m-9 0a9 9 0 1 0 18 0 9 9 0 1 0-18 0', 'M12 12m-5 0a5 5 0 1 0 10 0 5 5 0 1 0-10 0'],
    circles: [{ cx: 12, cy: 12, r: 1.4 }],
  },
  bell: {
    paths: ['M18 9a6 6 0 1 0-12 0c0 6-2.5 7.5-2.5 7.5h17S18 15 18 9', 'M10.3 20.5a2 2 0 0 0 3.4 0'],
  },
  search: {
    paths: ['M20.5 20.5 16 16'],
    circles: [{ cx: 10.5, cy: 10.5, r: 6.5 }],
  },
  chevronLeft: { paths: ['M15 18.5 8.5 12 15 5.5'] },
  chevronRight: { paths: ['M9 5.5 15.5 12 9 18.5'] },
  calendar: {
    paths: ['M4.5 8.5h15M8 3.5v3M16 3.5v3'],
    circles: [],
  },
  repeat: {
    paths: ['M17 2.5 20.5 6 17 9.5M7 21.5 3.5 18 7 14.5', 'M20.5 6H6.5a3 3 0 0 0-3 3v2M3.5 18h14a3 3 0 0 0 3-3v-2'],
  },
  wallet: {
    paths: ['M20.5 8V6.5a2 2 0 0 0-2-2h-13a2 2 0 0 0 0 4h15V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V6.5'],
    circles: [{ cx: 17, cy: 13, r: 1.2 }],
  },
  tag: {
    paths: ['M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3.5 13.5V3.5h10l7.1 7.1a2 2 0 0 1 0 2.8z'],
    circles: [{ cx: 7.5, cy: 7.5, r: 1.2 }],
  },
  close: { paths: ['M6 6l12 12M18 6 6 18'] },
  check: { paths: ['M4.5 12.5 9.5 17.5 19.5 6.5'] },
};

export function Icon({
  name,
  size = 22,
  color = colors.text,
  strokeWidth = 1.7,
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const def = ICONS[name];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {(def.paths ?? []).map((d, index) => (
        <Path
          key={`p${index}`}
          d={d}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {(def.circles ?? []).map((circle, index) => (
        <Circle
          key={`c${index}`}
          cx={circle.cx}
          cy={circle.cy}
          r={circle.r}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="none"
        />
      ))}
    </Svg>
  );
}
