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

/** Округление ВВЕРХ до копейки: чтобы цель точно достигалась. */
export function ceilMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.ceil(value * 100 - 1e-9) / 100;
}

export type PacePeriod = 'day' | 'week' | 'month';

export interface GoalPace {
  remaining: number;
  deadlinePast: boolean;
  daysLeft: number | null;
  weeksLeft: number | null;
  monthsLeft: number | null;
  perDay: number | null;
  perWeek: number | null;
  perMonth: number | null;
}

function isoToUtc(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function utcToIso(ms: number): string {
  const date = new Date(ms);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return [y, m, d].join('-');
}

export function addDaysISO(iso: string, days: number): string {
  return utcToIso(isoToUtc(iso) + days * 86400000);
}

/** Прибавляет месяцы, ужимая день до последнего дня месяца. */
export function addMonthsISO(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const day = Math.min(d, lastDay);
  return utcToIso(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), day));
}

function calendarMonthsUntil(today: string, deadline: string): number {
  const [ty, tm, td] = today.split('-').map(Number);
  const [dy, dm, dd] = deadline.split('-').map(Number);
  let months = (dy - ty) * 12 + (dm - tm);
  if (dd > td) months += 1; // неполный месяц считаем целым
  return months;
}

/**
 * Сколько нужно откладывать в день/неделю/месяц, чтобы успеть к дедлайну.
 * Дедлайн сегодня или в прошлом — всё оставшееся считается как один период.
 */
export function goalPace(goal: Goal, today: string = todayISO()): GoalPace {
  const saved = goalSavedAmount(goal);
  const remaining = Math.max(0, roundMoney(goal.targetAmount - saved));

  if (remaining <= 0) {
    return {
      remaining: 0,
      deadlinePast: false,
      daysLeft: 0,
      weeksLeft: 0,
      monthsLeft: 0,
      perDay: 0,
      perWeek: 0,
      perMonth: 0,
    };
  }

  if (!goal.deadline) {
    return {
      remaining,
      deadlinePast: false,
      daysLeft: null,
      weeksLeft: null,
      monthsLeft: null,
      perDay: null,
      perWeek: null,
      perMonth: null,
    };
  }

  const diffDays = Math.floor(
    (isoToUtc(goal.deadline) - isoToUtc(today)) / 86400000,
  );
  const deadlinePast = diffDays < 0;
  const daysLeft = Math.max(1, diffDays);
  const weeksLeft = Math.max(1, Math.ceil(daysLeft / 7));
  const monthsLeft = Math.max(1, calendarMonthsUntil(today, goal.deadline));

  const perDay = Math.max(ceilMoney(remaining / daysLeft), 0.01);
  const perWeek = Math.max(ceilMoney(remaining / weeksLeft), 0.01);
  const perMonth = Math.max(ceilMoney(remaining / monthsLeft), 0.01);

  return {
    remaining,
    deadlinePast,
    daysLeft,
    weeksLeft,
    monthsLeft,
    perDay,
    perWeek,
    perMonth,
  };
}

export function goalPeriodAmount(pace: GoalPace, period: PacePeriod): number | null {
  if (period === 'day') return pace.perDay;
  if (period === 'week') return pace.perWeek;
  return pace.perMonth;
}

export interface GoalPlan {
  /** ISO-дата достижения цели при выбранном темпе. */
  reachDate: string | null;
  daysToGoal: number | null;
  /** true — успеваем к дедлайну; null — дедлайна нет. */
  fitsDeadline: boolean | null;
  /** Сколько не хватает к дедлайну при таком темпе (0 — хватает). */
  shortfall: number;
}

/**
 * Обратный расчёт: если откладывать contribution за период,
 * когда цель будет достигнута и хватает ли темпа к дедлайну.
 */
export function goalPlan(
  goal: Goal,
  period: PacePeriod,
  contribution: number,
  today: string = todayISO(),
): GoalPlan {
  const pace = goalPace(goal, today);
  const remaining = pace.remaining;

  if (!Number.isFinite(contribution) || contribution <= 0) {
    return { reachDate: null, daysToGoal: null, fitsDeadline: null, shortfall: remaining };
  }

  if (remaining <= 0) {
    return { reachDate: today, daysToGoal: 0, fitsDeadline: true, shortfall: 0 };
  }

  let reachDate: string;
  let daysToGoal: number;

  if (period === 'month') {
    const months = Math.max(1, Math.ceil(remaining / contribution - 1e-9));
    reachDate = addMonthsISO(today, months);
    daysToGoal = Math.round((isoToUtc(reachDate) - isoToUtc(today)) / 86400000);
  } else {
    const perDay = period === 'week' ? contribution / 7 : contribution;
    const days = Math.max(1, Math.ceil(remaining / perDay - 1e-9));
    reachDate = addDaysISO(today, days);
    daysToGoal = days;
  }

  if (!goal.deadline) {
    return { reachDate, daysToGoal, fitsDeadline: null, shortfall: 0 };
  }

  const fitsDeadline = reachDate <= goal.deadline;
  const periodsLeft =
    period === 'day'
      ? (pace.daysLeft ?? 0)
      : period === 'week'
        ? (pace.weeksLeft ?? 0)
        : (pace.monthsLeft ?? 0);
  const shortfall = Math.max(0, ceilMoney(remaining - periodsLeft * contribution));
  return { reachDate, daysToGoal, fitsDeadline, shortfall };
}
