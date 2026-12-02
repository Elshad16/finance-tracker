import type { Transaction } from '../types';

export interface MonthGridCell {
  /** ISO-дата YYYY-MM-DD или null для пустой ячейки до первого дня. */
  iso: string | null;
  /** Сумма расходов за день (в переданных транзакциях). */
  expense: number;
  /** Количество операций за день. */
  count: number;
  /** Интенсивность 0..1 относительно максимума месяца. */
  intensity: number;
  isToday: boolean;
}

export interface MonthGrid {
  /** Строки по 7 дней, неделя начинается с понедельника. */
  weeks: MonthGridCell[][];
  /** Сумма расходов за месяц. */
  totalExpense: number;
  /** Средний расход в день (по дням с расходами, иначе 0). */
  averagePerDay: number;
  /** Самый дорогой день: дата и сумма. */
  topDay: { iso: string; expense: number } | null;
  /** Максимальный расход за день — для расчёта интенсивности. */
  maxExpense: number;
}

function monthDays(monthKey: string): number {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Понедельник = 0. */
function mondayOffset(monthKey: string): number {
  const [year, month] = monthKey.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return (weekday + 6) % 7;
}

/**
 * Сетка месяца по дням с суммами расходов и интенсивностью.
 * Переводы не участвуют (приходят только операции), доходы игнорируются.
 */
export function buildMonthGrid(
  monthKey: string,
  transactions: Transaction[],
  today: string,
  accountId: string = 'all',
): MonthGrid {
  const total = monthDays(monthKey);

  const perDay = new Map<string, { expense: number; count: number }>();
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    if (!tx.date.startsWith(`${monthKey}-`)) continue;
    if (accountId !== 'all' && (tx.accountId ?? 'main') !== accountId) continue;
    const current = perDay.get(tx.date) ?? { expense: 0, count: 0 };
    current.expense += tx.amount * (tx.rate > 0 ? tx.rate : 1);
    current.count += 1;
    perDay.set(tx.date, current);
  }

  let maxExpense = 0;
  for (const { expense } of perDay.values()) {
    if (expense > maxExpense) maxExpense = expense;
  }

  const cells: MonthGridCell[] = [];
  const offset = mondayOffset(monthKey);
  for (let i = 0; i < offset; i += 1) {
    cells.push({ iso: null, expense: 0, count: 0, intensity: 0, isToday: false });
  }
  for (let day = 1; day <= total; day += 1) {
    const iso = `${monthKey}-${String(day).padStart(2, '0')}`;
    const info = perDay.get(iso);
    const expense = info?.expense ?? 0;
    cells.push({
      iso,
      expense,
      count: info?.count ?? 0,
      intensity: maxExpense > 0 ? expense / maxExpense : 0,
      isToday: iso === today,
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ iso: null, expense: 0, count: 0, intensity: 0, isToday: false });
  }

  const weeks: MonthGridCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }

  let totalExpense = 0;
  let topDay: { iso: string; expense: number } | null = null;
  let daysWithExpense = 0;
  for (const [iso, info] of perDay) {
    totalExpense += info.expense;
    if (info.expense > 0) daysWithExpense += 1;
    if (!topDay || info.expense > topDay.expense) {
      topDay = { iso, expense: info.expense };
    }
  }

  return {
    weeks,
    totalExpense,
    averagePerDay: daysWithExpense > 0 ? totalExpense / daysWithExpense : 0,
    topDay,
    maxExpense,
  };
}
