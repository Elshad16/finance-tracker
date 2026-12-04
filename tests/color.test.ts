import {
  contrastWithWhite,
  deriveGradient,
  ensureWhiteContrast,
  shiftHue,
} from '../src/lib/color';
import { isValidHex, normalizeHex } from '../src/lib/accent';

const HEX_TEST = /^#[0-9A-F]{6}$/;

describe('deriveGradient и контраст белого текста', () => {
  const accents = [
    '#4F46E5', // тёмно-синий
    '#0EA5E9', // голубой
    '#0F9D58', // зелёный
    '#F59E0B', // янтарный
    '#FFD400', // жёлтый
    '#F8F9FA', // почти белый
    '#FFFFFF', // белый
    '#050505', // почти чёрный
    '#000000', // чёрный
    '#EF4444', // красный
    '#EC4899', // розовый
  ];

  it('возвращает два валидных HEX-стопа для любого акцента', () => {
    for (const accent of accents) {
      const gradient = deriveGradient(accent);
      expect(gradient.from).toMatch(HEX_TEST);
      expect(gradient.to).toMatch(HEX_TEST);
      expect(isValidHex(gradient.from)).toBe(true);
      expect(isValidHex(gradient.to)).toBe(true);
    }
  });

  it('белый текст читаем на обоих стопах (контраст ≥ 4.5)', () => {
    for (const accent of accents) {
      const gradient = deriveGradient(accent);
      expect(contrastWithWhite(gradient.from)).toBeGreaterThanOrEqual(4.5);
      expect(contrastWithWhite(gradient.to)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('светлые и жёлтые акценты затемняются', () => {
    const white = deriveGradient('#FFFFFF');
    expect(contrastWithWhite(white.from)).toBeGreaterThanOrEqual(4.5);
    expect(contrastWithWhite(white.to)).toBeGreaterThanOrEqual(4.5);
    // белый исходный цвет не должен остаться белым стопом
    expect(white.from).not.toBe('#FFFFFF');
    expect(white.to).not.toBe('#FFFFFF');

    const yellow = deriveGradient('#FFD400');
    expect(contrastWithWhite(yellow.from)).toBeGreaterThanOrEqual(4.5);
    expect(contrastWithWhite(yellow.to)).toBeGreaterThanOrEqual(4.5);
    expect(yellow.from).not.toBe('#FFD400');
  });

  it('второй стоп сдвинут по оттенку относительно первого', () => {
    const gradient = deriveGradient('#0EA5E9');
    expect(gradient.from).not.toBe(gradient.to);
    const base = normalizeHex('#0EA5E9') as string;
    expect(gradient.from).toBe(ensureWhiteContrast(base));
  });

  it('тёмные и почти чёрные акценты проходят без потери читаемости', () => {
    const dark = deriveGradient('#050505');
    expect(contrastWithWhite(dark.from)).toBeGreaterThan(15);
    expect(contrastWithWhite(dark.to)).toBeGreaterThan(15);
  });

  it('некорректный акцент даёт безопасный дефолтный градиент', () => {
    const gradient = deriveGradient('не-цвет');
    expect(gradient.from).toMatch(HEX_TEST);
    expect(gradient.to).toMatch(HEX_TEST);
    expect(contrastWithWhite(gradient.from)).toBeGreaterThanOrEqual(4.5);
    expect(contrastWithWhite(gradient.to)).toBeGreaterThanOrEqual(4.5);
  });

  it('shiftHue сохраняет цвет валидным и меняет оттенок', () => {
    const shifted = shiftHue('#4F46E5', 40);
    expect(shifted).toMatch(HEX_TEST);
    expect(shifted).not.toBe('#4F46E5');
  });

  it('ensureWhiteContrast возвращает тот же цвет, если контраст уже достаточный', () => {
    expect(ensureWhiteContrast('#111827')).toBe('#111827');
  });
});
