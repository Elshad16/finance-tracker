/** Чистые токены оформления — без импорта react-native, чтобы их можно было
 *  использовать в тестах логики и в модулях без React Native. */

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  huge: 40,
} as const;

export const radius = {
  sm: 12,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const categoryPalette = [
  '#F87171',
  '#FB923C',
  '#FBBF24',
  '#A3E635',
  '#34D399',
  '#22D3EE',
  '#60A5FA',
  '#818CF8',
  '#A78BFA',
  '#F472B6',
  '#2DD4BF',
  '#94A3B8',
];

export const font = {
  h1: 32,
  h2: 24,
  h3: 19,
  body: 16,
  small: 14,
  tiny: 12,
} as const;
