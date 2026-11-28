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
