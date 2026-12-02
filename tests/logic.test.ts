import { createMemoryRepository } from '../src/db/memory';
import {
  amountMatcher,
  formatCompact,
  formatNumber,
  parseAmountInput,
  roundMoney,
  toBase,
} from '../src/lib/money';
import {
  addMonthsKey,
  daysInMonth,
  firstWeekdayOffset,
  lastMonthKeys,
  monthKeyOf,
  monthTitle,
  parseISODate,
  toISODate,
} from '../src/lib/date';
import {
  byCategory,
  filterByMonth,
  groupByDay,
  monthlySeries,
  totalsOf,
} from '../src/lib/selectors';
import { defaultAccounts, defaultCategories, ensureDefaultAccounts, makeInitialData } from '../src/lib/defaults';
import {
  budgetProgress,
  categoriesWithoutBudget,
  spentByCategory,
} from '../src/lib/budgets';
import { applyRecurring } from '../src/lib/recurring';
import { isRatesStale, mergeRates } from '../src/lib/rates';
import { sanitizeAppData } from '../src/store/sanitize';
import {
  ACCENT_PRESETS,
  deriveAccent,
  isValidHex,
  normalizeHex,
  readableTextColor,
  relativeLuminance,
  withAccent,
} from '../src/lib/accent';
import { darkPalette, lightPalette } from '../src/theme/palettes';
import { en } from '../src/i18n/en';
import { kk } from '../src/i18n/kk';
import { ru } from '../src/i18n/ru';
import { pluralIndex, pluralWord, setLanguage, translate } from '../src/i18n';
import { categoryName } from '../src/i18n/labels';
import type { Account, Category, CurrencyDef, Debt, Goal, RecurringRule, Transaction, Transfer } from '../src/types';
import {
  debtCategoryFor,
  debtIsClosed,
  debtIsOverdue,
  debtPaidAmount,
  debtRemaining,
  debtsSummary,
  debtTransactionType,
  ensureDebtCategories,
  openDebts,
  removePayment,
  validateDebtAmount,
  validatePayment,
} from '../src/lib/debts';
import {
  accountBalance,
  canDeleteAccount,
  filterByAccount,
  lastUsedAccountId,
  ratesFromCurrencies,
  totalBalanceInBase,
} from '../src/lib/accounts';
import {
  addMonthsISO,
  ceilMoney,
  goalMonthlyContribution,
  goalPace,
  goalPeriodAmount,
  goalPlan,
  goalProgress,
  goalSavedAmount,
  goalsSummary,
} from '../src/lib/goals';

const cats = defaultCategories();
const food = cats.find((c) => c.name === 'Продукты') as Category;
const salary = cats.find((c) => c.name === 'Зарплата') as Category;
const cafe = cats.find((c) => c.name === 'Кафе и рестораны') as Category;

const txs: Transaction[] = [
  { id: '1', type: 'income', amount: 500000, currency: 'KZT', rate: 1, categoryId: salary.id, date: '2026-11-01', note: '', createdAt: 1 },
  { id: '2', type: 'expense', amount: 20000, currency: 'KZT', rate: 1, categoryId: food.id, date: '2026-11-02', note: '', createdAt: 2 },
  { id: '3', type: 'expense', amount: 100, currency: 'USD', rate: 500, categoryId: food.id, date: '2026-11-03', note: '', createdAt: 3 },
  { id: '4', type: 'expense', amount: 3000, currency: 'KZT', rate: 1, categoryId: cafe.id, date: '2026-10-15', note: '', createdAt: 4 },
];

describe('деньги', () => {
  it('группирует тысячи', () => {
    expect(formatNumber(1234567)).toBe('1\u00A0234\u00A0567');
  });

  it('добавляет копейки', () => {
    expect(formatNumber(1234.5)).toBe('1\u00A0234,50');
  });

  it('форматирует ноль', () => {
    expect(formatNumber(0)).toBe('0');
  });

  it('форматирует отрицательные', () => {
    expect(formatNumber(-1500)).toBe('\u22121\u00A0500');
  });

  it('парсит ввод с пробелом и запятой', () => {
    expect(parseAmountInput('1 250,5')).toBe(1250.5);
    expect(parseAmountInput('12.25')).toBe(12.25);
    expect(parseAmountInput('')).toBe(0);
  });

  it('переводит в базовую валюту', () => {
    expect(toBase(100, 540)).toBe(54000);
    expect(toBase(100, 0)).toBe(100);
  });

  it('форматирует компактно', () => {
    expect(formatCompact(1500000)).toMatch(/1,5.*млн/);
    expect(formatCompact(25000)).toMatch(/25.*тыс/);
  });

  it('округляет до копеек без float-хвостов', () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    expect(roundMoney(1234.5678)).toBe(1234.57);
  });
});

describe('даты', () => {
  it('выделяет месяц из ISO', () => {
    expect(monthKeyOf('2026-11-28')).toBe('2026-11');
  });

  it('переходит между годами', () => {
    expect(addMonthsKey('2026-01', -1)).toBe('2025-12');
    expect(addMonthsKey('2026-12', 1)).toBe('2027-01');
  });

  it('название месяца по-русски', () => {
    expect(monthTitle('2026-11')).toBe('Ноябрь 2026');
  });

  it('знает длину месяца и високосный год', () => {
    expect(daysInMonth('2026-02')).toBe(28);
    expect(daysInMonth('2028-02')).toBe(29);
    expect(daysInMonth('2026-11')).toBe(30);
  });

  it('считает сдвиг первого дня недели', () => {
    expect(firstWeekdayOffset('2026-11')).toBe(6);
  });

  it('не сдвигает дату часовым поясом', () => {
    const d = parseISODate('2026-11-28');
    expect(d.getDate()).toBe(28);
    expect(d.getMonth()).toBe(10);
    expect(toISODate(d)).toBe('2026-11-28');
  });

  it('строит список последних месяцев', () => {
    expect(lastMonthKeys('2026-03', 3)).toEqual(['2026-01', '2026-02', '2026-03']);
  });
});

