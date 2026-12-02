import { buildMonthGrid } from '../src/lib/calendarGrid';
import type { Transaction } from '../src/types';

const tx = (overrides: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(36).slice(2),
  type: 'expense',
  amount: 100,
  currency: 'KZT',
  rate: 1,
  categoryId: 'c',
  accountId: 'main',
  date: '2026-11-05',
  note: '',
  createdAt: 1,
  ...overrides,
});

describe('календарь расходов: сетка месяца', () => {
  it('февраль 2026 — 28 дней, первая строка сдвинута (1 февраля — воскресенье)', () => {
    const grid = buildMonthGrid('2026-02', [], '2026-02-10');
    const cells = grid.weeks.flat();
    expect(cells.filter((c) => c.iso).length).toBe(28);
    expect(grid.weeks[0].filter((c) => !c.iso).length).toBe(6);
    expect(grid.weeks[0][6].iso).toBe('2026-02-01');
    expect(cells.every((c) => !c.isToday || c.iso === '2026-02-10')).toBe(true);
  });

  it('високосный февраль 2028 — 29 дней', () => {
    const grid = buildMonthGrid('2028-02', [], '2028-02-01');
    const cells = grid.weeks.flat();
    expect(cells.filter((c) => c.iso).length).toBe(29);
    expect(cells.some((c) => c.iso === '2028-02-29')).toBe(true);
  });

  it('суммы по дням, интенсивность, топ-день, средние', () => {
    const grid = buildMonthGrid(
      '2026-11',
      [
        tx({ amount: 1000, date: '2026-11-05' }),
        tx({ amount: 100, currency: 'USD', rate: 500, date: '2026-11-06' }),
        tx({ amount: 9999, type: 'income', date: '2026-11-07' }),
      ],
      '2026-11-05',
    );
    expect(grid.totalExpense).toBe(51000);
    expect(grid.maxExpense).toBe(50000);
    expect(grid.topDay).toEqual({ iso: '2026-11-06', expense: 50000 });
    expect(grid.averagePerDay).toBe(25500);
    const first = grid.weeks.flat().find((c) => c.iso === '2026-11-05');
    expect(first?.intensity).toBeCloseTo(1000 / 50000, 6);
    expect(first?.isToday).toBe(true);
    expect(first?.count).toBe(1);
  });

  it('фильтр по счёту', () => {
    const txs = [
      tx({ amount: 1000, date: '2026-11-05', accountId: 'main' }),
      tx({ amount: 700, date: '2026-11-06', accountId: 'cash' }),
    ];
    expect(buildMonthGrid('2026-11', txs, '2026-11-01', 'main').totalExpense).toBe(1000);
    expect(buildMonthGrid('2026-11', txs, '2026-11-01', 'cash').totalExpense).toBe(700);
    expect(buildMonthGrid('2026-11', txs, '2026-11-01', 'all').totalExpense).toBe(1700);
  });

  it('пустой месяц: нули и кратность 7', () => {
    const grid = buildMonthGrid('2026-11', [], '2026-11-01');
    expect(grid.totalExpense).toBe(0);
    expect(grid.averagePerDay).toBe(0);
    expect(grid.topDay).toBeNull();
    expect(grid.maxExpense).toBe(0);
    expect(grid.weeks.flat().length % 7).toBe(0);
  });
});
