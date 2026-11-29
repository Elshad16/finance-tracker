import type { Palette } from '../theme/palettes';

export interface AccentColors {
  primary: string;
  primaryHi: string;
  primarySoft: string;
  onPrimary: string;
}

const HEX_RE = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** Приводит ввод к виду `#RRGGBB` или возвращает null. */
export function normalizeHex(input: string): string | null {
  const value = input.trim();
  const match = HEX_RE.exec(value);
  if (!match) return null;
  let hex = match[1];
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((char) => char + char)
      .join('');
  }
  return `#${hex.toUpperCase()}`;
}

export function isValidHex(input: string): boolean {
  return normalizeHex(input) !== null;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const normalized = normalizeHex(hex);
  if (!normalized) return null;
  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16),
  };
}

function toHex(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
}

/** Линейное смешивание двух цветов: weight — доля второго цвета (0..1). */
export function mixHex(base: string, other: string, weight: number): string {
  const a = hexToRgb(base);
  const b = hexToRgb(other);
  if (!a || !b) return base;
  const w = Math.max(0, Math.min(1, weight));
  return `#${toHex(a.r + (b.r - a.r) * w)}${toHex(a.g + (b.g - a.g) * w)}${toHex(
    a.b + (b.b - a.b) * w,
  )}`;
}

/** Относительная яркость по WCAG (0 — чёрный, 1 — белый). */
export function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const channel = (value: number) => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

/** Читаемый цвет текста на фоне: чёрный или белый по контрасту. */
export function readableTextColor(background: string): '#000000' | '#FFFFFF' {
  const luminance = relativeLuminance(background);
  const contrastWithWhite = 1.05 / (luminance + 0.05);
  const contrastWithBlack = (luminance + 0.05) / 0.05;
  return contrastWithBlack >= contrastWithWhite ? '#000000' : '#FFFFFF';
}

/** HEX + прозрачность в формате `#RRGGBBAA`. */
export function withAlpha(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}${toHex(a)}`;
}

/**
 * Производные цвета акцента для текущей темы:
 * primary — сам акцент, primaryHi — контрастнее для текста,
 * primarySoft — приглушённый фон, onPrimary — читаемый текст на акценте.
 */
export function deriveAccent(hex: string, isDark: boolean): AccentColors | null {
  const primary = normalizeHex(hex);
  if (!primary) return null;
  return {
    primary,
    primaryHi: isDark ? mixHex(primary, '#FFFFFF', 0.3) : mixHex(primary, '#000000', 0.22),
    primarySoft: isDark ? mixHex(primary, '#000000', 0.74) : mixHex(primary, '#FFFFFF', 0.86),
    onPrimary: readableTextColor(primary),
  };
}

/** Возвращает палитру с подставленным акцентом (или исходную, если цвет некорректен). */
export function withAccent(palette: Palette, accent?: string | null): Palette {
  if (!accent) return palette;
  const derived = deriveAccent(accent, palette.isDark);
  if (!derived) return palette;
  return {
    ...palette,
    primary: derived.primary,
    primaryHi: derived.primaryHi,
    primarySoft: derived.primarySoft,
    onPrimary: derived.onPrimary,
    accent: derived.primary,
  };
}

/** Готовые цвета для выбора в настройках. */
export const ACCENT_PRESETS = [
  '#4F46E5',
  '#2563EB',
  '#0EA5E9',
  '#14B8A6',
  '#0F9D58',
  '#F59E0B',
  '#EF4444',
  '#EC4899',
  '#8B5CF6',
  '#64748B',
];
