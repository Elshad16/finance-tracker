import type { Goal } from '../types';
import { convertCurrency, type RatesMap } from './accounts';
import { todayISO } from './date';
import { roundMoney } from './money';

export interface GoalProgress {
  goal: Goal;
  saved: number;
  remaining: number;
  /** Прогресс для полосы: от 0 до 1. */
  progress: number;
  /** Отношение накопленного к цели (может превышать 1). */
  ratio: number;
  reached: boolean;
  overdue: boolean;
  /** Сколько нужно откладывать в месяц в валюте цели; null, если дедлайн не задан. */
  monthlyAmount: number | null;
}

export interface GoalsSummary {
  totalCount: number;
  activeCount: number;
  reachedCount: number;
  totalSavedBase: number;
  totalTargetBase: number;
  progress: number;
  ratio: number;
  featured: GoalProgress | null;
}

export function goalSavedAmount(goal: Goal): number {
  let sum = 0;
  for (const c of goal.contributions) {
    sum += c.amount;
  }
  return roundMoney(sum);
}

/** Разница в календарных месяцах от `today` до `deadline`. */
export function monthsToDeadline(deadline: string, today: string = todayISO()): number {
  const [dy, dm] = deadline.split('-').map(Number);
  const [ty, tm] = today.split('-').map(Number);
  return (dy - ty) * 12 + (dm - tm);
}

/**
 * Ежемесячный взнос до дедлайна в валюте цели.
 * Если дедлайн в текущем месяце или в прошлом — требуется вся оставшаяся сумма (минимум 1 месяц).
 */
export function goalMonthlyContribution(
  goal: Goal,
  today: string = todayISO(),
): number | null {
  if (!goal.deadline) return null;
  const saved = goalSavedAmount(goal);
  const remaining = Math.max(0, roundMoney(goal.targetAmount - saved));
  if (remaining <= 0) return 0;
  const months = Math.max(1, monthsToDeadline(goal.deadline, today));
  return roundMoney(remaining / months);
}

export function goalProgress(goal: Goal, today: string = todayISO()): GoalProgress {
  const saved = goalSavedAmount(goal);
  const remaining = Math.max(0, roundMoney(goal.targetAmount - saved));
  const reached = goal.targetAmount > 0 && saved >= goal.targetAmount;
  const ratio = goal.targetAmount > 0 ? Math.max(0, saved / goal.targetAmount) : 0;
  const progress = Math.min(ratio, 1);
  const overdue = !reached && Boolean(goal.deadline && goal.deadline < today);
  const monthlyAmount = goalMonthlyContribution(goal, today);

  return {
    goal,
    saved,
    remaining,
    progress,
    ratio,
    reached,
    overdue,
    monthlyAmount,
  };
}

export function goalsSummary(
  goals: Goal[],
  rates: RatesMap,
  baseCurrency: string,
  today: string = todayISO(),
): GoalsSummary {
  const items = goals.map((g) => goalProgress(g, today));
  let totalSavedBase = 0;
  let totalTargetBase = 0;
  let reachedCount = 0;

  for (const item of items) {
    if (item.reached) reachedCount += 1;
    totalSavedBase += convertCurrency(
      Math.max(0, item.saved),
      item.goal.currency,
      baseCurrency,
      rates,
    );
    totalTargetBase += convertCurrency(
      item.goal.targetAmount,
      item.goal.currency,
      baseCurrency,
      rates,
    );
  }

  totalSavedBase = roundMoney(totalSavedBase);
  totalTargetBase = roundMoney(totalTargetBase);
  const ratio = totalTargetBase > 0 ? Math.max(0, totalSavedBase / totalTargetBase) : 0;
  const progress = Math.min(ratio, 1);

  const active = items.filter((item) => !item.reached);
  let featured: GoalProgress | null = null;
  if (active.length > 0) {
    const withDeadline = active
      .filter((item) => item.goal.deadline)
      .sort((a, b) => (a.goal.deadline! < b.goal.deadline! ? -1 : 1));
    featured =
      withDeadline[0] ?? [...active].sort((a, b) => b.ratio - a.ratio)[0];
  } else {
    featured = items[0] ?? null;
  }

  return {
    totalCount: items.length,
    activeCount: active.length,
    reachedCount,
    totalSavedBase,
    totalTargetBase,
    progress,
    ratio,
    featured,
  };
}
