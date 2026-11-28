import type { RecurringRule, Transaction } from '../types';
import { daysInMonth, todayISO } from './date';
import { makeId } from './id';

export interface RecurringResult {
  rules: RecurringRule[];
  created: Transaction[];
}

/**
 * Создаёт операции за текущий месяц по активным правилам, если день уже наступил
 * и за этот месяц операция ещё не создавалась.
 */
export function applyRecurring(
  rules: RecurringRule[],
  today: string = todayISO(),
  now: number = Date.now(),
): RecurringResult {
  const month = today.slice(0, 7);
  const todayDay = Number(today.slice(8, 10));
  const created: Transaction[] = [];

  const next = rules.map((rule) => {
    if (!rule.enabled) return rule;
    if (rule.lastAppliedMonth === month) return rule;
    if (todayDay < rule.dayOfMonth) return rule;

    const maxDay = daysInMonth(month);
    const day = Math.min(rule.dayOfMonth, maxDay);
    created.push({
      id: makeId(),
      type: rule.type,
      amount: rule.amount,
      currency: rule.currency,
      rate: rule.rate,
      categoryId: rule.categoryId,
      date: `${month}-${String(day).padStart(2, '0')}`,
      note: rule.note,
      createdAt: now,
    });

    return { ...rule, lastAppliedMonth: month };
  });

  return { rules: next, created };
}

/** Ближайшая дата следующего списания — для подписи в списке правил. */
export function nextRunLabel(rule: RecurringRule, today: string = todayISO()): string {
  if (!rule.enabled) return 'выключено';
  return `${rule.dayOfMonth}-го числа каждого месяца`;
}