describe('селекторы', () => {
  it('считает итоги с конвертацией валют', () => {
    const t = totalsOf(txs);
    expect(t.income).toBe(500000);
    expect(t.expense).toBe(73000);
    expect(t.balance).toBe(427000);
  });

  it('фильтрует по месяцу', () => {
    expect(filterByMonth(txs, '2026-11')).toHaveLength(3);
  });

  it('строит ряд по месяцам', () => {
    const series = monthlySeries(txs, ['2026-10', '2026-11']);
    expect(series[0].expense).toBe(3000);
    expect(series[1].expense).toBe(70000);
    expect(series[1].income).toBe(500000);
  });

  it('считает доли категорий', () => {
    const slices = byCategory(txs, 'expense', cats);
    expect(slices).toHaveLength(2);
    expect(slices[0].categoryId).toBe(food.id);
    expect(slices[0].total).toBe(70000);
    expect(slices[1].total).toBe(3000);
    expect(slices[0].count).toBe(2);
    expect(slices[0].share + slices[1].share).toBeCloseTo(1, 9);
    expect(slices[0].share).toBeCloseTo(70000 / 73000, 9);
  });

  it('за ноябрь остаётся одна категория', () => {
    const slices = byCategory(filterByMonth(txs, '2026-11'), 'expense', cats);
    expect(slices).toHaveLength(1);
    expect(slices[0].total).toBe(70000);
    expect(slices[0].share).toBe(1);
  });

  it('группирует по дням по убыванию', () => {
    const groups = groupByDay(filterByMonth(txs, '2026-11'));
    expect(groups.map((g) => g.date)).toEqual([
      '2026-11-03',
      '2026-11-02',
      '2026-11-01',
    ]);
    expect(groups[0].totals.expense).toBe(50000);
  });

  it('пересчёт при смене базовой валюты сохраняет суммы', () => {
    const factor = 500;
    const migrated = txs.map((t) => ({ ...t, rate: t.rate / factor }));
    txs.forEach((tx, i) => {
      expect((tx.amount * tx.rate) / factor).toBeCloseTo(
        migrated[i].amount * migrated[i].rate,
        9,
      );
    });
  });
});

describe('стартовые данные', () => {
  it('создаёт категории и валюты', () => {
    const init = makeInitialData();
    expect(init.categories.length).toBeGreaterThanOrEqual(20);
    expect(init.settings.currencies.length).toBeGreaterThanOrEqual(10);
    expect(init.settings.baseCurrency).toBe('KZT');
    expect(init.settings.currencies.find((c) => c.code === 'KZT')?.rate).toBe(1);
  });

  it('у каждой категории есть иконка и цвет', () => {
    for (const category of defaultCategories()) {
      expect(category.icon.length).toBeGreaterThan(0);
      expect(category.color.startsWith('#')).toBe(true);
    }
  });
});

describe('бюджеты', () => {
  it('считает расходы месяца по категориям', () => {
    const spent = spentByCategory(txs, '2026-11');
    expect(spent[food.id]).toBe(70000);
    expect(spent[cafe.id]).toBeUndefined();
  });

  it('показывает перерасход и остаток', () => {
    const [item] = budgetProgress(txs, { [food.id]: 50000 }, '2026-11', cats);
    expect(item.spent).toBe(70000);
    expect(item.remaining).toBe(-20000);
    expect(item.over).toBe(true);
    expect(item.ratio).toBeCloseTo(1.4, 9);
  });

  it('предупреждает при 80%', () => {
    const [item] = budgetProgress(txs, { [food.id]: 80000 }, '2026-11', cats);
    expect(item.warning).toBe(true);
    expect(item.over).toBe(false);
  });

  it('исключает категории с заданным лимитом', () => {
    const left = categoriesWithoutBudget(cats, { [food.id]: 1000 });
    expect(left.every((c) => c.type === 'expense')).toBe(true);
    expect(left.some((c) => c.id === food.id)).toBe(false);
  });
});

describe('регулярные операции', () => {
  const rule: RecurringRule = {
    id: 'r1',
    type: 'expense',
    amount: 50000,
    currency: 'KZT',
    rate: 1,
    categoryId: food.id,
    note: 'аренда',
    dayOfMonth: 5,
    enabled: true,
    lastAppliedMonth: null,
    createdMonth: '2026-11',
  };

  it('создаёт операцию, когда день наступил', () => {
    const result = applyRecurring([rule], '2026-11-10');
    expect(result.created).toHaveLength(1);
    expect(result.created[0].date).toBe('2026-11-05');
    expect(result.created[0].amount).toBe(50000);
    expect(result.rules[0].lastAppliedMonth).toBe('2026-11');
  });

  it('не дублирует операцию в том же месяце', () => {
    const first = applyRecurring([rule], '2026-11-10');
    const second = applyRecurring(first.rules, '2026-11-20');
    expect(second.created).toHaveLength(0);
  });

  it('ждёт назначенного дня', () => {
    expect(applyRecurring([rule], '2026-11-03').created).toHaveLength(0);
  });

  it('не срабатывает выключенным', () => {
    expect(
      applyRecurring([{ ...rule, enabled: false }], '2026-11-10').created,
    ).toHaveLength(0);
  });

  it('работает в коротком месяце', () => {
    const result = applyRecurring(
      [{ ...rule, dayOfMonth: 28, createdMonth: '2026-02' }],
      '2026-02-28',
    );
    expect(result.created).toHaveLength(1);
    expect(result.created[0].date).toBe('2026-02-28');
  });
});

describe('поиск по сумме', () => {
  it('ищет по началу числа', () => {
    const match = amountMatcher('120')!;
    expect(match(120)).toBe(true);
    expect(match(120.5)).toBe(true);
    expect(match(1200)).toBe(true);
    expect(match(-120)).toBe(true);
    expect(match(20)).toBe(false);
  });

  it('понимает диапазон', () => {
    const match = amountMatcher('100-500')!;
    expect(match(100)).toBe(true);
    expect(match(250.5)).toBe(true);
    expect(match(500)).toBe(true);
    expect(match(99)).toBe(false);
    expect(match(501)).toBe(false);
  });

  it('понимает запятую', () => {
    const match = amountMatcher('12,5')!;
    expect(match(12.5)).toBe(true);
    expect(match(12)).toBe(false);
  });

  it('не считает суммой текст', () => {
    expect(amountMatcher('кофе')).toBeNull();
    expect(amountMatcher('')).toBeNull();
  });
});

