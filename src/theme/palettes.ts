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
  /** Читаемый цвет текста/иконок на фоне primary. */
  onPrimary: string;
  accent: string;
  warning: string;
  danger: string;

  /** Тёмная карточка баланса внутри светлой темы (и наоборот). */
  card: string;
  cardText: string;
  cardMuted: string;

  shadow: string;

  white: string;
  black: string;
  overlay: string;

  /** true для тёмной темы — используется для статус-бара и нативных элементов. */
  isDark: boolean;
}

export const lightPalette: Palette = {
  bg: '#F4F5F7',
  bgElevated: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceAlt: '#F3F4F6',
  surfaceHi: '#E9EAEE',
  border: '#E6E7EB',
  borderSoft: '#F0F1F4',

  text: '#111114',
  textDim: '#5F6066',
  textMuted: '#9A9BA1',

  income: '#0F9D58',
  incomeSoft: '#E7F6EE',
  expense: '#E5484D',
  expenseSoft: '#FDECEC',

  primary: '#111114',
  primaryHi: '#2C2C31',
  primarySoft: '#F1F1F4',
  onPrimary: '#FFFFFF',
  accent: '#3B82F6',
  warning: '#B45309',
  danger: '#DC2626',

  card: '#1B1B1F',
  cardText: '#F7F7F8',
  cardMuted: '#9EA0A6',

  shadow: 'rgba(17, 17, 20, 0.07)',

  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(17, 17, 20, 0.42)',

  isDark: false,
};

export const darkPalette: Palette = {
  bg: '#0E0F11',
  bgElevated: '#16171A',
  surface: '#17181C',
  surfaceAlt: '#1E2024',
  surfaceHi: '#26282D',
  border: '#2A2D33',
  borderSoft: '#212328',

  text: '#F5F6F8',
  textDim: '#A8ABB3',
  textMuted: '#71757E',

  income: '#3DD68C',
  incomeSoft: '#12251C',
  expense: '#FF6B6B',
  expenseSoft: '#2A1618',

  primary: '#F5F6F8',
  primaryHi: '#FFFFFF',
  primarySoft: '#23252A',
  onPrimary: '#000000',
  accent: '#60A5FA',
  warning: '#FBBF24',
  danger: '#EF4444',

  card: '#000000',
  cardText: '#FFFFFF',
  cardMuted: '#8E939C',

  shadow: 'rgba(0, 0, 0, 0.45)',

  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0, 0, 0, 0.66)',

  isDark: true,
};

export type ThemeMode = 'dark' | 'light' | 'system';

export function paletteForMode(
  mode: ThemeMode,
  systemScheme: 'light' | 'dark' | null | undefined,
): Palette {
  if (mode === 'dark') return darkPalette;
  if (mode === 'light') return lightPalette;
  return systemScheme === 'dark' ? darkPalette : lightPalette;
}
