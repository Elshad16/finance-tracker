import { daysInMonth } from '../src/lib/date';
import { applyRecurring } from '../src/lib/recurring';
import type { RecurringRule } from '../src/types';

/**
 * Правило «аренда»: 5-го числа, счёт «main», уже применено за октябрь 2026.
 * Если тесту нужно другое состояние — поля переопределяются в overrides.
 */
const makeRule = (overrides: Partial<RecurringRule> = {}): RecurringRule => ({
  id: 'r1',
  type: 'expense',
  amount: 50000,
  currency: 'KZT',
  rate: 1,
  categoryId: 'exp_food',
  note: 'аренда',
  dayOfMonth: 5,
  enabled: true,
  lastAppliedMonth: '2026-10',
  createdMonth: '2024-01',
  accountId: 'main',
  ...overrides,
});

describe('догон пропущенных месяцев', () => {
  it('создаёт операции за один пропущенный месяц', () => {
    const result = applyRecurring([makeRule()], '2026-11-10');

    expect(result.created.map((tx) => tx.date)).toEqual(['2026-11-05']);
    expect(result.rules[0].lastAppliedMonth).toBe('2026-11');
  });

  it('создаёт операции за три пропущенных месяца', () => {
    const result = applyRecurring(
      [makeRule({ lastAppliedMonth: '2026-08', createdMonth: '2026-08' })],
      '2026-11-10',
    );

    expect(result.created.map((tx) => tx.date)).toEqual([
      '2026-09-05',
      '2026-10-05',
      '2026-11-05',
    ]);
    expect(result.rules[0].lastAppliedMonth).toBe('2026-11');
  });

  it('догоняет 14 пропущенных месяцев', () => {
    const result = applyRecurring(
      [makeRule({ lastAppliedMonth: '2025-09', createdMonth: '2025-09' })],
      '2026-11-10',
    );

    expect(result.created).toHaveLength(14);
    expect(result.created[0].date).toBe('2025-10-05');
    expect(result.created[13].date).toBe('2026-11-05');
    expect(result.rules[0].lastAppliedMonth).toBe('2026-11');
  });

  it('переходит через смену года', () => {
    const result = applyRecurring(
      [makeRule({ lastAppliedMonth: '2025-12', createdMonth: '2025-12' })],
      '2026-01-10',
    );

    expect(result.created.map((tx) => tx.date)).toEqual(['2026-01-05']);
    expect(result.rules[0].lastAppliedMonth).toBe('2026-01');
  });

  it('переходит через смену года при нескольких пропусках', () => {
    const result = applyRecurring(
      [makeRule({ lastAppliedMonth: '2025-11', createdMonth: '2025-11' })],
      '2026-02-10',
    );

    expect(result.created.map((tx) => tx.date)).toEqual([
      '2025-12-05',
      '2026-01-05',
      '2026-02-05',
    ]);
  });
});

describe('короткие месяцы', () => {
  it('февраль 2026 — 28 дней, февраль 2028 — 29 (високосный)', () => {
    expect(daysInMonth('2026-02')).toBe(28);
    expect(daysInMonth('2028-02')).toBe(29);
    expect(daysInMonth('2026-11')).toBe(30);
  });

  it('31-е число ужимается до 30-го в ноябре', () => {
    const result = applyRecurring([makeRule({ dayOfMonth: 31 })], '2026-11-30');

    expect(result.created.map((tx) => tx.date)).toEqual(['2026-11-30']);
  });

  it('31-е число ужимается до 28-го в феврале 2026', () => {
    const result = applyRecurring(
      [makeRule({ dayOfMonth: 31, lastAppliedMonth: '2026-01', createdMonth: '2026-01' })],
      '2026-02-28',
    );

    expect(result.created.map((tx) => tx.date)).toEqual(['2026-02-28']);
  });

  it('31-е число ужимается до 29-го в феврале 2028', () => {
    const result = applyRecurring(
      [makeRule({ dayOfMonth: 31, lastAppliedMonth: '2028-01', createdMonth: '2028-01' })],
      '2028-02-29',
    );

    expect(result.created.map((tx) => tx.date)).toEqual(['2028-02-29']);
  });

  it('не создаёт операцию, пока ужатый день не наступил', () => {
    const result = applyRecurring(
      [makeRule({ dayOfMonth: 31, lastAppliedMonth: '2026-01', createdMonth: '2026-01' })],
      '2026-02-27',
    );

    expect(result.created).toHaveLength(0);
    expect(result.rules[0].lastAppliedMonth).toBe('2026-01');
  });

  it('ужимает день в каждом месяце догона', () => {
    const result = applyRecurring([makeRule({ dayOfMonth: 31 })], '2027-02-28');

    expect(result.created.map((tx) => tx.date)).toEqual([
      '2026-11-30',
      '2026-12-31',
      '2027-01-31',
      '2027-02-28',
    ]);
  });
});

describe('идемпотентность', () => {
  it('повторный запуск не создаёт дублей', () => {
    const first = applyRecurring(
      [makeRule({ lastAppliedMonth: '2026-08', createdMonth: '2026-08' })],
      '2026-11-10',
    );
    expect(first.created).toHaveLength(3);

    const second = applyRecurring(first.rules, '2026-11-20');
    expect(second.created).toHaveLength(0);
    expect(second.rules[0].lastAppliedMonth).toBe('2026-11');
  });

  it('не создаёт будущую дату текущего месяца', () => {
    const result = applyRecurring([makeRule({ dayOfMonth: 15 })], '2026-11-03');

    expect(result.created).toHaveLength(0);
    expect(result.rules[0].lastAppliedMonth).toBe('2026-10');
  });
});