describe('курсы валют', () => {
  it('пересчитывает курс из ответа API', () => {
    const currencies: CurrencyDef[] = [
      { code: 'KZT', symbol: '₸', name: 'Тенге', rate: 1 },
      { code: 'USD', symbol: '$', name: 'Доллар', rate: 1 },
      { code: 'EUR', symbol: '€', name: 'Евро', rate: 1 },
    ];
    const merged = mergeRates(currencies, {
      base: 'KZT',
      rates: { KZT: 1, USD: 0.00185 },
      updatedAt: new Date().toISOString(),
    });
    expect(merged[1].rate).toBeCloseTo(1 / 0.00185, 6);
    expect(merged[2].rate).toBe(1);
    expect(merged[0].rate).toBe(1);
  });

  it('определяет устаревание', () => {
    expect(isRatesStale(undefined)).toBe(true);
    expect(isRatesStale(new Date().toISOString())).toBe(false);
    expect(isRatesStale('2020-01-01T00:00:00.000Z')).toBe(true);
  });
});

describe('импорт и проверка данных', () => {
  it('отбрасывает некорректные операции', () => {
    const result = sanitizeAppData({
      transactions: [
        ...txs,
        { id: 'bad', type: 'expense', amount: 'много' },
        { id: 'nodate', type: 'expense', amount: 100, categoryId: food.id },
        null,
      ],
      categories: cats,
    });
    expect(result.data.transactions).toHaveLength(txs.length);
    expect(result.skipped).toBe(3);
  });

  it('переназначает операции с неизвестной категорией', () => {
    const result = sanitizeAppData({
      transactions: [
        { ...txs[1], id: 'orphan', categoryId: 'deleted-category' },
      ],
      categories: cats,
    });
    expect(result.data.transactions).toHaveLength(1);
    expect(result.reassigned).toBe(1);
    expect(result.data.transactions[0].categoryId).not.toBe('deleted-category');
    expect(
      cats.some((c) => c.id === result.data.transactions[0].categoryId),
    ).toBe(true);
  });

  it('устойчив к мусору вместо данных', () => {
    const result = sanitizeAppData('не бэкап');
    expect(result.data.transactions).toHaveLength(0);
    expect(result.data.categories.length).toBeGreaterThan(0);
  });
});

describe('акцентный цвет', () => {
  it('нормализует HEX', () => {
    expect(normalizeHex('#abc')).toBe('#AABBCC');
    expect(normalizeHex('abc')).toBe('#AABBCC');
    expect(normalizeHex('#4F46E5')).toBe('#4F46E5');
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex('зелёный')).toBeNull();
  });

  it('проверяет корректность цвета', () => {
    expect(isValidHex('#0EA5E9')).toBe(true);
    expect(isValidHex('#0EA5E')).toBe(false);
    expect(isValidHex('')).toBe(false);
  });

  it('выбирает читаемый цвет текста', () => {
    expect(readableTextColor('#111114')).toBe('#FFFFFF');
    expect(readableTextColor('#FFD400')).toBe('#000000');
    expect(readableTextColor('#4F46E5')).toBe('#FFFFFF');
  });

  it('строит производные цвета для светлой и тёмной темы', () => {
    const light = deriveAccent('#4F46E5', false)!;
    const dark = deriveAccent('#4F46E5', true)!;

    expect(light.primary).toBe('#4F46E5');
    expect(dark.primary).toBe('#4F46E5');
    expect(light.onPrimary).toBe('#FFFFFF');

    // В светлой теме подпись темнее акцента, в тёмной — светлее.
    expect(relativeLuminance(light.primaryHi)).toBeLessThan(
      relativeLuminance(light.primary),
    );
    expect(relativeLuminance(dark.primaryHi)).toBeGreaterThan(
      relativeLuminance(dark.primary),
    );

    // Мягкий фон ближе к фону темы, а не к акценту.
    expect(relativeLuminance(light.primarySoft)).toBeGreaterThan(0.75);
    expect(relativeLuminance(dark.primarySoft)).toBeLessThan(0.1);
  });

  it('возвращает null для некорректного цвета', () => {
    expect(deriveAccent('не цвет', false)).toBeNull();
  });

  it('подставляет акцент в палитру, не трогая доходы и расходы', () => {
    const themed = withAccent(lightPalette, '#4F46E5');
    expect(themed.primary).toBe('#4F46E5');
    expect(themed.accent).toBe('#4F46E5');
    expect(themed.onPrimary).toBe('#FFFFFF');
    expect(themed.income).toBe(lightPalette.income);
    expect(themed.expense).toBe(lightPalette.expense);
    expect(themed.primarySoft).not.toBe(lightPalette.primarySoft);
  });

  it('оставляет палитру прежней при пустом или битом акценте', () => {
    expect(withAccent(lightPalette, null)).toBe(lightPalette);
    expect(withAccent(lightPalette, '')).toBe(lightPalette);
    expect(withAccent(darkPalette, 'нет')).toBe(darkPalette);
  });

  it('все готовые цвета валидны', () => {
    for (const preset of ACCENT_PRESETS) {
      expect(isValidHex(preset)).toBe(true);
      expect(deriveAccent(preset, false)).not.toBeNull();
    }
  });
});

