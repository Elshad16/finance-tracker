import {
  addPeriod,
  duePayments,
  daysBetween,
  monthlyCost,
  nextPaymentDate,
  reminderDates,
  subscriptionsSummary,
  yearlyCost,
} from '../src/lib/subscriptions';
import { ratesFromCurrencies } from '../src/lib/accounts';
import type { Subscription } from '../src/types';

const rates = ratesFromCurrencies([
  { code: 'KZT', symbol: '₸', name: 'Тенге', rate: 1 },
  { code: 'USD', symbol: '$', name: 'Доллар', rate: 500 },
]);

const makeSub = (overrides: Partial<Subscription> = {}): Subscription => ({
  id: 's1',
  name: 'Netflix',
  icon: '🎬',
  amount: 3500,
  currency: 'KZT',
  period: 'month',
  everyMonths: 1,
  firstPaymentDate: '2026-11-10',
  categoryId: 'cat',
  note: '',
  active: true,
  remindDaysBefore: [7, 3],
  createdAt: 1,
  ...overrides,
});

describe('подписки: даты и стоимость', () => {
  it('addPeriod: неделя, месяц с ужиманием, год', () => {
    expect(addPeriod('2026-11-01', 'week')).toBe('2026-11-08');
    expect(addPeriod('2026-01-31', 'month')).toBe('2026-02-28');
    expect(addPeriod('2028-01-31', 'month')).toBe('2028-02-29');
    expect(addPeriod('2026-11-10', 'year')).toBe('2027-11-10');
    expect(addPeriod('2028-02-29', 'year')).toBe('2029-02-28');
  });

  it('nextPaymentDate: сегодня, вчера, будущий первый платёж, пауза', () => {
    expect(nextPaymentDate(makeSub(), '2026-11-10')).toBe('2026-11-10');
    expect(nextPaymentDate(makeSub(), '2026-11-11')).toBe('2026-12-10');
    expect(nextPaymentDate(makeSub({ firstPaymentDate: '2026-12-01' }), '2026-11-20')).toBe(
      '2026-12-01',
    );
    expect(nextPaymentDate(makeSub({ active: false }), '2026-11-01')).toBeNull();
  });

  it('nextPaymentDate: пропущено несколько периодов', () => {
    const weekly = makeSub({ period: 'week', firstPaymentDate: '2026-10-01' });
    expect(nextPaymentDate(weekly, '2026-11-20')).toBe('2026-11-26');
  });

  it('стоимость в месяц и год, включая раз в N месяцев и валюту', () => {
    expect(monthlyCost(makeSub({ period: 'week', amount: 1200 }), rates, 'KZT')).toBe(5200);
    expect(monthlyCost(makeSub({ period: 'year', amount: 12000 }), rates, 'KZT')).toBe(1000);
    expect(
      monthlyCost(makeSub({ period: 'month', everyMonths: 3, amount: 3000 }), rates, 'KZT'),
    ).toBe(1000);
    expect(
      monthlyCost(makeSub({ period: 'month', amount: 10, currency: 'USD' }), rates, 'KZT'),
    ).toBe(5000);
    expect(yearlyCost(makeSub({ amount: 3500 }), rates, 'KZT')).toBe(42000);
  });

  it('итоги: активные, сумма за месяц и год, ближайшие, самая дорогая', () => {
    const summary = subscriptionsSummary(
      [
        makeSub({ id: 'a', name: 'A', amount: 1000, firstPaymentDate: '2026-11-15' }),
        makeSub({ id: 'b', name: 'B', amount: 5000, firstPaymentDate: '2026-11-05' }),
        makeSub({ id: 'p', name: 'Paused', active: false, amount: 9999 }),
      ],
      rates,
      'KZT',
      '2026-11-01',
    );
    expect(summary.activeCount).toBe(2);
    expect(summary.monthlyTotal).toBe(6000);
    expect(summary.yearlyTotal).toBe(72000);
    expect(summary.upcoming[0].subscription.id).toBe('b');
    expect(summary.upcoming.map((u) => u.daysLeft)).toEqual([4, 14]);
    expect(summary.mostExpensive?.subscription.id).toBe('b');
  });

  it('даты напоминаний за 7 и 3 дня в окне 60 дней', () => {
    const reminders = reminderDates(makeSub(), '2026-11-20', 60);
    const dates = reminders.map((r) => `${r.date}:${r.daysBefore}`).sort();
    expect(dates).toContain('2026-12-03:7');
    expect(dates).toContain('2026-12-07:3');
    expect(reminders.every((r) => r.id.startsWith('sub-s1-'))).toBe(true);
    expect(reminderDates(makeSub({ active: false }), '2026-11-20')).toEqual([]);
  });

  it('daysBetween считает календарные дни', () => {
    expect(daysBetween('2026-11-01', '2026-11-10')).toBe(9);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
  });
});

describe('подписки: создание платежей', () => {
  it('создаёт все пропущенные недели', () => {
    const weekly = makeSub({ period: 'week', firstPaymentDate: '2026-11-01' });
    const due = duePayments(weekly, '2026-11-22');
    expect(due.dates).toEqual(['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22']);
    expect(due.lastApplied).toBe('2026-11-22');
  });

  it('учтённый платёж не дублируется', () => {
    const due = duePayments(makeSub(), '2026-11-20', '2026-11-10');
    expect(due.dates).toEqual([]);
    expect(due.lastApplied).toBe('2026-11-10');
  });

  it('догоняет месяцы и считает следующий период', () => {
    const due = duePayments(makeSub({ firstPaymentDate: '2026-09-10' }), '2026-11-20');
    expect(due.dates).toEqual(['2026-09-10', '2026-10-10', '2026-11-10']);
    expect(due.lastApplied).toBe('2026-11-10');
    expect(duePayments(makeSub(), '2026-11-20', due.lastApplied ?? undefined).dates).toEqual([]);
  });

  it('ограничивает длинный хвост последними 36 периодами', () => {
    const due = duePayments(
      makeSub({ firstPaymentDate: '2020-01-10' }),
      '2026-11-10',
      undefined,
      36,
    );
    expect(due.dates).toHaveLength(36);
    expect(due.dates[due.dates.length - 1]).toBe('2026-11-10');
  });

  it('пауза не создаёт платежей', () => {
    expect(duePayments(makeSub({ active: false }), '2026-11-20')).toEqual({
      dates: [],
      lastApplied: null,
    });
  });
});
