import type { Category } from '../types';
import type { WorkDay } from '../types';

export interface WorkInterval {
  /** HH:MM */
  start: string;
  /** HH:MM; может быть меньше start — интервал через полночь. */
  end: string;
}

/** Минуты от полуночи; null при неверном формате. */
export function parseTime(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** Длительность интервала в минутах; переход через полночь учитывается. */
export function intervalMinutes(interval: WorkInterval): number {
  const start = parseTime(interval.start);
  const end = parseTime(interval.end);
  if (start === null || end === null) return 0;
  if (end === start) return 0;
  return end > start ? end - start : 24 * 60 - start + end;
}

export type IntervalValidation = 'ok' | 'invalid' | 'empty' | 'overlap';

/** Проверка интервалов дня: формат, ненулевое время, отсутствие пересечений. */
export function validateIntervals(intervals: WorkInterval[]): IntervalValidation {
  if (intervals.length === 0) return 'empty';

  const ranges: Array<[number, number]> = [];
  for (const interval of intervals) {
    const start = parseTime(interval.start);
    const end = parseTime(interval.end);
    if (start === null || end === null || start === end) return 'invalid';
    ranges.push([start, end > start ? end : end + 24 * 60]);
  }

  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i][0] < sorted[i - 1][1]) return 'overlap';
  }
  return 'ok';
}

/** Суммарные минуты дня. */
export function dayMinutes(day: Pick<WorkDay, 'intervals'>): number {
  return day.intervals.reduce((sum, interval) => sum + intervalMinutes(interval), 0);
}

export function hoursFor(minutes: number): number {
  return minutes / 60;
}

export interface HourlyRates {
  gross: number;
  net: number;
  hours: number;
}

/** Доход в час: брутто по доходу, нетто с учётом расходов дня. */
export function hourlyRates(day: Pick<WorkDay, 'intervals' | 'income' | 'expenses'>): HourlyRates {
  const minutes = dayMinutes(day);
  const hours = hoursFor(minutes);
  if (hours <= 0) return { gross: 0, net: 0, hours: 0 };
  const gross = day.income / hours;
  const net = (day.income - (day.expenses || 0)) / hours;
  return { gross, net, hours };
}

export interface WorkAggregate {
  days: number;
  income: number;
  expenses: number;
  minutes: number;
  hours: number;
  grossPerHour: number;
  netPerHour: number;
  avgIncomePerDay: number;
  bestDay: { date: string; rate: number } | null;
  worstDay: { date: string; rate: number } | null;
  /** Средний доход в час по дням недели (Пн..Вс), только дни с часами. */
  weekdayRates: number[];
}

function weekdayOf(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return (weekday + 6) % 7;
}

/** Агрегаты по периоду [from, to] включительно (пустые границы — без ограничения). */
export function aggregateWork(
  workDays: WorkDay[],
  from?: string,
  to?: string,
): WorkAggregate {
  const filtered = workDays.filter(
    (day) => (!from || day.date >= from) && (!to || day.date <= to),
  );

  let income = 0;
  let expenses = 0;
  let minutes = 0;
  let bestDay: WorkAggregate['bestDay'] = null;
  let worstDay: WorkAggregate['worstDay'] = null;
  const weekdaySum = [0, 0, 0, 0, 0, 0, 0];
  const weekdayCount = [0, 0, 0, 0, 0, 0, 0];

  for (const day of filtered) {
    income += day.income;
    expenses += day.expenses || 0;
    const dayMins = dayMinutes(day);
    minutes += dayMins;
    if (dayMins > 0) {
      const rate = day.income / hoursFor(dayMins);
      if (!bestDay || rate > bestDay.rate) bestDay = { date: day.date, rate };
      if (!worstDay || rate < worstDay.rate) worstDay = { date: day.date, rate };
      const index = weekdayOf(day.date);
      weekdaySum[index] += rate;
      weekdayCount[index] += 1;
    }
  }

  const hours = hoursFor(minutes);
  return {
    days: filtered.length,
    income,
    expenses,
    minutes,
    hours,
    grossPerHour: hours > 0 ? income / hours : 0,
    netPerHour: hours > 0 ? (income - expenses) / hours : 0,
    avgIncomePerDay: filtered.length > 0 ? income / filtered.length : 0,
    bestDay,
    worstDay,
    weekdayRates: weekdaySum.map((sum, index) =>
      weekdayCount[index] > 0 ? sum / weekdayCount[index] : 0,
    ),
  };
}

/** Системная категория дохода для подработки. */
export const WORK_INCOME_CATEGORY_ID = 'inc_work';

export function ensureWorkCategory(categories: Category[]): Category[] {
  if (categories.some((c) => c.id === WORK_INCOME_CATEGORY_ID)) return categories;
  return [
    ...categories,
    {
      id: WORK_INCOME_CATEGORY_ID,
      name: 'Подработка',
      nameKey: 'categories.work',
      icon: 'briefcase',
      color: '#0EA5E9',
      type: 'income',
    },
  ];
}