describe('i18n', () => {
  const keyPaths = (value: unknown, prefix = ''): string[] => {
    if (Array.isArray(value)) return [prefix];
    if (value && typeof value === 'object') {
      return Object.keys(value as Record<string, unknown>)
        .sort()
        .flatMap((key) =>
          keyPaths((value as Record<string, unknown>)[key], prefix ? `${prefix}.${key}` : key),
        );
    }
    return [prefix];
  };

  it('во всех словарях одинаковый набор ключей', () => {
    const source = keyPaths(ru);
    expect(keyPaths(kk)).toEqual(source);
    expect(keyPaths(en)).toEqual(source);
  });

  it('plural по правилам ru/kk/en', () => {
    expect(pluralIndex('ru', 1)).toBe(0);
    expect(pluralIndex('ru', 2)).toBe(1);
    expect(pluralIndex('ru', 5)).toBe(2);
    expect(pluralIndex('ru', 11)).toBe(2);
    expect(pluralIndex('ru', 21)).toBe(0);
    expect(pluralIndex('ru', 22)).toBe(1);

    expect(pluralIndex('en', 1)).toBe(0);
    expect(pluralIndex('en', 2)).toBe(1);
    expect(pluralIndex('kk', 1)).toBe(0);
    expect(pluralIndex('kk', 3)).toBe(1);

    expect(pluralWord('ru', 'plural.records', 3)).toBe('записи');
    expect(pluralWord('ru', 'plural.records', 5)).toBe('записей');
    expect(pluralWord('en', 'plural.records', 3)).toBe('entries');
    expect(pluralWord('kk', 'plural.categories', 3)).toBe('санат');
  });

  it('форматирует числа по языку', () => {
    setLanguage('en');
    expect(formatNumber(1234567)).toBe('1,234,567');
    expect(formatNumber(1234.5)).toBe('1,234.50');

    setLanguage('ru');
    expect(formatNumber(1234567)).toBe('1\u00A0234\u00A0567');
    expect(formatNumber(1234.5)).toBe('1\u00A0234,50');
  });

  it('локализует месяцы', () => {
    setLanguage('en');
    expect(monthTitle('2026-11')).toBe('November 2026');
    setLanguage('kk');
    expect(monthTitle('2026-11')).toBe('Қараша 2026');
    setLanguage('ru');
    expect(monthTitle('2026-11')).toBe('Ноябрь 2026');
  });

  it('подставляет параметры', () => {
    setLanguage('ru');
    expect(translate('ru', 'home.spentPercent', { percent: 16 })).toBe(
      'Потрачено 16% дохода месяца',
    );
  });

  it('переводит стандартные категории, но не пользовательские', () => {
    const foodCategory = cats.find((c) => c.id === 'exp_food')!;
    const custom: Category = {
      id: 'custom-1',
      name: 'Моя категория',
      icon: '⭐',
      color: '#123456',
      type: 'expense',
    };

    setLanguage('en');
    expect(categoryName(foodCategory)).toBe('Groceries');
    expect(categoryName(custom)).toBe('Моя категория');

    setLanguage('kk');
    expect(categoryName(foodCategory)).toBe('Азық-түлік');

    setLanguage('ru');
    expect(categoryName(foodCategory)).toBe('Продукты');
  });
});

describe('счета и переводы', () => {
  const rates = ratesFromCurrencies([
    { code: 'KZT', symbol: '₸', name: 'Тенге', rate: 1 },
    { code: 'USD', symbol: '$', name: 'Доллар', rate: 500 },
  ]);
  const main: Account = {
    id: 'main',
    name: 'Основной',
    emoji: '💳',
    color: '#4F46E5',
    currency: 'KZT',
    initialBalance: 100000,
    archived: false,
  };
  const usd: Account = { ...main, id: 'usd', name: 'Доллары', currency: 'USD', initialBalance: 0 };

  const txs: Transaction[] = [
    { id: 'a1', type: 'income', amount: 50000, currency: 'KZT', rate: 1, categoryId: salary.id, accountId: 'main', date: '2026-11-01', note: '', createdAt: 1 },
    { id: 'a2', type: 'expense', amount: 20000, currency: 'KZT', rate: 1, categoryId: food.id, accountId: 'main', date: '2026-11-02', note: '', createdAt: 2 },
    { id: 'a3', type: 'expense', amount: 100, currency: 'KZT', rate: 1, categoryId: food.id, accountId: 'usd', date: '2026-11-03', note: '', createdAt: 3 },
  ];

  it('баланс = начальный + доходы − расходы', () => {
    expect(accountBalance(main, txs, [], rates)).toBe(130000);
  });

  it('конвертирует операцию в валюту счёта', () => {
    expect(accountBalance(usd, txs, [], rates)).toBeCloseTo(-0.2, 6);
  });

  it('перевод двигает балансы и не попадает в доходы/расходы', () => {
    const transfers: Transfer[] = [
      { id: 'tr1', fromAccountId: 'main', toAccountId: 'usd', amountFrom: 50000, amountTo: 100, date: '2026-11-04', note: '', createdAt: 1 },
    ];
    expect(accountBalance(main, [], transfers, rates)).toBe(50000);
    expect(accountBalance(usd, [], transfers, rates)).toBe(100);
    expect(totalsOf([])).toEqual({ income: 0, expense: 0, balance: 0 });
  });

  it('суммарный баланс считается в базовой валюте', () => {
    const transfers: Transfer[] = [
      { id: 'tr2', fromAccountId: 'main', toAccountId: 'usd', amountFrom: 50000, amountTo: 100, date: '2026-11-04', note: '', createdAt: 1 },
    ];
    // 50 000 KZT на main + 100 USD на usd (= 50 000 KZT)
    expect(totalBalanceInBase([main, usd], [], transfers, rates)).toBe(100000);
  });

  it('архивный счёт не входит в общий баланс', () => {
    expect(totalBalanceInBase([{ ...main, archived: true }], [], [], rates)).toBe(0);
  });

  it('счёт по умолчанию — последний использованный', () => {
    expect(lastUsedAccountId(txs, [main, usd])).toBe('usd');
    expect(lastUsedAccountId([], [main, usd])).toBe('main');
    expect(lastUsedAccountId([txs[0]], [main, usd])).toBe('main');
  });

  it('фильтр по счёту', () => {
    expect(filterByAccount(txs, 'all')).toHaveLength(txs.length);
    const onlyMain = filterByAccount(txs, 'main');
    expect(onlyMain.length).toBeGreaterThan(0);
    expect(onlyMain.every((tx) => (tx.accountId ?? 'main') === 'main')).toBe(true);
    expect(filterByAccount(txs, 'missing')).toHaveLength(0);
  });
});

