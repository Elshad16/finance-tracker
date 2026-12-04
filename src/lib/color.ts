import { hexToRgb, mixHex, normalizeHex, relativeLuminance } from './accent';

export interface GradientStops {
  from: string;
  to: string;
}

/** Минимальный контраст белого текста на фоне (WCAG AA для крупного текста). */
const MIN_CONTRAST = 4.5;
/** Целевой контраст с запасом, чтобы округление не уронило его ниже минимума. */
const TARGET_CONTRAST = 4.6;

/** Контраст белого текста на цветном фоне по WCAG. */
export function contrastWithWhite(hex: string): number {
  return 1.05 / (relativeLuminance(hex) + 0.05);
}

/** Затемняет цвет, пока белый текст не станет достаточно читаемым. */
export function ensureWhiteContrast(hex: string): string {
  const normalized = normalizeHex(hex) ?? '#4F46E5';
  let color = normalized;
  let guard = 0;
  while (contrastWithWhite(color) < TARGET_CONTRAST && guard < 60) {
    color = mixHex(color, '#000000', 0.08);
    guard += 1;
  }
  return color;
}

function rgbToHsl(hex: string): { h: number; s: number; l: number } {
  const rgb = hexToRgb(hex) ?? { r: 79, g: 70, b: 229 };
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return { h: h * 360, s, l };
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (value: number) =>
    Math.round((value + m) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** Сдвиг оттенка в HSL примерно на `degrees` градусов. */
export function shiftHue(hex: string, degrees: number): string {
  const { h, s, l } = rgbToHsl(hex);
  return hslToHex(h + degrees, s, l);
}

/**
 * Два стопа градиента из акцента: сам цвет и цвет, сдвинутый по оттенку на +40°.
 * Если белый текст на стопе плохо читается, стоп затемняется до контраста ≥ 4.5.
 */
export function deriveGradient(accent: string): GradientStops {
  const base = normalizeHex(accent) ?? '#4F46E5';
  const shifted = shiftHue(base, 40);
  return {
    from: ensureWhiteContrast(base),
    to: ensureWhiteContrast(shifted),
  };
}
