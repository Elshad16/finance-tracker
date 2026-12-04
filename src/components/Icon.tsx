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
  | 'filter'
  | 'chevronLeft'
  | 'chevronRight'
  | 'calendar'
  | 'repeat'
  | 'wallet'
  | 'tag'
  | 'close'
  | 'check'
  | 'card'
  | 'cash'
  | 'piggy'
  | 'food'
  | 'cart'
  | 'coffee'
  | 'car'
  | 'taxi'
  | 'plane'
  | 'bolt'
  | 'phone'
  | 'heart'
  | 'shirt'
  | 'film'
  | 'gift'
  | 'book'
  | 'briefcase'
  | 'handshake'
  | 'package'
  | 'paw'
  | 'percent'
  | 'bank'
  | 'fuel'
  | 'tools'
  | 'user'
  | 'star'
  | 'clock'
  | 'globe'
  | 'download'
  | 'upload'
  | 'trash'
  | 'alert';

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
  filter: { paths: ['M4 5.5h16l-6.3 7.3v5.4l-3.4-2v-3.4L4 5.5z'] },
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
  card: {
    paths: ['M3.5 7.5h17v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z', 'M3.5 10.5h17', 'M6.5 15h4'],
  },
  cash: {
    paths: ['M3.5 7h17v10h-17z'],
    circles: [{ cx: 12, cy: 12, r: 2.5 }],
  },
  piggy: {
    paths: [
      'M4 13a6 6 0 0 1 6-6h4a6 6 0 0 1 5.6 3.7H21v3h-1.2A6 6 0 0 1 15 19h-1v1.5h-2V19H9v1.5H7V18.6A6 6 0 0 1 4 13Z',
      'M9 7l1-2',
    ],
    circles: [{ cx: 16, cy: 12, r: 1 }],
  },
  food: {
    paths: ['M8 3.5v6a2 2 0 0 0 4 0v-6', 'M10 9.5V21', 'M16 3.5c-1.5 2-2 4-2 6.5 0 2 .8 3 2 3V21'],
  },
  cart: {
    paths: ['M3.5 4.5h2l2.2 10.5h10.1l2.2-8H6'],
    circles: [
      { cx: 9.5, cy: 19, r: 1.2 },
      { cx: 17.5, cy: 19, r: 1.2 },
    ],
  },
  coffee: {
    paths: ['M5 8.5h11v5a5 5 0 0 1-10 0z', 'M16 9.5h1.5a2.5 2.5 0 0 1 0 5H16', 'M5 21h13'],
  },
  car: {
    paths: ['M4.5 15.5v-3l2-5h11l2 5v3z', 'M3.5 15.5h17', 'M7 18.5v-2M17 18.5v-2'],
    circles: [
      { cx: 7.5, cy: 15.5, r: 1 },
      { cx: 16.5, cy: 15.5, r: 1 },
    ],
  },
  taxi: {
    paths: ['M5 16v-3.5L7.5 8.5h9l2.5 4V16', 'M5 16h14', 'M7 18.5v-2M17 18.5v-2', 'M9 6h6'],
    circles: [
      { cx: 8, cy: 16, r: 1 },
      { cx: 16, cy: 16, r: 1 },
    ],
  },
  plane: {
    paths: ['M10.5 13.5 3.5 10l1-2 6.5 1.5 3-5.5 2 .5-1.5 6 4.5 3-1 1.5-5-1.5-3 5.5-2-.5z'],
  },
  bolt: { paths: ['M13 3.5 6.5 13H12l-1 7.5 6.5-9.5H12z'] },
  phone: {
    paths: [
      'M8 3.5h8a1.5 1.5 0 0 1 1.5 1.5v14A1.5 1.5 0 0 1 16 20.5H8A1.5 1.5 0 0 1 6.5 19V5A1.5 1.5 0 0 1 8 3.5Z',
      'M10.5 17.5h3',
    ],
  },
  heart: {
    paths: ['M12 20.5s-7.5-4.7-7.5-10a4.2 4.2 0 0 1 7.5-2.6A4.2 4.2 0 0 1 19.5 10.5c0 5.3-7.5 10-7.5 10Z'],
  },
  shirt: {
    paths: ['M8.5 4.5 5 6.5l1.5 4 2-1v9.5h7V9.5l2 1 1.5-4-3.5-2a3 3 0 0 1-6 0Z'],
  },
  film: {
    paths: ['M4.5 5h15v14h-15z', 'M4.5 9.5h15M4.5 14.5h15', 'M8 5v4.5M16 14.5V19'],
  },
  gift: {
    paths: ['M4.5 9.5h15v10h-15z', 'M4.5 6h15v3.5h-15z', 'M12 6v13.5'],
    circles: [{ cx: 12, cy: 6, r: 2 }],
  },
  book: {
    paths: [
      'M5 4.5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H5z',
      'M19 4.5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z',
    ],
  },
  briefcase: {
    paths: ['M4.5 8h15v10.5h-15z', 'M9 8V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v2', 'M4.5 12h15'],
  },
  handshake: {
    paths: [
      'M7 12.5 9.5 10l2.5 2.5L14.5 10 17 12.5',
      'M3.5 12 7 8.5h3M20.5 12 17 8.5h-3',
      'M9.5 10 7 12.5l2 2M14.5 10l2.5 2.5-2 2',
    ],
  },
  package: {
    paths: ['M4 8.5 12 4l8 4.5v7L12 20l-8-4.5z', 'M4 8.5 12 13l8-4.5', 'M12 13v7'],
  },
  paw: {
    paths: ['M12 12c2.5 0 5 1.8 5 4a3 3 0 0 1-5.2 1.8A3 3 0 0 1 7 16c0-2.2 2.5-4 5-4Z'],
    circles: [
      { cx: 7, cy: 9, r: 1.6 },
      { cx: 11, cy: 6.5, r: 1.6 },
      { cx: 15, cy: 7.5, r: 1.6 },
      { cx: 17.5, cy: 11, r: 1.4 },
    ],
  },
  percent: {
    paths: ['M6.5 17.5 17.5 6.5'],
    circles: [
      { cx: 8, cy: 8, r: 1.5 },
      { cx: 16, cy: 16, r: 1.5 },
    ],
  },
  bank: {
    paths: [
      'M4 10h16M5.5 10V18M9.5 10V18M14.5 10V18M18.5 10V18M3.5 18h17',
      'M12 3.5 20.5 8.5h-17z',
    ],
  },
  fuel: {
    paths: [
      'M6 20.5V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v14.5',
      'M6 10h8',
      'M4 20.5h12',
      'M14 7.5h2l2 2v7a1.5 1.5 0 0 1-3 0V12h-1',
    ],
  },
  tools: {
    paths: [
      'M15 4.5a4 4 0 0 0-4.9 5.2L4.5 15.3l4.2 4.2 5.6-5.6a4 4 0 0 0 5.2-4.9l-2.7 2.7-2.6-.6-.6-2.6z',
    ],
  },
  user: {
    paths: [
      'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
      'M4.5 20.5a7.5 7.5 0 0 1 15 0',
    ],
  },
  star: {
    paths: ['M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z'],
  },
  clock: {
    paths: ['M12 7.5V12l3 2'],
    circles: [{ cx: 12, cy: 12, r: 8.5 }],
  },
  globe: {
    paths: ['M3.5 12h17M12 3.5c2.5 2.3 4 5.3 4 8.5s-1.5 6.2-4 8.5c-2.5-2.3-4-5.3-4-8.5s1.5-6.2 4-8.5Z'],
    circles: [{ cx: 12, cy: 12, r: 8.5 }],
  },
  download: { paths: ['M12 4v11M7.5 10.5 12 15l4.5-4.5', 'M5 19.5h14'] },
  upload: { paths: ['M12 15V4M7.5 8.5 12 4l4.5 4.5', 'M5 19.5h14'] },
  trash: {
    paths: ['M4.5 7h15M9 4.5h6M6.5 7l1 13h9l1-13', 'M10 11v5M14 11v5'],
  },
  alert: {
    paths: ['M12 3.5 21 19.5H3z', 'M12 9v4.5'],
    circles: [{ cx: 12, cy: 16.7, r: 0.6 }],
  },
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