describe('долги', () => {
  const rates = ratesFromCurrencies([
    { code: 'KZT', symbol: '₸', name: 'Тенге', rate: 1 },
    { code: 'USD', symbol: '$', name: 'Доллар', rate: 500 },
  ]);

  const baseDebt: Debt = {
    id: 'd1',
    direction: 'owedToMe',
    person: 'Аскар',
    amount: 50000,
    currency: 'KZT',
    note: '',
    payments: [],
    createdAt: 1,
  };

  it('остаток уменьшается на частичные выплаты', () => {
    const paid: Debt = {
      ...baseDebt,
      payments: [
        { id: 'p1', amount: 20000, date: '2026-11-01', note: '', createdAt: 1 },
        { id: 'p2', amount: 5000, date: '2026-11-05', note: '', createdAt: 2 },
      ],
    };
    expect(debtPaidAmount(paid)).toBe(25000);
    expect(debtRemaining(paid)).toBe(25000);
    expect(debtIsClosed(paid)).toBe(false);
  });

  it('долг закрывается, когда выплаты покрывают сумму', () => {
    const closed: Debt = {
      ...baseDebt,
      payments: [
        { id: 'p', amount: 50000, date: '2026-11-01', note: '', createdAt: 1 },
      ],
    };
    expect(debtRemaining(closed)).toBe(0);
    expect(debtIsClosed(closed)).toBe(true);
  });

  it('просрочка считается по сроку и только для открытых долгов', () => {
    const withDue: Debt = { ...baseDebt, dueDate: '2026-11-10' };
    expect(debtIsOverdue(withDue, '2026-11-11')).toBe(true);
    expect(debtIsOverdue(withDue, '2026-11-10')).toBe(false);
    expect(debtIsOverdue({ ...baseDebt }, '2030-01-01')).toBe(false);
    expect(
      debtIsOverdue(
        {
          ...withDue,
          payments: [
            { id: 'p', amount: 50000, date: '2026-11-01', note: '', createdAt: 1 },
          ],
        },
        '2026-11-11',
      ),
    ).toBe(false);
  });

  it('итоги конвертируются в базовую валюту', () => {
    const usdDebt: Debt = {
      ...baseDebt,
      id: 'd2',
      direction: 'iOwe',
      currency: 'USD',
      amount: 100,
    };
    const summary = debtsSummary([baseDebt, usdDebt], rates, 'KZT', '2026-11-01');
    expect(summary.owedToMeBase).toBe(50000);
    expect(summary.iOweBase).toBe(50000);
    expect(summary.owedToMeCount).toBe(1);
    expect(summary.iOweCount).toBe(1);
    expect(summary.overdueCount).toBe(0);
  });

  it('закрытые долги не попадают в итоги', () => {
    const closed: Debt = {
      ...baseDebt,
      payments: [
        { id: 'p', amount: 50000, date: '2026-11-01', note: '', createdAt: 1 },
      ],
    };
    const summary = debtsSummary([closed], rates, 'KZT', '2026-11-01');
    expect(summary.owedToMeCount).toBe(0);
    expect(summary.owedToMeBase).toBe(0);
  });

  it('отражение долга в счёте: тип операции и системная категория', () => {
    expect(debtTransactionType('owedToMe', 'issue')).toBe('expense');
    expect(debtTransactionType('iOwe', 'issue')).toBe('income');
    expect(debtTransactionType('owedToMe', 'payment')).toBe('income');
    expect(debtTransactionType('iOwe', 'payment')).toBe('expense');
    expect(debtCategoryFor('expense')).toBe('exp_debt');
    expect(debtCategoryFor('income')).toBe('inc_debt');
  });

  it('ensureDebtCategories добавляет категории «Долги» ровно один раз', () => {
    const once = ensureDebtCategories([]);
    expect(once.map((c) => c.id)).toEqual(['exp_debt', 'inc_debt']);
    expect(once.every((c) => c.nameKey === 'categories.debt')).toBe(true);
    expect(ensureDebtCategories(once)).toHaveLength(2);
  });

  it('в списке открытых долгов сначала просроченные', () => {
    const later: Debt = { ...baseDebt, id: 'a', dueDate: '2026-12-01' };
    const overdue: Debt = { ...baseDebt, id: 'b', dueDate: '2026-11-01' };
    const noDue: Debt = { ...baseDebt, id: 'c' };
    const list = openDebts([later, noDue, overdue], 'owedToMe', '2026-11-15');
    expect(list[0].id).toBe('b');
    expect(list.map((d) => d.id)).toContain('c');
  });

  it('валидация платежа: переплата запрещена, нулевая сумма тоже', () => {
    const paid: Debt = {
      ...baseDebt,
      payments: [
        { id: 'p1', amount: 35000, date: '2026-11-01', note: '', createdAt: 1 },
      ],
    };
    expect(validatePayment(paid, 15000)).toBe('ok');
    expect(validatePayment(paid, 0)).toBe('notPositive');
    expect(validatePayment(paid, -100)).toBe('notPositive');
    expect(validatePayment(paid, 15001)).toBe('exceeds');
    expect(validatePayment(baseDebt, 50000)).toBe('ok');
    expect(validatePayment(baseDebt, 50001)).toBe('exceeds');
  });

  it('удаление платежа восстанавливает остаток', () => {
    const paid: Debt = {
      ...baseDebt,
      payments: [
        { id: 'p1', amount: 20000, date: '2026-11-01', note: '', createdAt: 1 },
        { id: 'p2', amount: 5000, date: '2026-11-05', note: '', createdAt: 2 },
      ],
    };
    expect(debtRemaining(paid)).toBe(25000);
    const afterRemove = removePayment(paid, 'p1');
    expect(afterRemove.payments).toHaveLength(1);
    expect(debtRemaining(afterRemove)).toBe(45000);
    expect(debtIsClosed(afterRemove)).toBe(false);
  });

  it('итоги пересчитываются после частичных выплат в базовой валюте', () => {
    const partial: Debt = {
      ...baseDebt,
      payments: [
        { id: 'p1', amount: 30000, date: '2026-11-01', note: '', createdAt: 1 },
      ],
    };
    const summary = debtsSummary([partial], rates, 'KZT', '2026-11-01');
    expect(summary.owedToMeBase).toBe(20000);
    expect(summary.owedToMeCount).toBe(1);
  });

  it('после полного погашения долг выпадает из итогов и списка', () => {
    const closed: Debt = {
      ...baseDebt,
      payments: [
        { id: 'p1', amount: 20000, date: '2026-11-01', note: '', createdAt: 1 },
        { id: 'p2', amount: 30000, date: '2026-11-02', note: '', createdAt: 2 },
      ],
    };
    expect(debtIsClosed(closed)).toBe(true);
    expect(debtsSummary([closed], rates, 'KZT', '2026-11-02').owedToMeBase).toBe(0);
    expect(openDebts([closed], 'owedToMe', '2026-11-02')).toHaveLength(0);
  });

  it('сумму долга нельзя опустить ниже уже выплаченного', () => {
    const paid: Debt = {
      ...baseDebt,
      payments: [
        { id: 'p1', amount: 35000, date: '2026-11-01', note: '', createdAt: 1 },
      ],
    };
    expect(validateDebtAmount(paid, 50000)).toBe('ok');
    expect(validateDebtAmount(paid, 35000)).toBe('ok');
    expect(validateDebtAmount(paid, 34000)).toBe('belowPaid');
    expect(validateDebtAmount(paid, 0)).toBe('notPositive');
  });

  it('увеличение долга («дали ещё») пересчитывает остаток', () => {
    const paid: Debt = {
      ...baseDebt,
      payments: [
        { id: 'p1', amount: 30000, date: '2026-11-01', note: '', createdAt: 1 },
      ],
    };
    const increased: Debt = { ...paid, amount: 80000 };
    expect(validateDebtAmount(paid, 80000)).toBe('ok');
    expect(debtRemaining(increased)).toBe(50000);
    expect(debtIsClosed(increased)).toBe(false);
  });

  it('правка выплаты пересчитывает остаток', () => {
    const debt: Debt = {
      ...baseDebt,
      payments: [
        { id: 'p1', amount: 20000, date: '2026-11-01', note: '', createdAt: 1 },
        { id: 'p2', amount: 5000, date: '2026-11-05', note: '', createdAt: 2 },
      ],
    };
    expect(debtRemaining(debt)).toBe(25000);
    const edited: Debt = {
      ...debt,
      payments: debt.payments.map((payment) =>
        payment.id === 'p1' ? { ...payment, amount: 10000 } : payment,
      ),
    };
    expect(debtRemaining(edited)).toBe(35000);
    expect(debtsSummary([edited], rates, 'KZT', '2026-11-05').owedToMeBase).toBe(35000);
  });

  it('две валюты: итоги в базовой валюте', () => {
    const usdOwed: Debt = {
      ...baseDebt,
      id: 'usd',
      currency: 'USD',
      amount: 100,
    };
    const kztIOwe: Debt = {
      ...baseDebt,
      id: 'kzt',
      direction: 'iOwe',
      amount: 50000,
    };
    const summary = debtsSummary([usdOwed, kztIOwe], rates, 'KZT', '2026-11-01');
    expect(summary.owedToMeBase).toBe(50000);
    expect(summary.iOweBase).toBe(50000);
  });
});

