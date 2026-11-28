/* Проверка чистой логики приложения (деньги, даты, селекторы, бюджеты). */
const assert = require('node:assert');
const money = require('./build/lib/money.js');
const date = require('./build/lib/date.js');
const sel = require('./build/lib/selectors.js');
const defaults = require('./build/lib/defaults.js');
const budgetsLib = require('./build/lib/budgets.js');
const recurringLib = require('./build/lib/recurring.js');
const rates = require('./build/lib/rates.js');

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log('  ok  ' + name);
  } catch (err) {
    console.log('  FAIL ' + name + ' -> ' + err.message);
    process.exitCode = 1;
  }
}

console.log('\n[money]');
check('formatNumber группирует тысячи', () => {
  assert.strictEqual(money.formatNumber(1234567), '1\u00A0234\u00A0567');
});
check('formatNumber добавляет копейки', () => {
  assert.strictEqual(money.formatNumber(1234.5), '1\u00A0234,50');
});
check('formatNumber для нуля', () => {
  assert.strictEqual(money.formatNumber(0), '0');
});
check('formatNumber отрицательных', () => {
  assert.strictEqual(money.formatNumber(-1500), '\u22121\u00A0500');
});
check('parseAmountInput с пробелом и запятой', () => {
  assert.strictEqual(money.parseAmountInput('1 250,5'), 1250.5);
  assert.strictEqual(money.parseAmountInput('12.25'), 12.25);
  assert.strictEqual(money.parseAmountInput(''), 0);
});
check('toBase переводит по курсу', () => {
  assert.strictEqual(money.toBase(100, 540), 54000);
  assert.strictEqual(money.toBase(100, 0), 100);
});
check('formatCompact', () => {
  assert.match(money.formatCompact(1500000), /1,5.*млн/);
  assert.match(money.formatCompact(25000), /25.*тыс/);
});

console.log('\n[date]');
check('monthKeyOf', () => {
  assert.strictEqual(date.monthKeyOf('2026-11-28'), '2026-11');
});
check('addMonthsKey через год', () => {
  assert.strictEqual(date.addMonthsKey('2026-01', -1), '2025-12');
  assert.strictEqual(date.addMonthsKey('2026-12', 1), '2027-01');
});
check('monthTitle по-русски', () => {
  assert.strictEqual(date.monthTitle('2026-11'), 'Ноябрь 2026');
});
check('daysInMonth с февралём', () => {
  assert.strictEqual(date.daysInMonth('2026-02'), 28);
  assert.strictEqual(date.daysInMonth('2028-02'), 29);
  assert.strictEqual(date.daysInMonth('2026-11'), 30);
});
check('firstWeekdayOffset: 1 ноября 2026 — воскресенье (6)', () => {
  assert.strictEqual(date.firstWeekdayOffset('2026-11'), 6);
});
check('parseISODate не сдвигает дату', () => {
  const d = date.parseISODate('2026-11-28');
  assert.strictEqual(d.getDate(), 28);
  assert.strictEqual(d.getMonth(), 10);
  assert.strictEqual(date.toISODate(d), '2026-11-28');
});
check('lastMonthKeys', () => {
  assert.deepStrictEqual(date.lastMonthKeys('2026-03', 3), [
    '2026-01',
    '2026-02',
    '2026-03',
  ]);
});

console.log('\n[selectors]');
const usd = { code: 'USD', symbol: '$', name: 'Доллар', rate: 500 };
const kzt = { code: 'KZT', symbol: '₸', name: 'Тенге', rate: 1 };
const settings = {
  baseCurrency: 'KZT',
  currencies: [kzt, usd],
  reminder: { enabled: false, hour: 20, minute: 0 },
};
const cats = defaults.defaultCategories();
const food = cats.find((c) => c.name === 'Продукты');
const salary = cats.find((c) => c.name === 'Зарплата');
const cafe = cats.find((c) => c.name === 'Кафе и рестораны');

