import type { CurrencyDef } from '../types';

const NBSP = '\u00A0';

export function formatNumber(value: number, decimals?: number): string {
  if (!isFinite(value)) return '0';
  const abs = Math.abs(value);
  const d =
    decimals !== undefined
      ? decimals
      : Math.abs(abs - Math.round(abs)) < 0.005
        ? 0
        : 2;
  const [intPart, fracPart] = abs.toFixed(d).split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  const minus = value < 0 && abs >= 0.005 ? '\u2212' : '';
  return fracPart ? `${minus}${grouped},${fracPart}` : `${minus}${grouped}`;
}

export function formatMoney(
  value: number,
  currency?: Pick<CurrencyDef, 'symbol'> | null,
  decimals?: number,
): string {
  const num = formatNumber(value, decimals);
  return currency ? `${num}${NBSP}${currency.symbol}` : num;
}

export function formatCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '\u2212' : '';
  if (abs >= 1_000_000) return `${sign}${formatNumber(abs / 1_000_000, 1)}${NBSP}млн`;
  if (abs >= 10_000) return `${sign}${formatNumber(abs / 1000, 0)}${NBSP}тыс`;
  if (abs >= 1000) return `${sign}${formatNumber(abs / 1000, 1)}${NBSP}тыс`;
  return `${sign}${formatNumber(abs, 0)}`;
}

/** Сумма в базовой валюте для операции. */
export function toBase(amount: number, rate: number): number {
  return amount * (rate > 0 ? rate : 1);
}

/** Парсит строку ввода клавиатуры ("1 250,5", "12.5") в число. */
export function parseAmountInput(input: string): number {
  const normalized = input.replace(/\s/g, '').replace(',', '.');
  const n = Number.parseFloat(normalized);
  return Number.isFinite(n) ? n : 0;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Округляет сумму до копеек. Хранение во float неизбежно даёт хвосты вида
 * 0.30000000000000004 — округляем на входе, чтобы они не копились.
 */
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Превращает поисковый запрос в проверку суммы.
 * - "120"     → 120, 120.5, 1200, 12000 (совпадение по началу числа)
 * - "100-500" → диапазон включительно
 * - "12,5"    → 12,5
 * Возвращает null, если запрос не про сумму.
 */
export function amountMatcher(query: string): ((value: number) => boolean) | null {
  const cleaned = query.trim().replace(/\s/g, '').replace(',', '.');
  if (cleaned.length === 0) return null;
  if (!/^[\d.\-–]+$/.test(cleaned)) return null;

  const range = /^(\d+(?:\.\d+)?)[-–](\d+(?:\.\d+)?)$/.exec(cleaned);
  if (range) {
    const a = Number(range[1]);
    const b = Number(range[2]);
    const min = Math.min(a, b);
    const max = Math.max(a, b);
    return (value) => {
      const abs = Math.abs(value);
      return abs >= min - 0.001 && abs <= max + 0.001;
    };
  }

  if (/^\d+(?:\.\d+)?$/.test(cleaned)) {
    return (value) => {
      const abs = Math.abs(value);
      const rounded = Math.round(abs * 100) / 100;
      const text = String(rounded);
      return text.startsWith(cleaned) || text.replace('.', ',') === cleaned;
    };
  }

  return null;
}