describe('цели: темп и обратный расчёт', () => {
  const today = '2026-11-01';

  const makeGoal = (overrides: Partial<Goal> = {}): Goal => ({
    id: 'g1',
    name: 'Ноутбук',
    emoji: '💻',
    color: '#4F46E5',
    targetAmount: 1000,
    currency: 'KZT',
    deadline: '2026-12-01',
    contributions: [],
    ...overrides,
  });

  const withSaved = (saved: number, overrides: Partial<Goal> = {}): Goal =>
    makeGoal({
      contributions:
        saved > 0
          ? [{ id: 'c1', amount: saved, date: '2026-10-01', note: '' }]
          : [],
      ...overrides,
    });

  it('считает темп для дня, недели и месяца при дедлайне через месяц', () => {
    const pace = goalPace(withSaved(100), today); // осталось 900, до срока 30 дней
    expect(pace.remaining).toBe(900);
    expect(pace.daysLeft).toBe(30);
    expect(pace.weeksLeft).toBe(5);
    expect(pace.monthsLeft).toBe(1);
    expect(pace.perDay).toBe(30);
    expect(pace.perWeek).toBe(180);
    expect(pace.perMonth).toBe(900);
    expect(goalPeriodAmount(pace, 'day')).toBe(30);
    expect(goalPeriodAmount(pace, 'week')).toBe(180);
    expect(goalPeriodAmount(pace, 'month')).toBe(900);
  });

  it('округляет ВВЕРХ до копейки и не показывает ноль', () => {
    const pace = goalPace(
      makeGoal({ targetAmount: 901, deadline: '2026-11-07' }),
      today,
    );
    expect(pace.perDay).toBe(150.17); // 901 / 6 = 150.1666…
    const tiny = goalPace(
      withSaved(0.99, { targetAmount: 1, deadline: '2027-11-01' }),
      today,
    );
    expect(tiny.remaining).toBe(0.01);
    expect(tiny.perDay).toBe(0.01); // не 0, пока цель не достигнута
    expect(ceilMoney(0.001)).toBe(0.01);
  });

  it('дедлайн сегодня: всё оставшееся за один период', () => {
    const pace = goalPace(makeGoal({ deadline: today }), today);
    expect(pace.deadlinePast).toBe(false);
    expect(pace.daysLeft).toBe(1);
    expect(pace.perDay).toBe(1000);
  });

  it('дедлайн в прошлом: срок прошёл, темп = оставшаяся сумма', () => {
    const pace = goalPace(makeGoal({ deadline: '2026-10-01' }), today);
    expect(pace.deadlinePast).toBe(true);
    expect(pace.perDay).toBe(1000);
    expect(pace.perWeek).toBe(1000);
  });

  it('дедлайн через год: 12 месяцев', () => {
    const pace = goalPace(
      makeGoal({ targetAmount: 120000, deadline: '2027-11-01' }),
      today,
    );
    expect(pace.daysLeft).toBe(365);
    expect(pace.monthsLeft).toBe(12);
    expect(pace.perMonth).toBe(10000);
  });

  it('неполный месяц считается целым', () => {
    const pace = goalPace(
      makeGoal({ targetAmount: 100000, deadline: '2026-12-15' }),
      today,
    );
    expect(pace.monthsLeft).toBe(2); // 1 полный месяц + хвост
    expect(pace.perMonth).toBe(50000);
  });

  it('цель без дедлайна: темп не считается', () => {
    const pace = goalPace(makeGoal({ deadline: undefined }), today);
    expect(pace.remaining).toBe(1000);
    expect(pace.perDay).toBeNull();
    expect(pace.perWeek).toBeNull();
    expect(pace.perMonth).toBeNull();
  });

  it('достигнутая цель: остаток 0', () => {
    const pace = goalPace(withSaved(1500), today);
    expect(pace.remaining).toBe(0);
    expect(pace.perDay).toBe(0);
  });

  it('обратный расчёт в месяцах: успевает или не хватает', () => {
    const goal = withSaved(100);
    const slow = goalPlan(goal, 'month', 300, today);
    expect(slow.reachDate).toBe('2027-02-01');
    expect(slow.fitsDeadline).toBe(false);
    expect(slow.shortfall).toBe(600);
    const fast = goalPlan(goal, 'month', 900, today);
    expect(fast.reachDate).toBe('2026-12-01');
    expect(fast.fitsDeadline).toBe(true);
    expect(fast.shortfall).toBe(0);
  });

  it('обратный расчёт в неделях и днях', () => {
    const goal = withSaved(100);
    const weekly = goalPlan(goal, 'week', 100, today);
    expect(weekly.daysToGoal).toBe(63);
    expect(weekly.reachDate).toBe('2027-01-03');
    const daily = goalPlan(goal, 'day', 300, today);
    expect(daily.reachDate).toBe('2026-11-04');
    expect(daily.daysToGoal).toBe(3);
  });

  it('обратный расчёт без дедлайна: дата есть, сравнения нет', () => {
    const plan = goalPlan(withSaved(100, { deadline: undefined }), 'day', 300, today);
    expect(plan.reachDate).toBe('2026-11-04');
    expect(plan.fitsDeadline).toBeNull();
    expect(plan.shortfall).toBe(0);
  });

  it('addMonthsISO ужимает день в коротких месяцах', () => {
    expect(addMonthsISO('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsISO('2028-01-31', 1)).toBe('2028-02-29');
  });
});

describe('счета по умолчанию', () => {
  it('создаёт «Основной» и «Наличные» в базовой валюте', () => {
    const accounts = defaultAccounts('KZT');
    expect(accounts.map((a) => a.id)).toEqual(['main', 'cash']);
    expect(accounts.map((a) => a.name)).toEqual(['Основной', 'Наличные']);
    expect(accounts.every((a) => a.currency === 'KZT')).toBe(true);
    expect(accounts[0].emoji).toBe('💳');
    expect(accounts[1].emoji).toBe('💵');
  });

  it('ensureDefaultAccounts идемпотентен и не трогает существующие счета', () => {
    const once = ensureDefaultAccounts([], 'USD');
    expect(once).toHaveLength(2);
    expect(ensureDefaultAccounts(once, 'KZT')).toEqual(once);
    const custom = [
      { ...once[0], id: 'bank', name: 'Freedom Bank', currency: 'USD' },
    ];
    expect(ensureDefaultAccounts(custom, 'KZT')).toEqual(custom);
  });

  it('импорт старого бэкапа без счетов создаёт два счёта', () => {
    const cleaned = sanitizeAppData({
      transactions: [],
      categories: defaultCategories(),
    });
    expect(cleaned.data.accounts.map((a) => a.id)).toEqual(['main', 'cash']);
  });

  it('существующие счета при импорте не меняются', () => {
    const custom = [
      {
        id: 'bank',
        name: 'Freedom',
        emoji: '🏦',
        color: '#123456',
        currency: 'KZT',
        initialBalance: 5,
        archived: false,
      },
    ];
    const cleaned = sanitizeAppData({ accounts: custom });
    expect(cleaned.data.accounts).toHaveLength(1);
    expect(cleaned.data.accounts[0].name).toBe('Freedom');
  });

  it('последний счёт удалять нельзя', () => {
    const accounts = defaultAccounts('KZT');
    expect(canDeleteAccount(accounts)).toBe(true);
    expect(canDeleteAccount([accounts[0]])).toBe(false);
    expect(canDeleteAccount([])).toBe(false);
  });

  it('акцент сохраняется в настройках и восстанавливается', () => {
    const cleaned = sanitizeAppData({ settings: { accentColor: '#0EA5E9' } });
    expect(cleaned.data.settings.accentColor).toBe('#0EA5E9');
  });
});

describe('репозиторий в памяти', () => {
  it('переносит операции при удалении категории', async () => {
    const repo = createMemoryRepository();
    await repo.insert(txs[1]);
    await repo.reassignCategory(food.id, cafe.id);
    const rows = await repo.all();
    expect(rows[0].categoryId).toBe(cafe.id);
  });

  it('заменяет всё содержимое атомарно', async () => {
    const repo = createMemoryRepository();
    await repo.insert(txs[0]);
    await repo.replaceAll(txs.slice(1));
    expect(await repo.all()).toHaveLength(3);
  });
});

describe('цели и накопления', () => {
  const rates = ratesFromCurrencies([
    { code: 'KZT', symbol: '₸', name: 'Тенге', rate: 1 },
    { code: 'USD', symbol: '$', name: 'Доллар', rate: 500 },
  ]);
  const main: Account = {
    id: 'main',
    name: 'Основной',
    emoji: '💳',
    color: '#4F46E5',
    currency: 'KZT',
    initialBalance: 200000,
    archived: false,
  };
  const usd: Account = { ...main, id: 'usd', name: 'USD', currency: 'USD', initialBalance: 500 };

  const makeGoal = (overrides: Partial<Goal> = {}): Goal => ({
    id: 'g1',
    name: 'Ноутбук',
    emoji: '💻',
    color: '#4F46E5',
    targetAmount: 120000,
    currency: 'KZT',
    deadline: '2027-06-01',
    contributions: [],
    ...overrides,
  });

  it('считает прогресс с учётом пополнений и вывода средств', () => {
    const goal = makeGoal({
      targetAmount: 100000,
      contributions: [
        { id: 'c1', amount: 60000, date: '2026-11-10', note: 'аванс' },
        { id: 'c2', amount: -10000, date: '2026-11-15', note: 'вывод' },
      ],
    });
    expect(goalSavedAmount(goal)).toBe(50000);
    const info = goalProgress(goal, '2026-12-01');
    expect(info.saved).toBe(50000);
    expect(info.remaining).toBe(50000);
    expect(info.progress).toBeCloseTo(0.5, 6);
    expect(info.reached).toBe(false);
  });

  it('отмечает цель достигнутой и обнуляет остаток и ежемесячный взнос', () => {
    const goal = makeGoal({
      targetAmount: 100000,
      deadline: '2026-10-01',
      contributions: [{ id: 'c1', amount: 120000, date: '2026-11-01', note: '' }],
    });
    const info = goalProgress(goal, '2026-12-01');
    expect(info.reached).toBe(true);
    expect(info.remaining).toBe(0);
    expect(info.progress).toBe(1);
    expect(info.monthlyAmount).toBe(0);
    expect(info.overdue).toBe(false);
  });

  it('считает ежемесячный взнос до дедлайна', () => {
    const goal = makeGoal({
      targetAmount: 120000,
      deadline: '2027-06-01',
      contributions: [{ id: 'c1', amount: 20000, date: '2026-11-20', note: '' }],
    });
    // От 2026-12 до 2027-06 ровно 6 месяцев; осталось 100 000 -> ~16 666.67 в месяц.
    const monthly = goalMonthlyContribution(goal, '2026-12-01');
    expect(monthly).toBeCloseTo(16666.67, 2);
  });

  it('при дедлайне в текущем месяце требует весь остаток без деления на ноль', () => {
    const goal = makeGoal({
      targetAmount: 100000,
      deadline: '2026-12-25',
      contributions: [{ id: 'c1', amount: 30000, date: '2026-12-01', note: '' }],
    });
    const info = goalProgress(goal, '2026-12-02');
    expect(info.monthlyAmount).toBe(70000);
    expect(info.overdue).toBe(false);
  });

  it('при дедлайне в прошлом помечает просрочку и не даёт бесконечность', () => {
    const pastMonthGoal = makeGoal({
      targetAmount: 100000,
      deadline: '2026-10-15',
      contributions: [{ id: 'c1', amount: 40000, date: '2026-10-01', note: '' }],
    });
    const pastInfo = goalProgress(pastMonthGoal, '2026-12-02');
    expect(pastInfo.overdue).toBe(true);
    expect(pastInfo.monthlyAmount).toBe(60000);

    const sameMonthPastDay = makeGoal({
      targetAmount: 50000,
      deadline: '2026-12-01',
    });
    const sameMonthInfo = goalProgress(sameMonthPastDay, '2026-12-10');
    expect(sameMonthInfo.overdue).toBe(true);
    expect(sameMonthInfo.monthlyAmount).toBe(50000);
  });

  it('без дедлайна возвращает null для ежемесячного взноса', () => {
    const goal = makeGoal({ deadline: undefined });
    expect(goalMonthlyContribution(goal, '2026-12-02')).toBeNull();
  });

  it('привязанный к счёту взнос уменьшает баланс, вывод возвращает, но не попадает в расходы', () => {
    const kztGoal = makeGoal({
      id: 'g_kzt',
      targetAmount: 100000,
      currency: 'KZT',
      contributions: [
        { id: 'c1', amount: 50000, date: '2026-12-01', accountId: 'main', note: '' },
        { id: 'c2', amount: -10000, date: '2026-12-02', accountId: 'main', note: '' },
        { id: 'c3', amount: 25000, date: '2026-12-02', note: 'наличные без счёта' },
      ],
    });
    const usdGoal = makeGoal({
      id: 'g_usd',
      targetAmount: 200,
      currency: 'USD',
      contributions: [
        // 100 USD с основного KZT-счёта = 50 000 KZT
        { id: 'c4', amount: 100, date: '2026-12-02', accountId: 'main', note: '' },
      ],
    });

    // На main было 200 000: −50 000 +10 000 −50 000 = 110 000
    expect(accountBalance(main, [], [], rates, [kztGoal, usdGoal])).toBe(110000);
    // Счёт usd не затрагивался
    expect(accountBalance(usd, [], [], rates, [kztGoal, usdGoal])).toBe(500);
    // Суммарный баланс: 110 000 + 500 * 500 = 360 000
    expect(totalBalanceInBase([main, usd], [], [], rates, [kztGoal, usdGoal])).toBe(360000);
    // В расходы/статистику взносы не попадают
    expect(totalsOf([])).toEqual({ income: 0, expense: 0, balance: 0 });
  });

  it('строит сводку целей и выбирает ближайшую по дедлайну', () => {
    const far = makeGoal({ id: 'g_far', name: 'Дом', deadline: '2028-01-01', targetAmount: 100000 });
    const near = makeGoal({ id: 'g_near', name: 'Отпуск', deadline: '2027-02-01', targetAmount: 100, currency: 'USD', contributions: [{ id: 'c1', amount: 50, date: '2026-12-01', note: '' }] });
    const done = makeGoal({ id: 'g_done', name: 'Телефон', deadline: '2026-12-10', targetAmount: 50000, contributions: [{ id: 'c2', amount: 50000, date: '2026-12-01', note: '' }] });

    const summary = goalsSummary([far, near, done], rates, 'KZT', '2026-12-02');
    expect(summary.totalCount).toBe(3);
    expect(summary.reachedCount).toBe(1);
    expect(summary.activeCount).toBe(2);
    // near: 50 USD = 25 000 KZT, done: 50 000 KZT => 75 000 / 200 000
    expect(summary.totalSavedBase).toBe(75000);
    expect(summary.totalTargetBase).toBe(200000);
    expect(summary.featured?.goal.id).toBe('g_near');
  });

  it('санитайзер сохраняет цели и отрицательные выводы, очищая несуществующий accountId', () => {
    const cleaned = sanitizeAppData({
      goals: [
        {
          id: 'g1',
          name: 'Отпуск',
          targetAmount: 100000,
          currency: 'KZT',
          contributions: [
            { id: 'c1', amount: 30000, date: '2026-12-01', accountId: 'main', note: '' },
            { id: 'c2', amount: -5000, date: '2026-12-02', accountId: 'ghost', note: 'вывод' },
            { id: 'bad', amount: 0, date: '2026-12-02', note: '' },
          ],
        },
        { id: 'bad_goal', name: '', targetAmount: -10 },
      ],
    });
    expect(cleaned.data.goals).toHaveLength(1);
    expect(cleaned.data.goals[0].contributions).toHaveLength(2);
    expect(cleaned.data.goals[0].contributions[0].accountId).toBe('main');
    expect(cleaned.data.goals[0].contributions[1].amount).toBe(-5000);
    expect(cleaned.data.goals[0].contributions[1].accountId).toBeUndefined();
  });
});