const txs = [
  { id: '1', type: 'income', amount: 500000, currency: 'KZT', rate: 1, categoryId: salary.id, date: '2026-11-01', note: '', createdAt: 1 },
  { id: '2', type: 'expense', amount: 20000, currency: 'KZT', rate: 1, categoryId: food.id, date: '2026-11-02', note: '', createdAt: 2 },
  { id: '3', type: 'expense', amount: 100, currency: 'USD', rate: 500, categoryId: food.id, date: '2026-11-03', note: '', createdAt: 3 },
  { id: '4', type: 'expense', amount: 3000, currency: 'KZT', rate: 1, categoryId: cafe.id, date: '2026-10-15', note: '', createdAt: 4 },
];

check('totalsOf считает с конвертацией валют', () => {
  const t = sel.totalsOf(txs);
  assert.strictEqual(t.income, 500000);
  assert.strictEqual(t.expense, 73000);
  assert.strictEqual(t.balance, 427000);
});
check('filterByMonth отсекает другие месяцы', () => {
  const nov = sel.filterByMonth(txs, '2026-11');
  assert.strictEqual(nov.length, 3);
});
check('monthlySeries по 2 месяцам', () => {
  const series = sel.monthlySeries(txs, ['2026-10', '2026-11']);
  assert.strictEqual(series[0].expense, 3000);
  assert.strictEqual(series[1].expense, 70000);
  assert.strictEqual(series[1].income, 500000);
});
check('byCategory: доли считаются от суммы типа', () => {
  // Все расходы за оба месяца: продукты (20 000 + 100$ = 50 000) и кафе (3 000).
  const slices = sel.byCategory(txs, 'expense', cats);
  assert.strictEqual(slices.length, 2);
  assert.strictEqual(slices[0].categoryId, food.id);
  assert.strictEqual(slices[0].total, 70000);
  assert.strictEqual(slices[1].total, 3000);
  assert.strictEqual(slices[0].count, 2);
  assert.ok(Math.abs(slices[0].share + slices[1].share - 1) < 1e-9);
  assert.ok(Math.abs(slices[0].share - 70000 / 73000) < 1e-9);
});
check('byCategory: за ноябрь осталась одна категория', () => {
  const slices = sel.byCategory(sel.filterByMonth(txs, '2026-11'), 'expense', cats);
  assert.strictEqual(slices.length, 1);
  assert.strictEqual(slices[0].total, 70000);
  assert.strictEqual(slices[0].share, 1);
});
check('groupByDay сортирует по убыванию даты', () => {
  const groups = sel.groupByDay(sel.filterByMonth(txs, '2026-11'));
  assert.deepStrictEqual(
    groups.map((g) => g.date),
    ['2026-11-03', '2026-11-02', '2026-11-01'],
  );
  assert.strictEqual(groups[0].totals.expense, 50000);
});

console.log('\n[смена базовой валюты]');
check('пересчёт курсов сохраняет суммы в новой базе', () => {
  // Было: база KZT, USD.rate=500. Меняем базу на USD: factor=500.
  const factor = 500;
  const migrated = txs.map((t) => ({ ...t, rate: t.rate / factor }));
  const before = txs.map((t) => t.amount * t.rate);
  const after = migrated.map((t) => t.amount * t.rate);
  before.forEach((value, i) => {
    assert.ok(Math.abs(value / factor - after[i]) < 1e-9, 'сумма ' + i + ' поехала');
  });
});

console.log('\n[стартовые данные]');
check('категории и валюты создаются', () => {
  const init = defaults.makeInitialData();
  assert.ok(init.categories.length >= 20);
  assert.ok(init.settings.currencies.length >= 10);
  assert.strictEqual(init.settings.baseCurrency, 'KZT');
  assert.strictEqual(init.settings.currencies.find((c) => c.code === 'KZT').rate, 1);
});
check('у каждой категории есть иконка и цвет', () => {
  for (const c of defaults.defaultCategories()) {
    assert.ok(c.icon.length > 0 && c.color.startsWith('#'), c.name);
  }
});

