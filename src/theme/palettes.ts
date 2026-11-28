export interface Palette {
  bg: string;
  bgElevated: string;
  surface: string;
  surfaceAlt: string;
  surfaceHi: string;
  border: string;
  borderSoft: string;

  text: string;
  textDim: string;
  textMuted: string;

  income: string;
  incomeSoft: string;
  expense: string;
  expenseSoft: string;

  primary: string;
  primaryHi: string;
  primarySoft: string;
  accent: string;
  warning: string;
  danger: string;

  white: string;
  black: string;
  overlay: string;

  /** true для тёмной темы — используется для статус-бара и нативных элементов. */
  isDark: boolean;
}

export const darkPalette: Palette = {
  bg: '#0B1120',
  bgElevated: '#0F1729',
  surface: '#141E33',
  surfaceAlt: '#1B2740',
  surfaceHi: '#243356',
  border: '#25324F',
  borderSoft: '#1A2338',

  text: '#EAF0FB',
  textDim: '#9AA8C4',
  textMuted: '#6B7A99',

  income: '#34D399',
  incomeSoft: '#0E2E25',
  expense: '#F87171',
  expenseSoft: '#33161B',

  primary: '#6366F1',
  primaryHi: '#818CF8',
  primarySoft: '#1E2148',
  accent: '#22D3EE',
  warning: '#FBBF24',
  danger: '#EF4444',

  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(4, 8, 18, 0.72)',

  isDark: true,
};

export const lightPalette: Palette = {
  bg: '#F4F6FB',
  bgElevated: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceAlt: '#EDF1F8',
  surfaceHi: '#E1E8F4',
  border: '#D5DEEE',
  borderSoft: '#E4EAF3',

  text: '#0E1A33',
  textDim: '#42536F',
  textMuted: '#7A89A3',

  income: '#0E9F6E',
  incomeSoft: '#E3F7EF',
  expense: '#DC2626',
  expenseSoft: '#FCEAEA',

  primary: '#4F46E5',
  primaryHi: '#4338CA',
  primarySoft: '#E7E9FE',
  accent: '#0891B2',
  warning: '#B45309',
  danger: '#DC2626',

  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(15, 23, 42, 0.45)',

  isDark: false,
};

export type ThemeMode = 'dark' | 'light' | 'system';

export function paletteForMode(
  mode: ThemeMode,
  systemScheme: 'light' | 'dark' | null | undefined,
): Palette {
  if (mode === 'dark') return darkPalette;
  if (mode === 'light') return lightPalette;
  return systemScheme === 'light' ? lightPalette : darkPalette;
}