describe('правило создано в середине месяца', () => {
  it('создаёт операцию за месяц создания, если день уже прошёл', () => {
    const result = applyRecurring(
      [makeRule({ lastAppliedMonth: null, createdMonth: '2026-11' })],
      '2026-11-20',
    );

    expect(result.created.map((tx) => tx.date)).toEqual(['2026-11-05']);
    expect(result.rules[0].lastAppliedMonth).toBe('2026-11');
  });

  it('не создаёт операцию за текущий месяц, если день ещё не наступил', () => {
    const result = applyRecurring(
      [makeRule({ lastAppliedMonth: null, createdMonth: '2026-11', dayOfMonth: 25 })],
      '2026-11-20',
    );

    expect(result.created).toHaveLength(0);
    expect(result.rules[0].lastAppliedMonth).toBeNull();
  });

  it('не создаёт операции раньше месяца создания правила', () => {
    const result = applyRecurring(
      [makeRule({ lastAppliedMonth: null, createdMonth: '2026-09' })],
      '2026-11-10',
    );

    expect(result.created.map((tx) => tx.date)).toEqual([
      '2026-09-05',
      '2026-10-05',
      '2026-11-05',
    ]);
  });

  it('догоняет прошлое, но ждёт дня в текущем месяце', () => {
    const result = applyRecurring(
      [makeRule({ lastAppliedMonth: null, createdMonth: '2026-10', dayOfMonth: 15 })],
      '2026-11-03',
    );

    expect(result.created.map((tx) => tx.date)).toEqual(['2026-10-15']);
    expect(result.rules[0].lastAppliedMonth).toBe('2026-10');

    const later = applyRecurring(result.rules, '2026-11-20');
    expect(later.created.map((tx) => tx.date)).toEqual(['2026-11-15']);
    expect(later.rules[0].lastAppliedMonth).toBe('2026-11');
  });
});

describe('защита от бесконечного догона', () => {
  it('без createdMonth и lastAppliedMonth создаёт не больше 36 операций', () => {
    const result = applyRecurring(
      [makeRule({ lastAppliedMonth: null, createdMonth: undefined })],
      '2026-11-10',
    );

    expect(result.created).toHaveLength(36);
    expect(result.created[0].date).toBe('2023-12-05');
    expect(result.created[35].date).toBe('2026-11-05');
    expect(new Set(result.created.map((tx) => tx.date.slice(0, 7))).size).toBe(36);
    expect(result.rules[0].lastAppliedMonth).toBe('2026-11');
  });

  it('даже для очень старого createdMonth не уходит дальше 36 месяцев', () => {
    const result = applyRecurring(
      [makeRule({ lastAppliedMonth: null, createdMonth: '2020-01' })],
      '2026-11-10',
    );

    expect(result.created).toHaveLength(36);
    expect(result.created[0].date).toBe('2023-12-05');
    // Не раньше чем 36 месяцев назад от ноября 2026 (ноябрь 2023).
    expect(result.created[0].date >= '2023-11-01').toBe(true);
  });

  it('выключенные правила не трогает', () => {
    const disabled = makeRule({ enabled: false, lastAppliedMonth: '2025-01' });
    const result = applyRecurring([disabled], '2026-11-10');

    expect(result.created).toHaveLength(0);
    expect(result.rules[0].lastAppliedMonth).toBe('2025-01');
  });
});

describe('созданные операции', () => {
  it('переносит поля правила и подставляет счёт main', () => {
    const now = 1730000000000;
    const result = applyRecurring(
      [makeRule({ accountId: undefined })],
      '2026-11-10',
      now,
    );

    expect(result.created).toHaveLength(1);
    const [tx] = result.created;
    expect(tx.id.length).toBeGreaterThan(0);
    expect(tx.type).toBe('expense');
    expect(tx.amount).toBe(50000);
    expect(tx.currency).toBe('KZT');
    expect(tx.rate).toBe(1);
    expect(tx.categoryId).toBe('exp_food');
    expect(tx.note).toBe('аренда');
    expect(tx.accountId).toBe('main');
    expect(tx.createdAt).toBe(now);
    expect(tx.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(tx.date).not.toBe('2026-11-10');
  });

  it('берёт счёт из правила, если он задан', () => {
    const result = applyRecurring([makeRule({ accountId: 'savings' })], '2026-11-10');

    expect(result.created[0].accountId).toBe('savings');
  });

  it('выдаёт уникальные id и даты в формате YYYY-MM-DD', () => {
    const result = applyRecurring(
      [makeRule({ lastAppliedMonth: '2025-09', createdMonth: '2025-09' })],
      '2026-11-10',
    );

    expect(result.created).toHaveLength(14);
    const ids = result.created.map((tx) => tx.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const tx of result.created) {
      expect(tx.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(tx.date).not.toBe('2026-11-10');
    }
  });

  it('сортирует операции по дате возрастанию', () => {
    const lateRule = makeRule({ id: 'r-late', dayOfMonth: 20, lastAppliedMonth: '2026-09' });
    const earlyRule = makeRule({ id: 'r-early', dayOfMonth: 5, lastAppliedMonth: '2026-09' });
    const result = applyRecurring([lateRule, earlyRule], '2026-11-25');

    expect(result.created.map((tx) => tx.date)).toEqual([
      '2026-10-05',
      '2026-10-20',
      '2026-11-05',
      '2026-11-20',
    ]);
    expect(result.rules.map((rule) => rule.lastAppliedMonth)).toEqual([
      '2026-11',
      '2026-11',
    ]);
  });
});
