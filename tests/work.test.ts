import {
  aggregateWork,
  dayMinutes,
  hourlyRates,
  intervalMinutes,
  parseTime,
  validateIntervals,
} from '../src/lib/work';
import type { WorkDay } from '../src/types';

const makeDay = (overrides: Partial<WorkDay> = {}): WorkDay => ({
  id: 'w1',
  date: '2026-11-01',
  income: 6000,
  expenses: 0,
  intervals: [{ start: '10:00', end: '16:00' }],
  note: '',
  createdAt: 1,
  ...overrides,
});

describe('подработка: интервалы и доход в час', () => {
  it('парсит время и считает длительность', () => {
    expect(parseTime('09:30')).toBe(570);
    expect(parseTime('24:00')).toBeNull();
    expect(parseTime('9:60')).toBeNull();
    expect(parseTime('abc')).toBeNull();
    expect(intervalMinutes({ start: '10:00', end: '13:00' })).toBe(180);
  });

  it('интервал через полночь', () => {
    expect(intervalMinutes({ start: '22:00', end: '02:00' })).toBe(240);
    expect(intervalMinutes({ start: '23:30', end: '00:30' })).toBe(60);
  });

  it('одинаковое или неверное время даёт 0', () => {
    expect(intervalMinutes({ start: '10:00', end: '10:00' })).toBe(0);
    expect(intervalMinutes({ start: 'xx', end: '10:00' })).toBe(0);
  });

  it('несколько интервалов суммируются', () => {
    const day = makeDay({
      intervals: [
        { start: '08:00', end: '10:00' },
        { start: '18:00', end: '21:30' },
      ],
    });
    expect(dayMinutes(day)).toBe(330);
  });

  it('валидация: пусто, ошибка формата, пересечение', () => {
    expect(validateIntervals([])).toBe('empty');
    expect(validateIntervals([{ start: '10:00', end: '10:00' }])).toBe('invalid');
    expect(validateIntervals([{ start: '10:00', end: '09:00' }])).toBe('ok');
    expect(
      validateIntervals([
        { start: '10:00', end: '14:00' },
        { start: '13:00', end: '15:00' },
      ]),
    ).toBe('overlap');
    expect(
      validateIntervals([
        { start: '10:00', end: '14:00' },
        { start: '14:00', end: '16:00' },
      ]),
    ).toBe('ok');
    expect(
      validateIntervals([
        { start: '22:00', end: '02:00' },
        { start: '03:00', end: '05:00' },
      ]),
    ).toBe('ok');
    expect(
      validateIntervals([
        { start: '20:00', end: '22:30' },
        { start: '21:00', end: '01:00' },
      ]),
    ).toBe('overlap');
    expect(
      validateIntervals([
        { start: '22:00', end: '02:00' },
        { start: '01:00', end: '03:00' },
      ]),
    ).toBe('ok');
  });

  it('доход в час брутто и нетто, защита от нуля', () => {
    const rates = hourlyRates(makeDay({ income: 6000, expenses: 600 }));
    expect(rates.hours).toBe(6);
    expect(rates.gross).toBe(1000);
    expect(rates.net).toBe(900);
    expect(hourlyRates(makeDay({ intervals: [] }))).toEqual({
      gross: 0,
      net: 0,
      hours: 0,
    });
  });

  it('агрегаты по периоду: суммы, средние, лучший и худший день', () => {
    const days = [
      makeDay({ id: 'a', date: '2026-11-02', income: 6000, expenses: 600 }),
      makeDay({
        id: 'b',
        date: '2026-11-03',
        income: 2000,
        intervals: [{ start: '10:00', end: '14:00' }],
      }),
      makeDay({ id: 'c', date: '2026-10-01', income: 9999 }),
    ];
    const aggregate = aggregateWork(days, '2026-11-01', '2026-11-30');
    expect(aggregate.days).toBe(2);
    expect(aggregate.income).toBe(8000);
    expect(aggregate.expenses).toBe(600);
    expect(aggregate.minutes).toBe(600);
    expect(aggregate.hours).toBe(10);
    expect(aggregate.grossPerHour).toBe(800);
    expect(aggregate.netPerHour).toBe(740);
    expect(aggregate.avgIncomePerDay).toBe(4000);
    expect(aggregate.bestDay).toEqual({ date: '2026-11-02', rate: 1000 });
    expect(aggregate.worstDay).toEqual({ date: '2026-11-03', rate: 500 });
    expect(aggregate.weekdayRates).toHaveLength(7);
  });

  it('период с одним днём', () => {
    const aggregate = aggregateWork(
      [makeDay({ date: '2026-11-05', income: 3000 })],
      '2026-11-05',
      '2026-11-05',
    );
    expect(aggregate.days).toBe(1);
    expect(aggregate.income).toBe(3000);
    expect(aggregate.grossPerHour).toBe(500);
  });

  it('пустой период не делит на ноль', () => {
    const aggregate = aggregateWork([], '2026-11-01', '2026-11-30');
    expect(aggregate.grossPerHour).toBe(0);
    expect(aggregate.netPerHour).toBe(0);
    expect(aggregate.avgIncomePerDay).toBe(0);
    expect(aggregate.bestDay).toBeNull();
  });
});
