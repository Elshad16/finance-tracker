import type { Category, Transaction } from '../types';
import { monthKeyOf } from './date';
import { baseAmount } from './selectors';

export interface BudgetProgress {
  categoryId: string;
  limit: number;
  spent: number;
  remaining: number;
  /** 0..1+, где 1 — ровно лимит. */
  ratio: number;
  over: boolean;
  /** Предупреждение, когда израсходовано 80% и больше. */
  warning: boolean;
}

/** Расходы по категориям за месяц в базовой валюте. */
export function spentByCategory(
  transactions: Transaction[],
  monthKey: string,
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    if (monthKeyOf(tx.date) !== monthKey) continue;
    result[tx.categoryId] = (result[tx.categoryId] ?? 0) + baseAmount(tx);
  }
  return result;
}

export function budgetProgress(
  transactions: Transaction[],
  budgets: Record<string, number>,
  monthKey: string,
  categories: Category[],
): BudgetProgress[] {
  const spent = spentByCategory(transactions, monthKey);
  return Object.entries(budgets)
    .filter(([, limit]) => limit > 0)
    .map(([categoryId, limit]) => {
      const used = spent[categoryId] ?? 0;
      const ratio = limit > 0 ? used / limit : 0;
      return {
        categoryId,
        limit,
        spent: used,
        remaining: limit - used,
        ratio,
        over: used > limit,
        warning: ratio >= 0.8 && used <= limit,
      };
    })
    .filter((item) => categories.some((c) => c.id === item.categoryId))
    .sort((a, b) => b.ratio - a.ratio);
}

/** Категории без лимита, которые ещё можно ограничить. */
export function categoriesWithoutBudget(
  categories: Category[],
  budgets: Record<string, number>,
): Category[] {
  return categories.filter((c) => c.type === 'expense' && !(budgets[c.id] > 0));
}
