import type { Subscription } from '../types';
import { convertCurrency, type RatesMap } from './accounts';
import { todayISO } from './date';
import { roundMoney } from './money';

function toUtc(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function toIso(ms: number): string {
  const date = new Date(ms);
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

/** Прибавляет дни/месяцы с ужиманием дня (31 → 30/28/29). */
export function addPeriod(dateISO: string, period: Subscription['period'], everyMonths = 1): string {
  if (period === 'week') {
    return toIso(toUtc(dateISO) + 7 * 86400000);
  }
  const months = period === 'year' ? 12 : Math.max(1, Math.round(everyMonths) || 1);
  const [y, m, d] = dateISO.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return toIso(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(d, lastDay)));
}

/** Ближайшая дата списания (сегодняшняя тоже считается). null для паузы. */
export function nextPaymentDate(
  subscription: Subscription,
  today: string = todayISO(),
): string | null {
  if (!subscription.active) return null;
  let date = subscription.firstPaymentDate;
  let guard = 0;
  while (date < today && guard < 2000) {
    date = addPeriod(date, subscription.period, subscription.everyMonths);
    guard += 1;
  }
  return date;
}

export function daysBetween(fromISO: string, toISO: string): number {
  return Math.round((toUtc(toISO) - toUtc(fromISO)) / 86400000);
}

/** Стоимость подписки в месяц в базовой валюте. */
export function monthlyCost(
  subscription: Subscription,
  rates: RatesMap,
  baseCurrency: string,
): number {
  const amount = convertCurrency(subscription.amount, subscription.currency, baseCurrency, rates);
  if (subscription.period === 'week') return roundMoney((amount * 52) / 12);
  if (subscription.period === 'year') return roundMoney(amount / 12);
  return roundMoney(amount / Math.max(1, subscription.everyMonths ?? 1));
}

export function yearlyCost(
  subscription: Subscription,
  rates: RatesMap,
  baseCurrency: string,
): number {
  return roundMoney(monthlyCost(subscription, rates, baseCurrency) * 12);
}

export interface UpcomingPayment {
  subscription: Subscription;
  date: string;
  daysLeft: number;
}

export interface SubscriptionsSummary {
  monthlyTotal: number;
  yearlyTotal: number;
  activeCount: number;
  upcoming: UpcomingPayment[];
  mostExpensive: { subscription: Subscription; monthly: number } | null;
}

export function subscriptionsSummary(
  subscriptions: Subscription[],
  rates: RatesMap,
  baseCurrency: string,
  today: string = todayISO(),
): SubscriptionsSummary {
  let monthlyTotal = 0;
  let yearlyTotal = 0;
  let activeCount = 0;
  let mostExpensive: SubscriptionsSummary['mostExpensive'] = null;
  const upcoming: UpcomingPayment[] = [];

  for (const subscription of subscriptions) {
    const next = nextPaymentDate(subscription, today);
    if (!subscription.active || !next) continue;
    activeCount += 1;
    const monthly = monthlyCost(subscription, rates, baseCurrency);
    monthlyTotal += monthly;
    yearlyTotal += yearlyCost(subscription, rates, baseCurrency);
    upcoming.push({
      subscription,
      date: next,
      daysLeft: Math.max(0, daysBetween(today, next)),
    });
    if (!mostExpensive || monthly > mostExpensive.monthly) {
      mostExpensive = { subscription, monthly };
    }
  }

  monthlyTotal = roundMoney(monthlyTotal);
  yearlyTotal = roundMoney(yearlyTotal);
  upcoming.sort((a, b) => (a.date < b.date ? -1 : 1));

  return { monthlyTotal, yearlyTotal, activeCount, upcoming, mostExpensive };
}

export interface SubscriptionReminder {
  /** Стабильный идентификатор уведомления: sub-<id>-<days>d-<date>. */
  id: string;
  date: string;
  daysBefore: number;
  paymentDate: string;
}

/** Даты напоминаний за N дней до платежей в окне windowDays от сегодня. */
export function reminderDates(
  subscription: Subscription,
  today: string = todayISO(),
  windowDays = 60,
): SubscriptionReminder[] {
  const next = nextPaymentDate(subscription, today);
  if (!next || !subscription.active) return [];

  const reminders: SubscriptionReminder[] = [];
  let payment = next;
  let guard = 0;
  while (daysBetween(today, payment) <= windowDays && guard < 200) {
    for (const daysBefore of subscription.remindDaysBefore ?? [7, 3]) {
      const date = toIso(toUtc(payment) - daysBefore * 86400000);
      if (date < today) continue;
      reminders.push({
        id: `sub-${subscription.id}-${daysBefore}d-${payment}`,
        date,
        daysBefore,
        paymentDate: payment,
      });
    }
    payment = addPeriod(payment, subscription.period, subscription.everyMonths);
    guard += 1;
  }
  return reminders;
}

export interface DuePayments {
  /** Даты платежей, которые нужно создать (по возрастанию). */
  dates: string[];
  /** Последний учтённый платёж (для lastAppliedDate). */
  lastApplied: string | null;
}

/**
 * Платежи подписки, которые «наступили» к сегодняшнему дню и ещё не созданы.
 * Не больше maxCount последних периодов (защита от длинного хвоста).
 */
export function duePayments(
  subscription: Subscription,
  today: string = todayISO(),
  lastApplied?: string,
  maxCount = 36,
): DuePayments {
  if (!subscription.active) return { dates: [], lastApplied: lastApplied ?? null };

  let cursor = lastApplied
    ? addPeriod(lastApplied, subscription.period, subscription.everyMonths)
    : subscription.firstPaymentDate;
  const dates: string[] = [];
  let guard = 0;
  while (cursor <= today && guard < 600) {
    dates.push(cursor);
    cursor = addPeriod(cursor, subscription.period, subscription.everyMonths);
    guard += 1;
  }

  if (dates.length === 0) return { dates: [], lastApplied: lastApplied ?? null };
  if (dates.length > maxCount) {
    const tail = dates.slice(-maxCount);
    return { dates: tail, lastApplied: tail[tail.length - 1] };
  }
  return { dates, lastApplied: dates[dates.length - 1] };
}