console.log('\n[бюджеты]');
check('spentByCategory считает только расходы месяца', () => {
  const spent = budgetsLib.spentByCategory(txs, '2026-11');
  assert.strictEqual(spent[food.id], 70000);
  assert.strictEqual(spent[cafe.id], undefined);
});
check('budgetProgress: перерасход и остаток', () => {
  const list = budgetsLib.budgetProgress(txs, { [food.id]: 50000 }, '2026-11', cats);
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].spent, 70000);
  assert.strictEqual(list[0].remaining, -20000);
  assert.strictEqual(list[0].over, true);
  assert.strictEqual(list[0].ratio, 1.4);
});
check('budgetProgress: 80% даёт предупреждение, но не перерасход', () => {
  const list = budgetsLib.budgetProgress(txs, { [food.id]: 80000 }, '2026-11', cats);
  assert.strictEqual(list[0].warning, true);
  assert.strictEqual(list[0].over, false);
});
check('categoriesWithoutBudget исключает уже заданные', () => {
  const left = budgetsLib.categoriesWithoutBudget(cats, { [food.id]: 1000 });
  assert.ok(left.every((c) => c.type === 'expense'));
  assert.ok(!left.some((c) => c.id === food.id));
});

console.log('\n[регулярные операции]');
const rule = {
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
};
check('создаёт операцию, когда день наступил', () => {
  const res = recurringLib.applyRecurring([rule], '2026-11-10');
  assert.strictEqual(res.created.length, 1);
  assert.strictEqual(res.created[0].date, '2026-11-05');
  assert.strictEqual(res.created[0].amount, 50000);
  assert.strictEqual(res.rules[0].lastAppliedMonth, '2026-11');
});
check('не дублирует операцию в том же месяце', () => {
  const first = recurringLib.applyRecurring([rule], '2026-11-10');
  const second = recurringLib.applyRecurring(first.rules, '2026-11-20');
  assert.strictEqual(second.created.length, 0);
});
check('ждёт назначенного дня', () => {
  const res = recurringLib.applyRecurring([rule], '2026-11-03');
  assert.strictEqual(res.created.length, 0);
});
check('выключенное правило не срабатывает', () => {
  const res = recurringLib.applyRecurring([{ ...rule, enabled: false }], '2026-11-10');
  assert.strictEqual(res.created.length, 0);
});
check('срабатывает в коротком месяце (28 февраля)', () => {
  const res = recurringLib.applyRecurring([{ ...rule, dayOfMonth: 28 }], '2026-02-28');
  assert.strictEqual(res.created.length, 1);
  assert.strictEqual(res.created[0].date, '2026-02-28');
});

console.log('\n[поиск по сумме]');
check('число ищет по началу суммы', () => {
  const match = money.amountMatcher('120');
  assert.ok(match(120));
  assert.ok(match(120.5));
  assert.ok(match(1200));
  assert.ok(match(-120));
  assert.ok(!match(20));
});
check('диапазон 100-500', () => {
  const match = money.amountMatcher('100-500');
  assert.ok(match(100));
  assert.ok(match(250.5));
  assert.ok(match(500));
  assert.ok(!match(99));
  assert.ok(!match(501));
});
check('запятая как разделитель', () => {
  const match = money.amountMatcher('12,5');
  assert.ok(match(12.5));
  assert.ok(!match(12));
});
check('текстовый запрос не считается суммой', () => {
  assert.strictEqual(money.amountMatcher('кофе'), null);
  assert.strictEqual(money.amountMatcher(''), null);
});

console.log('\n[курсы валют]');
check('mergeRates пересчитывает курс из ответа API', () => {
  const currencies = [
    { code: 'KZT', symbol: '₸', name: 'Тенге', rate: 1 },
    { code: 'USD', symbol: '$', name: 'Доллар', rate: 1 },
    { code: 'EUR', symbol: '€', name: 'Евро', rate: 1 },
  ];
  const merged = rates.mergeRates(currencies, {
    base: 'KZT',
    rates: { KZT: 1, USD: 0.00185 },
    updatedAt: new Date().toISOString(),
  });
  assert.ok(Math.abs(merged[1].rate - 1 / 0.00185) < 1e-6);
  // Валюты, которых нет в ответе, остаются как были.
  assert.strictEqual(merged[2].rate, 1);
  assert.strictEqual(merged[0].rate, 1);
});
check('isRatesStale', () => {
  assert.strictEqual(rates.isRatesStale(undefined), true);
  assert.strictEqual(rates.isRatesStale(new Date().toISOString()), false);
  assert.strictEqual(rates.isRatesStale('2020-01-01T00:00:00.000Z'), true);
});

console.log('\nитого проверок пройдено: ' + passed);
if (process.exitCode) console.log('ЕСТЬ ПАДЕНИЯ');

