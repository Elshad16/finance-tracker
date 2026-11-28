import type { Category, CurrencyDef, Settings, Transaction, TxType } from '../types';
import { FALLBACK_CURRENCY } from './defaults';
import { monthKeyOf } from './date';
import { toBase } from './money';

export function baseCurrencyOf(settings: Settings): CurrencyDef {
  return (
    settings.currencies.find((c) => c.code === settings.baseCurrency) ??
    settings.currencies[0] ??
    FALLBACK_CURRENCY
  );
}

export function currencyByCode(settings: Settings, code: string): CurrencyDef {
  return settings.currencies.find((c) => c.code === code) ?? baseCurrencyOf(settings);
}

/** Сумма операции в базовой валюте. */
export function baseAmount(tx: Transaction): number {
  return toBase(tx.amount, tx.rate);
}

export interface Totals {
  income: number;
  expense: number;
  balance: number;
}

export function totalsOf(txs: Transaction[]): Totals {
  let income = 0;
  let expense = 0;
  for (const tx of txs) {
    const v = baseAmount(tx);
    if (tx.type === 'income') income += v;
    else expense += v;
  }
  return { income, expense, balance: income - expense };
}

export function filterByMonth(txs: Transaction[], monthKey: string): Transaction[] {
  return txs.filter((t) => monthKeyOf(t.date) === monthKey);
}

export function sortByDateDesc(txs: Transaction[]): Transaction[] {
  return [...txs].sort((a, b) => {
    if (a.date === b.date) return b.createdAt - a.createdAt;
    return a.date < b.date ? 1 : -1;
  });
}

export interface DayGroup {
  date: string;
  items: Transaction[];
  totals: Totals;
}

export function groupByDay(txs: Transaction[]): DayGroup[] {
  const map = new Map<string, Transaction[]>();
  for (const tx of sortByDateDesc(txs)) {
    const list = map.get(tx.date);
    if (list) list.push(tx);
    else map.set(tx.date, [tx]);
  }
  return [...map.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([date, items]) => ({ date, items, totals: totalsOf(items) }));
}

export interface CategorySlice {
  categoryId: string;
  total: number;
  share: number;
  count: number;
}

export function byCategory(
  txs: Transaction[],
  type: TxType,
  categories: Category[],
): CategorySlice[] {
  const filtered = txs.filter((t) => t.type === type);
  const sums = new Map<string, { total: number; count: number }>();
  for (const tx of filtered) {
    const prev = sums.get(tx.categoryId) ?? { total: 0, count: 0 };
    prev.total += baseAmount(tx);
    prev.count += 1;
    sums.set(tx.categoryId, prev);
  }
  const total = [...sums.values()].reduce((acc, v) => acc + v.total, 0);
  return [...sums.entries()]
    .map(([categoryId, v]) => ({
      categoryId,
      total: v.total,
      count: v.count,
      share: total > 0 ? v.total / total : 0,
    }))
    .sort((a, b) => b.total - a.total);
}

export function categoryOf(categories: Category[], id: string): Category | undefined {
  return categories.find((c) => c.id === id);
}

export interface MonthPoint {
  key: string;
  income: number;
  expense: number;
}

export function monthlySeries(txs: Transaction[], keys: string[]): MonthPoint[] {
  const index = new Map<string, MonthPoint>();
  for (const key of keys) index.set(key, { key, income: 0, expense: 0 });
  for (const tx of txs) {
    const key = monthKeyOf(tx.date);
    const point = index.get(key);
    if (!point) continue;
    const v = baseAmount(tx);
    if (tx.type === 'income') point.income += v;
    else point.expense += v;
  }
  return keys.map((k) => index.get(k)!);
}

/** Сумма в базовой валюте без учёта знака типа — для дневных лимитов и т.п. */
export function sumInBase(txs: Transaction[]): number {
  return txs.reduce((acc, tx) => acc + baseAmount(tx), 0);
}
