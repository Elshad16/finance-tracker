import { t } from '../i18n';
import type { CurrencyDef } from '../types';

export interface RatesSnapshot {
  base: string;
  /** Сколько единиц валюты стоит 1 единица базовой. */
  rates: Record<string, number>;
  updatedAt: string;
}

const ENDPOINT = 'https://open.er-api.com/v6/latest';
/** Курсы считаем свежими 6 часов. */
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

export function isRatesStale(updatedAt: string | undefined): boolean {
  if (!updatedAt) return true;
  const time = Date.parse(updatedAt);
  if (Number.isNaN(time)) return true;
  return Date.now() - time > MAX_AGE_MS;
}

export async function fetchRates(base: string): Promise<RatesSnapshot> {
  const response = await fetch(`${ENDPOINT}/${encodeURIComponent(base)}`);
  if (!response.ok) throw new Error(`Сервис курсов ответил ${response.status}`);

  const json = (await response.json()) as {
    result?: string;
    rates?: Record<string, number>;
  };
  if (!json.rates || typeof json.rates !== 'object') {
    throw new Error('Сервис курсов вернул пустой ответ');
  }

  return {
    base,
    rates: json.rates,
    updatedAt: new Date().toISOString(),
  };
}

/** Пересчитывает курсы справочника по снимку из интернета. */
export function mergeRates(
  currencies: CurrencyDef[],
  snapshot: RatesSnapshot,
): CurrencyDef[] {
  return currencies.map((currency) => {
    if (currency.code === snapshot.base) return { ...currency, rate: 1 };
    const perBase = snapshot.rates[currency.code];
    if (!perBase || perBase <= 0) return currency;
    return { ...currency, rate: 1 / perBase };
  });
}

export function formatRatesUpdatedAt(value: string | undefined): string {
  if (!value) return t('rates.never');
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return t('rates.never');
  const pad = (n: number) => String(n).padStart(2, '0');
  return t('rates.format', {
    date: `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  });
}
